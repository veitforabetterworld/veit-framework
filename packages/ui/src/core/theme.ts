/** Farben und Maße. Eine App gibt nur ihre Marke an (`VeitBrand`), alles andere legt das Framework fest. */
export type VeitColors = {
  background: string;
  card: string;
  foreground: string;
  muted: string;
  mutedForeground: string;
  border: string;
  primary: string;
  primaryForeground: string;
  destructive: string;
  destructiveForeground: string;
  warning: string;
  info: string;
  success: string;
};
export type VeitScheme = 'light' | 'dark';
export type VeitSchemeChoice = 'system' | VeitScheme;
export type VeitBrand = { light: Partial<VeitColors>; dark: Partial<VeitColors>; radius?: number; fontFamily?: string };

export const veitBaseColors: Record<VeitScheme, VeitColors> = {
  light: {
    background: '#f4f7fb',
    card: '#ffffff',
    foreground: '#0f172a',
    muted: '#e8eef6',
    mutedForeground: '#556274',
    border: 'rgba(15, 23, 42, 0.12)',
    primary: '#0369a1',
    primaryForeground: '#ffffff',
    destructive: '#dc2626',
    destructiveForeground: '#ffffff',
    warning: '#b45309',
    info: '#0284c7',
    success: '#15803d',
  },
  dark: {
    background: '#0b1220',
    card: '#121a2b',
    foreground: '#e8eef7',
    muted: 'rgba(255, 255, 255, 0.08)',
    mutedForeground: '#93a0b5',
    border: 'rgba(255, 255, 255, 0.1)',
    primary: '#38bdf8',
    primaryForeground: '#0b1220',
    destructive: '#f87171',
    destructiveForeground: '#0b1220',
    warning: '#f59e0b',
    info: '#38bdf8',
    success: '#4ade80',
  },
};

/** Abstände in 4er-Schritten: `SPACE[4]` sind 16. */
export const SPACE = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32 } as const;
/** Kleinste Trefferfläche für den Finger. */
export const TARGET = 44;

/** Farbe mit Deckkraft, für getönte Flächen. Versteht `#rgb`, `#rrggbb` und `rgb(a)`. */
export function withAlpha(color: string, alpha: number): string {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color)?.[1];
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
    const [r, g, b] = [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16));
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  const parts = /^rgba?\(([^)]+)\)$/i.exec(color)?.[1]?.split(/[\s,/]+/).filter(Boolean);
  return parts && parts.length >= 3 ? `rgba(${parts[0]}, ${parts[1]}, ${parts[2]}, ${alpha})` : color;
}
