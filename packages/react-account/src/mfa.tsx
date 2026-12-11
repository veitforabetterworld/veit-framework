import React, { useId, useRef, useState } from 'react';
import { Mail, ShieldCheck, Smartphone } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  VEIT_SETTINGS_ACTIONS,
  VeitAlert,
  VeitButton,
  VeitCodeInput,
  VeitField,
  VeitList,
  VeitListItem,
  VeitPasswordField,
  VeitSettingsSection,
  VeitStatusBadge,
  VeitStepper,
  veitInputClass,
} from '@veit/react-controls';
import {
  VeitConfirmDialog,
  VeitOverlayActionDialog,
  VeitWizardDialog,
  useManagedOverlayDialog,
  useManagedOverlayDialogBinding,
} from '@veit/react-dialog';
import { veitAccountFormat, veitAccountTextsFor, type VeitAccountTexts } from './texts.js';
import type { AccountMfaStatus } from './types.js';

/** Setup of a method before it is on: QR code + code (`totp`) or a code sent by mail (`code`). */
export type VeitAccountMfaSetup =
  | {
      kind: 'totp';
      start: () => Promise<{ otpauthUri: string; secretBase32: string }>;
      confirm: (code: string) => Promise<void>;
    }
  | {
      kind: 'code';
      /** Sends the code (e.g. by e-mail). */
      start: () => Promise<void>;
      confirm: (code: string) => Promise<void>;
      /** e.g. "Wir haben dir einen Code per E-Mail geschickt." */
      hint?: string;
    };

/** One second factor in the list. */
export type VeitAccountMfaMethodItem = {
  id: string;
  /** Default icon, name and hint for the known methods. */
  kind?: 'totp' | 'email';
  label?: string;
  hint?: string;
  icon?: React.ReactNode;
  enabled: boolean;
  /** Cannot be turned on now (e.g. e-mail not confirmed). */
  unavailable?: boolean;
  /** Turn on in one step (no setup). */
  onEnable?: () => Promise<void>;
  /** Turn on with a setup dialog (wins over `onEnable`). */
  setup?: VeitAccountMfaSetup;
  /** Turn off after a confirmation; with `disableNeedsPassword` the dialog asks for the password. */
  onDisable?: (password?: string) => Promise<void>;
  disableNeedsPassword?: boolean;
};

/** Several methods as a list (Komponentenplan Nr. 44). */
export type VeitAccountMfaListProps = {
  methods: readonly VeitAccountMfaMethodItem[];
  /** `null`/`true` while loading. */
  loading?: boolean;
  id?: string;
  title?: string;
  description?: React.ReactNode;
  /** Text for an error thrown by a handler. */
  errorText?: (error: unknown) => string;
  /** After a method was turned on or off (e.g. reload the status). */
  onChanged?: () => void | Promise<void>;
  /** Only the list, e.g. inside the security section. */
  embedded?: boolean;
  locale?: string;
  texts?: Partial<VeitAccountTexts>;
};

/** Older single-method API (status + password to turn off + setup slot). */
export type VeitAccountMfaLegacyProps = {
  title: string;
  description?: string;
  loading: boolean;
  loadingLabel: string;
  status: AccountMfaStatus | null;
  activeLabel: string;
  methodEmailLabel: string;
  methodTotpLabel: string;
  disablePasswordLabel: string;
  disableSubmitLabel: string;
  disablePassword: string;
  onDisablePasswordChange: (value: string) => void;
  onDisable: (e: React.SyntheticEvent<HTMLFormElement>) => void;
  setupSlot?: React.ReactNode;
  submitting?: boolean;
  showPasswordLabel?: string;
  hidePasswordLabel?: string;
};

export type VeitAccountMfaSectionProps = VeitAccountMfaListProps | VeitAccountMfaLegacyProps;

const defaultErrorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Two-factor sign-in. New: `methods` as rows (method, status, Einschalten/Ausschalten/Einrichten); the authenticator
 * app is set up in a `VeitWizardDialog` (QR code, then `VeitCodeInput`), turning off asks first. The older API
 * (`status`, `setupSlot`, `onDisable` form) still works for one version.
 */
export function VeitAccountMfaSection(props: VeitAccountMfaSectionProps) {
  return 'methods' in props ? <MfaList {...props} /> : <MfaLegacy {...props} />;
}

function MfaLegacy({
  title,
  description,
  loading,
  loadingLabel,
  status,
  activeLabel,
  methodEmailLabel,
  methodTotpLabel,
  disablePasswordLabel,
  disableSubmitLabel,
  disablePassword,
  onDisablePasswordChange,
  onDisable,
  setupSlot,
  submitting,
  showPasswordLabel = 'Show',
  hidePasswordLabel = 'Hide',
}: VeitAccountMfaLegacyProps) {
  return (
    <VeitSettingsSection title={title} description={description}>
      {loading || !status ? (
        <p className="muted">{loadingLabel}</p>
      ) : status.mfaEnabled ? (
        <div className="space-y-4">
          <p className="text-sm text-foreground">
            {activeLabel}{' '}
            <span className="font-medium">{status.mfaMethod === 'email' ? methodEmailLabel : methodTotpLabel}</span>
          </p>
          <form onSubmit={onDisable} className="max-w-md space-y-3">
            <div>
              <label className="label">{disablePasswordLabel}</label>
              <VeitPasswordField
                showPasswordLabel={showPasswordLabel}
                hidePasswordLabel={hidePasswordLabel}
                value={disablePassword}
                onChange={(e) => onDisablePasswordChange(e.target.value)}
                autoComplete="current-password"
                className={veitInputClass}
              />
            </div>
            <div className={VEIT_SETTINGS_ACTIONS}>
              <VeitButton type="submit" variant="destructive" disabled={submitting}>
                {disableSubmitLabel}
              </VeitButton>
            </div>
          </form>
        </div>
      ) : (
        (setupSlot ?? null)
      )}
    </VeitSettingsSection>
  );
}

type Wizard =
  | { method: VeitAccountMfaMethodItem; kind: 'totp'; step: 'scan' | 'code'; otpauthUri: string; secretBase32: string }
  | { method: VeitAccountMfaMethodItem; kind: 'code'; step: 'code' };

function MfaList({
  methods,
  loading = false,
  id,
  title,
  description,
  errorText = defaultErrorText,
  onChanged,
  embedded = false,
  locale = 'de',
  texts: textOverrides,
}: VeitAccountMfaListProps) {
  const t = veitAccountTextsFor(locale, textOverrides);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [wizard, setWizard] = useState<Wizard | null>(null);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [turningOff, setTurningOff] = useState<VeitAccountMfaMethodItem | null>(null);
  const pendingOff = useRef<VeitAccountMfaMethodItem | null>(null);
  const [password, setPassword] = useState('');
  const passwordDialog = useManagedOverlayDialog();
  const passwordDismiss = useRef<(() => void) | null>(null);
  const passwordFormId = useId();
  const wizardBinding = useManagedOverlayDialogBinding(wizard != null, () => setWizard(null));

  const labelOf = (m: VeitAccountMfaMethodItem) =>
    m.label ?? (m.kind === 'email' ? t.mfaMethodEmail : m.kind === 'totp' ? t.mfaMethodTotp : m.id);
  const hintOf = (m: VeitAccountMfaMethodItem) =>
    m.hint ?? (m.kind === 'email' ? t.mfaEmailRowHint : m.kind === 'totp' ? t.mfaTotpHint : undefined);
  const iconOf = (m: VeitAccountMfaMethodItem) =>
    m.icon ?? (m.kind === 'email' ? <Mail className="size-4" /> : <Smartphone className="size-4" />);

  const run = async (methodId: string, action: () => Promise<void>): Promise<boolean> => {
    setBusyId(methodId);
    setError(null);
    try {
      await action();
      await onChanged?.();
      return true;
    } catch (err) {
      setError(errorText(err));
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const turnOn = (m: VeitAccountMfaMethodItem) => {
    const setup = m.setup;
    if (setup?.kind === 'totp') {
      void run(m.id, async () => {
        const started = await setup.start();
        setCode('');
        setCodeError(null);
        setWizard({ method: m, kind: 'totp', step: 'scan', ...started });
      });
      return;
    }
    if (setup?.kind === 'code') {
      void run(m.id, async () => {
        await setup.start();
        setCode('');
        setCodeError(null);
        setWizard({ method: m, kind: 'code', step: 'code' });
      });
      return;
    }
    if (m.onEnable) void run(m.id, m.onEnable);
  };

  const turnOff = (m: VeitAccountMfaMethodItem) => {
    pendingOff.current = m;
    if (m.disableNeedsPassword) {
      setPassword('');
      setTurningOff(m);
      passwordDialog.show();
    } else {
      setTurningOff(m);
    }
  };

  const confirmCode = async (value: string) => {
    const w = wizard;
    if (!w || value.length < 6 || busyId) return;
    setBusyId(w.method.id);
    setCodeError(null);
    try {
      await w.method.setup!.confirm(value);
      setWizard(null);
      await onChanged?.();
    } catch (err) {
      setCodeError(errorText(err));
    } finally {
      setBusyId(null);
    }
  };

  const list = (
    <>
      {error ? <VeitAlert variant="error">{error}</VeitAlert> : null}
      {loading ? (
        <p className="m-0 text-sm text-muted-foreground">{t.loading}</p>
      ) : (
        <VeitList className="divide-y divide-border/60">
          {methods.map((m) => {
            const canOn = !m.enabled && !m.unavailable && (m.setup != null || m.onEnable != null);
            const canOff = m.enabled && m.onDisable != null;
            return (
              <VeitListItem
                key={m.id}
                leading={
                  <span className="inline-flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground" aria-hidden>
                    {iconOf(m)}
                  </span>
                }
                title={labelOf(m)}
                badge={
                  <VeitStatusBadge variant={m.enabled ? 'success' : 'neutral'} size="sm">
                    {m.enabled ? t.mfaStateOn : t.mfaStateOff}
                  </VeitStatusBadge>
                }
                meta={hintOf(m)}
                trailing={
                  canOn ? (
                    <VeitButton type="button" size="sm" disabled={busyId != null} onClick={() => turnOn(m)}>
                      {t.mfaTurnOn}
                    </VeitButton>
                  ) : canOff ? (
                    <VeitButton type="button" size="sm" variant="secondary" disabled={busyId != null} onClick={() => turnOff(m)}>
                      {t.mfaTurnOff}
                    </VeitButton>
                  ) : undefined
                }
              />
            );
          })}
        </VeitList>
      )}
    </>
  );

  const stepIds = wizard?.kind === 'totp' ? (['scan', 'code'] as const) : (['code'] as const);
  const stepLabels = { scan: t.mfaStepScan, code: t.mfaStepCode };
  const wizardBusy = wizard != null && busyId === wizard.method.id;

  const dialogs = (
    <>
      <VeitWizardDialog
        binding={wizardBinding}
        title={wizard?.kind === 'totp' ? t.mfaSetupTitle : wizard ? labelOf(wizard.method) : ''}
        closeLabel={t.cancel}
        closeAriaLabel={t.cancel}
        busy={wizardBusy}
        variant="responsive"
        size="sm"
        unsavedChangesConfirm={null}
        stepper={
          wizard?.kind === 'totp' ? (
            <VeitStepper
              steps={stepIds.map((s) => ({ id: s, label: stepLabels[s] }))}
              value={wizard.step}
              locale={locale}
            />
          ) : undefined
        }
        onBack={wizard?.kind === 'totp' && wizard.step === 'code' ? () => setWizard({ ...wizard, step: 'scan' }) : undefined}
        backLabel={t.mfaBack}
        trailing={
          wizard?.step === 'scan' ? (
            <VeitButton type="button" onClick={() => wizard.kind === 'totp' && setWizard({ ...wizard, step: 'code' })}>
              {t.mfaNext}
            </VeitButton>
          ) : (
            <VeitButton type="button" disabled={code.length < 6 || wizardBusy} onClick={() => void confirmCode(code)}>
              {t.mfaConfirm}
            </VeitButton>
          )
        }
      >
        {wizard?.kind === 'totp' && wizard.step === 'scan' ? (
          <div className="flex flex-col gap-4">
            <p className="m-0 text-sm text-muted-foreground">{t.mfaScanHint}</p>
            <div className="flex justify-center">
              <span className="rounded-xl bg-white p-2">
                <QRCodeSVG className="block" value={wizard.otpauthUri} size={180} level="M" marginSize={2} />
              </span>
            </div>
            <p className="m-0 break-all font-mono text-xs text-muted-foreground">
              {t.mfaSecret}: {wizard.secretBase32}
            </p>
          </div>
        ) : wizard ? (
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              void confirmCode(code);
            }}
          >
            <p className="m-0 text-sm text-muted-foreground">
              {wizard.kind === 'code' ? (wizard.method.setup?.kind === 'code' ? (wizard.method.setup.hint ?? t.mfaEmailHint) : t.mfaEmailHint) : t.mfaScanHint}
            </p>
            {codeError ? <VeitAlert variant="error">{codeError}</VeitAlert> : null}
            <VeitCodeInput
              value={code}
              onChange={setCode}
              onComplete={(value) => void confirmCode(value)}
              label={t.mfaCode}
              autoFocus
              invalid={codeError != null}
              disabled={wizardBusy}
            />
          </form>
        ) : null}
      </VeitWizardDialog>

      <VeitConfirmDialog
        open={turningOff != null && !turningOff.disableNeedsPassword}
        onClose={() => setTurningOff(null)}
        title={turningOff ? veitAccountFormat(t.mfaTurnOffTitle, { method: labelOf(turningOff) }) : ''}
        message={t.mfaTurnOffMessage}
        confirmLabel={t.mfaTurnOff}
        cancelLabel={t.cancel}
        destructive
        onConfirm={async () => {
          const m = pendingOff.current;
          pendingOff.current = null;
          if (m?.onDisable) await run(m.id, () => m.onDisable!());
        }}
      />

      <VeitOverlayActionDialog
        binding={passwordDialog.binding}
        dismissRef={passwordDismiss}
        title={turningOff ? veitAccountFormat(t.mfaTurnOffTitle, { method: labelOf(turningOff) }) : ''}
        description={t.mfaTurnOffMessage}
        closeAriaLabel={t.cancel}
        variant="responsive"
        size="sm"
        unsavedChangesConfirm={null}
        footerProps={{
          busy: busyId != null,
          cancelLabel: t.cancel,
          saveLabel: t.mfaTurnOff,
          submitFormId: passwordFormId,
          saveDisabled: password.length === 0,
        }}
      >
        <form
          id={passwordFormId}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            const m = pendingOff.current;
            if (!m?.onDisable || password.length === 0) return;
            void run(m.id, () => m.onDisable!(password)).then((ok) => {
              if (ok) {
                pendingOff.current = null;
                passwordDismiss.current?.();
              }
            });
          }}
        >
          {error ? <VeitAlert variant="error">{error}</VeitAlert> : null}
          <VeitField label={t.mfaDisablePassword} htmlFor={`${passwordFormId}-pw`}>
            <VeitPasswordField
              id={`${passwordFormId}-pw`}
              showPasswordLabel={t.showPassword}
              hidePasswordLabel={t.hidePassword}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              autoFocus
              className={veitInputClass}
            />
          </VeitField>
        </form>
      </VeitOverlayActionDialog>
    </>
  );

  if (embedded) {
    return (
      <div id={id} className="flex flex-col gap-2">
        {list}
        {dialogs}
      </div>
    );
  }
  return (
    <VeitSettingsSection id={id} title={title ?? t.mfaTitle} description={description ?? t.mfaDescription} icon={ShieldCheck}>
      {list}
      {dialogs}
    </VeitSettingsSection>
  );
}
