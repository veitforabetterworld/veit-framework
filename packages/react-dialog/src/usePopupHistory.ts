import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  dismissPopupEntry,
  isOpenPopupEntry,
  isTopPopupEntry,
  openPopupEntry,
  popupHistoryKey,
  removePopupEntry,
  type PopupHistoryEntry,
} from './popupHistory.js';

export type VeitPopupHistoryOptions = {
  /** Gehört zu einem Verlaufseintrag der App (`?id=…`), statt einen eigenen anzulegen. */
  deepLink?: boolean;
  /** `true` hält trotz Zurück offen, z. B. um erst nachzufragen. */
  guard?: () => boolean;
};

/**
 * Hängt eine eigene Überlagerung (Menü, Vollbild, Bildansicht) an den Browser-Verlauf: Zurück ruft `onClose`. Die App
 * darf jederzeit auch selbst schließen, der Eintrag wird dann still mit abgebaut. `VeitPopup` bringt das schon mit.
 *
 * `dismiss` schließt samt allem darüber, `isTop` sagt, ob nichts darüber offen ist (für Escape).
 */
export function useVeitPopupHistory(open: boolean, onClose: () => void, { deepLink = false, guard }: VeitPopupHistoryOptions = {}) {
  const key = popupHistoryKey(useId());
  const latest = useRef({ onClose, guard });
  latest.current = { onClose, guard };
  const entryRef = useRef<PopupHistoryEntry | null>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const entry: PopupHistoryEntry = {
      key,
      url: deepLink,
      close: () => latest.current.onClose(),
      guard: () => latest.current.guard?.() ?? false,
    };
    entryRef.current = entry;
    openPopupEntry(entry);
    return () => removePopupEntry(entry);
  }, [open, key, deepLink]);

  const dismiss = useCallback(() => {
    if (entryRef.current) dismissPopupEntry(entryRef.current);
    else latest.current.onClose();
  }, []);
  /** Nur dieses schließen (nach Speichern, Auswahl, Bestätigen); was dabei neu aufging, bleibt offen. */
  const finish = useCallback(() => {
    const entry = entryRef.current;
    if (!entry || !isOpenPopupEntry(entry)) return;
    if (entry.url) dismissPopupEntry(entry);
    else latest.current.onClose();
  }, []);
  const isTop = useCallback(() => entryRef.current != null && isTopPopupEntry(entryRef.current), []);
  return { dismiss, finish, isTop };
}

export type VeitPopupBinding = { open: boolean; onClose: () => void };

/** Offen oder zu, für ein Popup mit eigenem Knopf: `<VeitPopup {...edit.popup} …/>`, `edit.show()`. */
export function useVeitPopupState(initialOpen = false) {
  const [open, setOpen] = useState(initialOpen);
  return useMemo(() => {
    const hide = () => setOpen(false);
    const popup: VeitPopupBinding = { open, onClose: hide };
    return { popup, show: () => setOpen(true), hide, setOpen };
  }, [open]);
}

export type VeitPopupState = ReturnType<typeof useVeitPopupState>;
