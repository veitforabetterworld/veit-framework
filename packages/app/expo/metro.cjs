// Framework und geteilte Pakete sind TypeScript-Quellen außerhalb der App: ihre Importe `./x.js` meinen `x.ts(x)`, und
// Pakete, die es nur einmal geben darf, kommen immer aus der App.
const path = require('node:path');

const ONCE = ['react', 'react-native', 'react-native-safe-area-context', 'react-native-screens', 'react-native-svg', '@react-navigation/native'];

/** Inhalt von `metro.config.js`: `module.exports = veitMetroConfig(__dirname)`. */
exports.veitMetroConfig = function veitMetroConfig(projectRoot) {
  const { getDefaultConfig } = require(require.resolve('expo/metro-config', { paths: [projectRoot] }));
  const config = getDefaultConfig(projectRoot);
  const app = path.join(projectRoot, 'package.json');
  config.resolver.resolveRequest = (context, name, platform) => {
    const resolve = context.resolveRequest;
    if (ONCE.some((once) => name === once || name.startsWith(`${once}/`))) return resolve({ ...context, originModulePath: app }, name, platform);
    if (name.startsWith('.') && name.endsWith('.js')) {
      try {
        return resolve(context, name, platform);
      } catch {
        return resolve(context, name.slice(0, -3), platform);
      }
    }
    return resolve(context, name, platform);
  };
  return config;
};
