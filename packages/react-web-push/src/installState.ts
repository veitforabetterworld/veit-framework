import { isIos, isStandalone } from './serviceWorker.js';

/** Chrome, Edge, Samsung Internet: the event that lets a page offer the installation itself. */
type InstallPromptEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

/**
 * - installed: runs as an app (or was installed just now)
 * - prompt: the browser can ask right away
 * - ios: iPhone and iPad, only by hand from the share menu, needs the guide
 * - unavailable: the browser offers nothing
 */
export type VeitInstallState = 'installed' | 'prompt' | 'ios' | 'unavailable';

type Snapshot = { state: VeitInstallState; guideOpen: boolean };

let deferred: InstallPromptEvent | null = null;
let snapshot: Snapshot = { state: 'unavailable', guideOpen: false };
const listeners = new Set<() => void>();

function update(patch: Partial<Snapshot>): void {
  snapshot = { ...snapshot, ...patch };
  listeners.forEach((notify) => notify());
}

// The event comes once, early: listen as soon as the module is loaded, not when a component is shown.
if (typeof document !== 'undefined') {
  snapshot.state = isStandalone() ? 'installed' : isIos() ? 'ios' : 'unavailable';
  window.addEventListener('beforeinstallprompt', (event) => {
    // Our own hint instead of the browser's bar.
    event.preventDefault();
    deferred = event as InstallPromptEvent;
    update({ state: 'prompt' });
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    update({ state: 'installed' });
  });
}

export const installStore = {
  get: () => snapshot,
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  closeGuide: () => update({ guideOpen: false }),
};

/** Asks the browser, or opens the guide on iPhone and iPad. Call it from a click. */
export async function installVeitApp(): Promise<void> {
  if (snapshot.state === 'ios') return update({ guideOpen: true });
  const event = deferred;
  if (!event) return;
  // The event works once; the browser sends a new one if the person declines.
  deferred = null;
  await event.prompt();
  const { outcome } = await event.userChoice;
  if (outcome === 'dismissed' && !deferred) update({ state: 'unavailable' });
}
