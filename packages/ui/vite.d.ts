import type { Plugin } from 'vite';

export type VeitUiPluginOptions = {
  /** Hintergrund je Darstellung (`brand.light.background`, `brand.dark.background`) für die Browserleiste. */
  themeColors: { light: string; dark: string };
};
export declare function veitUi(options: VeitUiPluginOptions): Plugin;
