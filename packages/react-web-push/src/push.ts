import { useEffect, useRef } from 'react';
import type { VeitPushClient, VeitPushStatus } from './client.js';
import { device } from './device';
import type { VeitPushActions, VeitPushObstacle } from './device.types.js';

/**
 * Meldet dieses Gerät an, falls nötig mit Frage nach der Erlaubnis: aus einem Tippen aufrufen, z. B. wenn jemand etwas
 * abonniert. `null`: das Gerät bekommt jetzt Mitteilungen; sonst, was im Weg steht. Netzfehler werfen.
 */
export async function ensureVeitPush(client: VeitPushClient): Promise<VeitPushObstacle | null> {
  const status = await client.status();
  const obstacle = await device.obstacle(status);
  if (obstacle) return obstacle;
  const subscription = await device.subscribe(status);
  if (!subscription) return 'denied';
  await client.subscribe(subscription);
  if (!status.enabled) await client.setEnabled(true);
  return null;
}

/**
 * Beim Start mit angemeldeter Person: erneuert die Anmeldung dieses Geräts, falls es eine gibt (anderes Konto, neues
 * Token, neuer Serverschlüssel). Fragt nie nach der Erlaubnis.
 */
export async function renewVeitPush(client: VeitPushClient): Promise<VeitPushStatus> {
  const status = await client.status();
  const subscription = await device.current(status).catch(() => null);
  if (subscription) await client.subscribe(subscription).catch(() => undefined);
  return status;
}

/** Ob dieses Gerät angemeldet ist. */
export const hasVeitPush = async (): Promise<boolean> => (await device.current().catch(() => null)) !== null;

/** Vor dem Abmelden der Person (`beforeSignOut` von `createVeitAuth`): dieses Gerät bekommt nichts mehr. */
export async function stopVeitPush(client: VeitPushClient): Promise<void> {
  const subscription = await device.current().catch(() => null);
  if (!subscription) return;
  await client.unsubscribe(subscription.endpoint).catch(() => undefined);
  await device.unsubscribe().catch(() => undefined);
}

/**
 * Ruft `open` mit dem Pfad einer angetippten Mitteilung auf. `actions`: Knöpfe der App je `category`; sie brauchen
 * `import '@veit/react-web-push/background'` in `src/main.tsx` und `expo-task-manager`.
 */
export function useVeitPushOpen(open: (path: string) => void, actions?: VeitPushActions): void {
  const latest = useRef(open);
  latest.current = open;
  useEffect(() => device.onOpen((path) => latest.current(path)), []);
  const known = JSON.stringify(actions ?? {});
  useEffect(() => device.setActions?.(JSON.parse(known) as VeitPushActions), [known]);
}
