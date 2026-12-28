import Constants from 'expo-constants';
import type { VeitEnv } from './env.types.js';

const env = Constants.expoConfig?.extra?.veit as VeitEnv | undefined;
if (!env) throw new Error('app.config.ts: veitExpoConfig fehlt'); // i18n-ignore: Entwicklerfehler

/** Steht beim Bauen fest, siehe `veitExpoConfig`. */
export const veitEnv: VeitEnv = env;
