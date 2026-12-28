// Expo-Plugins der Karte: MapLibre und die Schriften und Symbole der Standardkarte (`asset://map-assets/…`), damit sie
// ohne Internet erscheint.
const path = require('node:path');

function withMapAssets(config) {
  const { withDangerousMod } = require('expo/config-plugins');
  return withDangerousMod(config, [
    'android',
    async (cfg) => {
      const { copyMapAssets } = await import('@veit/map/assets');
      copyMapAssets(path.join(cfg.modRequest.platformProjectRoot, 'app/src/main/assets/map-assets'));
      return cfg;
    },
  ]);
}

exports.veitMapPlugins = ['@maplibre/maplibre-react-native', withMapAssets];
