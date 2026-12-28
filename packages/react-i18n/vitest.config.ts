import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { __DEV__: 'true' },
  resolve: { alias: [{ find: /^react-native$/, replacement: 'react-native-web' }] },
  test: { environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'], server: { deps: { inline: [/react-native-web/] } } },
});
