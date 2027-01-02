import { Trash2 } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { VeitAlert } from '../controls/VeitContent.js';
import { VeitButton, VeitIconButton } from '../controls/VeitButton.js';
import { VeitField } from '../controls/VeitField.js';
import { VeitText } from '../core/VeitText.js';
import { useErrorText, useVeitTexts } from '../core/VeitUiProvider.js';
import { confirmInputMatches, type VeitConfirmInput } from './confirmInput.js';
import { PopupShell, useVeitPopup, useVeitPopupDirty, type PopupShellProps } from './PopupShell.js';

export type VeitConfirmProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  message?: string;
  confirmLabel: string;
  /** Schließt nach Erfolg selbst; ein Fehler (`throw`) hält die Frage offen, die App zeigt ihn. */
  onConfirm: (value: string) => unknown;
  destructive?: boolean;
  /** „Abbrechen“ anders beschriften. */
  cancelLabel?: string;
  /** Eingabefeld: ein Name oder ein Text zum Abtippen. */
  input?: VeitConfirmInput;
};

type SetFailure = (failure: { cause: unknown } | null) => void;

/** Was eine Aktion des Popups geworfen hat, als Satz; beim nächsten Öffnen weg. */
function useFailure(open: boolean): [string | null, SetFailure] {
  const errorText = useErrorText();
  const [failure, setFailure] = useState<{ cause: unknown } | null>(null);
  const [shown, setShown] = useState(open);
  if (shown !== open) {
    setShown(open);
    setFailure(null);
  }
  return [failure && errorText ? errorText(failure.cause) : null, setFailure];
}

/** Rückfrage mit „Abbrechen“ und einer Aktion, auf Wunsch mit Eingabe. */
export function VeitConfirm({ open, onClose, title, message, ...rest }: VeitConfirmProps) {
  const [busy, setBusy] = useState(false);
  const [value, setValue] = useState(rest.input?.initialValue ?? '');
  const [failure, setFailure] = useFailure(open);
  const [shown, setShown] = useState(open);
  if (shown !== open) {
    setShown(open);
    setValue(rest.input?.initialValue ?? '');
  }
  return (
    <PopupShell open={open} onClose={onClose} title={title} busy={busy} footer={<ConfirmActions {...rest} value={value} busy={busy} setBusy={setBusy} setFailure={setFailure} />}>
      {failure ? <VeitAlert>{failure}</VeitAlert> : null}
      {message ? <VeitText tone="muted">{message}</VeitText> : null}
      {rest.input ? (
        <VeitField label={rest.input.label ?? title} labelHidden={!rest.input.label} placeholder={rest.input.placeholder} value={value} onChangeText={setValue} autoFocus autoCapitalize={rest.input.expected != null ? 'none' : undefined} autoCorrect={rest.input.expected == null} />
      ) : null}
    </PopupShell>
  );
}

function ConfirmActions({ confirmLabel, cancelLabel, onConfirm, destructive, input, value, busy, setBusy, setFailure }: Omit<VeitConfirmProps, 'open' | 'onClose' | 'title' | 'message'> & { value: string; busy: boolean; setBusy: (busy: boolean) => void; setFailure: SetFailure }) {
  const texts = useVeitTexts();
  const { dismiss, finish } = useVeitPopup();
  const run = async () => {
    setBusy(true);
    setFailure(null);
    try {
      await onConfirm(value.trim());
      finish();
    } catch (cause) {
      setFailure({ cause });
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <View style={{ flex: 1 }} />
      <VeitButton variant="secondary" title={cancelLabel ?? texts.cancel} onPress={dismiss} disabled={busy} />
      <VeitButton variant={destructive ? 'destructive' : 'primary'} title={confirmLabel} onPress={() => void run()} busy={busy} disabled={input != null && !confirmInputMatches(value, input)} />
    </>
  );
}

export type VeitPopupSave = {
  /** Standard „Speichern“. */
  label?: string;
  disabled?: boolean;
  /** Das Popup schließt nach Erfolg selbst; ein Fehler (`throw`) hält es offen und steht mit `errorText` der App unter dem Titel. */
  onSave: () => unknown;
};
export type VeitPopupRemove = {
  label?: string;
  onRemove: () => unknown;
  disabled?: boolean;
  confirm?: { title: string; message?: string; confirmLabel?: string };
};

export type VeitPopupProps = Omit<PopupShellProps, 'footer' | 'askUnsaved'> & {
  /** Fehlermeldung unter dem Titel; bleibt beim Scrollen stehen. */
  error?: string | null;
  /** Ungespeicherte Änderungen: Schließen fragt nach. Ohne Angabe ist Speichern immer möglich (Anlegen). */
  dirty?: boolean;
  save?: VeitPopupSave;
  remove?: VeitPopupRemove;
  /** Eigene Knöpfe statt „Speichern“. */
  actions?: ReactNode;
};

/** Das eine Popup des Frameworks, siehe `PopupShell`. Mit `save` stehen „Abbrechen“ und „Speichern“ unten. */
export function VeitPopup({ error, dirty, save, remove, actions, busy = false, subheader, children, ...shell }: VeitPopupProps) {
  const texts = useVeitTexts();
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useFailure(shell.open);
  const locked = busy || saving;
  const message = failure ?? error;
  return (
    <PopupShell
      {...shell}
      busy={locked}
      subheader={
        message || subheader ? (
          <>
            {message ? <VeitAlert>{message}</VeitAlert> : null}
            {subheader}
          </>
        ) : undefined
      }
      footer={save || remove || actions ? <PopupActions {...{ dirty, save, remove, actions }} busy={locked} saving={saving} setSaving={setSaving} setFailure={setFailure} /> : undefined}
      askUnsaved={({ open, keep, discard }) => (
        <VeitConfirm open={open} onClose={keep} title={texts.unsavedTitle} message={texts.unsavedMessage} cancelLabel={texts.unsavedKeep} confirmLabel={texts.unsavedDiscard} destructive onConfirm={discard} />
      )}
    >
      <PopupDirty dirty={dirty === true} />
      {children}
    </PopupShell>
  );
}

function PopupDirty({ dirty }: { dirty: boolean }) {
  useVeitPopupDirty(dirty);
  return null;
}

function PopupActions({ dirty, save, remove, actions, busy, saving, setSaving, setFailure }: Pick<VeitPopupProps, 'dirty' | 'save' | 'remove' | 'actions'> & { busy: boolean; saving: boolean; setSaving: (saving: boolean) => void; setFailure: SetFailure }) {
  const texts = useVeitTexts();
  const { dismiss, finish } = useVeitPopup();
  const [asking, setAsking] = useState(false);
  const run = async (action: () => unknown) => {
    setSaving(true);
    setFailure(null);
    try {
      await action();
      finish();
    } catch (cause) {
      setFailure({ cause });
    } finally {
      setSaving(false);
    }
  };
  const removeLabel = remove?.label ?? texts.delete;
  return (
    <>
      {remove ? <VeitIconButton icon={Trash2} label={removeLabel} disabled={busy || remove.disabled} onPress={() => (remove.confirm ? setAsking(true) : void run(remove.onRemove))} /> : null}
      <View style={{ flex: 1 }} />
      {save || actions ? <VeitButton variant="secondary" title={texts.cancel} onPress={dismiss} disabled={busy} /> : null}
      {save ? <VeitButton title={save.label ?? texts.save} busy={saving} disabled={busy || save.disabled || dirty === false} onPress={() => void run(save.onSave)} /> : null}
      {actions}
      {remove?.confirm ? (
        <VeitConfirm
          open={asking}
          onClose={() => setAsking(false)}
          title={remove.confirm.title}
          message={remove.confirm.message}
          confirmLabel={remove.confirm.confirmLabel ?? removeLabel}
          destructive
          onConfirm={async () => {
            await remove.onRemove();
            finish();
          }}
        />
      ) : null}
    </>
  );
}
