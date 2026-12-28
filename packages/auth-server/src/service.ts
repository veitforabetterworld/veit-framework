import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { authFail } from './errors.js';
import type { AuthStore, AuthUserRecord, RequestInfo, SessionRecord, UserId } from './types.js';

export type AuthServiceOptions = {
  store: AuthStore;
  /** Läuft vor dem Löschen einer Person, z. B. um ihre Inhalte zu entfernen. Darf einen `AuthError` werfen. */
  beforeDeleteUser?: (userId: UserId) => Promise<void>;
  /** Dauer einer Sitzung, Standard 7 Tage. */
  sessionLifetimeSec?: number;
};

export type AuthSession = { token: string; expiresAt: Date };

/** Eine Anmeldung, die das zentrale Konto bestätigt hat. */
export type IdpIdentity = {
  subject: string;
  email: string;
  emailVerified: boolean;
  firstName: string;
  lastName: string;
  pictureUrl?: string | null;
  /** Sprache des Kontos; fehlt der Claim, bleibt die gespeicherte. */
  locale?: string | null;
  isAdmin: boolean;
  /** Alle Rollen dieses Projekts aus dem Token; die Benutzerliste im Adminbereich zeigt sie. */
  roles?: readonly string[];
  sid?: string | null;
};

export type LocalAccount = { email: string; password: string; firstName: string; lastName: string; isAdmin?: boolean };

const BCRYPT_ROUNDS = 12;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TOUCH_INTERVAL_MS = 5 * 60_000;

/** Verglichen, wenn es zur Adresse kein Passwort gibt: Die Antwort dauert dann genauso lange. */
let dummyHash: Promise<string> | null = null;
async function passwordMatches(password: string, hash: string | null): Promise<boolean> {
  dummyHash ??= bcrypt.hash(randomBytes(16).toString('hex'), BCRYPT_ROUNDS);
  const matches = await bcrypt.compare(password, hash ?? (await dummyHash));
  return hash !== null && matches;
}

export function sha256hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

/** Claim `locale` (BCP 47, z. B. `de`, `en-US`, `de_CH`) als kleingeschriebenes Tag mit Bindestrich, höchstens 35 Zeichen. */
export function normalizeLocaleClaim(raw: string): string | null {
  const tag = raw.trim().replace(/_/g, '-').toLowerCase().slice(0, 35);
  return /^[a-z]{2,3}(-[a-z0-9]{1,8})*$/.test(tag) ? tag : null;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

const name = (value: string) => value.trim().slice(0, 255);

/**
 * Personen und Sitzungen einer App, unabhängig vom Webframework. Konten führt das zentrale Konto; die App hält nur
 * dessen Stand der letzten Anmeldung. Jeder Fehler ist ein `AuthError` mit Textschlüssel.
 */
export class AuthService {
  readonly sessionLifetimeSec: number;
  private readonly store: AuthStore;
  private readonly beforeDeleteUser: AuthServiceOptions['beforeDeleteUser'];
  private readonly lastTouch = new Map<string, number>();

  constructor(options: AuthServiceOptions) {
    this.store = options.store;
    this.beforeDeleteUser = options.beforeDeleteUser;
    this.sessionLifetimeSec = options.sessionLifetimeSec ?? 7 * 24 * 3600;
  }

  private async requireUser(id: UserId): Promise<AuthUserRecord> {
    const user = await this.store.findUserById(id);
    if (!user) authFail('auth.user_not_found', 404);
    return user;
  }

  private async newSession(userId: UserId, req: RequestInfo, idpSid: string | null): Promise<AuthSession> {
    await this.store.purgeExpiredSessions();
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + this.sessionLifetimeSec * 1000);
    await this.store.createSession({
      userId,
      token,
      expiresAt,
      ipAddress: req.ip?.slice(0, 45) ?? null,
      userAgent: req.userAgent?.slice(0, 512) ?? null,
      deviceName: req.deviceName ?? null,
      idpSid,
    });
    return { token, expiresAt };
  }

  // ---------------------------------------------------------------- Anmeldung

  /**
   * Findet die Person über `sub`, sonst über dieselbe bestätigte Adresse, sonst legt sie sie an. Name, Adresse, Bild
   * und Adminrolle folgen immer dem zentralen Konto.
   */
  async signInWithIdp(identity: IdpIdentity, req: RequestInfo): Promise<{ user: AuthUserRecord; session: AuthSession; created: boolean }> {
    const email = normalizeEmail(identity.email);
    if (!identity.subject || !EMAIL_RE.test(email)) authFail('auth.sso_identity_invalid', 400);
    const firstName = name(identity.firstName);
    const lastName = name(identity.lastName);

    let user = await this.store.findUserByIdpSubject(identity.subject);
    if (!user) {
      if (!identity.emailVerified) authFail('auth.sso_email_not_verified', 403);
      user = await this.store.findUserByEmail(email);
      if (user?.idpSubject) authFail('auth.sso_account_taken', 409);
    }
    const created = !user;
    const id =
      user?.id ??
      (await this.store.insertUser({ idpSubject: identity.subject, email, firstName: firstName || email, lastName, passwordHash: null }));
    await this.store.updateUser(id, {
      idpSubject: identity.subject,
      email,
      firstName: firstName || user?.firstName || email,
      lastName,
      pictureUrl: identity.pictureUrl ?? null,
      ...(identity.locale ? { locale: normalizeLocaleClaim(identity.locale) } : {}),
      isAdmin: identity.isAdmin,
      ...(identity.roles ? { idpRoles: [...identity.roles] } : {}),
    });
    const session = await this.newSession(id, req, identity.sid ?? null);
    return { user: await this.requireUser(id), session, created };
  }

  /** Anmeldung mit Passwort ohne zentrales Konto: lokal, selbst gehostet oder im Notfall (`localLogin`). */
  async signInLocally(email: string, password: string, req: RequestInfo): Promise<{ user: AuthUserRecord; session: AuthSession }> {
    const user = await this.store.findUserByEmail(normalizeEmail(email));
    if (!(await passwordMatches(password, user?.passwordHash ?? null)) || !user) authFail('auth.invalid_credentials', 401);
    return { user, session: await this.newSession(user.id, req, null) };
  }

  /**
   * Legt ein Konto für `signInLocally` an oder setzt sein Passwort neu und beendet dann seine Sitzungen. Für Skripte
   * auf dem Server; eine Route dafür gibt es nicht.
   */
  async saveLocalAccount(account: LocalAccount): Promise<UserId> {
    const email = normalizeEmail(account.email);
    if (!EMAIL_RE.test(email)) throw new Error('saveLocalAccount: invalid e-mail address');
    if (account.password.length < 10) throw new Error('saveLocalAccount: the password needs at least 10 characters');
    const fields = {
      email,
      firstName: name(account.firstName),
      lastName: name(account.lastName),
      passwordHash: await bcrypt.hash(account.password, BCRYPT_ROUNDS),
    };
    const existing = await this.store.findUserByEmail(email);
    const id = existing?.id ?? (await this.store.insertUser({ ...fields, idpSubject: null }));
    await this.store.updateUser(id, { ...fields, ...(account.isAdmin === undefined ? {} : { isAdmin: account.isAdmin }) });
    if (existing) await this.store.revokeAllSessions(id);
    return id;
  }

  // ---------------------------------------------------------------- Sitzungen

  /** Die Person zu einem Sitzungs-Token, oder null. Schreibt die letzte Nutzung höchstens alle fünf Minuten. */
  async userForSession(token: string | null | undefined): Promise<AuthUserRecord | null> {
    if (!token) return null;
    const user = await this.store.findSessionUser(token);
    if (!user) return null;
    const now = Date.now();
    if ((this.lastTouch.get(token) ?? 0) < now - TOUCH_INTERVAL_MS) {
      if (this.lastTouch.size > 10_000) this.lastTouch.clear();
      this.lastTouch.set(token, now);
      await this.store.touchSession(token);
    }
    return user;
  }

  async logout(token: string | null | undefined): Promise<void> {
    if (token) await this.store.revokeSessionByToken(token);
  }

  /** Abmeldung am zentralen Konto: beendet die passenden Sitzungen. */
  async logoutFromIdp(input: { sid?: string | null; subject?: string | null }): Promise<number> {
    return this.store.revokeSessionsByIdp(input);
  }

  async listSessions(userId: UserId, currentToken: string | null): Promise<SessionRecord[]> {
    if (currentToken) await this.store.touchSession(currentToken);
    return this.store.listSessions(userId, currentToken);
  }

  async revokeSession(userId: UserId, sessionId: UserId): Promise<void> {
    if (!(await this.store.revokeSession(userId, sessionId))) authFail('auth.session_not_found', 404);
  }

  // ---------------------------------------------------------------- Löschen

  /** Löscht die Person in dieser App samt Inhalten (`beforeDeleteUser`). */
  async deleteAccount(userId: UserId): Promise<void> {
    const { id } = await this.requireUser(userId);
    await this.beforeDeleteUser?.(id);
    await this.store.deleteUser(id);
  }

  /** Das zentrale Konto ist gelöscht (Ereignis `user.deleted`). Idempotent; `false`, wenn die Person hier unbekannt ist. */
  async deleteAccountFromIdp(subject: string): Promise<boolean> {
    const user = subject ? await this.store.findUserByIdpSubject(subject) : null;
    if (!user) return false;
    await this.deleteAccount(user.id);
    return true;
  }
}
