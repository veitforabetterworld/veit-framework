import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, MonitorSmartphone, ShieldCheck, User } from 'lucide-react';
import { VeitButton, VeitSectionLayout, VeitSettingsSection } from '@veit/react-controls';
import { sortVeitAccountSections, VEIT_ACCOUNT_SECTION_IDS, VEIT_ACCOUNT_SECTION_ORDER, veitAccountDeepLink } from './accountLogic.js';
import { VeitAccountSessionsSection } from './sessions.js';
import { veitAccountTextsFor, type VeitAccountTexts } from './texts.js';
import type { AccountClient, AccountSession } from './types.js';
import { veitAccountSectionNode, type VeitAccountExtraSection } from './VeitAccountSettings.js';

export type VeitSsoAccountUser = {
  firstName: string;
  lastName: string;
  email: string;
  /** Profile picture from the central account. */
  pictureUrl?: string | null;
};

/**
 * The account page of an app with single sign-on, on `VeitSectionLayout` (anchors `#profil`, `#geraete`): who is
 * signed in (from the central account, read-only) with links into it (`manageUrl`, `…/sicherheit`, `…/geraete`), the
 * app's own sections (`sections` with `order`: API keys, push, own data …) and this app's sessions.
 * Password, two-factor sign-in, e-mail and deletion live on the central account page.
 */
export function VeitSsoAccountSettings({
  client,
  user,
  texts: textOverrides,
  locale = 'de',
  errorText,
  manageUrl,
  appIconSrc,
  sections: extraSections,
  minSections,
  children,
}: {
  client: Pick<AccountClient, 'listSessions' | 'revokeSession' | 'revokeOtherSessions'>;
  user: VeitSsoAccountUser;
  texts: VeitAccountTexts;
  /** Language of texts missing in `texts` and of dates. */
  locale?: string;
  errorText: (error: unknown) => string;
  /** e.g. `https://account.plenivo.de/konto`; deep links append `/sicherheit`, `/geraete`. */
  manageUrl: string;
  appIconSrc?: string;
  /** Sections of the app with navigation entry and `order` (profile 10, devices 30). */
  sections?: readonly VeitAccountExtraSection[];
  /**
   * Passed to `VeitSectionLayout`: below this many sections there is no navigation under the wide stage (default 4).
   * E.g. `3` for a short account page that should still get tabs on medium containers.
   */
  minSections?: number;
  /** @deprecated Shown after the profile without navigation entry; use `sections`. */
  children?: React.ReactNode;
}) {
  const texts = veitAccountTextsFor(locale, textOverrides);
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
  const ids = VEIT_ACCOUNT_SECTION_IDS;

  const builtIn = [
    {
      id: ids.profile,
      label: texts.profileTitle,
      icon: <User className="size-4" />,
      order: VEIT_ACCOUNT_SECTION_ORDER.profile,
      content: (
        <VeitSettingsSection key={ids.profile} id={ids.profile} title={texts.profileTitle} description={texts.ssoManagedHint} icon={User}>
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
          <div className="flex flex-wrap gap-x-4 gap-y-2 border-t border-border/60 pt-3 text-sm">
            <a href={veitAccountDeepLink(manageUrl, 'security')} className="inline-flex items-center gap-1.5">
              <ShieldCheck className="size-4" aria-hidden />
              {texts.ssoSecurityLink}
            </a>
            <a href={veitAccountDeepLink(manageUrl, 'devices')} className="inline-flex items-center gap-1.5">
              <ExternalLink className="size-4" aria-hidden />
              {texts.ssoDevicesLink}
            </a>
          </div>
        </VeitSettingsSection>
      ),
    },
    {
      id: ids.devices,
      label: texts.sessionsTitle,
      icon: <MonitorSmartphone className="size-4" />,
      order: VEIT_ACCOUNT_SECTION_ORDER.devices,
      content: (
        <VeitAccountSessionsSection
          key={ids.devices}
          id={ids.devices}
          description={texts.ssoSessionsHint}
          loading={loading}
          error={error}
          sessions={sessions}
          onRevoke={(id) => void revoke(id)}
          busyId={revoking}
          confirmRemove
          onRevokeOthers={
            client.revokeOtherSessions
              ? async () => {
                  try {
                    await client.revokeOtherSessions!();
                  } catch (err) {
                    setError(errorText(err));
                  }
                  load();
                }
              : undefined
          }
          appIconSrc={appIconSrc}
          locale={locale}
          texts={texts}
        />
      ),
    },
  ];

  const all = sortVeitAccountSections([...builtIn, ...(extraSections ?? [])]);
  const navSections = all.map(({ content: _content, order: _order, ...section }) => section);
  const nodes = all.flatMap((section) =>
    section.id === ids.profile && children != null ? [veitAccountSectionNode(section), children] : [veitAccountSectionNode(section)],
  );

  return React.createElement(
    VeitSectionLayout,
    { sections: navSections, mode: 'anchor', ariaLabel: texts.sectionsLabel, locale, minSections },
    ...nodes,
  );
}
