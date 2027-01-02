import type { SyncClient, SyncOverview } from '@veit/offline-sync';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';

const RETRY_MS = 30_000;

export function useVeitSyncOverview<Kind extends string, IdKind extends string>(client: SyncClient<Kind, IdKind>): SyncOverview<Kind> {
  return useSyncExternalStore(client.subscribe, client.overview, client.overview);
}

/**
 * Sendet im Hintergrund, einmal je App: beim Start, wenn die Verbindung zurück ist, wenn die App nach vorn kommt und
 * alle 30 s, solange etwas wartet. Dabei füllt er die reservierten IDs auf. `userId`: wessen Änderungen;
 * `onNotes`: Hinweise des Servers, z. B. als Toast.
 */
export function useVeitSync<Kind extends string, IdKind extends string>(client: SyncClient<Kind, IdKind>, { userId, offline, onNotes }: { userId: string | number | null; offline: boolean; onNotes: (codes: readonly string[]) => void }): void {
  const { waiting } = useVeitSyncOverview(client);
  const online = useRef(!offline);
  online.current = !offline;
  const notes = useRef(onNotes);
  notes.current = onNotes;
  useEffect(() => client.onNotes((codes) => notes.current(codes)), [client]);
  useEffect(() => void client.restart().catch(() => undefined), [client, userId]);
  useEffect(() => {
    if (userId === null || offline) return;
    void client.flush();
    void client.ids.refill().catch(() => undefined);
  }, [client, userId, offline]);
  useEffect(() => {
    if (userId === null) return;
    const { remove } = AppState.addEventListener('change', (state) => void (state === 'active' && online.current && client.flush()));
    // Der Browser meldet die Verbindung selbst; die App merkt sie beim nächsten Versuch.
    const back = () => void client.flush();
    if (Platform.OS === 'web') window.addEventListener('online', back);
    return () => {
      remove();
      if (Platform.OS === 'web') window.removeEventListener('online', back);
    };
  }, [client, userId]);
  const open = userId !== null && waiting > 0;
  useEffect(() => {
    if (!open) return;
    const timer = setInterval(() => void client.flush(), RETRY_MS);
    return () => clearInterval(timer);
  }, [client, open]);
}
