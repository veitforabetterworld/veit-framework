import { veitSessionInit } from '@veit/react-auth/core';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { openLiveConnection } from './connection.js';

/** React Native nimmt Kopfzeilen als drittes Argument; im Browser reist das Cookie mit. */
type HeaderSocket = new (url: string, protocols: string[] | undefined, options: { headers: Record<string, string> }) => WebSocket;

function openSocket(url: string): WebSocket {
  const address = url.replace(/^http/, 'ws');
  const { headers } = veitSessionInit();
  return Object.keys(headers).length > 0 ? new (WebSocket as unknown as HeaderSocket)(address, undefined, { headers }) : new WebSocket(address);
}

/**
 * Meldet, wenn der Server eine neuere Revision hat als `revision` (Route von `@veit/live-sync/fastify`); die App lädt
 * dann neu. `url` mit `https:`, `null` = aus. Liefert, ob die Verbindung steht.
 */
export function useVeitLiveSync(url: string | null, { revision, onRevision }: { revision: number | null; onRevision: (revision: number) => void }): boolean {
  const [connected, setConnected] = useState(false);
  const latest = useRef({ revision, onRevision });
  latest.current = { revision, onRevision };

  useEffect(() => {
    if (url === null) return;
    const live = openLiveConnection({
      open: () => openSocket(url),
      onConnected: setConnected,
      onRevision: (next) => {
        const known = latest.current.revision;
        if (known === null || next > known) latest.current.onRevision(next);
      },
    });
    const state = AppState.addEventListener('change', (next) => next === 'active' && live.wake());
    return () => {
      state.remove();
      live.close();
      setConnected(false);
    };
  }, [url]);

  return connected;
}
