import { createContext, useContext, useLayoutEffect } from 'react';

export type PopupSaveHandler = () => void | Promise<void>;

/** Was der Inhalt eines Popups von seiner Hülle braucht. */
export type PopupContextValue = {
  /** Schließen wie X, Hintergrund und Zurück: fragt bei ungespeicherten Änderungen nach. */
  dismiss: () => void;
  /** Nach dem Speichern, ohne Nachfrage; was dabei neu aufging, bleibt offen. */
  finish: () => void;
  setDirty: (dirty: boolean) => void;
  setSave: (save: PopupSaveHandler | null) => void;
};

export const PopupContext = createContext<PopupContextValue | null>(null);

export function usePopupContext(): PopupContextValue {
  const context = useContext(PopupContext);
  if (!context) throw new Error('Nur innerhalb eines Popups (VeitPopup) benutzbar');
  return context;
}

/**
 * Schließen aus dem Inhalt oder einer eigenen Fußzeile, mit demselben Verhalten wie X und Hintergrund (Nachfrage bei
 * ungespeicherten Änderungen, Browser-Verlauf).
 */
export function useVeitPopupDismiss(): () => void {
  return usePopupContext().dismiss;
}

/** Meldet der Hülle, ob es ungespeicherte Änderungen gibt und wie sie gespeichert werden (für die Nachfrage). */
export function usePopupUnsaved(dirty: boolean, save: PopupSaveHandler | null): void {
  const { setDirty, setSave } = usePopupContext();
  useLayoutEffect(() => {
    setDirty(dirty);
    return () => setDirty(false);
  }, [dirty, setDirty]);
  useLayoutEffect(() => {
    setSave(save);
    return () => setSave(null);
  }, [save, setSave]);
}
