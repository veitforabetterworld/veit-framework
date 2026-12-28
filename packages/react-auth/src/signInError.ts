import type { veitAuthMessages } from './messages.js';

const CODES = ['no_access', 'login_required', 'callback_invalid', 'state_missing', 'idp_error', 'sso_email_not_verified', 'sso_account_taken', 'sso_identity_invalid', 'internal'] as const;

/** Warum das Konto die Anmeldung abgelehnt hat: die Seite kommt mit `?sso_error=` zurück. */
export function signInErrorKey(search: string): keyof typeof veitAuthMessages.de | null {
  const raw = new URLSearchParams(search).get('sso_error');
  return raw === null ? null : `auth.sso_error.${CODES.find((code) => code === raw) ?? 'internal'}`;
}

/** `?next=`, sofern es ein Pfad dieser App ist; sonst die Startseite. */
export function nextPath(search: string): string {
  const next = new URLSearchParams(search).get('next') ?? '';
  return /^\/(?![/\\])/.test(next) ? next : '/';
}
