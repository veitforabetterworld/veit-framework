import * as Notifications from 'expo-notifications';
import { Linking } from 'react-native';
import type { PushDevice } from './device.types.js';

/** Auf diesem Gerät eingeschaltet; das Token selbst kann sich ändern und wird bei jedem Start neu geholt. */
const KEY = 'veit.push';

const token = async () => ({ endpoint: `fcm:${String((await Notifications.getDevicePushTokenAsync()).data)}` });

export const device: PushDevice = {
  obstacle: async (status) => {
    if (!status.app) return 'not-configured';
    const permission = await Notifications.getPermissionsAsync();
    return !permission.granted && !permission.canAskAgain ? 'denied' : null;
  },
  current: async () => (localStorage.getItem(KEY) && (await Notifications.getPermissionsAsync()).granted ? token() : null),
  subscribe: async () => {
    // Android zeigt die Frage erst, wenn es einen Kanal gibt.
    await Notifications.setNotificationChannelAsync('default', { name: 'Push', importance: Notifications.AndroidImportance.DEFAULT });
    if (!(await Notifications.requestPermissionsAsync()).granted) return null;
    const subscription = await token();
    localStorage.setItem(KEY, '1');
    return subscription;
  },
  unsubscribe: async () => {
    localStorage.removeItem(KEY);
    await Notifications.unregisterForNotificationsAsync();
  },
  onOpen: (open) => {
    const handle = (response: Notifications.NotificationResponse | null) => {
      // Knöpfe erledigt `background`.
      if (response?.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
      const url = response?.notification.request.content.data?.url;
      if (typeof url === 'string' && /^\/(?!\/)/.test(url)) open(url);
    };
    // Auch die Mitteilung, die die App gestartet hat, aber nur einmal.
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      handle(response);
      return Notifications.clearLastNotificationResponseAsync();
    });
    const subscription = Notifications.addNotificationResponseReceivedListener(handle);
    return () => subscription.remove();
  },
  setActions: (actions) => {
    for (const [category, buttons] of Object.entries(actions)) {
      void Notifications.setNotificationCategoryAsync(category, buttons.map(({ id, label }) => ({ identifier: id, buttonTitle: label, options: { opensAppToForeground: false } })));
    }
  },
  openSettings: () => void Linking.openSettings(),
};
