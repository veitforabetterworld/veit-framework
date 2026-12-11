/** Labels of VeitAccountSettings (all present since the first version). */
export type VeitAccountBaseTexts = {
  profileTitle: string;
  firstName: string;
  lastName: string;
  email: string;
  emailChangeHint: string;
  saveProfile: string;
  profileSaved: string;
  unverified: string;
  resendVerification: string;
  verificationSent: string;
  passwordTitle: string;
  currentPassword: string;
  newPassword: string;
  savePassword: string;
  passwordSaved: string;
  showPassword: string;
  hidePassword: string;
  mfaTitle: string;
  mfaDescription: string;
  mfaActive: string;
  mfaMethodTotp: string;
  mfaMethodEmail: string;
  mfaStartTotp: string;
  mfaStartEmail: string;
  mfaScanHint: string;
  mfaSecret: string;
  mfaCode: string;
  mfaEmailHint: string;
  mfaConfirm: string;
  mfaCancel: string;
  mfaDisablePassword: string;
  mfaDisable: string;
  sessionsTitle: string;
  sessionsEmpty: string;
  sessionRevoke: string;
  sessionCurrent: string;
  loading: string;
  deleteTitle: string;
  deleteDescription: string;
  deleteButton: string;
  deleteConfirm: string;
  /** SSO: account data lives on the central account page. */
  ssoManagedHint: string;
  ssoManage: string;
  ssoSessionsHint: string;
};

/**
 * Labels of the section components that came with VeitSectionLayout (Designvorlagen Phase 2). Optional in
 * {@link VeitAccountTexts}, so host text objects from before keep compiling; missing ones come from `de`/`en`
 * ({@link veitAccountTextsFor}). `{name}`, `{time}`, `{date}` and `{method}` are placeholders.
 */
export type VeitAccountSectionTexts = {
  /** Name of the section navigation. */
  sectionsLabel: string;
  securityTitle: string;
  securityDescription: string;
  devicesDescription: string;
  cancel: string;
  passwordRowTitle: string;
  passwordRowHint: string;
  passwordStateSet: string;
  passwordStateUnset: string;
  passwordChangeAction: string;
  passwordSetAction: string;
  passwordChangeTitle: string;
  passwordSetTitle: string;
  passwordSetHint: string;
  passwordSetSaved: string;
  mfaStateOn: string;
  mfaStateOff: string;
  mfaTurnOn: string;
  mfaTurnOff: string;
  mfaTotpHint: string;
  mfaEmailRowHint: string;
  mfaSetupTitle: string;
  mfaStepScan: string;
  mfaStepCode: string;
  mfaNext: string;
  mfaBack: string;
  mfaTurnOffTitle: string;
  mfaTurnOffMessage: string;
  passkeysTitle: string;
  passkeysDescription: string;
  passkeysEmpty: string;
  passkeyAdd: string;
  passkeyAddTitle: string;
  passkeyNamePlaceholder: string;
  passkeyAddedOn: string;
  passkeyRemove: string;
  passkeyRemoveTitle: string;
  passkeyRemoveMessage: string;
  sessionSince: string;
  sessionLastSeen: string;
  sessionRevokeTitle: string;
  sessionRevokeMessage: string;
  sessionsRevokeOthers: string;
  sessionsRevokeOthersTitle: string;
  sessionsRevokeOthersMessage: string;
  deleteAction: string;
  deleteConfirmLabel: string;
  ssoSecurityLink: string;
  ssoDevicesLink: string;
};

export type VeitAccountTexts = VeitAccountBaseTexts & Partial<VeitAccountSectionTexts>;

export const veitAccountTexts: Record<'de' | 'en', VeitAccountBaseTexts & VeitAccountSectionTexts> = {
  de: {
    profileTitle: 'Profil',
    firstName: 'Vorname',
    lastName: 'Nachname',
    email: 'E-Mail',
    emailChangeHint: 'Eine neue Adresse musst du per Link bestätigen.',
    saveProfile: 'Profil speichern',
    profileSaved: 'Gespeichert.',
    unverified: 'Deine E-Mail-Adresse ist noch nicht bestätigt.',
    resendVerification: 'Link erneut senden',
    verificationSent: 'Bestätigungslink gesendet.',
    passwordTitle: 'Passwort',
    currentPassword: 'Aktuelles Passwort',
    newPassword: 'Neues Passwort',
    savePassword: 'Passwort ändern',
    passwordSaved: 'Passwort geändert. Andere Sitzungen wurden abgemeldet.',
    showPassword: 'Passwort anzeigen',
    hidePassword: 'Passwort verbergen',
    mfaTitle: 'Zwei-Faktor-Anmeldung',
    mfaDescription: 'Bei der Anmeldung zusätzlich einen Code aus einer Authenticator-App oder per E-Mail abfragen.',
    mfaActive: 'Eingeschaltet:',
    mfaMethodTotp: 'Authenticator-App',
    mfaMethodEmail: 'Code per E-Mail',
    mfaStartTotp: 'Authenticator-App einrichten',
    mfaStartEmail: 'Code per E-Mail einrichten',
    mfaScanHint: 'Scanne den QR-Code mit deiner Authenticator-App und gib den angezeigten Code ein.',
    mfaSecret: 'Schlüssel zum Abtippen',
    mfaCode: 'Code',
    mfaEmailHint: 'Wir haben dir einen Code per E-Mail geschickt.',
    mfaConfirm: 'Einschalten',
    mfaCancel: 'Abbrechen',
    mfaDisablePassword: 'Passwort zum Ausschalten',
    mfaDisable: 'Ausschalten',
    sessionsTitle: 'Angemeldete Geräte',
    sessionsEmpty: 'Keine Sitzungen.',
    sessionRevoke: 'Abmelden',
    sessionCurrent: 'dieses Gerät',
    loading: 'Lädt …',
    deleteTitle: 'Konto löschen',
    deleteDescription: 'Löscht dein Konto mit allen zugehörigen Daten. Das lässt sich nicht rückgängig machen.',
    deleteButton: 'Konto löschen',
    deleteConfirm: 'Konto mit allen Daten endgültig löschen?',
    ssoManagedHint: 'Name, E-Mail, Profilbild, Passwort und Anmeldung verwaltest du zentral in deinem Plenivo-Konto.',
    ssoManage: 'Konto verwalten',
    ssoSessionsHint: 'Abmelden gilt hier nur für diesen Dienst.',
    sectionsLabel: 'Kontobereiche',
    securityTitle: 'Sicherheit',
    securityDescription: 'Wie du dich anmeldest und was dein Konto schützt.',
    devicesDescription: 'Hier bist du gerade angemeldet.',
    cancel: 'Abbrechen',
    passwordRowTitle: 'Passwort',
    passwordRowHint: 'Für die Anmeldung mit E-Mail-Adresse',
    passwordStateSet: 'gesetzt',
    passwordStateUnset: 'nicht gesetzt',
    passwordChangeAction: 'Ändern…',
    passwordSetAction: 'Setzen…',
    passwordChangeTitle: 'Passwort ändern',
    passwordSetTitle: 'Passwort setzen',
    passwordSetHint: 'Dann kannst du dich auch mit E-Mail-Adresse und Passwort anmelden.',
    passwordSetSaved: 'Passwort gesetzt.',
    mfaStateOn: 'aktiv',
    mfaStateOff: 'aus',
    mfaTurnOn: 'Einschalten',
    mfaTurnOff: 'Ausschalten',
    mfaTotpHint: 'Code aus einer App wie Aegis oder Google Authenticator',
    mfaEmailRowHint: 'Ersatz, wenn das Handy nicht da ist',
    mfaSetupTitle: 'Authenticator-App einrichten',
    mfaStepScan: 'QR-Code scannen',
    mfaStepCode: 'Code eingeben',
    mfaNext: 'Weiter',
    mfaBack: 'Zurück',
    mfaTurnOffTitle: '{method} ausschalten?',
    mfaTurnOffMessage: 'Bei der Anmeldung wird danach nicht mehr nach diesem Code gefragt.',
    passkeysTitle: 'Passkeys',
    passkeysDescription: 'Anmelden ohne Passwort, mit Fingerabdruck, Gesicht oder Geräte-PIN.',
    passkeysEmpty: 'Noch kein Passkey.',
    passkeyAdd: 'Passkey hinzufügen',
    passkeyAddTitle: 'Name des Passkeys',
    passkeyNamePlaceholder: 'z. B. Laptop',
    passkeyAddedOn: 'hinzugefügt am {date}',
    passkeyRemove: 'Entfernen',
    passkeyRemoveTitle: 'Passkey entfernen?',
    passkeyRemoveMessage: 'Mit „{name}“ kannst du dich danach nicht mehr anmelden.',
    sessionSince: 'seit {time}',
    sessionLastSeen: 'zuletzt aktiv {time}',
    sessionRevokeTitle: 'Gerät abmelden?',
    sessionRevokeMessage: '„{name}“ wird abgemeldet.',
    sessionsRevokeOthers: 'Alle anderen abmelden',
    sessionsRevokeOthersTitle: 'Alle anderen Geräte abmelden?',
    sessionsRevokeOthersMessage: 'Alle anderen Geräte werden abgemeldet. Dieses Gerät bleibt angemeldet.',
    deleteAction: 'Konto löschen…',
    deleteConfirmLabel: 'Gib zur Bestätigung deine E-Mail-Adresse ein',
    ssoSecurityLink: 'Passwort und Zwei-Faktor',
    ssoDevicesLink: 'Alle Geräte im Konto',
  },
  en: {
    profileTitle: 'Profile',
    firstName: 'First name',
    lastName: 'Last name',
    email: 'E-mail',
    emailChangeHint: 'A new address must be confirmed by link.',
    saveProfile: 'Save profile',
    profileSaved: 'Saved.',
    unverified: 'Your e-mail address is not confirmed yet.',
    resendVerification: 'Send link again',
    verificationSent: 'Confirmation link sent.',
    passwordTitle: 'Password',
    currentPassword: 'Current password',
    newPassword: 'New password',
    savePassword: 'Change password',
    passwordSaved: 'Password changed. Other sessions were signed out.',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    mfaTitle: 'Two-factor sign-in',
    mfaDescription: 'Ask for a code from an authenticator app or by e-mail when signing in.',
    mfaActive: 'On:',
    mfaMethodTotp: 'Authenticator app',
    mfaMethodEmail: 'Code by e-mail',
    mfaStartTotp: 'Set up authenticator app',
    mfaStartEmail: 'Set up code by e-mail',
    mfaScanHint: 'Scan the QR code with your authenticator app and enter the code it shows.',
    mfaSecret: 'Key to type in',
    mfaCode: 'Code',
    mfaEmailHint: 'We sent you a code by e-mail.',
    mfaConfirm: 'Turn on',
    mfaCancel: 'Cancel',
    mfaDisablePassword: 'Password to turn it off',
    mfaDisable: 'Turn off',
    sessionsTitle: 'Signed-in devices',
    sessionsEmpty: 'No sessions.',
    sessionRevoke: 'Sign out',
    sessionCurrent: 'this device',
    loading: 'Loading …',
    deleteTitle: 'Delete account',
    deleteDescription: 'Deletes your account with all its data. This cannot be undone.',
    deleteButton: 'Delete account',
    deleteConfirm: 'Delete the account with all its data for good?',
    ssoManagedHint: 'You manage name, e-mail, picture, password and sign-in centrally in your Plenivo account.',
    ssoManage: 'Manage account',
    ssoSessionsHint: 'Signing out here only affects this service.',
    sectionsLabel: 'Account sections',
    securityTitle: 'Security',
    securityDescription: 'How you sign in and what protects your account.',
    devicesDescription: 'This is where you are signed in.',
    cancel: 'Cancel',
    passwordRowTitle: 'Password',
    passwordRowHint: 'For signing in with your e-mail address',
    passwordStateSet: 'set',
    passwordStateUnset: 'not set',
    passwordChangeAction: 'Change…',
    passwordSetAction: 'Set…',
    passwordChangeTitle: 'Change password',
    passwordSetTitle: 'Set password',
    passwordSetHint: 'Then you can also sign in with e-mail address and password.',
    passwordSetSaved: 'Password set.',
    mfaStateOn: 'on',
    mfaStateOff: 'off',
    mfaTurnOn: 'Turn on',
    mfaTurnOff: 'Turn off',
    mfaTotpHint: 'Code from an app like Aegis or Google Authenticator',
    mfaEmailRowHint: 'Fallback when your phone is not at hand',
    mfaSetupTitle: 'Set up authenticator app',
    mfaStepScan: 'Scan QR code',
    mfaStepCode: 'Enter code',
    mfaNext: 'Next',
    mfaBack: 'Back',
    mfaTurnOffTitle: 'Turn off {method}?',
    mfaTurnOffMessage: 'Signing in will no longer ask for this code.',
    passkeysTitle: 'Passkeys',
    passkeysDescription: 'Sign in without a password, with fingerprint, face or device PIN.',
    passkeysEmpty: 'No passkey yet.',
    passkeyAdd: 'Add passkey',
    passkeyAddTitle: 'Name of the passkey',
    passkeyNamePlaceholder: 'e.g. Laptop',
    passkeyAddedOn: 'added on {date}',
    passkeyRemove: 'Remove',
    passkeyRemoveTitle: 'Remove passkey?',
    passkeyRemoveMessage: 'You can no longer sign in with “{name}”.',
    sessionSince: 'since {time}',
    sessionLastSeen: 'last active {time}',
    sessionRevokeTitle: 'Sign out device?',
    sessionRevokeMessage: '“{name}” will be signed out.',
    sessionsRevokeOthers: 'Sign out all others',
    sessionsRevokeOthersTitle: 'Sign out all other devices?',
    sessionsRevokeOthersMessage: 'All other devices will be signed out. This device stays signed in.',
    deleteAction: 'Delete account…',
    deleteConfirmLabel: 'Type your e-mail address to confirm',
    ssoSecurityLink: 'Password and two-factor',
    ssoDevicesLink: 'All devices in the account',
  },
};

/** Full texts for `de-DE`, `en-GB` …: the given ones over the defaults of that language (unknown → English). */
export function veitAccountTextsFor(
  locale: string | undefined,
  overrides?: Partial<VeitAccountTexts>,
): VeitAccountBaseTexts & VeitAccountSectionTexts {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  const base = short === 'de' ? veitAccountTexts.de : veitAccountTexts.en;
  if (!overrides) return base;
  const defined = Object.fromEntries(Object.entries(overrides).filter(([, value]) => value != null));
  return { ...base, ...defined };
}

/** Fills `{key}` placeholders. */
export function veitAccountFormat(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);
}
