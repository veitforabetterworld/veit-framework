import { useCallback, useMemo, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { VeitMenuItem, VeitMenuNavigate } from '@veit/react-controls';

export type VeitMenuNavEntry = {
  /** Route in der App, z. B. `/konto`. */
  to: string;
  label: string;
  icon?: ReactNode;
  badge?: number;
  /** Nur bei genau dieser Route aktiv (Standard für `/`); sonst auch für Unterseiten. */
  exact?: boolean;
};

/** Ist `to` der aktuelle Bereich? `/` und `exact` nur bei Gleichheit, sonst auch für Unterseiten (`/admin/…`). */
export function isVeitMenuEntryActive(pathname: string, to: string, exact = to === '/'): boolean {
  if (exact) return pathname === to;
  return pathname === to || pathname.startsWith(to.endsWith('/') ? to : `${to}/`);
}

/**
 * Navigation ohne Seitenwechsel für Links der Framework-Bausteine (`onNavigate` an `VeitPage`/`VeitPageHeader` für
 * die Brotkrumen, an `VeitHeaderBar`/`VeitMenuBar`): `<VeitPage breadcrumbs={…} onNavigate={useVeitNavigate()} />`.
 */
export function useVeitNavigate(): VeitMenuNavigate {
  const navigate = useNavigate();
  return useCallback<VeitMenuNavigate>((href) => navigate(href), [navigate]);
}

/**
 * Menüeinträge für `VeitHeaderBar`/`VeitMenuBar` aus Routen: markiert den aktuellen Bereich und navigiert ohne
 * Seitenwechsel. `<VeitHeaderBar menu={nav.items} onNavigate={nav.onNavigate} … />`
 */
export function useVeitMenuNav(entries: readonly VeitMenuNavEntry[]): { items: VeitMenuItem[]; onNavigate: VeitMenuNavigate } {
  const { pathname } = useLocation();
  const onNavigate = useVeitNavigate();
  const items = useMemo(
    () =>
      entries.map((entry) => ({
        id: entry.to,
        label: entry.label,
        href: entry.to,
        icon: entry.icon,
        badge: entry.badge,
        active: isVeitMenuEntryActive(pathname, entry.to, entry.exact),
      })),
    [entries, pathname],
  );
  return { items, onNavigate };
}
