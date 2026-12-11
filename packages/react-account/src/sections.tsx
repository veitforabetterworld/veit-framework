import React, { useState } from 'react';
import { VeitAlert, VeitButton, VeitInput, VeitSettingsSection, VEIT_SETTINGS_ACTIONS } from '@veit/react-controls';
import { VeitConfirmDialog } from '@veit/react-dialog';
import { veitAccountTextsFor, type VeitAccountTexts } from './texts.js';
import type { AccountClient } from './types.js';

/** A section of the account page (`VeitSettingsSection`); `id` is its anchor or route in VeitSectionLayout. */
export function VeitAccountSection({
  title,
  children,
  description,
  icon,
  id,
  actions,
  tone,
  variant,
}: {
  title: React.ReactNode;
  children: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ComponentProps<typeof VeitSettingsSection>['icon'];
  id?: string;
  actions?: React.ReactNode;
  tone?: React.ComponentProps<typeof VeitSettingsSection>['tone'];
  /** @deprecated Alias of `tone`. */
  variant?: React.ComponentProps<typeof VeitSettingsSection>['variant'];
}) {
  return (
    <VeitSettingsSection id={id} title={title} description={description} icon={icon} actions={actions} tone={tone ?? variant}>
      {children}
    </VeitSettingsSection>
  );
}

export function VeitAccountProfileFields({
  firstName,
  lastName,
  firstNameLabel,
  lastNameLabel,
  disabled,
  onFirstNameChange,
  onLastNameChange,
  onNameBlur,
  avatarSlot,
}: {
  firstName: string;
  lastName: string;
  firstNameLabel: string;
  lastNameLabel: string;
  disabled?: boolean;
  onFirstNameChange: (value: string) => void;
  onLastNameChange: (value: string) => void;
  onNameBlur?: () => void;
  avatarSlot?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:gap-5">
      {avatarSlot ? <div className="flex justify-center sm:justify-start">{avatarSlot}</div> : null}
      <div className="min-w-0 flex-1 space-y-3">
        <div>
          <label htmlFor="veit-account-first-name" className="label">
            {firstNameLabel}
          </label>
          <VeitInput
            id="veit-account-first-name"
            type="text"
            value={firstName}
            onChange={(e) => onFirstNameChange(e.target.value)}
            onBlur={() => onNameBlur?.()}
            disabled={disabled}
            autoComplete="given-name"
          />
        </div>
        <div>
          <label htmlFor="veit-account-last-name" className="label">
            {lastNameLabel}
          </label>
          <VeitInput
            id="veit-account-last-name"
            type="text"
            value={lastName}
            onChange={(e) => onLastNameChange(e.target.value)}
            onBlur={() => onNameBlur?.()}
            disabled={disabled}
            autoComplete="family-name"
          />
        </div>
      </div>
    </div>
  );
}

export function VeitAccountEmailField({
  email,
  label,
  hint,
  disabled,
  onChange,
  onBlur,
}: {
  email: string;
  label: string;
  hint?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  onBlur?: () => void;
}) {
  return (
    <VeitAccountSection title={label} description={hint}>
      <VeitInput
        id="veit-account-email"
        type="email"
        value={email}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => onBlur?.()}
        disabled={disabled}
        className="max-w-md"
        autoComplete="email"
      />
    </VeitAccountSection>
  );
}

export type VeitAccountDeletionSectionProps = {
  title?: string;
  description?: React.ReactNode;
  /** Consequences under the description, e.g. a list of affected services. */
  consequences?: React.ReactNode;
  id?: string;
  /**
   * Deletes after a `VeitConfirmDialog` in which the person types `confirmEmail` (Komponentenplan Nr. 44). Throw to
   * show the message in the section.
   */
  onDelete?: () => Promise<void>;
  /** The address to type; without it the dialog asks without typing. */
  confirmEmail?: string;
  /** Text for an error thrown by `onDelete`. */
  errorText?: (error: unknown) => string;
  /** @deprecated Button label of the older API; default "Konto löschen…". */
  confirmLabel?: string;
  /** @deprecated Older API: called on click without a dialog. Use `onDelete`. */
  onRequestDeletion?: () => void;
  busy?: boolean;
  locale?: string;
  texts?: Partial<VeitAccountTexts>;
};

/** Danger zone "Konto löschen" (`tone="danger"`, always last in VeitSectionLayout). */
export function VeitAccountDeletionSection({
  title,
  description,
  consequences,
  id,
  onDelete,
  confirmEmail,
  errorText = (error) => (error instanceof Error ? error.message : String(error)),
  confirmLabel,
  onRequestDeletion,
  busy,
  locale = 'de',
  texts: textOverrides,
}: VeitAccountDeletionSectionProps) {
  const t = veitAccountTextsFor(locale, textOverrides);
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label = confirmLabel ?? (onDelete ? t.deleteAction : t.deleteButton);
  return (
    <VeitSettingsSection id={id} title={title ?? t.deleteTitle} description={description ?? t.deleteDescription} tone="danger">
      {consequences}
      {error ? <VeitAlert variant="error">{error}</VeitAlert> : null}
      <div className={VEIT_SETTINGS_ACTIONS}>
        <VeitButton
          type="button"
          variant="destructive"
          disabled={busy || deleting}
          onClick={() => (onDelete ? setOpen(true) : onRequestDeletion?.())}
        >
          {label}
        </VeitButton>
      </div>
      {onDelete ? (
        <VeitConfirmDialog
          open={open}
          onClose={() => setOpen(false)}
          title={t.deleteTitle}
          message={t.deleteConfirm}
          confirmLabel={t.deleteButton}
          cancelLabel={t.cancel}
          destructive
          disabled={deleting}
          confirmText={confirmEmail ? { label: t.deleteConfirmLabel, expected: confirmEmail, caseInsensitive: true } : undefined}
          onConfirm={async () => {
            setDeleting(true);
            setError(null);
            try {
              await onDelete();
            } catch (err) {
              setError(errorText(err));
            } finally {
              setDeleting(false);
            }
          }}
        />
      ) : null}
    </VeitSettingsSection>
  );
}

/** Optional helper: change password via AccountClient. */
export async function veitAccountChangePassword(
  client: AccountClient,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  await client.changePassword({ currentPassword, newPassword });
}
