import React, { useId, useRef, useState } from 'react';
import { KeyRound } from 'lucide-react';
import {
  VEIT_SETTINGS_ACTIONS,
  VeitAlert,
  VeitButton,
  VeitField,
  VeitListItem,
  VeitList,
  VeitPasswordField,
  VeitSettingsSection,
  VeitStatusBadge,
  veitInputClass,
  type VeitPasswordPolicy,
} from '@veit/react-controls';
import { useManagedOverlayDialog, VeitOverlayActionDialog } from '@veit/react-dialog';
import { veitAccountTextsFor, type VeitAccountTexts } from './texts.js';

/** Older form API: both fields always on the page, state in the host. */
export type VeitAccountPasswordFormProps = {
  title: string;
  currentPasswordLabel: string;
  newPasswordLabel: string;
  currentPassword: string;
  newPassword: string;
  submitting: boolean;
  saveLabel: string;
  showPasswordLabel: string;
  hidePasswordLabel: string;
  onCurrentPasswordChange: (value: string) => void;
  onNewPasswordChange: (value: string) => void;
  onSubmit: (e: React.SyntheticEvent<HTMLFormElement>) => void;
};

/**
 * Row "Passwort · gesetzt · Ändern…" with the change in a dialog (Komponentenplan Nr. 44). Without a password
 * (`hasPassword` false, passkey-only accounts) the row offers "Setzen…": the dialog asks only for the new password.
 */
export type VeitAccountPasswordRowProps = {
  hasPassword: boolean;
  /** Change with the current password. Throw to keep the dialog open (the message is shown in it). */
  onChange?: (input: { currentPassword: string; newPassword: string }) => Promise<void>;
  /** Set a first password (mode „setzen“). Without it accounts without password see no button. */
  onSet?: (input: { newPassword: string }) => Promise<void>;
  /** Rules for the new password (strength and rules under the field). */
  policy?: VeitPasswordPolicy;
  /** Text for an error thrown by `onChange`/`onSet`. */
  errorText?: (error: unknown) => string;
  /** After a successful change or set (e.g. toast, reload of sessions). */
  onDone?: (mode: 'change' | 'set') => void;
  /** Only the row, e.g. inside the security section. */
  embedded?: boolean;
  id?: string;
  title?: string;
  locale?: string;
  texts?: Partial<VeitAccountTexts>;
};

export type VeitAccountPasswordSectionProps = VeitAccountPasswordFormProps | VeitAccountPasswordRowProps;

function isForm(props: VeitAccountPasswordSectionProps): props is VeitAccountPasswordFormProps {
  return 'onSubmit' in props && typeof props.onSubmit === 'function';
}

const defaultErrorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Password of the account. New: a row with status and a dialog (`hasPassword`, `onChange`, `onSet`). The older form
 * (`currentPassword`, `onSubmit` …) still works for one version.
 */
export function VeitAccountPasswordSection(props: VeitAccountPasswordSectionProps) {
  return isForm(props) ? <PasswordForm {...props} /> : <PasswordRow {...props} />;
}

function PasswordForm({
  title,
  currentPasswordLabel,
  newPasswordLabel,
  currentPassword,
  newPassword,
  submitting,
  saveLabel,
  onCurrentPasswordChange,
  onNewPasswordChange,
  onSubmit,
  showPasswordLabel,
  hidePasswordLabel,
}: VeitAccountPasswordFormProps) {
  return (
    <VeitSettingsSection title={title}>
      <form noValidate onSubmit={onSubmit} className="max-w-md space-y-3">
        <div>
          <label className="label">{currentPasswordLabel}</label>
          <VeitPasswordField
            showPasswordLabel={showPasswordLabel}
            hidePasswordLabel={hidePasswordLabel}
            value={currentPassword}
            onChange={(e) => onCurrentPasswordChange(e.target.value)}
            autoComplete="current-password"
            className={veitInputClass}
          />
        </div>
        <div>
          <label className="label">{newPasswordLabel}</label>
          <VeitPasswordField
            showPasswordLabel={showPasswordLabel}
            hidePasswordLabel={hidePasswordLabel}
            value={newPassword}
            onChange={(e) => onNewPasswordChange(e.target.value)}
            autoComplete="new-password"
            className={veitInputClass}
          />
        </div>
        {(currentPassword.length > 0 || newPassword.length > 0) && (
          <div className={VEIT_SETTINGS_ACTIONS}>
            <VeitButton type="submit" disabled={submitting}>
              {saveLabel}
            </VeitButton>
          </div>
        )}
      </form>
    </VeitSettingsSection>
  );
}

function PasswordRow({
  hasPassword,
  onChange,
  onSet,
  policy,
  errorText = defaultErrorText,
  onDone,
  embedded = false,
  id,
  title,
  locale = 'de',
  texts: textOverrides,
}: VeitAccountPasswordRowProps) {
  const t = veitAccountTextsFor(locale, textOverrides);
  const dialog = useManagedOverlayDialog();
  const dismissRef = useRef<(() => void) | null>(null);
  const formId = useId();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mode: 'change' | 'set' = hasPassword ? 'change' : 'set';
  const canAct = mode === 'change' ? onChange != null : onSet != null;

  const open = () => {
    setCurrent('');
    setNext('');
    setError(null);
    dialog.show();
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || next.length === 0 || (mode === 'change' && current.length === 0)) return;
    setBusy(true);
    setError(null);
    try {
      if (mode === 'change') await onChange!({ currentPassword: current, newPassword: next });
      else await onSet!({ newPassword: next });
      dismissRef.current?.();
      onDone?.(mode);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const row = (
    <VeitList>
      <VeitListItem
        as="li"
        leading={
          <span className="inline-flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground" aria-hidden>
            <KeyRound className="size-4" />
          </span>
        }
        title={t.passwordRowTitle}
        badge={
          <VeitStatusBadge variant={hasPassword ? 'neutral' : 'warning'} size="sm">
            {hasPassword ? t.passwordStateSet : t.passwordStateUnset}
          </VeitStatusBadge>
        }
        meta={mode === 'set' ? t.passwordSetHint : t.passwordRowHint}
        trailing={
          canAct ? (
            <VeitButton type="button" variant={mode === 'set' ? 'primary' : 'secondary'} size="sm" onClick={open}>
              {mode === 'change' ? t.passwordChangeAction : t.passwordSetAction}
            </VeitButton>
          ) : undefined
        }
      />
    </VeitList>
  );

  const dialogNode = canAct ? (
    <VeitOverlayActionDialog
      binding={dialog.binding}
      dismissRef={dismissRef}
      title={mode === 'change' ? t.passwordChangeTitle : t.passwordSetTitle}
      description={mode === 'set' ? t.passwordSetHint : undefined}
      closeAriaLabel={t.cancel}
      variant="responsive"
      size="sm"
      unsavedChangesConfirm={null}
      footerProps={{
        busy,
        cancelLabel: t.cancel,
        saveLabel: mode === 'change' ? t.passwordChangeTitle : t.passwordSetTitle,
        submitFormId: formId,
        saveDisabled: next.length === 0 || (mode === 'change' && current.length === 0),
      }}
    >
      <form id={formId} noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
        {error ? <VeitAlert variant="error">{error}</VeitAlert> : null}
        {mode === 'change' ? (
          <VeitField label={t.currentPassword} htmlFor={`${formId}-current`}>
            <VeitPasswordField
              id={`${formId}-current`}
              showPasswordLabel={t.showPassword}
              hidePasswordLabel={t.hidePassword}
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              autoComplete="current-password"
              autoFocus
              className={veitInputClass}
            />
          </VeitField>
        ) : null}
        <VeitField label={t.newPassword} htmlFor={`${formId}-new`}>
          <VeitPasswordField
            id={`${formId}-new`}
            showPasswordLabel={t.showPassword}
            hidePasswordLabel={t.hidePassword}
            value={next}
            onChange={(e) => setNext(e.target.value)}
            autoComplete="new-password"
            autoFocus={mode === 'set'}
            policy={policy}
            locale={locale}
            className={veitInputClass}
          />
        </VeitField>
      </form>
    </VeitOverlayActionDialog>
  ) : null;

  if (embedded) {
    return (
      <div id={id}>
        {row}
        {dialogNode}
      </div>
    );
  }
  return (
    <VeitSettingsSection id={id} title={title ?? t.passwordTitle} icon={KeyRound}>
      {row}
      {dialogNode}
    </VeitSettingsSection>
  );
}
