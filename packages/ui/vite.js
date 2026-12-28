import { readFileSync } from 'node:fs';
import { URL } from 'node:url';

const BOOT_FILE = 'veit-theme-boot.js';
const bootSource = () => readFileSync(new URL(`./boot/${BOOT_FILE}`, import.meta.url), 'utf8');

/**
 * Vite-Plugin für Webseiten auf `@veit/ui`:
 * - `react-native` ist im Browser `react-native-web`, Dateien `*.web.ts(x)` gehen vor (wie `*.native.ts(x)` in Metro).
 * - `index.html` bekommt die Farbe der Browserleiste und das Boot-Skript für hell/dunkel.
 *
 * @param {import('./vite.d.ts').VeitUiPluginOptions} options
 */
export function veitUi({ themeColors }) {
  // Pakete für React Native holen auch Namen, die es nur auf Android gibt; fehlende Exporte eigener Dateien meldet tsc.
  const rolldownOptions = { shimMissingExports: true };
  let base = '/';
  return {
    name: 'veit-ui',
    config: (_config, { mode }) => ({
      // Beides setzt Metro in der App selbst; `global` brauchen die Animationen von react-native-web.
      define: { __DEV__: JSON.stringify(mode !== 'production'), global: 'globalThis' },
      build: { rolldownOptions },
      optimizeDeps: { rolldownOptions },
      resolve: {
        alias: [
          { find: /^react-native$/, replacement: 'react-native-web' },
          // react-native-svg nennt das Paket nicht als Abhängigkeit, pnpm findet es deshalb nicht.
          { find: '@react-native/assets-registry/registry', replacement: 'react-native-web/dist/modules/AssetRegistry' },
        ],
        extensions: ['.web.tsx', '.web.ts', '.web.js', '.mjs', '.js', '.mts', '.ts', '.jsx', '.tsx', '.json'],
        dedupe: ['react', 'react-dom', 'react-native-web', 'react-native-svg', 'lucide-react-native', 'react-native-safe-area-context', 'react-native-screens', '@react-navigation/native'],
      },
    }),
    configResolved(config) {
      base = config.base.endsWith('/') ? config.base : `${config.base}/`;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if ((req.url ?? '').split('?')[0] !== `${base}${BOOT_FILE}`) return next();
        res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
        res.end(bootSource());
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: BOOT_FILE, source: bootSource() });
    },
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { name: 'theme-color', content: themeColors.dark, 'data-light': themeColors.light, 'data-dark': themeColors.dark }, injectTo: 'head-prepend' },
      { tag: 'script', attrs: { src: `${base}${BOOT_FILE}` }, injectTo: 'head-prepend' },
    ],
  };
}
