/** Texte der Anmeldung und der Fehlercodes von `@veit/auth-server`, `@veit/api-keys` und `@veit/app-settings`. */
export const veitAuthMessages = {
  de: {
    'account.email': 'E-Mail',
    'account.password': 'Passwort',
    'auth.login': 'Anmelden',
    'auth.unsent': 'Auf diesem Gerät liegen Änderungen, die noch nicht gespeichert sind. Beim Abmelden gehen sie verloren.',
    'auth.sign_out_anyway': 'Trotzdem abmelden',
    'auth.register': 'Registrieren',
    'auth.invalid_credentials': 'E-Mail oder Passwort ist falsch.',
    'auth.session_not_found': 'Die Sitzung gibt es nicht mehr.',
    'auth.user_not_found': 'Das Konto gibt es nicht.',
    'auth.unauthenticated': 'Bitte melde dich an.',
    'auth.admin_delete_self': 'Das eigene Konto kannst du hier nicht löschen.',
    // Einstellungen im Adminbereich (@veit/app-settings).
    'settings.smtp_missing': 'Der Mailversand ist noch nicht eingerichtet. Erst Server und Absender speichern.',
    'settings.test_mail_failed': 'Die Test-Mail ging nicht raus.',
    'settings.body_invalid': 'Die Einstellungen sind ungültig.',
    'settings.value_invalid': 'Der Wert ist ungültig.',
    'settings.unknown_key': 'Diese Einstellung gibt es nicht.',
    'settings.host_invalid': 'Der Server ist ungültig.',
    'settings.not_secret': 'Das ist kein Geheimnis.',
    'auth.rate_limited': 'Zu viele Versuche. Bitte warte ein paar Minuten.',
    'auth.sso_only': 'Das änderst du in deinem Plenivo-Konto.',
    'auth.sso_unavailable': 'Die Anmeldung ist gerade nicht erreichbar. Bitte versuche es gleich noch einmal.',
    'auth.sso_redirecting': 'Weiter zur Anmeldung …',
    'auth.retry': 'Erneut versuchen',
    'auth.sso_manage_account': 'Konto verwalten',
    'auth.sso_error.no_access': 'Dein Konto hat für diesen Dienst noch keinen Zugang.',
    'auth.sso_error.login_required': 'Bitte melde dich an.',
    'auth.sso_error.callback_invalid': 'Die Anmeldung ist abgelaufen oder ungültig. Bitte versuche es noch einmal.',
    'auth.sso_error.state_missing': 'Die Anmeldung ist abgelaufen. Bitte versuche es noch einmal.',
    'auth.sso_error.idp_error': 'Die Anmeldung wurde abgebrochen.',
    'auth.sso_error.sso_email_not_verified': 'Bitte bestätige zuerst deine E-Mail-Adresse in deinem Konto.',
    'auth.sso_error.sso_account_taken': 'Diese E-Mail-Adresse gehört hier schon zu einem anderen Konto.',
    'auth.sso_error.sso_identity_invalid': 'Dein Konto liefert keine gültige E-Mail-Adresse.',
    'auth.sso_error.internal': 'Bei der Anmeldung ist etwas schiefgegangen. Bitte versuche es noch einmal.',
    'auth.admin_required': 'Dafür brauchst du ein Adminkonto.',
    network: 'Keine Verbindung zum Server. Bitte Internetverbindung prüfen.',
    internal: 'Ein Fehler ist aufgetreten. Bitte später erneut versuchen.',
  },
  en: {
    'account.email': 'E-mail',
    'account.password': 'Password',
    'auth.login': 'Sign in',
    'auth.unsent': 'This device holds changes that are not saved yet. Signing out discards them.',
    'auth.sign_out_anyway': 'Sign out anyway',
    'auth.register': 'Create account',
    'auth.invalid_credentials': 'E-mail or password is wrong.',
    'auth.session_not_found': 'That session no longer exists.',
    'auth.user_not_found': 'The account does not exist.',
    'auth.unauthenticated': 'Please sign in.',
    'auth.admin_delete_self': 'You cannot delete your own account here.',
    // Settings in the admin area (@veit/app-settings).
    'settings.smtp_missing': 'Mail delivery is not set up yet. Save the server and sender first.',
    'settings.test_mail_failed': 'The test mail was not sent.',
    'settings.body_invalid': 'The settings are not valid.',
    'settings.value_invalid': 'The value is not valid.',
    'settings.unknown_key': 'This setting does not exist.',
    'settings.host_invalid': 'The server is not valid.',
    'settings.not_secret': 'This is not a secret.',
    'auth.rate_limited': 'Too many attempts. Please wait a few minutes.',
    'auth.sso_only': 'You change this in your Plenivo account.',
    'auth.sso_unavailable': 'Sign-in is not reachable right now. Please try again shortly.',
    'auth.sso_redirecting': 'Continuing to sign-in …',
    'auth.retry': 'Try again',
    'auth.sso_manage_account': 'Manage account',
    'auth.sso_error.no_access': 'Your account has no access to this service yet.',
    'auth.sso_error.login_required': 'Please sign in.',
    'auth.sso_error.callback_invalid': 'The sign-in expired or is invalid. Please try again.',
    'auth.sso_error.state_missing': 'The sign-in expired. Please try again.',
    'auth.sso_error.idp_error': 'The sign-in was cancelled.',
    'auth.sso_error.sso_email_not_verified': 'Please confirm your e-mail address in your account first.',
    'auth.sso_error.sso_account_taken': 'This e-mail address already belongs to another account here.',
    'auth.sso_error.sso_identity_invalid': 'Your account has no valid e-mail address.',
    'auth.sso_error.internal': 'Something went wrong during sign-in. Please try again.',
    'auth.admin_required': 'This needs an admin account.',
    network: 'No connection to the server. Please check your internet connection.',
    internal: 'Something went wrong. Please try again later.',
  },
} as const;

/** Text zu einem Schlüssel in der Sprache der App (`de…` deutsch, sonst englisch). */
export function veitAuthText(locale: string, key: keyof typeof veitAuthMessages.de): string {
  return veitAuthMessages[locale.toLowerCase().startsWith('de') ? 'de' : 'en'][key];
}

/** Text zum Code eines Fehlers; ohne Code oder mit unbekanntem der allgemeine. */
export function veitAuthErrorText(locale: string, error: unknown): string {
  const code = typeof error === 'object' && error !== null ? String((error as { code?: unknown }).code) : '';
  return veitAuthText(locale, code in veitAuthMessages.de ? (code as keyof typeof veitAuthMessages.de) : 'internal');
}
