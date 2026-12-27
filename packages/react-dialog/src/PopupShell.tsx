import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';
import { useVeitOverlayLayer } from './overlayLayerStack.js';
import { PopupContext, type PopupContextValue, type PopupSaveHandler } from './popupContext.js';
import { useVeitPopupTexts } from './popupTexts.js';
import { usePopupAnchor, type VeitPopupAnchor } from './usePopupAnchor.js';
import { usePopupBodyScroll } from './usePopupBodyScroll.js';
import { useVeitPopupHistory } from './usePopupHistory.js';
import { usePopupSwipe } from './usePopupSwipe.js';
import { useVeitPopupAsSheet } from './useVeitPopupAsSheet.js';

/** Zwei feste Breiten: schmal (rund 576 px) und breit (rund 1280 px). */
const sizeMax: Record<'sm' | 'lg', string> = {
  sm: 'max-w-xl',
  lg: 'max-w-7xl',
};

/**
 * Die gemeinsame Hülle aller Popups (nicht exportiert; Apps nehmen `VeitPopup`, `VeitConfirm`, `VeitPicker`): Kopf,
 * scrollender Inhalt und Fußzeile, dazu Browser-Zurück, Escape, Herunterwischen und die Nachfrage bei ungespeicherten
 * Änderungen.
 */
export type PopupShellProps = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  subheader?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  busy?: boolean;
  size?: 'sm' | 'lg';
  /** Rückfrage: immer mittig, ohne X. */
  question?: boolean;
  /** Nicht modal: die Fläche dahinter bleibt bedienbar. */
  panel?: boolean;
  /** Nur mit `panel`: Rahmen (`position: relative`), in dem das Panel liegt; sonst das Fenster. */
  panelRoot?: HTMLElement | null;
  anchor?: VeitPopupAnchor | null;
  deepLink?: boolean;
  dismissRef?: { current: (() => void) | null };
  /** Zurück im Browser geht hier hin statt zu schließen (Schritt zurück). */
  onBack?: () => void;
};

export function PopupShell({
  open,
  onClose,
  title,
  description,
  subheader,
  children,
  footer,
  busy = false,
  size = 'sm',
  question = false,
  panel = false,
  panelRoot = null,
  anchor: anchorProp = null,
  deepLink = false,
  dismissRef,
  onBack,
}: PopupShellProps) {
  const texts = useVeitPopupTexts();
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const zIndex = useVeitOverlayLayer(open);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const visible = open && mounted;

  const dirtyRef = useRef(false);
  const saveRef = useRef<PopupSaveHandler | null>(null);
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!open) setAsking(false);
  }, [open]);

  const { dismiss: closeNow, finish, isTop } = useVeitPopupHistory(open, onClose, {
    deepLink,
    guard: () => {
      if (busy) return true;
      if (onBack) onBack();
      else if (dirtyRef.current) setAsking(true);
      else return false;
      return true;
    },
  });
  const dismiss = useCallback(() => {
    if (busy) return;
    if (dirtyRef.current) setAsking(true);
    else closeNow();
  }, [busy, closeNow]);

  const context = useMemo<PopupContextValue>(
    () => ({
      dismiss,
      finish: () => {
        dirtyRef.current = false;
        setAsking(false);
        finish();
      },
      setDirty: (dirty) => {
        dirtyRef.current = dirty;
      },
      setSave: (save) => {
        saveRef.current = save;
      },
    }),
    [dismiss, finish],
  );

  useLayoutEffect(() => {
    if (!visible || dismissRef == null) return;
    dismissRef.current = closeNow;
    return () => {
      dismissRef.current = null;
    };
  }, [visible, dismissRef, closeNow]);

  const anchor = panel ? null : anchorProp;
  const mayBeSheet = anchor == null && !question;
  const narrow = useVeitPopupAsSheet(open && mayBeSheet) && mayBeSheet;
  const swipeable = narrow && !busy;
  usePopupSwipe({ enabled: visible && swipeable, onDismiss: dismiss, panelRef, headerRef, bodyRef });
  usePopupBodyScroll(visible, bodyRef);
  const anchorPosition = usePopupAnchor(visible ? anchor : null, panelRef);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || !isTop()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      dismiss();
    };
    // Capture: vor den Listenern der Seite, damit Escape nicht zusätzlich dort wirkt (z. B. Karte).
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, dismiss, isTop]);

  if (!visible) return null;

  const shape = panel
    ? narrow
      ? `${panelRoot ? 'absolute' : 'fixed pb-safe-bottom'} inset-x-0 bottom-0 max-h-3/5 rounded-t-sheet border-t`
      : `${panelRoot ? 'absolute' : 'fixed'} bottom-3 left-3 max-h-4/5 w-dock-wide rounded-2xl border`
    : anchor != null
      ? 'pointer-events-auto absolute max-h-dialog w-80 max-w-full rounded-2xl border'
      : `pointer-events-auto max-h-dialog w-full ${sizeMax[size]} border ${narrow ? 'rounded-t-sheet pb-safe-bottom' : 'rounded-2xl'}`;
  const panelClass = `flex flex-col overflow-hidden border-border/80 bg-surface text-foreground shadow-2xl ${shape}`;

  const titleNode = (
    <div id={titleId} className="text-lg font-semibold tracking-tight text-foreground">
      {title}
    </div>
  );
  const frame = (
    <>
      <div
        ref={headerRef}
        className="relative flex shrink-0 items-center justify-between gap-3 border-b border-border/60 px-4 py-3 sm:px-6"
      >
        {swipeable ? <span aria-hidden className="absolute inset-x-0 top-1.5 mx-auto h-1 w-9 rounded-full bg-border" /> : null}
        <div className="min-w-0 flex-1">
          {panel ? titleNode : <Dialog.Title asChild>{titleNode}</Dialog.Title>}
          {description != null ? (
            <div id={descriptionId} className="mt-0.5 text-sm text-muted-foreground">
              {description}
            </div>
          ) : null}
        </div>
        {question ? null : (
          <button
            type="button"
            onClick={dismiss}
            disabled={busy}
            aria-label={texts.close}
            title={texts.close}
            className="-mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40"
          >
            <X className="size-5" aria-hidden />
          </button>
        )}
      </div>
      {subheader != null ? <div className="shrink-0 border-b border-border/60 px-4 py-2 sm:px-6">{subheader}</div> : null}
      <div
        ref={bodyRef}
        className="min-h-0 shrink grow-0 overflow-hidden overscroll-contain px-4 py-4 sm:px-6"
      >
        {children}
      </div>
      {footer != null ? <div className="shrink-0 border-t border-border/50 px-4 py-3 sm:px-6">{footer}</div> : null}
    </>
  );
  const unsaved = (
    <UnsavedPrompt open={asking} onKeep={() => setAsking(false)} onDiscard={closeNow} saveRef={saveRef} />
  );
  const aria = {
    role: question ? 'alertdialog' : 'dialog',
    'aria-labelledby': titleId,
    'aria-describedby': description != null ? descriptionId : undefined,
  };

  if (panel) {
    return createPortal(
      <PopupContext.Provider value={context}>
        <div ref={panelRef} {...aria} aria-modal={false} className={panelClass} style={{ zIndex: zIndex + 5 }}>
          {frame}
        </div>
        {unsaved}
      </PopupContext.Provider>,
      panelRoot ?? document.body,
    );
  }

  const keepOpen = (event: Event) => {
    if (busy) event.preventDefault();
  };
  const align = anchor != null ? '' : narrow ? 'items-end justify-center' : 'items-center justify-center p-4';
  return (
    <Dialog.Root open onOpenChange={(next) => (next ? undefined : dismiss())}>
      <Dialog.Portal container={document.body}>
        <PopupContext.Provider value={context}>
          <Dialog.Overlay
            className={`fixed inset-0 ${anchor != null ? '' : 'bg-black/50 backdrop-blur-dialog'}`.trim()}
            style={{ zIndex }}
          />
          <div className={`pointer-events-none fixed inset-0 flex ${align}`.trim()} style={{ zIndex: zIndex + 5 }}>
            <Dialog.Content
              ref={panelRef}
              {...aria}
              aria-modal
              onEscapeKeyDown={(event) => event.preventDefault()}
              onPointerDownOutside={keepOpen}
              onInteractOutside={keepOpen}
              onClick={(event) => event.stopPropagation()}
              className={panelClass}
              style={anchor != null ? (anchorPosition ?? { left: 0, top: 0, visibility: 'hidden' }) : undefined}
            >
              {frame}
            </Dialog.Content>
          </div>
          {unsaved}
        </PopupContext.Provider>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function UnsavedPrompt({
  open,
  onKeep,
  onDiscard,
  saveRef,
}: {
  open: boolean;
  onKeep: () => void;
  onDiscard: () => void;
  saveRef: { current: PopupSaveHandler | null };
}) {
  const texts = useVeitPopupTexts();
  const save = saveRef.current;
  return (
    <PopupShell
      open={open}
      onClose={onKeep}
      title={texts.unsavedTitle}
      question
      footer={
        <VeitPopupFooter>
          <button type="button" className="btn btn-secondary" onClick={onKeep}>
            {texts.unsavedKeep}
          </button>
          <button type="button" className="btn btn-destructive" onClick={onDiscard}>
            {texts.unsavedDiscard}
          </button>
          {save ? (
            <button
              type="button"
              className="btn btn-primary"
              autoFocus
              onClick={() => {
                onKeep();
                // Nach Erfolg schließt das Speichern selbst; bei einem Fehler bleibt das Popup offen.
                void save();
              }}
            >
              {texts.save}
            </button>
          ) : null}
        </VeitPopupFooter>
      }
    >
      <div className="text-sm text-muted-foreground">{texts.unsavedMessage}</div>
    </PopupShell>
  );
}

/** Knöpfe einer eigenen Fußzeile: schmal teilen sie sich die Breite, sonst stehen sie rechts. */
export function VeitPopupFooter({ children }: { children: ReactNode }) {
  return <div className="flex min-w-0 flex-1 flex-wrap justify-end gap-2 max-sm:*:flex-auto">{children}</div>;
}
