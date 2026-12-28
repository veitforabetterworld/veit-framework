import type { VeitPushStatus, VeitPushSubscription } from './client.js';

/**
 * Warum dieses Gerät keine Mitteilungen bekommen kann; `null`, wenn es geht.
 * - `ios-install`: auf iPhone und iPad nur in der installierten Web-App
 * - `denied`: im Browser bzw. in den Einstellungen des Telefons abgelehnt
 */
export type VeitPushObstacle = 'not-configured' | 'insecure' | 'ios-install' | 'unsupported' | 'denied';

/** Dieses Gerät: eine Fassung für den Browser, eine für die App. */
export type PushDevice = {
  obstacle: (status: VeitPushStatus) => Promise<VeitPushObstacle | null>;
  /** Vorhandene Anmeldung, ohne zu fragen. */
  current: () => Promise<VeitPushSubscription | null>;
  /** Fragt nach der Erlaubnis; `null`, wenn sie abgelehnt wird. Aus einem Tippen aufrufen. */
  subscribe: (status: VeitPushStatus) => Promise<VeitPushSubscription | null>;
  unsubscribe: () => Promise<void>;
  /** Meldet den Pfad einer angetippten Mitteilung. */
  onOpen: (open: (path: string) => void) => () => void;
  /** Öffnet die Einstellungen, in denen eine Ablehnung zurückgenommen wird; im Browser nicht möglich. */
  openSettings?: () => void;
};
