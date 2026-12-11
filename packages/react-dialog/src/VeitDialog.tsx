import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
  type ReactNode,
} from 'react';
import { useVeitOverlayLayer } from './overlayLayerStack.js';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  VEIT_DIALOG_DEFAULT_HISTORY_KEY,
  dialogHistoryDismissCoalescedOverlay,
  dialogHistoryIndexOf,
  dialogHistoryPush,
  dialogHistoryRemove,
  historyStateHasDialogMarker,
  isDialogHistoryPopInProgress,
  dialogHistoryStackLength,
  dialogHistoryStripMarker,
  dialogHistorySuppressNextPopstate,
  dialogHistorySyncBack,
  isTopDialogHistoryEntry,
  navigateHistoryToClose,
  veitDialogHistoryStateKey,
  type HistoryCloseFn,
} from './dialogHistory.js';
import { resolveVeitDialogHistoryMode, veitDialogHistoryFlags, type VeitDialogHistoryMode } from './dialogHistoryMode.js';
import { resolveVeitAnchoredPosition, type VeitAnchorRect } from './anchoredPosition.js';
import { useVeitDialogAsSheet } from './useVeitAnchoredAsSheet.js';

/** Klickstelle (Fensterkoordinaten) oder Element, an dem ein Dialog als Popover erscheint. */
export type VeitDialogAnchor = { x: number; y: number } | HTMLElement;

function anchorRect(anchor: VeitDialogAnchor): VeitAnchorRect {
  if ('getBoundingClientRect' in anchor) {
    const r = anchor.getBoundingClientRect();
    return { x: r.left, y: r.top, width: r.width, height: r.height };
  }
  return { x: anchor.x, y: anchor.y, width: 0, height: 0 };
}

function isVeitDialogDevMode(): boolean {
  const env = (globalThis as { process?: { env?: { NODE_ENV?: string } } }).process?.env?.NODE_ENV;
  return env !== 'production';
}

export { VEIT_DIALOG_DEFAULT_HISTORY_KEY } from './dialogHistory.js';
/** Zwei feste Dialogbreiten: schmal (~576px) und breit (~1280px). Kein `md`, keine `className`-Overrides für `max-w`. */
const sizeMax: Record<'sm' | 'lg', string> = {
  sm: 'max-w-xl',
  lg: 'max-w-7xl',
};

/** Kein festes px-Deckel: wächst mit dem Inhalt bis knapp unter die sichtbare Viewport-Höhe, dann erst Scroll. */
const DIALOG_PANEL_MAX_H =
  'max-h-dialog';

const DIALOG_BOTTOM_DOCK_MAX_H = 'max-h-dvh';

/** Loslassen: diese Verschiebung (px) oder Anteil Panelhöhe reicht zum Schließen ohne Fling. */
const VEIT_DIALOG_SWIPE_CLOSE_MIN_PX = 88;
const VEIT_DIALOG_SWIPE_CLOSE_RATIO_OF_PANEL = 0.26;
/** Loslassen: Finger-Geschwindigkeit nach unten (px/ms); darüber immer schließen. */
const VEIT_DIALOG_SWIPE_FLING_CLOSE_PX_PER_MS = 0.52;
/** Starker Wischer nach oben beim Loslassen: immer wieder öffnen (abbricht Schließen). */
const VEIT_DIALOG_SWIPE_FLING_CANCEL_PX_PER_MS = -0.42;
/** Maximale Finger-Versetzung, die wir spiegeln (kein Kunst-Clamp bei 300px mehr). */
const translateFromFingerDy = (dy: number): number =>
  typeof window === 'undefined' ? Math.max(0, dy) : Math.max(0, Math.min(dy, window.innerHeight * 1.25));

/**
 * Touch: Panel 1:1 mit vertikalem Fingerweg; Loslassen per Position oder Abwärts-Fling schließt.
 * Header immer; Body-Schließen nur bei scrollTop <= 0 und Wisch nach unten.
 * Native Listener mit `passive: false` auf `touchmove` (iOS).
 */
function useVeitDialogSwipeDismissEffect(opts: {
  open: boolean;
  swipeDisabled: boolean;
  attemptDismiss: () => void;
  panelRef: RefObject<HTMLDivElement | null>;
  headerRef: RefObject<HTMLDivElement | null>;
  bodyScrollRef: RefObject<HTMLDivElement | null>;
}) {
  const { open, swipeDisabled, attemptDismiss, panelRef, headerRef, bodyScrollRef } = opts;
  const attemptDismissRef = useRef(attemptDismiss);
  attemptDismissRef.current = attemptDismiss;
  const swipeDisabledRef = useRef(swipeDisabled);
  swipeDisabledRef.current = swipeDisabled;

  const clearTransform = useCallback(() => {
    const panel = panelRef.current;
    if (!panel) return;
    panel.style.transform = '';
    panel.style.transition = '';
  }, [panelRef]);

  useEffect(() => {
    if (!open) clearTransform();
  }, [open, clearTransform]);

  useEffect(() => {
    if (!open || swipeDisabled) return;
    const panel = panelRef.current;
    const header = headerRef.current;
    const body = bodyScrollRef.current;
    if (!panel || !header || !body) return;

    let startY = 0;
    let startX = 0;
    let dragging = false;
    let lastMoveY = 0;
    let lastMoveT = 0;
    let velocityYPxPerMs = 0;

    const parseTranslatePx = (): number => {
      const m = /translateY\(([-\d.]+)px\)/.exec(panel.style.transform);
      return m?.[1] ? parseFloat(m[1]) : 0;
    };

    const resetVelocityTracker = () => {
      velocityYPxPerMs = 0;
      lastMoveY = 0;
      lastMoveT = 0;
    };

    const applyDrag = (dyFromStart: number) => {
      const t = translateFromFingerDy(dyFromStart);
      panel.style.transition = 'none';
      panel.style.transform = `translateY(${t}px)`;
    };

    const snapBack = () => {
      panel.style.transition = 'transform 0.24s cubic-bezier(0.32, 0.72, 0, 1)';
      panel.style.transform = 'translateY(0)';
      window.setTimeout(() => {
        if (!panelRef.current || panelRef.current !== panel) return;
        if (panel.style.transform === 'translateY(0px)' || panel.style.transform === 'translateY(0)') {
          clearTransform();
        }
      }, 260);
    };

    const dismissThresholdPx = (): number => {
      const ph = panel.getBoundingClientRect().height || 0;
      const ratioPx = ph > 0 ? ph * VEIT_DIALOG_SWIPE_CLOSE_RATIO_OF_PANEL : VEIT_DIALOG_SWIPE_CLOSE_MIN_PX;
      return Math.max(VEIT_DIALOG_SWIPE_CLOSE_MIN_PX, ratioPx);
    };

    const endGesture = () => {
      const wasDragging = dragging;
      dragging = false;
      if (!wasDragging) return;
      const px = parseTranslatePx();
      const thr = dismissThresholdPx();
      const vy = velocityYPxPerMs;

      if (vy <= VEIT_DIALOG_SWIPE_FLING_CANCEL_PX_PER_MS) {
        if (px > 0) snapBack();
        else clearTransform();
        resetVelocityTracker();
        return;
      }

      const flingShut = vy >= VEIT_DIALOG_SWIPE_FLING_CLOSE_PX_PER_MS;
      const pastPosition = px >= thr;

      if (flingShut || pastPosition) {
        clearTransform();
        attemptDismissRef.current();
        resetVelocityTracker();
        return;
      }
      if (px > 0) snapBack();
      else clearTransform();
      resetVelocityTracker();
    };

    const moveOpts: AddEventListenerOptions = { passive: false };

    const dominantVertical = (dy: number, dx: number) =>
      Math.abs(dy) >= Math.max(6, Math.abs(dx) * 0.82);

    const trackVelocity = (clientY: number) => {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (lastMoveT <= 0) {
        lastMoveY = clientY;
        lastMoveT = now;
        return;
      }
      const dt = Math.max(4, now - lastMoveT);
      velocityYPxPerMs = (clientY - lastMoveY) / dt;
      lastMoveY = clientY;
      lastMoveT = now;
    };

    const onHeaderStart = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (!touch || e.touches.length !== 1) return;
      startY = touch.clientY;
      startX = touch.clientX;
      dragging = false;
      resetVelocityTracker();
    };

    const onHeaderMove = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (swipeDisabledRef.current || !touch || e.touches.length !== 1) return;
      const y = touch.clientY;
      const dy = y - startY;
      const dx = touch.clientX - startX;
      if (dy <= 0 || !dominantVertical(dy, dx)) return;
      if (!dragging) {
        dragging = true;
        lastMoveY = y;
        lastMoveT = typeof performance !== 'undefined' ? performance.now() : Date.now();
        velocityYPxPerMs = 0;
      }
      e.preventDefault();
      trackVelocity(y);
      applyDrag(dy);
    };

    const onBodyStart = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (!touch || e.touches.length !== 1) return;
      startY = touch.clientY;
      startX = touch.clientX;
      dragging = false;
      resetVelocityTracker();
    };

    const onBodyMove = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (swipeDisabledRef.current || !touch || e.touches.length !== 1) return;
      const scr = bodyScrollRef.current;
      const atTop = !scr || scr.scrollTop <= 0;

      if (!atTop) {
        if (dragging) {
          clearTransform();
          dragging = false;
          resetVelocityTracker();
        }
        startY = touch.clientY;
        startX = touch.clientX;
        return;
      }

      const y = touch.clientY;
      const dy = y - startY;
      const dx = touch.clientX - startX;
      if (dy <= 0 || !dominantVertical(dy, dx)) return;

      if (!dragging) {
        dragging = true;
        lastMoveY = y;
        lastMoveT = typeof performance !== 'undefined' ? performance.now() : Date.now();
        velocityYPxPerMs = 0;
      }
      e.preventDefault();
      trackVelocity(y);
      applyDrag(dy);
    };

    const onEnd = () => endGesture();

    header.addEventListener('touchstart', onHeaderStart, { passive: true });
    header.addEventListener('touchmove', onHeaderMove, moveOpts);
    header.addEventListener('touchend', onEnd);
    header.addEventListener('touchcancel', onEnd);

    body.addEventListener('touchstart', onBodyStart, { passive: true });
    body.addEventListener('touchmove', onBodyMove, moveOpts);
    body.addEventListener('touchend', onEnd);
    body.addEventListener('touchcancel', onEnd);

    return () => {
      header.removeEventListener('touchstart', onHeaderStart);
      header.removeEventListener('touchmove', onHeaderMove);
      header.removeEventListener('touchend', onEnd);
      header.removeEventListener('touchcancel', onEnd);
      body.removeEventListener('touchstart', onBodyStart);
      body.removeEventListener('touchmove', onBodyMove);
      body.removeEventListener('touchend', onEnd);
      body.removeEventListener('touchcancel', onEnd);
    };
  }, [open, swipeDisabled, attemptDismiss, panelRef, headerRef, bodyScrollRef, clearTransform]);
}

const VeitDialogDismissContext = createContext<(() => void) | null>(null);

/** Schließen nach erfolgreichem Speichern — umgeht die Ungespeichert-Prüfung (Dirty-Ref wird zuerst geleert). */
const VeitDialogDismissAfterSaveContext = createContext<(() => void) | null>(null);

/**
 * {@link VeitDialogEditActionsFooter} trägt hier `dirty === true` ein; Schließen löst dann
 * optional {@link VeitDialogProps.unsavedChangesConfirm} aus. Eigene Footer: {@link useVeitDialogRegisterUnsavedDirty}.
 */
const VeitDialogUnsavedDirtyRegistrationContext = createContext<((dirty: boolean) => void) | null>(null);

/** Optionaler Save-Handler für das „Ungespeicherte Änderungen“-Popup. */
const VeitDialogUnsavedSaveRegistrationContext = createContext<((onSave: (() => void | Promise<void>) | null) => void) | null>(
  null,
);

export type VeitDialogUnsavedChangesConfirm = {
  title: ReactNode;
  message: ReactNode;
  /** Primäre Aktion: speichern und Schließen (falls `useVeitDialogRegisterUnsavedSave` gesetzt ist). */
  saveLabel: string;
  /** Schließt nur die Bestätigung; weiter bearbeiten. */
  cancelLabel: string;
  /** Verwerfen und Hauptdialog schließen. */
  confirmLabel: string;
  closeAriaLabel?: string;
  backdropDismissLabel?: string;
  destructive?: boolean;
};

/** Fallback, wenn `unsavedChangesConfirm` nicht gesetzt ist (Apps sollten eigene Texte übergeben). */
export const VEIT_DIALOG_UNSAVED_CHANGES_DEFAULTS_EN: VeitDialogUnsavedChangesConfirm = {
  title: 'Discard changes?',
  message: 'You have unsaved changes. Save, keep editing, or discard?',
  saveLabel: 'Save',
  confirmLabel: 'Discard',
  cancelLabel: 'Keep editing',
  closeAriaLabel: 'Close',
  backdropDismissLabel: 'Close',
  destructive: true,
};

/**
 * Nur innerhalb von {@link VeitDialog}: ungespeicherte Änderungen für die zentrale Schließ-Bestätigung melden.
 * @param dirty `true` = es gibt Änderungen, die noch nicht gespeichert sind (wie bei {@link VeitDialogEditActionsFooter} `dirty`).
 */
export function useVeitDialogRegisterUnsavedDirty(dirty: boolean | undefined): void {
  const register = useContext(VeitDialogUnsavedDirtyRegistrationContext);
  useLayoutEffect(() => {
    if (!register) return;
    register(dirty === true);
    return () => {
      register(false);
    };
  }, [dirty, register]);
}

/**
 * Nur innerhalb von {@link VeitDialog}: Save-Handler für das Unsaved-Popup registrieren.
 * Typisch durch {@link VeitDialogEditActionsFooter} gesetzt.
 */
export function useVeitDialogRegisterUnsavedSave(onSave: (() => void | Promise<void>) | null): void {
  const register = useContext(VeitDialogUnsavedSaveRegistrationContext);
  useLayoutEffect(() => {
    if (!register) return;
    register(onSave);
    return () => register(null);
  }, [onSave, register]);
}

export { VEIT_DIALOG_Z_STACK_STEP } from './overlayLayerStack.js';

/**
 * Use in custom `footer` or body actions so „Abbrechen“ dasselbe Verhalten wie X/Backdrop hat
 * (`history.back()` inkl. überlagerter Dialoge).
 * Must be called from a component rendered inside `VeitDialog`.
 */
export function useVeitDialogDismiss(): () => void {
  const d = useContext(VeitDialogDismissContext);
  if (!d) {
    throw new Error('useVeitDialogDismiss must be used inside VeitDialog');
  }
  return d;
}

/**
 * Nur nach erfolgreichem Speichern: Dirty-Flag zurücksetzen und Dialog schließen,
 * ohne „Ungespeicherte Änderungen“-Prompt. Typisch via {@link VeitDialogEditActionsFooter}.
 */
export function useVeitDialogDismissAfterSave(): () => void {
  const d = useContext(VeitDialogDismissAfterSaveContext);
  if (!d) {
    throw new Error('useVeitDialogDismissAfterSave must be used inside VeitDialog');
  }
  return d;
}

/** Passed to `footer` when it is a render function; same behavior as {@link useVeitDialogDismiss}. */
export type VeitDialogFooterContext = {
  dismiss: () => void;
};

export type VeitDialogProps = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  /** Node id for `aria-describedby` (e.g. alert body). */
  ariaDescribedBy?: string;
  children: ReactNode;
  footer?: ReactNode | ((ctx: VeitDialogFooterContext) => ReactNode);
  closeAriaLabel: string;
  /**
   * Optional: `aria-label` nur für die Vollflächen-Backdrop-Schicht (Klick außerhalb).
   * Standard: gleich {@link closeAriaLabel} (auch für den X-Button).
   */
  backdropDismissLabel?: string;
  blockBackdropClose?: boolean;
  /** Disables Escape and backdrop close (e.g. while saving). */
  disabled?: boolean;
  size?: 'sm' | 'lg';
  /**
   * `responsive`: Sheet von unten (mit Abstand zur unteren Sicherheitsfläche), solange das Fenster schmaler als
   * 700 px ist (`VEIT_DIALOG_SHEET_BELOW_PX`, Containerstufe „mittel“), sonst zentriert; `centered`: immer zentriert.
   */
  variant?: 'responsive' | 'centered';
  role?: 'dialog' | 'alertdialog';
  showCloseButton?: boolean;
  backdropBlur?: boolean;
  backdropClassName?: string;
  className?: string;
  bodyClassName?: string;
  headerClassName?: string;
  titleClassName?: string;
  /**
   * Property name on `history.state` for our `pushState` entries (default {@link VEIT_DIALOG_DEFAULT_HISTORY_KEY}).
   */
  historyStateKey?: string;
  /**
   * Wie der Dialog mit der Browser-History synchronisiert wird.
   * Bevorzugt gegenüber {@link historyCoalesce} / {@link historyNested}.
   */
  historyMode?: VeitDialogHistoryMode;
  /**
   * @deprecated Use {@link historyMode} `'entity'` instead.
   */
  historyCoalesce?: boolean;
  /**
   * @deprecated Use {@link historyMode} `'overlay'` instead.
   */
  historyNested?: boolean;
  /**
   * `false`: Body fest ohne vertikales Scroll (z. B. Zeiträder). Wenn `true`: vertikales Scrollen nur,
   * wenn Inhalt wirklich höher als der Body — kein dauerhaftes `overflow-y:auto` (vermeidet Geister-Scrollbalken).
   */
  bodyScrollable?: boolean;
  /**
   * `modal` (default): zentriert oder responsives Sheet mit Vollbild-Backdrop.
   * `bottom`: Panel unten ohne Backdrop — Hintergrund (z. B. Karte) bleibt bedienbar.
   * Dann werden `variant` / `size` für die Panel-Form ignoriert (volle Breite).
   */
  presentation?: 'modal' | 'bottom';
  /**
   * Nur `presentation="bottom"`: Ziel für `createPortal`. Standard `document.body` mit `fixed`.
   * Bei z. B. `position: relative`-Rahmen (eingebettete Karte) Element übergeben → Sheet mit `absolute`.
   */
  bottomDockRoot?: HTMLElement | null;
  /**
   * Texte für die Bestätigung beim Schließen mit ungespeicherten Änderungen.
   * Registrierung über {@link VeitDialogEditActionsFooter} (`dirty`) oder
   * {@link useVeitDialogRegisterUnsavedDirty} / {@link useVeitDialogRegisterUnsavedSave}.
   * `undefined`: Fallback {@link VEIT_DIALOG_UNSAVED_CHANGES_DEFAULTS_EN}; `null`: Abfrage aus.
   */
  unsavedChangesConfirm?: VeitDialogUnsavedChangesConfirm | null;
  /**
   * Fester Bereich unter dem Titel, der nicht mit dem Body scrollt (Schrittanzeige im Assistenten, Reiter im
   * Bearbeiten-Dialog).
   */
  subheader?: ReactNode;
  /**
   * Nur `presentation="modal"`: Popover an der Klickstelle bzw. am Element statt zentriert (Kontextmenü), mit
   * durchsichtigem Hintergrund und ohne Wischen zum Schließen.
   */
  anchor?: VeitDialogAnchor | null;
};

export function VeitDialogCloseButton({
  onClick,
  label,
  disabled,
  className = '',
}: {
  onClick: () => void;
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`inline-flex h-11 min-h-11 w-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-background text-muted-foreground shadow-sm transition hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35 disabled:pointer-events-none disabled:opacity-40 ${className}`.trim()}
    >
      <X className="h-5 w-5" strokeWidth={2} aria-hidden />
    </button>
  );
}

export function VeitDialog(props: VeitDialogProps) {
  const legacyHistory = props as {
    historyCoalesce?: boolean;
    historyNested?: boolean;
  };
  const {
  open,
  onClose,
  title,
  description,
  ariaDescribedBy,
  children,
  footer,
  closeAriaLabel,
  backdropDismissLabel,
  blockBackdropClose = false,
  disabled = false,
  size = 'sm',
  variant = 'responsive',
  role = 'dialog',
  showCloseButton = true,
  backdropBlur = true,
  backdropClassName,
  className = '',
  bodyClassName = '',
  headerClassName = '',
  titleClassName = '',
  historyStateKey: historyStateKeyProp = VEIT_DIALOG_DEFAULT_HISTORY_KEY,
  historyMode: historyModeProp,
  bodyScrollable = true,
  presentation = 'modal',
  bottomDockRoot = null,
  unsavedChangesConfirm,
  subheader,
  anchor = null,
  } = props;
  const resolvedUnsavedConfirm =
    unsavedChangesConfirm === null
      ? null
      : (unsavedChangesConfirm ?? VEIT_DIALOG_UNSAVED_CHANGES_DEFAULTS_EN);

  const unsavedDirtyRef = useRef(false);
  const registerUnsavedDirty = useCallback((v: boolean) => {
    unsavedDirtyRef.current = v;
  }, []);

  const unsavedSaveRef = useRef<(() => void | Promise<void>) | null>(null);
  const registerUnsavedSave = useCallback((fn: (() => void | Promise<void>) | null) => {
    unsavedSaveRef.current = fn;
  }, []);

  const [unsavedPromptOpen, setUnsavedPromptOpen] = useState(false);

  useEffect(() => {
    if (!open) setUnsavedPromptOpen(false);
  }, [open]);

  const backdropAriaLabel = backdropDismissLabel ?? closeAriaLabel;
  const reactInstanceId = useId();
  const resolvedHistoryStateKey = veitDialogHistoryStateKey(reactInstanceId, historyStateKeyProp);
  const autoTitleId = useId();
  const autoDescId = useId();
  const titleId = autoTitleId;
  const headerDescriptionId = description != null ? autoDescId : undefined;
  const describedBy = [ariaDescribedBy, headerDescriptionId].filter(Boolean).join(' ') || undefined;
  const [mounted, setMounted] = useState(false);
  /** Dialog-Body: `overflow-y` nur bei echtem Überlauf — vermeidet „Geister“-Scrollbalken (Subpixel/Flex). */
  const bodyScrollRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const bodyHasVerticalScrollRef = useRef(false);

  const resolvedZIndexBase = useVeitOverlayLayer(open);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  /**
   * `performDismiss` ruft `navigateHistoryToClose` → `history.back()`. React kann im selben Commit
   * den `useLayoutEffect`-Cleanup ausführen, bevor `popstate` den Stack geleert hat — dann würde das
   * Cleanup ein zweites `history.back()` auslösen. {@link dismissHandledByPopstateRef} verhindert das.
   */
  const performDismissHistoryBackPendingRef = useRef(false);
  const dismissHandledByPopstateRef = useRef(false);

  /** Stabile Identität pro Dialog-Instanz — der Stack vergleicht Referenzen. */
  const stableCloseRef = useRef<HistoryCloseFn | null>(null);
  if (stableCloseRef.current === null) {
    stableCloseRef.current = () => {
      dismissHandledByPopstateRef.current = true;
      performDismissHistoryBackPendingRef.current = false;
      onCloseRef.current();
    };
  }
  const stableClose = stableCloseRef.current;

  const historyPathKeyWhenOpenedRef = useRef<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const resolvedHistoryMode = resolveVeitDialogHistoryMode({
    historyMode: historyModeProp,
    historyCoalesce: legacyHistory.historyCoalesce,
    historyNested: legacyHistory.historyNested,
  });
  const historyFlags = veitDialogHistoryFlags(resolvedHistoryMode);
  const resolvedHistoryCoalesce = historyFlags.historyCoalesce;
  const syncDialogHistory = historyFlags.syncHistory;

  useLayoutEffect(() => {
    if (!open || typeof window === 'undefined' || !syncDialogHistory) return;
    dialogHistoryPush(stableClose, resolvedHistoryStateKey, resolvedHistoryCoalesce ? 'coalesce' : 'push');
    historyPathKeyWhenOpenedRef.current = `${window.location.origin}${window.location.pathname}${window.location.search}`;
    return () => {
      historyPathKeyWhenOpenedRef.current = null;
      if (typeof window === 'undefined') return;
      const onStack = dialogHistoryIndexOf(stableClose);
      if (dismissHandledByPopstateRef.current) {
        dismissHandledByPopstateRef.current = false;
        if (onStack !== -1) dialogHistoryRemove(stableClose);
        return;
      }
      if (performDismissHistoryBackPendingRef.current) {
        performDismissHistoryBackPendingRef.current = false;
        if (onStack !== -1) {
          dialogHistorySuppressNextPopstate();
          dialogHistoryRemove(stableClose);
          if (resolvedHistoryCoalesce) {
            dialogHistoryStripMarker(resolvedHistoryStateKey);
          }
          dismissHandledByPopstateRef.current = true;
          onCloseRef.current();
        }
        return;
      }
      if (onStack === -1) {
        dialogHistoryStripMarker(resolvedHistoryStateKey);
        return;
      }
      if (isVeitDialogDevMode()) {
        console.error(
          '[VeitDialog] Dialog shell unmounted while still on the history stack. ' +
            'Keep overlay presets mounted and toggle binding.open (via useManagedOverlayDialog / useManagedOverlayDialogBinding) — ' +
            'do not conditionally mount with `{open && <OverlayEditDialog …>}`.',
        );
      }
      dialogHistorySyncBack(stableClose, resolvedHistoryStateKey);
    };
  }, [open, resolvedHistoryStateKey, resolvedHistoryCoalesce, syncDialogHistory, resolvedHistoryMode, stableClose]);

  /**
   * `setSearchParams({ replace: true })` ersetzt `history.state` und nimmt den Marker mit.
   * Während `popstate` nicht stempeln — sonst landet der Marker auf dem Zurück-Ziel.
   */
  useLayoutEffect(() => {
    if (!open || !syncDialogHistory || !resolvedHistoryCoalesce) return;
    if (typeof window === 'undefined' || isDialogHistoryPopInProgress()) return;
    if (dialogHistoryIndexOf(stableClose) === -1) return;
    if (historyStateHasDialogMarker(resolvedHistoryStateKey)) return;
    dialogHistoryPush(stableClose, resolvedHistoryStateKey, 'coalesce');
  });

  const performDismiss = useCallback(() => {
    if (typeof window === 'undefined') {
      onClose();
      return;
    }
    if (!syncDialogHistory || dialogHistoryIndexOf(stableClose) === -1) {
      onClose();
      return;
    }
    if (
      resolvedHistoryCoalesce &&
      dialogHistoryStackLength() > 1 &&
      isTopDialogHistoryEntry(stableClose)
    ) {
      dialogHistoryDismissCoalescedOverlay(stableClose, resolvedHistoryStateKey);
      dismissHandledByPopstateRef.current = true;
      onClose();
      return;
    }
    performDismissHistoryBackPendingRef.current = true;
    navigateHistoryToClose(stableClose, resolvedHistoryStateKey);
  }, [onClose, stableClose, resolvedHistoryStateKey, resolvedHistoryCoalesce, syncDialogHistory]);

  const attemptDismiss = useCallback(() => {
    if (unsavedDirtyRef.current && resolvedUnsavedConfirm) {
      setUnsavedPromptOpen(true);
      return;
    }
    performDismiss();
  }, [resolvedUnsavedConfirm, performDismiss]);

  /** Nach Speichern: Dirty synchron löschen, dann schließen (kein Ungespeichert-Popup). */
  const dismissAfterSave = useCallback(() => {
    unsavedDirtyRef.current = false;
    setUnsavedPromptOpen(false);
    performDismiss();
  }, [performDismiss]);

  /**
   * Wisch-zum-Schließen: bei offenen Änderungen zuerst denselben Speichern-Pfad wie der primäre
   * Speichern-Button ({@link useVeitDialogRegisterUnsavedSave} / {@link VeitDialogEditActionsFooter}),
   * statt sofort den „Ungespeichert“-Dialog zu öffnen.
   */
  const attemptSwipeDismiss = useCallback(() => {
    if (unsavedDirtyRef.current && unsavedSaveRef.current) {
      const fn = unsavedSaveRef.current;
      void (async () => {
        try {
          await Promise.resolve(fn());
        } catch {
          // wie Fußzeilen-Speichern: Fehler → Dialog bleibt offen
          return;
        }
        /**
         * Kein `performDismiss()` hier: Speichern kann den Dialog asynchron schließen
         * (wie beim Klick auf Speichern in der Fußzeile).
         */
      })();
      return;
    }
    attemptDismiss();
  }, [attemptDismiss]);

  const dismissFromOverlay = useCallback(() => {
    if (disabled || blockBackdropClose) return;
    attemptDismiss();
  }, [disabled, blockBackdropClose, attemptDismiss]);

  const dismissFromCloseButton = useCallback(() => {
    if (disabled) return;
    attemptDismiss();
  }, [disabled, attemptDismiss]);

  const swipeDismissDisabled = disabled || blockBackdropClose || anchor != null;
  /** `responsive`: Sheet von unten, solange das Fenster schmaler als die Containerstufe „mittel“ (700 px) ist. */
  const responsiveSheet = useVeitDialogAsSheet(
    open && presentation !== 'bottom' && anchor == null && variant === 'responsive',
  );

  /** Popover-Position: erst messen, dann zeigen (kein Springen). */
  const [anchoredPos, setAnchoredPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    if (!open || !mounted || anchor == null || presentation === 'bottom' || typeof window === 'undefined') {
      setAnchoredPos(null);
      return;
    }
    const place = () => {
      const panel = panelRef.current;
      if (!panel) return;
      const next = resolveVeitAnchoredPosition(
        anchorRect(anchor),
        { width: panel.offsetWidth, height: panel.offsetHeight },
        { width: window.innerWidth, height: window.innerHeight },
      );
      setAnchoredPos((cur) => (cur && cur.left === next.left && cur.top === next.top ? cur : next));
    };
    place();
    const ro = new ResizeObserver(place);
    if (panelRef.current) ro.observe(panelRef.current);
    window.addEventListener('resize', place);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', place);
    };
  }, [open, mounted, anchor, presentation]);
  useVeitDialogSwipeDismissEffect({
    open: open && mounted,
    swipeDisabled: swipeDismissDisabled,
    attemptDismiss: attemptSwipeDismiss,
    panelRef,
    headerRef,
    bodyScrollRef,
  });

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || disabled) return;
      if (!isTopDialogHistoryEntry(stableClose)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      dismissFromOverlay();
    };
    // Capture: vor Bubble-Listenern (z. B. Karten-UI), damit Escape nicht „durchrutscht“.
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, disabled, dismissFromOverlay, stableClose]);

  useLayoutEffect(() => {
    if (!open || !mounted || !bodyScrollable || typeof window === 'undefined') return;
    const el = bodyScrollRef.current;
    if (!el) return;

    const padPx = 2;
    const sync = () => {
      const needs = el.scrollHeight > el.clientHeight + padPx;
      el.style.overflowY = needs ? 'auto' : 'hidden';
      el.style.overflowX = 'hidden';
      el.style.touchAction = needs ? 'pan-y' : '';
      bodyHasVerticalScrollRef.current = needs;
    };

    sync();

    const ro = new ResizeObserver(() => {
      queueMicrotask(sync);
    });
    ro.observe(el);
    for (const c of el.children) {
      ro.observe(c);
    }
    const mo = new MutationObserver(() => {
      queueMicrotask(sync);
    });
    mo.observe(el, { subtree: true, childList: true, characterData: true, attributes: true });
    window.addEventListener('resize', sync);

    return () => {
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener('resize', sync);
      el.style.overflowY = '';
      el.style.overflowX = '';
      el.style.touchAction = '';
      bodyHasVerticalScrollRef.current = false;
    };
  }, [open, mounted, bodyScrollable, presentation]);

  const unsavedPromptEl =
    resolvedUnsavedConfirm != null ? (
      <VeitDialog
        open={unsavedPromptOpen}
        onClose={() => setUnsavedPromptOpen(false)}
        historyMode="overlay"
        title={resolvedUnsavedConfirm.title}
        closeAriaLabel={
          resolvedUnsavedConfirm.closeAriaLabel ?? resolvedUnsavedConfirm.cancelLabel
        }
        backdropDismissLabel={
          resolvedUnsavedConfirm.backdropDismissLabel ?? resolvedUnsavedConfirm.cancelLabel
        }
        unsavedChangesConfirm={null}
        variant="centered"
        size="sm"
        footer={({ dismiss }) => (
          <VeitDialogFooter className="sm:flex-nowrap">
            <button type="button" className="btn btn-secondary" onClick={dismiss}>
              {resolvedUnsavedConfirm.cancelLabel}
            </button>
            <button
              type="button"
              className="btn btn-destructive"
              onClick={() => {
                /**
                 * Kein eigenes `dismiss()` hier: `performDismiss()` schließt den Hauptdialog via History
                 * und baut dabei ggf. zuerst darüberliegende Dialoge (wie dieses Prompt) ab.
                 * Ein zusätzliches `dismiss()` würde sonst ein doppeltes `history.back()` erzeugen.
                 */
                performDismiss();
              }}
            >
              {resolvedUnsavedConfirm.confirmLabel}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              autoFocus={unsavedSaveRef.current != null}
              disabled={unsavedSaveRef.current == null}
              onClick={() => {
                dismiss();
                void (async () => {
                  const fn = unsavedSaveRef.current;
                  if (!fn) return;
                  try {
                    await Promise.resolve(fn());
                  } catch {
                    // Bleibt im Hauptdialog; Nutzer kann weiter bearbeiten / erneut versuchen.
                    return;
                  }
                  /**
                   * Nicht automatisch schließen: je nach Save-Implementierung (z. B. `requestSubmit`)
                   * wird der Dialog asynchron nach erfolgreichem Speichern selbst geschlossen.
                   * Ein sofortiges `performDismiss()` würde sonst ein zusätzliches `history.back()`
                   * auslösen und „zu weit zurück“ navigieren.
                   */
                })();
              }}
            >
              {resolvedUnsavedConfirm.saveLabel}
            </button>
          </VeitDialogFooter>
        )}
      >
        <div className="text-sm text-muted-foreground">{resolvedUnsavedConfirm.message}</div>
      </VeitDialog>
    ) : null;

  if (!open || !mounted) return null;

  const footerNode =
    typeof footer === 'function' ? footer({ dismiss: dismissFromCloseButton }) : footer;

  const zBack = resolvedZIndexBase;
  const zLayer = resolvedZIndexBase + 5;
  const inactive = disabled || blockBackdropClose;

  const portalTarget =
    typeof document === 'undefined'
      ? null
      : presentation === 'bottom'
        ? bottomDockRoot ?? document.body
        : document.body;

  if (portalTarget == null) return null;

  const titleBlock = (
    <div className="min-w-0 flex-1">
      <div
        id={titleId}
        className={
          titleClassName.trim() ||
          'text-lg font-semibold tracking-tight text-foreground sm:text-xl'
        }
      >
        {title}
      </div>
      {description != null ? (
        <div id={headerDescriptionId} className="mt-1.5 text-sm text-muted-foreground">
          {description}
        </div>
      ) : null}
    </div>
  );

  if (presentation === 'bottom') {
    const dockUsesFixed = portalTarget === document.body;
    const posClass = dockUsesFixed ? 'fixed bottom-0 left-0 right-0' : 'absolute bottom-0 left-0 right-0';
    const bottomShellClass =
      `flex flex-col w-full ${DIALOG_BOTTOM_DOCK_MAX_H} overflow-hidden rounded-t-2xl border-t border-border bg-background text-foreground shadow-lg ${dockUsesFixed ? 'pb-safe-bottom' : ''} ${className}`.trim();

    const node = (
        <VeitDialogUnsavedDirtyRegistrationContext.Provider value={registerUnsavedDirty}>
          <VeitDialogUnsavedSaveRegistrationContext.Provider value={registerUnsavedSave}>
          <VeitDialogDismissContext.Provider value={dismissFromCloseButton}>
          <VeitDialogDismissAfterSaveContext.Provider value={dismissAfterSave}>
            <div
              ref={panelRef}
              role={role}
              aria-modal="false"
              aria-labelledby={titleId}
              aria-describedby={describedBy}
              className={`${posClass} flex flex-col ${bottomShellClass}`}
              style={{ zIndex: zLayer }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                ref={headerRef}
                className={`flex shrink-0 items-start justify-between gap-3 border-b border-border/60 bg-background px-5 pb-4 pt-3 sm:px-6 ${headerClassName}`.trim()}
              >
                {titleBlock}
                {showCloseButton ? (
                  <VeitDialogCloseButton onClick={dismissFromCloseButton} label={closeAriaLabel} disabled={disabled} />
                ) : null}
              </div>
              {subheader != null ? (
                <div className="shrink-0 border-b border-border/60 bg-background px-5 py-2 sm:px-6">{subheader}</div>
              ) : null}
              <div
                ref={bodyScrollRef}
                className={`min-h-0 grow-0 shrink overflow-x-hidden overflow-y-hidden bg-background px-5 py-4 sm:px-6 sm:py-5 ${bodyClassName}`.trim()}
              >
                {children}
              </div>
              {footerNode != null ? (
                <div className="shrink-0 border-t border-border/50 bg-background px-5 py-4 sm:px-6 sm:py-5">
                  {footerNode}
                </div>
              ) : null}
            </div>
            {unsavedPromptEl}
          </VeitDialogDismissAfterSaveContext.Provider>
          </VeitDialogDismissContext.Provider>
          </VeitDialogUnsavedSaveRegistrationContext.Provider>
        </VeitDialogUnsavedDirtyRegistrationContext.Provider>
    );

    return createPortal(node, portalTarget);
  }

  const anchored = anchor != null;
  const overlayAlign = anchored
    ? ''
    : variant === 'centered'
      ? 'items-center justify-center p-4'
      : responsiveSheet
        ? 'items-end justify-center p-0'
        : 'items-center justify-center p-4';

  const panelShape = anchored
    ? `${DIALOG_PANEL_MAX_H} absolute w-80 max-w-full overflow-hidden rounded-2xl border border-border/80 bg-surface text-foreground shadow-2xl`
    : variant === 'centered'
      ? `${DIALOG_PANEL_MAX_H} w-full ${sizeMax[size]} overflow-hidden rounded-2xl border border-border/80 bg-surface text-foreground shadow-2xl`
      : responsiveSheet
        ? `${DIALOG_PANEL_MAX_H} w-full ${sizeMax[size]} overflow-hidden rounded-t-sheet border border-border/80 bg-surface pb-safe-bottom text-foreground shadow-2xl`
        : `${DIALOG_PANEL_MAX_H} w-full ${sizeMax[size]} overflow-hidden rounded-2xl border border-border/80 bg-surface text-foreground shadow-2xl`;

  const node = (
    <Dialog.Root
      open
      onOpenChange={(next) => {
        if (!next) dismissFromOverlay();
      }}
    >
      <Dialog.Portal container={portalTarget}>
        <VeitDialogUnsavedDirtyRegistrationContext.Provider value={registerUnsavedDirty}>
          <VeitDialogUnsavedSaveRegistrationContext.Provider value={registerUnsavedSave}>
            <VeitDialogDismissContext.Provider value={dismissFromCloseButton}>
              <VeitDialogDismissAfterSaveContext.Provider value={dismissAfterSave}>
                <Dialog.Overlay
                  aria-label={backdropAriaLabel}
                  className={`fixed inset-0 ${anchored ? 'bg-transparent' : (backdropClassName ?? 'bg-black/50')} ${backdropBlur && !anchored ? 'backdrop-blur-dialog' : ''}`.trim()}
                  style={{ zIndex: zBack }}
                />
                <div
                  className={`pointer-events-none fixed inset-0 flex ${overlayAlign}`}
                  style={{ zIndex: zLayer }}
                >
                  <Dialog.Content
                    ref={panelRef}
                    aria-describedby={describedBy}
                    onEscapeKeyDown={(event) => event.preventDefault()}
                    onPointerDownOutside={(event) => {
                      if (inactive) event.preventDefault();
                    }}
                    onInteractOutside={(event) => {
                      if (inactive) event.preventDefault();
                    }}
                    className={`pointer-events-auto flex flex-col ${panelShape} ${className}`.trim()}
                    style={
                      anchored
                        ? anchoredPos
                          ? { left: anchoredPos.left, top: anchoredPos.top }
                          : { left: 0, top: 0, visibility: 'hidden' }
                        : undefined
                    }
                    onClick={(event) => event.stopPropagation()}
                  >
                    <div
                      ref={headerRef}
                      className={`flex shrink-0 items-start justify-between gap-3 border-b border-border/60 bg-surface px-5 pb-4 pt-5 sm:px-6 ${headerClassName}`.trim()}
                    >
                      <div className="min-w-0 flex-1">
                        <Dialog.Title asChild>
                          <div
                            id={titleId}
                            className={
                              titleClassName.trim() ||
                              'text-lg font-semibold tracking-tight text-foreground sm:text-xl'
                            }
                          >
                            {title}
                          </div>
                        </Dialog.Title>
                        {description != null ? (
                          <Dialog.Description asChild>
                            <div id={headerDescriptionId} className="mt-1.5 text-sm text-muted-foreground">
                              {description}
                            </div>
                          </Dialog.Description>
                        ) : (
                          <Dialog.Description className="sr-only">{title}</Dialog.Description>
                        )}
                      </div>
                      {showCloseButton ? (
                        <VeitDialogCloseButton onClick={dismissFromCloseButton} label={closeAriaLabel} disabled={disabled} />
                      ) : null}
                    </div>
                    {subheader != null ? (
                      <div className="shrink-0 border-b border-border/60 bg-surface px-5 py-2 sm:px-6">{subheader}</div>
                    ) : null}
                    <div
                      ref={bodyScrollRef}
                      className={`min-h-0 grow-0 shrink overflow-x-hidden overflow-y-hidden bg-surface px-5 py-4 sm:px-6 sm:py-5 ${bodyClassName}`.trim()}
                    >
                      {children}
                    </div>
                    {footerNode != null ? (
                      <div className="shrink-0 border-t border-border/50 bg-surface px-5 py-4 sm:px-6 sm:py-5">
                        {footerNode}
                      </div>
                    ) : null}
                  </Dialog.Content>
                </div>
                {unsavedPromptEl}
              </VeitDialogDismissAfterSaveContext.Provider>
            </VeitDialogDismissContext.Provider>
          </VeitDialogUnsavedSaveRegistrationContext.Provider>
        </VeitDialogUnsavedDirtyRegistrationContext.Provider>
      </Dialog.Portal>
    </Dialog.Root>
  );

  return node;
}

export function VeitDialogFooter({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-col-reverse gap-2.5 sm:flex-row sm:flex-wrap sm:justify-end sm:gap-3 ${className}`.trim()}
    >
      {children}
    </div>
  );
}
