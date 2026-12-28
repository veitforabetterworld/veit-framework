/** Client der App im zentralen Konto (Typ Native, PKCE ohne Secret, RFC 8252). */
export type VeitNativeSignIn = {
  /** z. B. `https://account.plenivo.de` */
  issuer: string;
  /** Leer: Anmeldung am Konto ist nicht eingerichtet (nur lokale Anmeldung). */
  clientId: string;
  /** Adressschema der App, z. B. `de.plenivo.mapvesa`; Rückruf ist `<scheme>:/oauth2redirect`. */
  scheme: string;
};

/** `left`: Die Seite ist zum Konto gewechselt, danach startet die App neu. */
export type VeitSignInResult = 'signed-in' | 'cancelled' | 'left';

export type VeitSessionClient = {
  /** Vor der ersten Anfrage; `false`: hier ist sicher niemand angemeldet. */
  prepare: () => Promise<boolean>;
  /** Der Server kennt keine Sitzung; `true`, wenn stattdessen still am Konto geprüft wird (die Seite wechselt). */
  refused: () => Promise<boolean>;
  signIn: (options: { register?: boolean; next?: string }) => Promise<VeitSignInResult>;
  /** Nur lokal (`LOCAL_LOGIN=1` der API): E-Mail und Passwort. */
  signInLocally: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};
