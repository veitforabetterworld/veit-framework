import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { PopupShell, VeitPopupFooter } from './PopupShell.js';
import { VeitConfirm } from './VeitConfirm.js';
import { usePopupContext, usePopupUnsaved } from './popupContext.js';
import { useVeitPopupTexts } from './popupTexts.js';
import type { VeitPopupAnchor } from './usePopupAnchor.js';
import { useVeitPopupAsSheet } from './useVeitPopupAsSheet.js';

/** Speichern: eigene Funktion oder ein Formular im Inhalt (`formId`), das sich nach Erfolg selbst schließt. */
export type VeitPopupSave = {
  /** Standard „Speichern“. */
  label?: ReactNode;
  /** Zusätzlich gesperrt, z. B. bei ungültiger Eingabe. */
  disabled?: boolean;
  /** Nach erfolgreichem `onSave`, z. B. `commitBaseline` aus `useVeitPopupForm`. */
  onSaved?: () => void;
} & (
  | {
      /** Nur speichern: das Popup schließt nach Erfolg selbst, ein Fehler (`throw`) hält es offen. */
      onSave: () => unknown;
      formId?: undefined;
    }
  | { formId: string; onSave?: undefined }
);

/** Rückfrage vor dem Löschen. */
export type VeitRemoveConfirm = { title: ReactNode; message: ReactNode; confirmLabel?: string };

export type VeitPopupRemove = {
  /** Beschriftung des Papierkorbs, Standard „Löschen“. */
  label?: string;
  onRemove: () => unknown;
  disabled?: boolean;
  confirm?: VeitRemoveConfirm;
};

export type VeitPopupProps = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  /** Bleibt unter dem Titel stehen (Reiter, Schrittanzeige). */
  subheader?: ReactNode;
  /** Fehlermeldung über dem Inhalt. */
  error?: ReactNode;
  children: ReactNode;
  size?: 'sm' | 'lg';
  /**
   * Die Fläche dahinter (Karte, 3D-Bühne) bleibt bedienbar; ein Element als Rahmen (`position: relative`) oder `true`
   * für das Fenster. Solange der Rahmen noch fehlt (`null`), ist es das Fenster.
   */
  over?: true | HTMLElement | null;
  /** Als Menü neben der Klickstelle oder dem Element; auf schmalen Fenstern ein Sheet. */
  anchor?: VeitPopupAnchor | null;
  /** Das Popup hat eine eigene Adresse (`?id=…`), siehe `@veit/react-dialog-router`. */
  deepLink?: boolean;
  /** Schließen von außen nach dem Speichern oder Löschen, ohne Nachfrage: `dismissRef.current?.()`. */
  dismissRef?: { current: (() => void) | null };
  /** Etwas läuft: Knöpfe gesperrt, das Popup bleibt offen. */
  busy?: boolean;
  /**
   * Es gibt ungespeicherte Änderungen: Schließen fragt nach. Ohne Angabe ist Speichern immer möglich (Anlegen,
   * einmalige Aktion).
   */
  dirty?: boolean;
  /** Speichern ist auch ohne Änderung möglich, z. B. beim Anlegen mit gültiger Vorgabe. */
  saveUnchanged?: boolean;
  /** Mit `save` steht „Abbrechen | Speichern“ unten. */
  save?: VeitPopupSave;
  remove?: VeitPopupRemove;
  /** Eigene Knöpfe statt „Speichern“, neben „Abbrechen“. */
  actions?: ReactNode;
  /** Zusätzliches links in der Fußzeile. */
  extra?: ReactNode;
  /** Assistent: „Zurück“ statt „Abbrechen“; auch Zurück im Browser geht dann einen Schritt zurück. */
  onBack?: () => void;
};

/**
 * Das eine Popup des Frameworks: auf schmalen Fenstern ein Sheet von unten (wischen schließt), sonst mittig; mit `over`
 * ein Panel über einer bedienbaren Fläche, mit `anchor` ein Menü. Browser-Zurück, Escape, Nachfrage bei ungespeicherten
 * Änderungen und die Standardtexte bringt es mit. Ohne `save`, `remove`, `actions`, `extra` und `onBack` gibt es keine
 * Fußzeile; das X schließt.
 *
 * ```tsx
 * <VeitPopup open={open} onClose={close} title={t('edit')} dirty={dirty} save={{ onSave }} remove={{ onRemove }}>
 *   …
 * </VeitPopup>
 * ```
 */
export function VeitPopup({ over, anchor, busy = false, dirty, saveUnchanged, save, remove, actions, extra, onBack, error, children, ...shell }: VeitPopupProps) {
  const asSheet = useVeitPopupAsSheet(shell.open && anchor != null);
  const hasFooter = save != null || remove != null || actions != null || extra != null || onBack != null;
  return (
    <PopupShell
      {...shell}
      anchor={asSheet ? null : anchor}
      panel={over !== undefined}
      panelRoot={over === true ? null : over}
      busy={busy}
      onBack={onBack}
      footer={
        hasFooter ? (
          <PopupActions {...{ busy, dirty, saveUnchanged, save, remove, actions, extra, onBack }} />
        ) : undefined
      }
    >
      {hasFooter ? null : <PopupDirty dirty={dirty === true} />}
      {error ? (
        <p role="alert" className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {children}
    </PopupShell>
  );
}

function PopupDirty({ dirty }: { dirty: boolean }) {
  usePopupUnsaved(dirty, null);
  return null;
}

/** Löschen und Zusätzliches links, Abbrechen und Speichern rechts. */
function PopupActions({
  busy = false,
  dirty,
  saveUnchanged = false,
  save,
  remove,
  actions,
  extra,
  onBack,
}: Pick<VeitPopupProps, 'busy' | 'dirty' | 'saveUnchanged' | 'save' | 'remove' | 'actions' | 'extra' | 'onBack'>) {
  const texts = useVeitPopupTexts();
  const { dismiss, finish } = usePopupContext();
  const [saving, setSaving] = useState(false);
  const locked = busy || saving;
  const latest = useRef(save);
  latest.current = save;
  const runSave = useCallback(async () => {
    const { formId, onSave, onSaved } = latest.current ?? {};
    if (formId) {
      const form = document.getElementById(formId);
      if (form instanceof HTMLFormElement) form.requestSubmit();
      return;
    }
    if (!onSave) return;
    setSaving(true);
    try {
      await onSave();
      onSaved?.();
      finish();
    } catch {
      // Den Fehler zeigt die App; das Popup bleibt offen.
    } finally {
      setSaving(false);
    }
  }, [finish]);
  usePopupUnsaved(dirty === true, save ? runSave : null);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      {remove ? <RemoveButton {...remove} busy={locked} onDone={finish} /> : null}
      {extra}
      <VeitPopupFooter>
        {onBack || save || actions != null ? (
          <button type="button" className="btn btn-secondary" disabled={locked} onClick={onBack ?? dismiss}>
            {onBack ? texts.back : texts.cancel}
          </button>
        ) : null}
        {save ? (
          <button
            type={save.formId ? 'submit' : 'button'}
            form={save.formId}
            className="btn btn-primary"
            disabled={locked || save.disabled || (!saveUnchanged && dirty === false)}
            onClick={save.formId ? undefined : () => void runSave()}
          >
            {locked ? <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden /> : null}
            {save.label ?? texts.save}
          </button>
        ) : null}
        {actions}
      </VeitPopupFooter>
    </div>
  );
}

function RemoveButton({ label, onRemove, disabled = false, confirm, busy, onDone }: VeitPopupRemove & { busy: boolean; onDone: () => void }) {
  const texts = useVeitPopupTexts();
  const [asking, setAsking] = useState(false);
  const name = label ?? texts.delete;
  const run = async () => {
    await onRemove();
    onDone();
  };
  return (
    <>
      <button
        type="button"
        // Quadratisch in der Höhe von `.btn`, damit die Zeile fluchtet.
        className="btn btn-destructive size-9 shrink-0 p-0"
        aria-label={name}
        title={name}
        disabled={busy || disabled}
        onClick={() => {
          if (confirm) setAsking(true);
          else void run().catch(() => undefined);
        }}
      >
        <Trash2 className="size-4 shrink-0" aria-hidden />
      </button>
      {confirm ? (
        <VeitConfirm
          open={asking}
          onClose={() => setAsking(false)}
          title={confirm.title}
          message={confirm.message}
          confirmLabel={confirm.confirmLabel ?? name}
          destructive
          onConfirm={run}
        />
      ) : null}
    </>
  );
}
