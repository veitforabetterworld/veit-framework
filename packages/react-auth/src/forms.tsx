import React, { useEffect, useMemo, useState } from 'react';
import {
  VeitAlert,
  VeitButton,
  VeitCheckbox,
  VeitCodeInput,
  VeitField,
  VeitInput,
  VeitPasswordField,
  veitInputClass,
} from '@veit/react-controls';
import { PASSWORD_MIN_LENGTH } from '@veit/password-policy/types';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from './AuthContext.js';
import { useRedirectIfAuthenticated } from './useRedirectIfAuthenticated.js';
import { resolvePostLoginPath } from './postLoginPath.js';
import { VeitAuthLayout, veitAuthLinkClass, type VeitAuthFrame } from './VeitAuthLayout.js';
import { VEIT_AUTH_CODE_LENGTH, VEIT_AUTH_RESEND_COOLDOWN_SECONDS } from './veitAuthLayoutTexts.js';

type TFunction = (key: string) => string;

/** Regeln für neue Passwörter, dieselben wie auf dem Server (`@veit/password-policy`). */
const NEW_PASSWORD_POLICY = { minLength: PASSWORD_MIN_LENGTH } as const;

/** Gemeinsame Props des Rahmens aller Formulare. */
type FrameProps = {
  /**
   * Kopfzeile, Ziel, Rechtstexte und Sprache des Rahmens (`VeitAuthLayout`). Für jede Anmeldeseite eines Hosts gleich,
   * meist einmal als Konstante gebaut.
   */
  frame?: VeitAuthFrame;
  /** @deprecated `frame.brand` (Marke in der Kopfzeile); wird genutzt, solange `frame.brand` fehlt. */
  renderLogo?: () => React.ReactNode;
  /** @deprecated Der Rahmen hat den Sprunglink selbst (`VeitSkipToMain`); wird ignoriert. */
  renderSkipToMain?: () => React.ReactNode;
};

function frameProps({ frame, renderLogo }: FrameProps): VeitAuthFrame {
  return { ...frame, brand: frame?.brand ?? renderLogo?.() };
}

/** Wartezeit des Erneut-senden-Knopfs: erst nach dem ersten Senden. */
function resendCooldown(sent: boolean): number | undefined {
  return sent ? VEIT_AUTH_RESEND_COOLDOWN_SECONDS : undefined;
}

export function LoginForm<User>({
  t,
  parseError,
  onSendMfaEmailCode,
  renderFooter,
  afterLoginPath = '/',
  ...frameRest
}: FrameProps & {
  /** Where to go after login when neither router state nor ?next= names a page. */
  afterLoginPath?: string;
  t: TFunction;
  parseError: (error: unknown) => string;
  onSendMfaEmailCode?: (token: string) => Promise<string | null>;
  /** Unter der Karte (z. B. Links zu Registrierung / Passwort vergessen). */
  renderFooter?: () => React.ReactNode;
}) {
  const frame = frameProps(frameRest);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [verifiedMessage, setVerifiedMessage] = useState<'success' | 'invalid' | null>(null);
  const { login, completeMfaLogin } = useAuth<User>();
  // Already signed in: same target as after a login (state, ?next=, afterLoginPath).
  const blockGuestPage = useRedirectIfAuthenticated<User>(afterLoginPath);
  const [mfaStep, setMfaStep] = useState(false);
  const [mfaToken, setMfaToken] = useState('');
  const [mfaMethods, setMfaMethods] = useState<string[]>([]);
  const [mfaCode, setMfaCode] = useState('');
  const [mfaEmailHint, setMfaEmailHint] = useState<string | null>(null);
  const [mfaEmailSent, setMfaEmailSent] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const returnPath = resolvePostLoginPath(
    (location.state as { from?: unknown })?.from,
    searchParams.get('next'),
    afterLoginPath,
  );

  useEffect(() => {
    const v = searchParams.get('verified');
    if (v === 'success' || v === 'invalid') {
      setVerifiedMessage(v);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('verified');
          return next;
        },
        { replace: true },
      );
    }
  }, [searchParams, setSearchParams]);

  const run = async (work: () => Promise<void>) => {
    if (submitting) return;
    setError(null);
    setMfaEmailHint(null);
    setSubmitting(true);
    try {
      await work();
    } catch (err) {
      setError(parseError(err));
    } finally {
      setSubmitting(false);
    }
  };

  /** Zweiter Schritt; auch direkt aus `onComplete` des Code-Felds (dort ist der neue Code noch nicht im State). */
  const verifyCode = (code: string) =>
    run(async () => {
      if (code.length !== VEIT_AUTH_CODE_LENGTH) {
        setError(t('auth.mfa_invalid'));
        return;
      }
      await completeMfaLogin(mfaToken, code);
      navigate(returnPath, { replace: true });
    });

  const submit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (mfaStep) {
      void verifyCode(mfaCode);
      return;
    }
    void run(async () => {
      const res = await login(email, password);
      if (res.needsMfa) {
        setMfaToken(res.mfaToken);
        setMfaMethods(res.mfaMethods);
        setMfaStep(true);
        setMfaCode('');
        setMfaEmailSent(false);
        return;
      }
      navigate(returnPath, { replace: true });
    });
  };

  const sendMfaEmailCode = async () => {
    if (!onSendMfaEmailCode) return;
    setError(null);
    setMfaEmailHint(null);
    setSubmitting(true);
    try {
      const key = await onSendMfaEmailCode(mfaToken);
      setMfaEmailHint(key ? t(key) : t('auth.mfa_email_sent'));
      setMfaEmailSent(true);
    } catch (err) {
      setError(parseError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const backToPassword = () => {
    setMfaStep(false);
    setMfaCode('');
    setError(null);
    setMfaEmailHint(null);
  };

  if (blockGuestPage) {
    return <VeitAuthLayout {...frame} title={t('auth.login')} loading={{ label: t('common.loading') }} />;
  }

  return (
    <VeitAuthLayout
      {...frame}
      title={mfaStep ? t('auth.mfa_login_title') : t('auth.login')}
      identity={mfaStep && email ? { label: email, onChange: backToPassword } : null}
      error={error}
      notice={mfaEmailHint ?? (verifiedMessage === 'success' ? t('auth.verification_success') : null)}
      footer={renderFooter?.()}
    >
      {verifiedMessage === 'invalid' ? <VeitAlert variant="warning">{t('auth.verification_invalid')}</VeitAlert> : null}
      <form onSubmit={submit} className="flex flex-col gap-4">
        {!mfaStep ? (
          <>
            <VeitField label={t('account.email')} htmlFor="login-email">
              <VeitInput
                id="login-email"
                type="text"
                inputMode="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="username"
              />
            </VeitField>
            <VeitField label={t('account.password')} htmlFor="login-password">
              <VeitPasswordField
                id="login-password"
                showPasswordLabel={t('common.show_password')}
                hidePasswordLabel={t('common.hide_password')}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={1}
                autoComplete="current-password"
                className={veitInputClass}
              />
            </VeitField>
          </>
        ) : (
          <>
            <p className="m-0 text-sm text-muted-foreground">{t('auth.mfa_login_hint')}</p>
            <VeitCodeInput
              id="mfa-code"
              label={t('auth.mfa_code_label')}
              length={VEIT_AUTH_CODE_LENGTH}
              groupAfter={3}
              autoFocus
              value={mfaCode}
              onChange={setMfaCode}
              onComplete={(code) => void verifyCode(code)}
              disabled={submitting}
            />
            {mfaMethods.includes('email') && onSendMfaEmailCode ? (
              <VeitButton
                variant="secondary"
                className="w-full"
                disabled={submitting}
                cooldownSeconds={resendCooldown(mfaEmailSent)}
                locale={frame.locale}
                onClick={() => void sendMfaEmailCode()}
              >
                {t('auth.mfa_send_code_email')}
              </VeitButton>
            ) : null}
          </>
        )}
        <VeitButton type="submit" className="w-full" disabled={submitting}>
          {mfaStep ? t('auth.mfa_verify') : t('auth.login')}
        </VeitButton>
      </form>
    </VeitAuthLayout>
  );
}

export function RegisterForm<User>({
  t,
  parseError,
  onSuggestPassword,
  renderPrivacyConsent,
  renderFooter,
  afterRegisterPath = '/',
  ...frameRest
}: FrameProps & {
  /** Where to go after registering when neither router state nor ?next= names a page. */
  afterRegisterPath?: string;
  t: TFunction;
  parseError: (error: unknown) => string;
  onSuggestPassword?: () => Promise<string>;
  /**
   * Eigene Einwilligung. Ohne: `VeitCheckbox` „Ich habe die Datenschutzerklärung gelesen …“ mit Link auf
   * `frame.legal.privacyUrl`.
   */
  renderPrivacyConsent?: (checked: boolean, onCheckedChange: (next: boolean) => void) => React.ReactNode;
  renderFooter?: () => React.ReactNode;
}) {
  const frame = frameProps(frameRest);
  const { register } = useAuth<User>();
  const blockGuestPage = useRedirectIfAuthenticated<User>(afterRegisterPath);
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const returnPath = resolvePostLoginPath(
    (location.state as { from?: unknown })?.from,
    searchParams.get('next'),
    afterRegisterPath,
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [agreePrivacy, setAgreePrivacy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [suggestingPassword, setSuggestingPassword] = useState(false);

  const suggestPassword = async () => {
    if (!onSuggestPassword) return;
    setSuggestingPassword(true);
    setError(null);
    try {
      const next = await onSuggestPassword();
      setPassword(next);
      setPasswordVisible(true);
      try {
        await navigator.clipboard.writeText(next);
      } catch {
        // Clipboard may be blocked; password is still prefilled and visible.
      }
    } catch (err) {
      setError(parseError(err));
    } finally {
      setSuggestingPassword(false);
    }
  };

  const submit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    if (!agreePrivacy) return setError(t('auth.privacy_agree_required'));
    if (!firstName.trim() || !lastName.trim()) return setError(t('auth.first_last_name_required'));
    setSubmitting(true);
    try {
      await register({ email, password, firstName, lastName, allowDirectOrgAdd: false });
      navigate(returnPath, { replace: true });
    } catch (err) {
      setError(parseError(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (blockGuestPage) {
    return <VeitAuthLayout {...frame} title={t('auth.register')} loading={{ label: t('common.loading') }} />;
  }

  const privacyUrl = frame.legal?.privacyUrl;
  const consent = renderPrivacyConsent ? (
    renderPrivacyConsent(agreePrivacy, setAgreePrivacy)
  ) : (
    <VeitCheckbox
      checked={agreePrivacy}
      onCheckedChange={setAgreePrivacy}
      required
      label={
        <>
          {t('auth.privacy_agree_before')}
          {privacyUrl ? (
            <a href={privacyUrl} target="_blank" rel="noreferrer" className={veitAuthLinkClass}>
              {t('auth.privacy_link')}
            </a>
          ) : (
            t('auth.privacy_link')
          )}
          {t('auth.privacy_agree_after')}
        </>
      }
    />
  );

  return (
    <VeitAuthLayout {...frame} title={t('auth.register')} error={error} footer={renderFooter?.()}>
      <form onSubmit={submit} className="@container flex flex-col gap-4">
        {/* Namen nebeneinander, sobald die Karte breit genug ist (auch randlos auf dem Telefon). */}
        <div className="grid gap-4 @xs:grid-cols-2">
          <VeitField label={t('account.first_name')} htmlFor="register-first-name">
            <VeitInput
              id="register-first-name"
              type="text"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              required
              autoComplete="given-name"
            />
          </VeitField>
          <VeitField label={t('account.last_name')} htmlFor="register-last-name">
            <VeitInput
              id="register-last-name"
              type="text"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              required
              autoComplete="family-name"
            />
          </VeitField>
        </div>
        <VeitField label={t('account.email')} htmlFor="register-email">
          <VeitInput
            id="register-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
        </VeitField>
        <VeitField label={t('account.password')} htmlFor="register-password">
          <VeitPasswordField
            id="register-password"
            showPasswordLabel={t('common.show_password')}
            hidePasswordLabel={t('common.hide_password')}
            visible={passwordVisible}
            onVisibleChange={setPasswordVisible}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            policy={NEW_PASSWORD_POLICY}
            locale={frame.locale}
            autoComplete="new-password"
            className={veitInputClass}
          />
          {onSuggestPassword ? (
            <VeitButton
              variant="secondary"
              size="sm"
              className="w-full"
              disabled={suggestingPassword || submitting}
              onClick={() => void suggestPassword()}
            >
              {t('auth.suggest_password')}
            </VeitButton>
          ) : null}
        </VeitField>
        {consent}
        <VeitButton
          type="submit"
          className="w-full"
          disabled={submitting || password.length < PASSWORD_MIN_LENGTH || !agreePrivacy}
        >
          {t('auth.register')}
        </VeitButton>
      </form>
    </VeitAuthLayout>
  );
}

export function ForgotPasswordForm<User>({
  t,
  parseError,
  onRequestReset,
  renderFooter,
  ...frameRest
}: FrameProps & {
  t: TFunction;
  parseError: (error: unknown) => string;
  onRequestReset: (email: string) => Promise<void>;
  renderFooter?: () => React.ReactNode;
}) {
  const frame = frameProps(frameRest);
  const blockGuestPage = useRedirectIfAuthenticated<User>();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  const send = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await onRequestReset(email);
      setSuccess(true);
    } catch (err) {
      setError(parseError(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (blockGuestPage) {
    return <VeitAuthLayout {...frame} title={t('auth.forgot_password')} loading={{ label: t('common.loading') }} />;
  }

  return (
    <VeitAuthLayout
      {...frame}
      title={t('auth.forgot_password')}
      identity={success ? { label: email, onChange: () => setSuccess(false) } : null}
      error={error}
      notice={success ? t('auth.password_reset_email_sent') : null}
      footer={renderFooter?.()}
    >
      {success ? (
        <>
          <p className="m-0 text-sm text-muted-foreground">{t('auth.forgot_spam_hint')}</p>
          <VeitButton
            variant="secondary"
            className="w-full"
            disabled={submitting}
            cooldownSeconds={VEIT_AUTH_RESEND_COOLDOWN_SECONDS}
            locale={frame.locale}
            onClick={() => void send()}
          >
            {t('auth.resend')}
          </VeitButton>
        </>
      ) : (
        <>
          <p className="m-0 text-sm text-muted-foreground">{t('auth.forgot_password_hint')}</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
            className="flex flex-col gap-4"
          >
            <VeitField label={t('account.email')} htmlFor="forgot-email">
              <VeitInput
                id="forgot-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </VeitField>
            <VeitButton type="submit" className="w-full" disabled={submitting}>
              {t('auth.send_reset_link')}
            </VeitButton>
          </form>
        </>
      )}
    </VeitAuthLayout>
  );
}

export function ResetPasswordForm({
  t,
  parseError,
  onConfirmReset,
  token,
  renderFooter,
  ...frameRest
}: FrameProps & {
  t: TFunction;
  parseError: (error: unknown) => string;
  onConfirmReset: (token: string, password: string) => Promise<void>;
  token?: string | null;
  /** Unter der Karte, z. B. „Jetzt anmelden“ nach dem Speichern. */
  renderFooter?: (saved: boolean) => React.ReactNode;
}) {
  const frame = frameProps(frameRest);
  const [searchParams] = useSearchParams();
  const tokenFromUrl = useMemo(() => (searchParams.get('token') ?? '').trim(), [searchParams]);
  const effectiveToken = (token ?? tokenFromUrl).trim();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  const submit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    if (!effectiveToken) return setError(t('auth.password_reset_invalid'));
    setSubmitting(true);
    try {
      await onConfirmReset(effectiveToken, password);
      setSuccess(true);
    } catch (err) {
      setError(parseError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <VeitAuthLayout
      {...frame}
      title={t('auth.reset_password')}
      error={error}
      notice={success ? t('auth.password_reset_success') : null}
      footer={renderFooter?.(success)}
    >
      {success ? null : (
        <>
          <p className="m-0 text-sm text-muted-foreground">{t('auth.reset_password_hint')}</p>
          <form onSubmit={submit} className="flex flex-col gap-4">
            <VeitField label={t('account.password')} htmlFor="reset-password">
              <VeitPasswordField
                id="reset-password"
                showPasswordLabel={t('common.show_password')}
                hidePasswordLabel={t('common.hide_password')}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                policy={NEW_PASSWORD_POLICY}
                locale={frame.locale}
                autoComplete="new-password"
                className={veitInputClass}
              />
            </VeitField>
            <VeitButton
              type="submit"
              className="w-full"
              disabled={submitting || password.length < PASSWORD_MIN_LENGTH}
            >
              {t('auth.set_new_password')}
            </VeitButton>
          </form>
        </>
      )}
    </VeitAuthLayout>
  );
}

export type PasswordLoginFormProps = {
  onSubmit: (password: string) => Promise<void>;
  parseError: (error: unknown) => string;
  passwordLabel?: string;
  submitLabel?: string;
  busyLabel?: string;
  showPasswordLabel?: string;
  hidePasswordLabel?: string;
  id?: string;
};

/** Passwort-only Login ohne E-Mail, AuthClient oder MFA. */
export function PasswordLoginForm({
  onSubmit,
  parseError,
  passwordLabel = 'Passwort',
  submitLabel = 'Anmelden',
  busyLabel = 'Prüfen…',
  showPasswordLabel = 'Passwort anzeigen',
  hidePasswordLabel = 'Passwort verbergen',
  id = 'password-login',
}: PasswordLoginFormProps) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: React.SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(password);
    } catch (err) {
      setError(parseError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
      {error ? <VeitAlert variant="error">{error}</VeitAlert> : null}
      <VeitField label={passwordLabel} htmlFor={id}>
        <VeitPasswordField
          id={id}
          showPasswordLabel={showPasswordLabel}
          hidePasswordLabel={hidePasswordLabel}
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          disabled={submitting}
          required
          className={veitInputClass}
        />
      </VeitField>
      <VeitButton type="submit" className="w-full" disabled={submitting || password.length === 0}>
        {submitting ? busyLabel : submitLabel}
      </VeitButton>
    </form>
  );
}
