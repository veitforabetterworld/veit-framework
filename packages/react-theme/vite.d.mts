import type { Plugin } from 'vite';

export type VeitThemeBootOptions = {
  /** Farben für `<meta name="theme-color">` je Darstellung. */
  themeColors: { light: string; dark: string };
  /** Alte localStorage-Keys; das Boot-Skript übernimmt ihren Wert einmal nach `veit-theme` und löscht sie. */
  legacyStorageKeys?: readonly string[];
};

export declare const VEIT_THEME_BOOT_FILE: 'veit-theme-boot.js';
export declare function veitThemeBootSource(): string;
export declare function veitThemeBoot(options: VeitThemeBootOptions): Plugin;
