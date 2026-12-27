import { useEffect, useId, useState, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { PopupShell, VeitPopupFooter } from './PopupShell.js';
import { confirmInputMatches, type VeitConfirmInput } from './confirmInput.js';
import { usePopupContext } from './popupContext.js';
import { useVeitPopupTexts } from './popupTexts.js';

export type VeitConfirmProps = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  message?: ReactNode;
  confirmLabel: string;
  /** Schließt nach Erfolg selbst; ein Fehler (`throw`) hält die Frage offen. Mit `input` kommt die Eingabe mit. */
  onConfirm: (value: string) => unknown;
  /** Löschen und Ähnliches: Knopf in Warnfarbe. */
  destructive?: boolean;
  busy?: boolean;
  /** Eingabefeld: ein Name oder ein Text zum Abtippen. */
  input?: VeitConfirmInput;
};

/** Rückfrage mit „Abbrechen“ und einer Aktion, auf Wunsch mit Eingabe. Zurück im Browser bricht ab. */
export function VeitConfirm({ open, onClose, title, message, confirmLabel, onConfirm, destructive = false, busy = false, input }: VeitConfirmProps) {
  const formId = useId();
  const inputId = useId();
  const [running, setRunning] = useState(false);
  const [value, setValue] = useState('');
  const initialValue = input?.initialValue ?? '';
  useEffect(() => {
    if (open) setValue(initialValue);
  }, [open, initialValue]);
  const locked = busy || running;
  const ready = !locked && (input == null || confirmInputMatches(value, input));

  const run = async (finish: () => void) => {
    if (!ready) return;
    setRunning(true);
    try {
      await onConfirm(value.trim());
      finish();
    } catch {
      // Den Fehler zeigt die App; die Frage bleibt offen.
    } finally {
      setRunning(false);
    }
  };

  return (
    <PopupShell
      open={open}
      onClose={onClose}
      title={title}
      question
      busy={locked}
      footer={<ConfirmActions formId={formId} label={confirmLabel} destructive={destructive} locked={locked} ready={ready} />}
    >
      {message != null ? <div className="text-sm text-muted-foreground">{message}</div> : null}
      <ConfirmForm id={formId} onSubmit={run}>
        {input ? (
          <div className={`flex flex-col gap-1.5 ${message != null ? 'mt-4' : ''}`.trim()}>
            <label htmlFor={inputId} className={input.label ? 'label' : 'sr-only'}>
              {input.label ?? title}
            </label>
            <input
              id={inputId}
              className="input h-11 w-full"
              value={value}
              placeholder={input.placeholder}
              disabled={locked}
              autoFocus
              autoComplete="off"
              autoCapitalize={input.expected != null ? 'off' : undefined}
              spellCheck={input.expected != null ? false : undefined}
              onChange={(event) => setValue(event.target.value)}
            />
          </div>
        ) : null}
      </ConfirmForm>
    </PopupShell>
  );
}

function ConfirmForm({ id, onSubmit, children }: { id: string; onSubmit: (finish: () => void) => Promise<void>; children: ReactNode }) {
  const { finish } = usePopupContext();
  return (
    <form
      id={id}
      onSubmit={(event) => {
        event.preventDefault();
        // React reicht das Ereignis auch an ein Formular weiter, in dem die Rückfrage im Baum steckt.
        event.stopPropagation();
        void onSubmit(finish);
      }}
    >
      {children}
    </form>
  );
}

function ConfirmActions({ formId, label, destructive, locked, ready }: { formId: string; label: string; destructive: boolean; locked: boolean; ready: boolean }) {
  const { dismiss } = usePopupContext();
  const texts = useVeitPopupTexts();
  return (
    <VeitPopupFooter>
      <button type="button" className="btn btn-secondary" disabled={locked} onClick={dismiss}>
        {texts.cancel}
      </button>
      <button type="submit" form={formId} className={`btn ${destructive ? 'btn-destructive' : 'btn-primary'}`} disabled={!ready}>
        {locked ? <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden /> : null}
        {label}
      </button>
    </VeitPopupFooter>
  );
}
