import { useEffect, useState } from 'react';

import { veitWakeLockSupported, veitWakeLockWanted, type VeitWakeLockNavigator } from './veitWakeLock.js';

type Sentinel = { release: () => Promise<void>; released?: boolean; addEventListener?: (type: 'release', cb: () => void) => void };

export type UseVeitWakeLockResult = {
  /** Der Browser kennt die Screen Wake Lock API. */
  supported: boolean;
  /** Der Bildschirm wird gerade wachgehalten. */
  locked: boolean;
};

/**
 * Hält den Bildschirm wach, solange `active` gilt (Screen Wake Lock API), z. B. für eine Kasse, einen Scanner oder
 * eine Anzeige. Die Sperre endet, wenn die Seite verdeckt wird, und wird beim Zurückkehren neu angefordert; ohne
 * Unterstützung oder bei Ablehnung passiert nichts (`locked` bleibt `false`).
 */
export function useVeitWakeLock(active: boolean): UseVeitWakeLockResult {
  const nav = typeof navigator === 'undefined' ? undefined : (navigator as unknown as VeitWakeLockNavigator);
  const supported = veitWakeLockSupported(nav);
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    if (!active || !supported || typeof document === 'undefined') return;
    let sentinel: Sentinel | null = null;
    let cancelled = false;
    let pending = false;

    const release = () => {
      const current = sentinel;
      sentinel = null;
      setLocked(false);
      if (current != null && !current.released) void current.release().catch(() => undefined);
    };

    const acquire = () => {
      if (cancelled || pending || sentinel != null || !veitWakeLockWanted(true, document.visibilityState)) return;
      pending = true;
      nav!
        .wakeLock!.request!('screen')
        .then((next) => {
          pending = false;
          const lock = next as Sentinel;
          if (cancelled) {
            void lock.release().catch(() => undefined);
            return;
          }
          sentinel = lock;
          setLocked(true);
          // Der Browser gibt die Sperre selbst frei (Seite verdeckt, Akku sparen): Zustand nachziehen.
          lock.addEventListener?.('release', () => {
            if (sentinel === lock) {
              sentinel = null;
              setLocked(false);
            }
          });
        })
        .catch(() => {
          pending = false;
          setLocked(false);
        });
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') acquire();
    };

    acquire();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      release();
    };
  }, [active, supported]);

  return { supported, locked: active && locked };
}
