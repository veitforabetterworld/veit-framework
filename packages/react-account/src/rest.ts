import type { VeitBrowserKind, VeitClientKind } from '@veit/intl';
import type { AccountClient, AccountSession } from './types.js';

type FetchJson = <T>(url: string, init?: { method?: string; body?: unknown }) => Promise<T>;

type WireSession = {
  id: string | number;
  login_time: string;
  last_used_at: string;
  ip_address: string | null;
  device: string;
  /** Since '@veit/auth-server' sends it; older servers do not. */
  client_kind?: VeitClientKind;
  /** The browser for its logo; older servers do not send it. */
  browser?: VeitBrowserKind;
  is_current: boolean;
};

export type VeitRestAccountClient = AccountClient & {
  resendVerification: () => Promise<void>;
};

/**
 * AccountClient for the Express adapter of '@veit/auth-server' at baseUrl. fetchJson is veitFetchJson from
 * '@veit/react-auth' (passed in so this package does not depend on it). Sessions carry `since`/`lastSeen`, which
 * VeitAccountSessionsSection formats in its locale; `formatTime` is no longer used (kept for existing callers).
 * "Alle anderen abmelden" runs on the client: it signs out every listed session but the current one.
 */
export function createRestAccountClient(
  baseUrl: string,
  fetchJson: FetchJson,
  /** @deprecated Not used any more; the sessions section formats `since`/`lastSeen` itself. */
  formatTime?: (iso: string) => string,
): VeitRestAccountClient {
  void formatTime;
  const url = (path: string) => `${baseUrl.replace(/\/$/, '')}${path}`;
  const listSessions = async (): Promise<AccountSession[]> => {
    const { sessions } = await fetchJson<{ sessions: WireSession[] }>(url('/me/sessions'));
    return sessions.map(
      (s): AccountSession => ({
        id: s.id,
        isCurrent: s.is_current,
        summary: s.device || s.ip_address || '—',
        ...(s.device && s.ip_address ? { detail: s.ip_address } : {}),
        since: s.login_time,
        lastSeen: s.last_used_at,
        ...(s.client_kind ? { clientKind: s.client_kind } : {}),
        ...(s.browser ? { browser: s.browser } : {}),
      }),
    );
  };
  const revokeSession = async (id: string | number) => {
    await fetchJson(url(`/me/sessions/${encodeURIComponent(String(id))}`), { method: 'DELETE' });
  };
  return {
    patchProfile: async (patch) => {
      await fetchJson(url('/me'), {
        method: 'PATCH',
        body: { first_name: patch.firstName, last_name: patch.lastName, email: patch.email },
      });
    },
    changePassword: async ({ currentPassword, newPassword }) => {
      await fetchJson(url('/me/password'), {
        method: 'POST',
        body: { current_password: currentPassword, new_password: newPassword },
      });
    },
    listSessions,
    revokeSession,
    revokeOtherSessions: async () => {
      const sessions = await listSessions();
      for (const session of sessions) if (!session.isCurrent) await revokeSession(session.id);
    },
    getMfaStatus: async () => {
      const s = await fetchJson<{ mfa_enabled: boolean; mfa_method: 'totp' | 'email' | null }>(url('/me/mfa'));
      return { mfaEnabled: s.mfa_enabled, mfaMethod: s.mfa_method };
    },
    startTotpMfa: async () => {
      const s = await fetchJson<{ otpauth_uri: string; secret_base32: string }>(url('/me/mfa/totp/start'), { method: 'POST' });
      return { otpauthUri: s.otpauth_uri, secretBase32: s.secret_base32 };
    },
    confirmTotpMfa: async (code) => {
      await fetchJson(url('/me/mfa/totp/confirm'), { method: 'POST', body: { code } });
    },
    startEmailMfa: async () => {
      const r = await fetchJson<{ message?: string }>(url('/me/mfa/email/start'), { method: 'POST' });
      return { messageKey: r.message };
    },
    confirmEmailMfa: async (code) => {
      await fetchJson(url('/me/mfa/email/confirm'), { method: 'POST', body: { code } });
    },
    disableMfa: async (currentPassword) => {
      await fetchJson(url('/me/mfa/disable'), { method: 'POST', body: { current_password: currentPassword } });
    },
    requestDeletion: async () => {
      await fetchJson(url('/me'), { method: 'DELETE' });
    },
    resendVerification: async () => {
      await fetchJson(url('/auth/verification/resend'), { method: 'POST' });
    },
  };
}
