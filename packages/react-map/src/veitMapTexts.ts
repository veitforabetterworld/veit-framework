/** Texte der eingebauten Kartenknöpfe von `VeitMap` (Screenreader und Tooltips). */
export type VeitMapTexts = {
  zoomIn: string;
  zoomOut: string;
  /** Nach Norden ausrichten (Kompass). */
  north: string;
  locate: string;
  /** Knopf und Gruppe des Kartenhintergrunds. */
  basemap: string;
  /** Gruppe der Kartenknöpfe. */
  controls: string;
};

export type VeitMapLocale = 'de' | 'en';

export const veitMapTexts: Record<VeitMapLocale, VeitMapTexts> = {
  de: {
    zoomIn: 'Vergrößern',
    zoomOut: 'Verkleinern',
    north: 'Nach Norden ausrichten',
    locate: 'Mein Standort',
    basemap: 'Kartenhintergrund',
    controls: 'Kartensteuerung',
  },
  en: {
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    north: 'Reset to north',
    locate: 'My location',
    basemap: 'Basemap',
    controls: 'Map controls',
  },
};

export function veitMapTextsFor(locale: string | undefined): VeitMapTexts {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  return short === 'de' ? veitMapTexts.de : veitMapTexts.en;
}

/** Kamera-`padding` aus dem verdeckten Rand: ganze Pixel, nie negativ. */
export function veitMapPadding(inset: { top: number; right: number; bottom: number; left: number }): {
  top: number;
  right: number;
  bottom: number;
  left: number;
} {
  const px = (v: number) => (Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0);
  return { top: px(inset.top), right: px(inset.right), bottom: px(inset.bottom), left: px(inset.left) };
}
