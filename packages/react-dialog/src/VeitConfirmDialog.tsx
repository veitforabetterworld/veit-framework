import { useEffect, useId, useState, type ReactNode } from 'react';
import { useVeitDialogDismiss, VeitDialog, VeitDialogFooter } from './VeitDialog.js';
import { veitConfirmTextMatches, type VeitConfirmText } from './confirmText.js';

export type VeitConfirmDialogProps = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  message: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void | Promise<void>;
  /** Destruktive Aktion: primärer Button in Warnfarben (Tailwind `btn-destructive` o. ä. in der App). */
  destructive?: boolean;
  /** Fallback: {@link cancelLabel} */
  closeAriaLabel?: string;
  backdropDismissLabel?: string;
  disabled?: boolean;
  blockBackdropClose?: boolean;
  /**
   * Bestätigen erst, wenn der erwartete Text eingetippt ist (Konto oder Organisation löschen). Enter im Feld
   * bestätigt, sobald die Eingabe passt.
   */
  confirmText?: VeitConfirmText;
};

function ConfirmTextField({
  formId,
  confirmText,
  value,
  onChange,
  disabled,
  onSubmit,
}: {
  formId: string;
  confirmText: VeitConfirmText;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  onSubmit: (dismiss: () => void) => void;
}) {
  const dismiss = useVeitDialogDismiss();
  const inputId = useId();
  return (
    <form
      id={formId}
      className="mt-4 flex flex-col gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(dismiss);
      }}
    >
      <label htmlFor={inputId} className="label">
        {confirmText.label}
      </label>
      <input
        id={inputId}
        className="input h-10"
        value={value}
        disabled={disabled}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
      />
    </form>
  );
}

export function VeitConfirmDialog({
  open,
  onClose,
  title,
  message,
  confirmLabel,
  cancelLabel,
  onConfirm,
  destructive = false,
  closeAriaLabel,
  backdropDismissLabel,
  disabled = false,
  blockBackdropClose = false,
  confirmText,
}: VeitConfirmDialogProps) {
  const closeLabel = closeAriaLabel ?? cancelLabel;
  const formId = useId();
  const [typed, setTyped] = useState('');
  useEffect(() => {
    if (open) setTyped('');
  }, [open]);
  const matches = confirmText == null || veitConfirmTextMatches(typed, confirmText);

  const runConfirm = async (dismiss: () => void) => {
    if (disabled || !matches) return;
    // Zuerst History/UI des Bestätigungsdialogs schließen. Wenn `onConfirm` zuerst lief und z. B.
    // die Zeile mit diesem Button per setState entfernt, unmountet der Dialog ohne dismiss — dann
    // feuert VeitDialog-Cleanup zusätzlich history.back(), und ein späteres dismiss() erzeugt ein
    // zweites Zurück (z. B. ?card= fällt weg).
    dismiss();
    try {
      await onConfirm();
    } catch {
      return;
    }
  };

  return (
    <VeitDialog
      open={open}
      onClose={onClose}
      title={title}
      closeAriaLabel={closeLabel}
      backdropDismissLabel={backdropDismissLabel ?? closeLabel}
      disabled={disabled}
      blockBackdropClose={blockBackdropClose}
      variant="centered"
      size="sm"
      footer={({ dismiss }) => (
        <VeitDialogFooter>
          <button type="button" className="btn-secondary" disabled={disabled} onClick={dismiss}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={destructive ? 'btn-destructive' : 'btn-primary'}
            disabled={disabled || !matches}
            onClick={() => void runConfirm(dismiss)}
          >
            {confirmLabel}
          </button>
        </VeitDialogFooter>
      )}
    >
      <div className="text-sm text-muted-foreground">{message}</div>
      {confirmText != null ? (
        <ConfirmTextField
          formId={formId}
          confirmText={confirmText}
          value={typed}
          onChange={setTyped}
          disabled={disabled}
          onSubmit={(dismiss) => void runConfirm(dismiss)}
        />
      ) : null}
    </VeitDialog>
  );
}
