import type { VeitContainerStage } from './veitContainerStage.js';
import type { VeitMenuItem } from './VeitMenuBar.js';
import type { VeitHeaderTexts } from './veitHeaderTexts.js';

/** Abschnitt im Konto-Menü, optional mit Überschrift (z. B. „Meine Organisationen“, „Wallets“). */
export type VeitHeaderAccountGroup = {
  id: string;
  label?: string;
  items: readonly VeitMenuItem[];
};

/** Eintrag im Konto-Menü: ein einzelner Menüeintrag oder ein Abschnitt. */
export type VeitHeaderAccountEntry = VeitMenuItem | VeitHeaderAccountGroup;

/** Ein Abschnitt, wie das Menü ihn zeigt (zwischen zwei Abschnitten steht eine Linie). */
export type VeitHeaderAccountSection = {
  id: string;
  label?: string;
  /** Auswahl (ein Eintrag setzt `selected`): Haken am gewählten Eintrag, `aria-current`. */
  choice: boolean;
  items: readonly VeitMenuItem[];
};

export function isVeitHeaderAccountGroup(entry: VeitHeaderAccountEntry): entry is VeitHeaderAccountGroup {
  return Array.isArray((entry as VeitHeaderAccountGroup).items);
}

/**
 * Einträge zu Abschnitten: aufeinanderfolgende einzelne Einträge bilden einen Abschnitt ohne Überschrift, jede Gruppe
 * einen eigenen. Leere Gruppen fallen weg.
 */
export function veitHeaderAccountSections(entries: readonly VeitHeaderAccountEntry[] | undefined): VeitHeaderAccountSection[] {
  const sections: VeitHeaderAccountSection[] = [];
  let loose: VeitMenuItem[] = [];
  const flush = () => {
    if (loose.length === 0) return;
    sections.push(section(`items-${loose[0]!.id}`, undefined, loose));
    loose = [];
  };
  for (const entry of entries ?? []) {
    if (isVeitHeaderAccountGroup(entry)) {
      flush();
      if (entry.items.length > 0) sections.push(section(entry.id, entry.label, entry.items));
    } else {
      loose.push(entry);
    }
  }
  flush();
  return sections;
}

function section(id: string, label: string | undefined, items: readonly VeitMenuItem[]): VeitHeaderAccountSection {
  return { id, label, choice: items.some((item) => item.selected !== undefined), items };
}

/**
 * aria-label und Tooltip der Glocke, z. B. „Benachrichtigungen (3 ungelesen)“; ohne Ungelesene nur der Name. Ab 100
 * „99+“ wie `VeitCountBadge`.
 */
export function veitHeaderNotificationsLabel(texts: Pick<VeitHeaderTexts, 'notifications' | 'notificationsUnread'>, count: number): string {
  if (!(count > 0)) return texts.notifications;
  return `${texts.notifications} (${texts.notificationsUnread.replace('{count}', count > 99 ? '99+' : String(count))})`;
}

/** aria-label des Konto-Knopfs, z. B. „Konto-Menü (Veit Götz)“. */
export function veitHeaderAccountButtonLabel(texts: Pick<VeitHeaderTexts, 'accountMenu'>, label: string): string {
  const name = label.trim();
  return name ? `${texts.accountMenu} (${name})` : texts.accountMenu;
}

/** Wie das Konto-Menü aufgeht: auf kompaktem Container als Sheet von unten, sonst als Popover am Knopf. */
export type VeitHeaderAccountPresentation = 'popover' | 'sheet';

export function veitHeaderAccountPresentation(stage: VeitContainerStage): VeitHeaderAccountPresentation {
  return stage === 'compact' ? 'sheet' : 'popover';
}
