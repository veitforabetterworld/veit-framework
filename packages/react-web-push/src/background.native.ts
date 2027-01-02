import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { postOf, type PushActionData } from './pushActions.js';

/** Läuft auch, wenn die App zu ist: Mitteilungen wegräumen (`close`) und Knöpfe (`actions`) ausführen. */
const TASK = 'veit-push';

async function run(actionIdentifier: string, data: PushActionData | undefined, identifier: string): Promise<void> {
  const path = postOf(data, actionIdentifier);
  const origin = (Constants.expoConfig?.extra?.veit as { origin?: string } | undefined)?.origin;
  if (!path || !origin) return;
  await Notifications.dismissNotificationAsync(identifier);
  await fetch(`${origin}${path}`, { method: 'POST' });
}

TaskManager.defineTask<Notifications.NotificationTaskPayload>(TASK, async ({ data }) => {
  if ('actionIdentifier' in data) {
    const { request } = data.notification;
    await run(data.actionIdentifier, request.content.data as PushActionData, request.identifier);
  } else if (data.data?.close && typeof data.data.tag === 'string') {
    await Notifications.dismissNotificationAsync(data.data.tag);
  }
});

void Notifications.registerTaskAsync(TASK).catch(() => undefined);
// Solange die App offen ist, kommt der Knopf hier an statt in der Aufgabe.
Notifications.addNotificationResponseReceivedListener(({ actionIdentifier, notification: { request } }) => void run(actionIdentifier, request.content.data as PushActionData, request.identifier).catch(() => undefined));
