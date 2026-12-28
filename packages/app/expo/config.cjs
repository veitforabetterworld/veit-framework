/**
 * Android-App eines Projekts (Expo, `android/` entsteht bei `expo prebuild` und ist nicht eingecheckt). Werte, die je Build
 * wechseln, kommen aus der Umgebung, in jedem Projekt unter denselben Namen (README).
 */
const { withReleaseSigning } = require('./releaseSigning.cjs');

const ACCOUNT_URL = 'https://account.plenivo.de';
/** Kommt aus der Vorlage und aus Paketen; nur auf Verlangen (`permissions`). */
const UNWANTED = ['READ_EXTERNAL_STORAGE', 'RECORD_AUDIO', 'SYSTEM_ALERT_WINDOW', 'WRITE_EXTERNAL_STORAGE'].map((name) => `android.permission.${name}`);

const clean = (url) => url.replace(/\/$/, '');

/** @param {import('./config.d.cts').VeitExpoOptions} options */
exports.veitExpoConfig = function veitExpoConfig({ name, id, slug, version = '1.0.0', url, colors, icon, notificationIcon = icon, links = [], permissions = [], plugins = [] }) {
  const env = process.env;
  const origin = clean(env.VEIT_APP_URL || url);
  const fcm = env.VEIT_FCM === '1';
  const { host, protocol } = new URL(origin);
  const filter = (data) => ({ action: 'VIEW', autoVerify: true, data, category: ['BROWSABLE', 'DEFAULT'] });
  return {
    name,
    slug: slug ?? id.split('.').pop(),
    scheme: id,
    version,
    orientation: 'default',
    icon,
    platforms: ['android'],
    android: {
      package: id,
      versionCode: Number(env.VEIT_VERSION_CODE || 1),
      predictiveBackGestureEnabled: false,
      // Inhalte liegen auf dem Server und gehören nicht in das Backup bei Google.
      allowBackup: false,
      ...(fcm ? { googleServicesFile: env.VEIT_GOOGLE_SERVICES_JSON || './google-services.json' } : {}),
      permissions: [...permissions, ...(fcm ? ['android.permission.POST_NOTIFICATIONS'] : [])],
      blockedPermissions: UNWANTED.filter((permission) => !permissions.includes(permission)),
      ...(links.length > 0 ? { intentFilters: [filter(links.map((pathPrefix) => ({ scheme: 'https', host, pathPrefix })))] } : {}),
    },
    plugins: [
      'expo-sqlite',
      'expo-secure-store',
      'expo-web-browser',
      ['expo-splash-screen', { image: icon, imageWidth: 160, backgroundColor: colors.light, dark: { backgroundColor: colors.dark } }],
      ...(fcm ? [['expo-notifications', { color: colors.primary, icon: notificationIcon }]] : []),
      ['expo-build-properties', { android: { compileSdkVersion: 37, targetSdkVersion: 36, minSdkVersion: 26, usesCleartextTraffic: protocol === 'http:' } }],
      withReleaseSigning,
      ...plugins,
    ],
    extra: { veit: { origin, signIn: { issuer: clean(env.VEIT_SSO_ISSUER || ACCOUNT_URL), clientId: env.VEIT_SSO_CLIENT_ID || '', scheme: id } } },
  };
};
