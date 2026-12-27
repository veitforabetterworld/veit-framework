import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useVeitPopupHistory } from '@veit/react-dialog';

import { VeitIconButton } from './VeitIconButton.js';
import { useVeitWakeLock } from './useVeitWakeLock.js';
import { veitFullscreenTextsFor, type VeitFullscreenTexts } from './veitWakeLock.js';

export type VeitFullscreenViewProps = {
  open: boolean;
  /** Schließen-Knopf und Escape. */
  onClose: () => void;
  /** Überschrift der Ansicht (auch ihr zugänglicher Name). */
  title: ReactNode;
  /** Knöpfe rechts im Kopf, vor „Schließen“. */
  actions?: ReactNode;
  children?: ReactNode;
  locale?: string;
  texts?: Partial<VeitFullscreenTexts>;
};

/** Browser-Vollbild für die ganze Seite (nicht nur die Ansicht, damit Auswahllisten und Dialoge darüber sichtbar bleiben). */
function enterBrowserFullscreen(): boolean {
  const root = document.documentElement;
  if (document.fullscreenElement != null || typeof root.requestFullscreen !== 'function') return false;
  root.requestFullscreen().catch(() => undefined);
  return true;
}

function exitBrowserFullscreen() {
  if (document.fullscreenElement != null && typeof document.exitFullscreen === 'function') {
    document.exitFullscreen().catch(() => undefined);
  }
}

/**
 * Vollbild-Ansicht für Arbeitsplätze, an denen das Gerät lange offen bleibt (Kasse, Scanner, Anzeige): deckt die
 * ganze Fläche ab (Kopf mit Titel, Aktionen und „Vollbild schließen“, darunter der Inhalt), schaltet das
 * Browser-Vollbild ein, wenn möglich, und hält den Bildschirm wach (`useVeitWakeLock`). Escape und Browser-Zurück schließen (verlässt der
 * Nutzer nur das Browser-Vollbild, bleibt die Ansicht offen). Beim Schließen geht der Fokus zurück.
 */
export function VeitFullscreenView({ open, onClose, title, actions, children, locale, texts }: VeitFullscreenViewProps) {
  const t = { ...veitFullscreenTextsFor(locale), ...texts };
  const rootRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useVeitWakeLock(open);
  useVeitPopupHistory(open, onClose);

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = rootRef.current;
    root?.focus({ preventScroll: true });
    const ownFullscreen = enterBrowserFullscreen();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // Nativ am eigenen Element: Escape aus Dialogen, die in `body` hängen, schließt nicht die ganze Ansicht.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      onCloseRef.current();
    };
    root?.addEventListener('keydown', onKey);
    return () => {
      root?.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      if (ownFullscreen) exitBrowserFullscreen();
      previous?.focus({ preventScroll: true });
    };
  }, [open]);

  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex flex-col bg-background text-foreground outline-none"
    >
      <header className="flex shrink-0 items-center gap-2 border-b border-border pt-overlay-safe-top pr-overlay-safe-end pb-2 pl-overlay-safe-start">
        <h2 id={titleId} className="m-0 min-w-0 flex-1 truncate pl-1 text-base font-semibold">
          {title}
        </h2>
        {actions != null ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
        <VeitIconButton label={t.close} icon={<X className="size-5" aria-hidden />} onClick={onClose} />
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-auto pb-safe-bottom">{children}</div>
    </div>,
    document.body,
  );
}
