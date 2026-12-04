import React, { useCallback, useEffect, useState } from 'react';
import { VeitButton } from '@veit/react-controls';
import { VeitAccountSection } from './sections.js';
import { VeitAccountSessionsSection } from './sessions.js';
import type { VeitAccountTexts } from './texts.js';
import type { AccountClient, AccountSession } from './types.js';

export type VeitSsoAccountUser = {
  firstName: string;
  lastName: string;
  email: string;
  /** Profile picture from the central account. */
  pictureUrl?: string | null;
};

/**
 * The account page of an app with single sign-on: who is signed in (from the central account, read-only), a link to
 * manage the account there, the app's own sections (children: API keys, push, own data …) and this app's sessions.
 * Password, two-factor sign-in, e-mail and deletion live on the central account page.
 */
export function VeitSsoAccountSettings({
  client,
  user,
  texts,
  errorText,
  manageUrl,
  appIconSrc,
  children,
}: {
  client: Pick<AccountClient, 'listSessions' | 'revokeSession'>;
  user: VeitSsoAccountUser;
  texts: VeitAccountTexts;
  errorText: (error: unknown) => string;
  /** e.g. `https://account.plenivo.de/konto`. */
  manageUrl: string;
  appIconSrc?: string;
  children?: React.ReactNode;
}) {
  const [sessions, setSessions] = useState<AccountSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<string | number | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    client
      .listSessions()
      .then((list) => {
        setSessions(list);
        setError(null);
      })
      .catch((err: unknown) => setError(errorText(err)))
      .finally(() => setLoading(false));
  }, [client, errorText]);

  useEffect(load, [load]);

  async function revoke(id: string | number) {
    setRevoking(id);
    try {
      await client.revokeSession(id);
      load();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setRevoking(null);
    }
  }

  const name = `${user.firstName} ${user.lastName}`.trim() || user.email;
  const initials = name
    .split(/\s+/)
    .map((part) => part[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="flex flex-col gap-6">
      <VeitAccountSection title={texts.profileTitle} description={texts.ssoManagedHint}>
        <div className="flex flex-wrap items-center gap-4">
          {user.pictureUrl ? (
            <img src={user.pictureUrl} alt="" className="h-14 w-14 rounded-full object-cover" />
          ) : (
            <span aria-hidden className="flex h-14 w-14 items-center justify-center rounded-full bg-muted text-lg font-semibold">
              {initials}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="m-0 font-medium">{name}</p>
            <p className="m-0 truncate text-sm text-muted-foreground">{user.email}</p>
          </div>
          <VeitButton type="button" variant="secondary" onClick={() => window.location.assign(manageUrl)}>
            {texts.ssoManage}
          </VeitButton>
        </div>
      </VeitAccountSection>

      {children}

      <VeitAccountSessionsSection
        title={texts.sessionsTitle}
        loadingLabel={texts.loading}
        emptyLabel={texts.sessionsEmpty}
        revokeLabel={texts.sessionRevoke}
        currentLabel={texts.sessionCurrent}
        loading={loading}
        error={error}
        sessions={sessions}
        onRevoke={(id) => void revoke(id)}
        busyId={revoking}
        appIconSrc={appIconSrc}
      />
      <p className="-mt-4 text-sm text-muted-foreground">{texts.ssoSessionsHint}</p>
    </div>
  );
}
