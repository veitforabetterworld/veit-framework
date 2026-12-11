import React, { useCallback, useEffect, useState, type FormEvent } from 'react';
import { MonitorSmartphone, ShieldCheck, Trash2, User } from 'lucide-react';
import {
  VEIT_SETTINGS_ACTIONS,
  VeitButton,
  VeitField,
  VeitInput,
  VeitSectionLayout,
  VeitSettingsSection,
  type VeitSection,
} from '@veit/react-controls';
import { sortVeitAccountSections, VEIT_ACCOUNT_SECTION_IDS, VEIT_ACCOUNT_SECTION_ORDER, veitAccountMfaFromStatus } from './accountLogic.js';
import { VeitAccountMfaSection, type VeitAccountMfaMethodItem } from './mfa.js';
import { VeitAccountPasswordSection } from './password.js';
import { VeitAccountDeletionSection, VeitAccountProfileFields } from './sections.js';
import { VeitAccountSessionsSection } from './sessions.js';
import { veitAccountTextsFor, type VeitAccountTexts } from './texts.js';
import type { AccountClient, AccountMfaStatus, AccountSession } from './types.js';

export type VeitAccountSettingsUser = {
  firstName: string;
  lastName: string;
  email: string;
  emailVerified: boolean;
  /** `false` for accounts without a password (passkey only): offers "Passwort setzen" with `client.setPassword`. */
  hasPassword?: boolean;
};

/**
 * A section of the host on the account page (API keys, push, own data …), placed by `order` among the built-in ones
 * (profile 10, security 20, devices 30, delete 100; without `order` 50). `content` is usually a `VeitSettingsSection`
 * with the same `id`.
 */
export type VeitAccountExtraSection = Omit<VeitSection, 'path' | 'overview'> & {
  order?: number;
  content: React.ReactNode;
};

/**
 * Content of a section as a child of VeitSectionLayout: it finds sections by the `id` prop of its children, so content
 * without that id (e.g. `VeitApiKeysSection`) is wrapped in an element with it.
 */
export function veitAccountSectionNode(section: { id: string; content: React.ReactNode }): React.ReactNode {
  const { id, content } = section;
  if (React.isValidElement<{ id?: unknown }>(content) && content.props.id === id) {
    return content.key != null ? content : React.cloneElement(content, { key: id });
  }
  return (
    <div key={id} id={id} className="min-w-0">
      {content}
    </div>
  );
}

/** Sections with their order for VeitSectionLayout (built-in + host). */
function layoutSections(
  builtIn: readonly (VeitAccountExtraSection & { order: number })[],
  extra: readonly VeitAccountExtraSection[] | undefined,
) {
  return sortVeitAccountSections([...builtIn, ...(extra ?? [])]);
}

/**
 * The whole account page on `VeitSectionLayout` (anchors `#profil`, `#sicherheit`, `#geraete`, `#loeschen`):
 * profile (with e-mail confirmation), security (password row with dialog, two-factor methods), devices (last active,
 * "Alle anderen abmelden" with `client.revokeOtherSessions`) and the danger zone (typing the address to delete).
 * Host sections go into `sections` (with `order`); `children` are still shown after the profile, without navigation.
 */
export function VeitAccountSettings({
  client,
  user,
  texts: textOverrides,
  locale = 'de',
  errorText,
  onUserChanged,
  onDeleted,
  resendVerification,
  appIconSrc,
  sections: extraSections,
  minSections,
  children,
}: {
  client: AccountClient;
  user: VeitAccountSettingsUser;
  texts: VeitAccountTexts;
  /** Language of texts missing in `texts` and of dates. */
  locale?: string;
  /** Text for an error thrown by the client. */
  errorText: (error: unknown) => string;
  /** After profile or e-mail changes, so the host reloads its user. */
  onUserChanged: () => void | Promise<void>;
  onDeleted: () => void;
  resendVerification?: () => Promise<void>;
  /** The host's app icon for sessions of its own app (see VeitAccountSessionsSection). */
  appIconSrc?: string;
  /** Sections of the host with navigation entry and `order`. */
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
  const [firstName, setFirstName] = useState(user.firstName);
  const [lastName, setLastName] = useState(user.lastName);
  const [email, setEmail] = useState(user.email);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileNote, setProfileNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [passwordNote, setPasswordNote] = useState<string | null>(null);

  const [mfa, setMfa] = useState<AccountMfaStatus | null>(null);
  const [sessions, setSessions] = useState<AccountSession[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<string | number | null>(null);

  useEffect(() => {
    setFirstName(user.firstName);
    setLastName(user.lastName);
    setEmail(user.email);
  }, [user.firstName, user.lastName, user.email]);

  const loadSessions = useCallback(() => {
    setSessionsLoading(true);
    client
      .listSessions()
      .then((list) => {
        setSessions(list);
        setSessionsError(null);
      })
      .catch((err: unknown) => setSessionsError(errorText(err)))
      .finally(() => setSessionsLoading(false));
  }, [client, errorText]);

  const loadMfa = useCallback(async () => {
    try {
      setMfa(await client.getMfaStatus());
    } catch {
      setMfa({ mfaEnabled: false, mfaMethod: null });
    }
  }, [client]);

  useEffect(() => {
    loadSessions();
    void loadMfa();
  }, [loadSessions, loadMfa]);

  const profileDirty = firstName !== user.firstName || lastName !== user.lastName || email.trim() !== user.email;

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    setProfileBusy(true);
    setProfileNote(null);
    try {
      await client.patchProfile({ firstName, lastName, email: email.trim() !== user.email ? email.trim() : undefined });
      await onUserChanged();
      setProfileNote({ ok: true, text: texts.profileSaved });
    } catch (err) {
      setProfileNote({ ok: false, text: errorText(err) });
    } finally {
      setProfileBusy(false);
    }
  }

  async function resend() {
    if (!resendVerification) return;
    try {
      await resendVerification();
      setProfileNote({ ok: true, text: texts.verificationSent });
    } catch (err) {
      setProfileNote({ ok: false, text: errorText(err) });
    }
  }

  async function revoke(id: string | number) {
    setRevoking(id);
    try {
      await client.revokeSession(id);
      loadSessions();
    } catch (err) {
      setSessionsError(errorText(err));
    } finally {
      setRevoking(null);
    }
  }

  // Two-factor: the older single-method status becomes two rows; only one may be on at a time.
  const on = veitAccountMfaFromStatus(mfa);
  const anyOn = on.totp || on.email;
  const disable = client.disableMfa ? (password?: string) => client.disableMfa!(password ?? '') : undefined;
  const methods: VeitAccountMfaMethodItem[] = [];
  if (client.startTotpMfa && client.confirmTotpMfa) {
    methods.push({
      id: 'totp',
      kind: 'totp',
      enabled: on.totp,
      unavailable: anyOn && !on.totp,
      setup: { kind: 'totp', start: client.startTotpMfa, confirm: client.confirmTotpMfa },
      onDisable: disable,
      disableNeedsPassword: true,
    });
  }
  if (client.startEmailMfa && client.confirmEmailMfa) {
    const start = client.startEmailMfa;
    methods.push({
      id: 'email',
      kind: 'email',
      enabled: on.email,
      unavailable: (anyOn && !on.email) || !user.emailVerified,
      setup: { kind: 'code', start: async () => void (await start()), confirm: client.confirmEmailMfa, hint: texts.mfaEmailHint },
      onDisable: disable,
      disableNeedsPassword: true,
    });
  }

  const ids = VEIT_ACCOUNT_SECTION_IDS;
  const hasPassword = user.hasPassword ?? true;

  const builtIn = [
    {
      id: ids.profile,
      label: texts.profileTitle,
      icon: <User className="size-4" />,
      order: VEIT_ACCOUNT_SECTION_ORDER.profile,
      content: (
        <VeitSettingsSection key={ids.profile} id={ids.profile} title={texts.profileTitle} icon={User}>
          <form className="flex max-w-md flex-col gap-3" onSubmit={saveProfile} noValidate>
            <VeitAccountProfileFields
              firstName={firstName}
              lastName={lastName}
              firstNameLabel={texts.firstName}
              lastNameLabel={texts.lastName}
              onFirstNameChange={setFirstName}
              onLastNameChange={setLastName}
            />
            <VeitField label={texts.email} htmlFor="veit-account-email" hint={texts.emailChangeHint}>
              <VeitInput
                id="veit-account-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
            </VeitField>
            {!user.emailVerified && (
              <div className="flex flex-col items-start gap-2">
                <p className="m-0 text-sm text-muted-foreground">{texts.unverified}</p>
                {resendVerification && (
                  <VeitButton type="button" variant="secondary" onClick={() => void resend()}>
                    {texts.resendVerification}
                  </VeitButton>
                )}
              </div>
            )}
            {profileNote && (
              <p className={`m-0 text-sm ${profileNote.ok ? 'text-muted-foreground' : 'text-destructive'}`}>{profileNote.text}</p>
            )}
            {profileDirty && (
              <div className={VEIT_SETTINGS_ACTIONS}>
                <VeitButton type="submit" disabled={profileBusy}>
                  {texts.saveProfile}
                </VeitButton>
              </div>
            )}
          </form>
        </VeitSettingsSection>
      ),
    },
    {
      id: ids.security,
      label: texts.securityTitle,
      icon: <ShieldCheck className="size-4" />,
      order: VEIT_ACCOUNT_SECTION_ORDER.security,
      content: (
        <VeitSettingsSection
          key={ids.security}
          id={ids.security}
          title={texts.securityTitle}
          description={texts.securityDescription}
          icon={ShieldCheck}
        >
          <VeitAccountPasswordSection
            embedded
            hasPassword={hasPassword}
            onChange={(input) => client.changePassword(input)}
            onSet={client.setPassword ? (input) => client.setPassword!(input) : undefined}
            errorText={errorText}
            onDone={(mode) => {
              setPasswordNote(mode === 'set' ? texts.passwordSetSaved : texts.passwordSaved);
              loadSessions();
            }}
            locale={locale}
            texts={texts}
          />
          {passwordNote ? <p className="m-0 text-sm text-muted-foreground">{passwordNote}</p> : null}
          {methods.length > 0 ? (
            <div className="flex flex-col gap-2 border-t border-border/60 pt-3">
              <h3 className="label m-0">{texts.mfaTitle}</h3>
              <p className="m-0 text-sm text-muted-foreground">{texts.mfaDescription}</p>
              <VeitAccountMfaSection
                embedded
                methods={methods}
                loading={mfa === null}
                errorText={errorText}
                onChanged={loadMfa}
                locale={locale}
                texts={texts}
              />
            </div>
          ) : null}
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
          loading={sessionsLoading}
          error={sessionsError}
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
                    setSessionsError(errorText(err));
                  }
                  loadSessions();
                }
              : undefined
          }
          appIconSrc={appIconSrc}
          locale={locale}
          texts={texts}
        />
      ),
    },
    ...(client.requestDeletion
      ? [
          {
            id: ids.delete,
            label: texts.deleteTitle,
            icon: <Trash2 className="size-4" />,
            danger: true,
            order: VEIT_ACCOUNT_SECTION_ORDER.delete,
            content: (
              <VeitAccountDeletionSection
                key={ids.delete}
                id={ids.delete}
                confirmEmail={user.email}
                onDelete={async () => {
                  await client.requestDeletion!();
                  onDeleted();
                }}
                errorText={errorText}
                locale={locale}
                texts={texts}
              />
            ),
          },
        ]
      : []),
  ];

  const all = layoutSections(builtIn, extraSections);
  const navSections = all.map(({ content: _content, order: _order, ...section }) => section);
  // Kinder direkt (nicht in Fragmenten), damit VeitSectionLayout sie an ihrer `id` erkennt (Gefahrenzone zuletzt).
  const nodes = all.flatMap((section) =>
    section.id === ids.profile && children != null ? [veitAccountSectionNode(section), children] : [veitAccountSectionNode(section)],
  );

  return React.createElement(
    VeitSectionLayout,
    { sections: navSections, mode: 'anchor', ariaLabel: texts.sectionsLabel, locale, minSections },
    ...nodes,
  );
}
