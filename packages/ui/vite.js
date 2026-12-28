/**
 * Vite-Plugin für Webseiten auf `@veit/ui`: `react-native` ist im Browser `react-native-web`, und Dateien `*.web.ts(x)`
 * gehen vor. Dieselbe Regel gilt in Metro für `*.native.ts(x)`.
 */
export function veitUi() {
  return {
    name: 'veit-ui',
    config: (_config, { mode }) => ({
      define: { __DEV__: JSON.stringify(mode !== 'production') },
      resolve: {
        alias: [{ find: /^react-native$/, replacement: 'react-native-web' }],
        extensions: ['.web.tsx', '.web.ts', '.web.js', '.mjs', '.js', '.mts', '.ts', '.jsx', '.tsx', '.json'],
        dedupe: ['react', 'react-dom', 'react-native-web', 'react-native-svg', 'lucide-react-native', 'react-native-safe-area-context'],
      },
    }),
  };
}
