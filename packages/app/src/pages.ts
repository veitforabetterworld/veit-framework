import type { ComponentType } from 'react';

export type VeitPageEntry = {
  page: ComponentType;
  /** Nur für Angemeldete. */
  signedIn?: boolean;
};

/**
 * Seiten einer App je Adresse, dieselben in Browser und App: `'/maps/:id': MapPage`. Eine Adresse als Wert leitet weiter
 * (`'/privacy': '/datenschutz'`), Unbekanntes führt zu `/`.
 */
export type VeitPages = Readonly<Record<string, ComponentType | VeitPageEntry | string>>;

export type PageParams = Readonly<Record<string, string | undefined>>;
type Target = { name: string; params?: PageParams };

/** `lazy()` und `memo()` sind auch Objekte, haben aber kein `page`. */
export const pageEntry = (entry: ComponentType | VeitPageEntry): VeitPageEntry => ('page' in entry ? entry : { page: entry });

const segments = (path: string) => path.split('/').filter(Boolean);

/** Seite, zu der Zurück führt, wenn nichts darunter liegt (Link von außen): `/maps/3` → `/maps`, sonst `/`. */
export function parentPath(pages: VeitPages, path: string): string {
  const parts = segments(path.split(/[?#]/)[0]!);
  while (parts.pop() !== undefined) {
    const known = Object.keys(pages).some((pattern) => {
      const wanted = segments(pattern);
      return wanted.length === parts.length && wanted.every((part, i) => part.startsWith(':') || part === parts[i]);
    });
    if (known) return `/${parts.join('/')}`;
  }
  return '/';
}

/** Dieselbe Seite: gleiche Adresse, der Teil hinter `?` zählt nicht. */
export function samePage(a: Target, b: Target): boolean {
  return a.name === b.name && segments(a.name).every((part) => !part.startsWith(':') || String(a.params?.[part.slice(1)]) === String(b.params?.[part.slice(1)]));
}

/** Parameter für eine offene Seite: was hinter `?` nicht mehr steht, fällt weg. */
export function mergedParams(now: PageParams | undefined, next: PageParams | undefined): PageParams {
  const gone = Object.keys(now ?? {}).map((key) => [key, undefined] as const);
  return { ...Object.fromEntries(gone), ...next };
}
