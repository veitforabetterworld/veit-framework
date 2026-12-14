/** Texte von `VeitSelectionBar`. `{count}` wird ersetzt. */
export type VeitSelectionTexts = {
  selectedCount: string;
  selectAll: string;
  clearSelection: string;
  actions: string;
};

export const veitSelectionTexts: Record<'de' | 'en', VeitSelectionTexts> = {
  de: {
    selectedCount: '{count} ausgewählt',
    selectAll: 'Alle',
    clearSelection: 'Auswahl beenden',
    actions: 'Aktionen für die Auswahl',
  },
  en: {
    selectedCount: '{count} selected',
    selectAll: 'All',
    clearSelection: 'End selection',
    actions: 'Actions for the selection',
  },
};

export function veitSelectionTextsFor(locale: string | undefined, overrides?: Partial<VeitSelectionTexts>): VeitSelectionTexts {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  const base = short === 'de' ? veitSelectionTexts.de : veitSelectionTexts.en;
  return overrides ? { ...base, ...overrides } : base;
}

/** „3 ausgewählt“ */
export function veitSelectionCountLabel(texts: VeitSelectionTexts, count: number): string {
  return texts.selectedCount.replace('{count}', String(count));
}
