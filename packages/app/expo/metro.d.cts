import type { getDefaultConfig } from 'expo/metro-config';

/** Inhalt von `metro.config.js`: `module.exports = veitMetroConfig(__dirname)`. */
export function veitMetroConfig(projectRoot: string): ReturnType<typeof getDefaultConfig>;
