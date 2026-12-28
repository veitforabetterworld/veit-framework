import type { VeitPushObstacle } from './device.types.js';

const veitPushTexts = {
  de: {
    title: 'Mitteilungen',
    description: 'Jedes Gerät meldest du einzeln an.',
    enabled: 'Mitteilungen erhalten',
    enabledHint: 'Gilt für alle angemeldeten Geräte dieses Kontos.',
    thisDevice: 'Auf diesem Gerät',
    thisDeviceHint: 'Der Browser fragt beim Einschalten nach der Erlaubnis.',
    test: 'Test-Mitteilung senden',
    testSent: 'Test-Mitteilung gesendet.',
    devices: 'Angemeldete Geräte: {n}',
    openSettings: 'Einstellungen öffnen',
    'not-configured': 'Mitteilungen sind auf dem Server nicht eingerichtet.',
    unsupported: 'Dieser Browser kann keine Mitteilungen empfangen.',
    insecure: 'Mitteilungen gehen nur über HTTPS.',
    'ios-install': 'Auf iPhone und iPad zuerst „Zum Home-Bildschirm“ wählen und die App von dort öffnen.',
    denied: 'Mitteilungen sind blockiert. Erlaube sie in den Einstellungen.',
    install: 'App installieren',
    installTitle: 'Als App nutzen',
    installHint: 'Mit eigenem Symbol, im Vollbild und auch ohne Internet.',
    dismiss: 'Nicht mehr zeigen',
    stepShare: 'Tippe im Browser auf Teilen. Je nach Version steckt es hinter „…“.',
    stepAdd: 'Wähle „Zum Home-Bildschirm“.',
    stepConfirm: 'Tippe oben rechts auf „Hinzufügen“ und öffne die App vom Home-Bildschirm.',
  },
  en: {
    title: 'Notifications',
    description: 'Each device is signed up separately.',
    enabled: 'Receive notifications',
    enabledHint: 'Applies to every signed-up device of this account.',
    thisDevice: 'On this device',
    thisDeviceHint: 'The browser asks for permission when you switch it on.',
    test: 'Send test notification',
    testSent: 'Test notification sent.',
    devices: 'Signed-up devices: {n}',
    openSettings: 'Open settings',
    'not-configured': 'Notifications are not set up on the server.',
    unsupported: 'This browser cannot receive notifications.',
    insecure: 'Notifications work over HTTPS only.',
    'ios-install': 'On iPhone and iPad choose “Add to Home Screen” first and open the app from there.',
    denied: 'Notifications are blocked. Allow them in the settings.',
    install: 'Install app',
    installTitle: 'Use it as an app',
    installHint: 'With its own icon, full screen and also without internet.',
    dismiss: 'Do not show again',
    stepShare: 'Tap Share in the browser. In some versions it is behind “…”.',
    stepAdd: 'Choose “Add to Home Screen”.',
    stepConfirm: 'Tap “Add” at the top right and open the app from the Home Screen.',
  },
};

export const pushTexts = (locale: string) => veitPushTexts[locale.toLowerCase().startsWith('de') ? 'de' : 'en'];

/** Hinweis zum Ergebnis von `ensureVeitPush`. */
export const veitPushObstacleText = (locale: string, obstacle: VeitPushObstacle): string => pushTexts(locale)[obstacle];
