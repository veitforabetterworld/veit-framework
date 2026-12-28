const assert = require('node:assert/strict');
const { afterEach, test } = require('node:test');
const { veitExpoConfig } = require('./config.cjs');
const { signReleases } = require('./releaseSigning.cjs');

const options = { name: 'Beispiel', id: 'de.plenivo.beispiel', url: 'https://beispiel.example', colors: { light: '#fff', dark: '#000', primary: '#c00' }, icon: './icon.png' };
afterEach(() => {
  for (const key of Object.keys(process.env)) if (key.startsWith('VEIT_')) delete process.env[key];
});

test('ohne Umgebung: Webseite des Projekts, zentrales Konto, kein Push', () => {
  const config = veitExpoConfig({ ...options, links: ['/karten/'] });
  assert.deepEqual(config.extra.veit, { origin: 'https://beispiel.example', signIn: { issuer: 'https://account.plenivo.de', clientId: '', scheme: 'de.plenivo.beispiel' } });
  assert.equal(config.slug, 'beispiel');
  assert.equal(config.android.versionCode, 1);
  assert.equal('googleServicesFile' in config.android, false);
  assert.deepEqual(config.android.intentFilters[0].data, [{ scheme: 'https', host: 'beispiel.example', pathPrefix: '/karten/' }]);
});

test('Umgebung geht vor; leere Werte aus der CI zählen nicht', () => {
  Object.assign(process.env, { VEIT_APP_URL: 'http://10.0.2.2:3090/', VEIT_SSO_CLIENT_ID: '42', VEIT_SSO_ISSUER: '', VEIT_VERSION_CODE: '7', VEIT_FCM: '1' });
  const config = veitExpoConfig(options);
  assert.equal(config.extra.veit.origin, 'http://10.0.2.2:3090');
  assert.equal(config.extra.veit.signIn.clientId, '42');
  assert.equal(config.extra.veit.signIn.issuer, 'https://account.plenivo.de');
  assert.equal(config.android.versionCode, 7);
  assert.equal(config.android.googleServicesFile, './google-services.json');
  assert.ok(config.android.permissions.includes('android.permission.POST_NOTIFICATIONS'));
});

test('das Mikrofon ist gesperrt, außer die App verlangt es', () => {
  const mic = 'android.permission.RECORD_AUDIO';
  assert.ok(veitExpoConfig(options).android.blockedPermissions.includes(mic));
  assert.ok(!veitExpoConfig({ ...options, permissions: [mic] }).android.blockedPermissions.includes(mic));
});

const GRADLE = `android {
    signingConfigs {
        debug { storeFile file('debug.keystore') }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            // Hinweis
            signingConfig signingConfigs.debug
        }
    }
}`;

test('Release-Builds nehmen nie den Debug-Schlüssel', () => {
  const signed = signReleases(GRADLE);
  assert.match(signed, /release \{[^}]*signingConfig System\.getenv\("VEIT_KEYSTORE"\) \? signingConfigs\.veitRelease : null/);
  assert.match(signed, /debug \{\s*signingConfig signingConfigs\.debug/);
  assert.equal(signReleases(signed), signed);
  assert.throws(() => signReleases('android {}'));
});
