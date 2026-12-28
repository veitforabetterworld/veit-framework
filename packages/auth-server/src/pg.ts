import type { Pool } from 'pg';
import { sha256hex } from './service.js';
import type { AuthStore, AuthUserPatch, AuthUserRecord, SessionRecord } from './types.js';

/**
 * Tabellen von `createPgAuthStore`. Apps übernehmen das in eine Migration (mehrfach ausführbar) und dürfen `users` um
 * eigene Spalten erweitern. Sitzungs-Token stehen nur als sha256 darin.
 */
export const AUTH_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  password_hash TEXT,
  is_admin BOOLEAN NOT NULL DEFAULT false,
  idp_subject TEXT,
  picture_url TEXT,
  locale TEXT,
  idp_roles TEXT[],
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_idp_subject_key ON users (idp_subject) WHERE idp_subject IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS users_email_key ON users (lower(email));

CREATE TABLE IF NOT EXISTS user_sessions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  login_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  ip_address TEXT,
  user_agent TEXT,
  device_name TEXT,
  idp_sid TEXT
);
CREATE INDEX IF NOT EXISTS user_sessions_user ON user_sessions (user_id);
CREATE INDEX IF NOT EXISTS user_sessions_idp_sid ON user_sessions (idp_sid) WHERE idp_sid IS NOT NULL;
`;

const USER_COLUMNS: Record<keyof AuthUserPatch, string> = {
  email: 'email',
  firstName: 'first_name',
  lastName: 'last_name',
  passwordHash: 'password_hash',
  isAdmin: 'is_admin',
  idpSubject: 'idp_subject',
  pictureUrl: 'picture_url',
  locale: 'locale',
  idpRoles: 'idp_roles',
};

const USER_SELECT = `u.id::text AS id, u.email, u.first_name, u.last_name, u.password_hash, u.is_admin, u.idp_subject,
  u.picture_url, u.locale, u.idp_roles, u.created_at`;

/** Gelöschte Personen findet keine Abfrage. */
const ACTIVE = `u.deleted_at IS NULL`;

type UserRow = {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  password_hash: string | null;
  is_admin: boolean;
  idp_subject: string | null;
  picture_url: string | null;
  locale: string | null;
  idp_roles: string[] | null;
  created_at: Date;
};

function toUser(row: UserRow | undefined): AuthUserRecord | null {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    firstName: row.first_name,
    lastName: row.last_name,
    passwordHash: row.password_hash,
    isAdmin: row.is_admin,
    idpSubject: row.idp_subject,
    pictureUrl: row.picture_url,
    locale: row.locale,
    idpRoles: row.idp_roles,
    createdAt: row.created_at,
  };
}

export type PgAuthStoreOptions = {
  /**
   * Weich löschen: Die Zeile bleibt, damit Verweise anderer Tabellen halten, verliert aber alle persönlichen Angaben;
   * die Sitzungen gehen weg. Standard ist DELETE (ON DELETE CASCADE).
   */
  softDelete?: boolean;
};

/** `AuthStore` auf den Tabellen von `AUTH_SCHEMA_SQL`. */
export function createPgAuthStore(pool: Pool, options: PgAuthStoreOptions = {}): AuthStore {
  const one = async (sql: string, params: unknown[]) => toUser((await pool.query<UserRow>(sql, params)).rows[0]);

  return {
    findUserById: (id) => one(`SELECT ${USER_SELECT} FROM users u WHERE u.id = $1 AND ${ACTIVE}`, [id]),
    findUserByEmail: (email) =>
      one(`SELECT ${USER_SELECT} FROM users u WHERE lower(u.email) = $1 AND ${ACTIVE}`, [email]),
    findUserByIdpSubject: (subject) => one(`SELECT ${USER_SELECT} FROM users u WHERE u.idp_subject = $1 AND ${ACTIVE}`, [subject]),

    async insertUser(user) {
      const result = await pool.query<{ id: string }>(
        `INSERT INTO users (email, first_name, last_name, password_hash, idp_subject) VALUES ($1, $2, $3, $4, $5) RETURNING id::text`,
        [user.email, user.firstName, user.lastName, user.passwordHash, user.idpSubject],
      );
      return result.rows[0].id;
    },

    async updateUser(id, patch) {
      const entries = Object.entries(patch).filter(([, value]) => value !== undefined) as Array<[keyof AuthUserPatch, unknown]>;
      if (entries.length === 0) return;
      const sets = entries.map(([key], index) => `${USER_COLUMNS[key]} = $${index + 2}`);
      await pool.query(`UPDATE users SET ${sets.join(', ')} WHERE id = $1`, [id, ...entries.map(([, value]) => value)]);
    },

    async deleteUser(id) {
      if (!options.softDelete) {
        await pool.query(`DELETE FROM users WHERE id = $1`, [id]);
        return;
      }
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(
          `UPDATE users SET deleted_at = NOW(), email = 'deleted-' || id || '@invalid', first_name = '', last_name = '',
                  password_hash = NULL, is_admin = false, idp_subject = NULL, picture_url = NULL, locale = NULL, idp_roles = NULL
           WHERE id = $1`,
          [id],
        );
        await client.query(`DELETE FROM user_sessions WHERE user_id = $1`, [id]);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },

    async revokeSessionsByIdp({ sid, subject }) {
      if (!sid && !subject) return 0;
      const result = sid
        ? await pool.query(`UPDATE user_sessions SET revoked_at = NOW() WHERE idp_sid = $1 AND revoked_at IS NULL`, [sid])
        : await pool.query(
            `UPDATE user_sessions s SET revoked_at = NOW() FROM users u
             WHERE u.id = s.user_id AND u.idp_subject = $1 AND s.revoked_at IS NULL`,
            [subject],
          );
      return result.rowCount ?? 0;
    },

    async createSession(session) {
      await pool.query(
        `INSERT INTO user_sessions (user_id, token_hash, last_used_at, expires_at, ip_address, user_agent, device_name, idp_sid)
         VALUES ($1, $2, NOW(), $3, $4, $5, $6, $7)`,
        [session.userId, sha256hex(session.token), session.expiresAt, session.ipAddress, session.userAgent, session.deviceName, session.idpSid],
      );
    },

    findSessionUser: (token) =>
      one(
        `SELECT ${USER_SELECT} FROM user_sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > NOW() AND ${ACTIVE}`,
        [sha256hex(token)],
      ),

    async touchSession(token) {
      await pool.query(`UPDATE user_sessions SET last_used_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL`, [
        sha256hex(token),
      ]);
    },

    async listSessions(userId, currentToken) {
      const current = currentToken ? sha256hex(currentToken) : '';
      const result = await pool.query<{
        id: string;
        login_time: Date;
        last_used_at: Date | null;
        expires_at: Date;
        ip_address: string | null;
        user_agent: string | null;
        device_name: string | null;
        is_current: boolean;
      }>(
        `SELECT id::text, login_time, last_used_at, expires_at, ip_address, user_agent, device_name,
                token_hash = $2 AS is_current
         FROM user_sessions
         WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > NOW()
         ORDER BY coalesce(last_used_at, login_time) DESC`,
        [userId, current],
      );
      return result.rows.map(
        (row): SessionRecord => ({
          id: row.id,
          loginTime: row.login_time,
          lastUsedAt: row.last_used_at,
          expiresAt: row.expires_at,
          ipAddress: row.ip_address,
          userAgent: row.user_agent,
          deviceName: row.device_name,
          isCurrent: row.is_current,
        }),
      );
    },

    async revokeSession(userId, sessionId) {
      const result = await pool.query(
        `UPDATE user_sessions SET revoked_at = NOW() WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL`,
        [sessionId, userId],
      );
      return (result.rowCount ?? 0) > 0;
    },

    async revokeSessionByToken(token) {
      await pool.query(`UPDATE user_sessions SET revoked_at = NOW() WHERE token_hash = $1`, [sha256hex(token)]);
    },

    async revokeAllSessions(userId) {
      await pool.query(`UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`, [userId]);
    },

    async purgeExpiredSessions() {
      await pool.query(`DELETE FROM user_sessions WHERE expires_at < NOW() - INTERVAL '1 day'`);
    },
  };
}
