import { createContext, createElement, useContext, useMemo, type ReactNode } from 'react';

/** Texte, die jedes Popup braucht; Apps übergeben nur noch Titel, Inhalt und eigene Aktionen. */
export type VeitPopupTexts = {
  close: string;
  cancel: string;
  back: string;
  save: string;
  delete: string;
  unsavedTitle: string;
  unsavedMessage: string;
  unsavedKeep: string;
  unsavedDiscard: string;
  search: string;
  loading: string;
  noResults: string;
};

export const veitPopupTexts: Record<'de' | 'en', VeitPopupTexts> = {
  de: {
    close: 'Schließen',
    cancel: 'Abbrechen',
    back: 'Zurück',
    save: 'Speichern',
    delete: 'Löschen',
    unsavedTitle: 'Änderungen verwerfen?',
    unsavedMessage: 'Du hast ungespeicherte Änderungen.',
    unsavedKeep: 'Weiter bearbeiten',
    unsavedDiscard: 'Verwerfen',
    search: 'Suchen',
    loading: 'Wird geladen …',
    noResults: 'Nichts gefunden',
  },
  en: {
    close: 'Close',
    cancel: 'Cancel',
    back: 'Back',
    save: 'Save',
    delete: 'Delete',
    unsavedTitle: 'Discard changes?',
    unsavedMessage: 'You have unsaved changes.',
    unsavedKeep: 'Keep editing',
    unsavedDiscard: 'Discard',
    search: 'Search',
    loading: 'Loading …',
    noResults: 'Nothing found',
  },
};

const TextsContext = createContext<Partial<VeitPopupTexts> | undefined>(undefined);

/** Nur für Apps mit weiteren Sprachen: eigene Texte für alle Popups. */
export function VeitPopupTextsProvider({ value, children }: { value: Partial<VeitPopupTexts>; children: ReactNode }) {
  return createElement(TextsContext.Provider, { value }, children);
}

/** Texte der App, sonst die des Frameworks in der Sprache der Seite (`<html lang>`). */
export function useVeitPopupTexts(): VeitPopupTexts {
  const own = useContext(TextsContext);
  const lang = (typeof document !== 'undefined' ? document.documentElement.lang : '') || 'de';
  const base = lang.toLowerCase().split('-')[0] === 'de' ? veitPopupTexts.de : veitPopupTexts.en;
  return useMemo(() => ({ ...base, ...own }), [base, own]);
}
