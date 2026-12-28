/** Der Speicher der Kontologik: `createPgAuthStore` aus `@veit/auth-server/pg` oder eine eigene Umsetzung. */

export type UserId = string | number;

export type AuthUserRecord = {
  id: UserId;
  email: string;
  firstName: string;
  lastName: string;
  /** Nur für die lokale Anmeldung (`localLogin`); null für Konten, die über das zentrale Konto kommen. */
  passwordHash: string | null;
  /** Folgt bei jeder Anmeldung der Rolle im zentralen Konto. */
  isAdmin: boolean;
  /** `sub` am zentralen Konto, null für ein lokales Konto. */
  idpSubject: string | null;
  pictureUrl: string | null;
  /** Sprache des zentralen Kontos (Claim `locale`), z. B. `de`; null ohne Angabe. */
  locale: string | null;
  /** Rollen dieses Projekts bei der letzten Anmeldung, z. B. `['admin', 'user']`; null ohne zentrale Anmeldung. */
  idpRoles: string[] | null;
  createdAt: Date;
};

/** Felder, die ein Speicher schreibt. */
export type AuthUserPatch = Partial<Omit<AuthUserRecord, 'id' | 'createdAt'>>;

export type NewAuthUser = Pick<AuthUserRecord, 'email' | 'firstName' | 'lastName' | 'passwordHash' | 'idpSubject'>;

export type SessionRecord = {
  id: UserId;
  loginTime: Date;
  lastUsedAt: Date | null;
  expiresAt: Date;
  ipAddress: string | null;
  userAgent: string | null;
  deviceName: string | null;
  isCurrent: boolean;
};

export type NewSession = {
  userId: UserId;
  /** Wert des Cookies; der Speicher legt nur einen Hash ab. */
  token: string;
  expiresAt: Date;
  ipAddress: string | null;
  userAgent: string | null;
  deviceName: string | null;
  /** Sitzung am zentralen Konto (`sid`), damit dessen Abmeldung auch hier wirkt. */
  idpSid: string | null;
};

export interface AuthStore {
  findUserById(id: UserId): Promise<AuthUserRecord | null>;
  /** `email` ist getrimmt und kleingeschrieben; gelöschte Personen werden nicht gefunden. */
  findUserByEmail(email: string): Promise<AuthUserRecord | null>;
  findUserByIdpSubject(subject: string): Promise<AuthUserRecord | null>;
  insertUser(user: NewAuthUser): Promise<UserId>;
  updateUser(id: UserId, patch: AuthUserPatch): Promise<void>;
  /** Entfernt die Person samt Sitzungen (hart oder weich, siehe `createPgAuthStore`). */
  deleteUser(id: UserId): Promise<void>;

  createSession(session: NewSession): Promise<void>;
  /** Die Person einer gültigen Sitzung, sonst null. */
  findSessionUser(token: string): Promise<AuthUserRecord | null>;
  /** Setzt `last_used_at`. */
  touchSession(token: string): Promise<void>;
  listSessions(userId: UserId, currentToken: string | null): Promise<SessionRecord[]>;
  revokeSession(userId: UserId, sessionId: UserId): Promise<boolean>;
  revokeSessionByToken(token: string): Promise<void>;
  revokeAllSessions(userId: UserId): Promise<void>;
  /** Beendet die Sitzungen zu einer `sid` des zentralen Kontos, ohne `sid` alle der `sub`. */
  revokeSessionsByIdp(input: { sid?: string | null; subject?: string | null }): Promise<number>;
  /** Löscht Sitzungen, die seit einem Tag abgelaufen sind. */
  purgeExpiredSessions(): Promise<void>;
}

/** Was der Transport über die Anfrage weiß. */
export type RequestInfo = {
  ip: string | null;
  userAgent: string | null;
  /** Name des Geräts oder Programms, z. B. `App`. */
  deviceName?: string | null;
};
