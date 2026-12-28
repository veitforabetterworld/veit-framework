// Release-Signatur aus der Umgebung. Gradle liest beim Bauen VEIT_KEYSTORE (Pfad), VEIT_KEYSTORE_PASSWORD, VEIT_KEY_ALIAS
// und VEIT_KEY_PASSWORD. Fehlen sie, bleibt der Release-Build unsigniert, statt den Debug-Schlüssel der Vorlage zu nehmen.
const MARK = '// veit-release-signing';

const SIGNING = `
    ${MARK}
    signingConfigs {
        veitRelease {
            def ks = System.getenv("VEIT_KEYSTORE")
            if (ks) {
                storeFile file(ks)
                storePassword System.getenv("VEIT_KEYSTORE_PASSWORD")
                keyAlias System.getenv("VEIT_KEY_ALIAS")
                keyPassword System.getenv("VEIT_KEY_PASSWORD")
            }
        }
    }
`;

function signReleases(gradle) {
  if (gradle.includes(MARK)) return gradle;
  const signed = gradle.replace(
    /(release\s*\{[^}]*?)signingConfig\s+signingConfigs\.debug/,
    '$1signingConfig System.getenv("VEIT_KEYSTORE") ? signingConfigs.veitRelease : null',
  );
  if (signed === gradle) throw new Error('build.gradle: signingConfig des Release-Builds nicht gefunden');
  return signed.replace(/^android\s*\{/m, (start) => `${start}\n${SIGNING}`);
}

function withReleaseSigning(config) {
  const { withAppBuildGradle } = require('expo/config-plugins');
  return withAppBuildGradle(config, (cfg) => {
    cfg.modResults.contents = signReleases(cfg.modResults.contents);
    return cfg;
  });
}

module.exports = { signReleases, withReleaseSigning };
