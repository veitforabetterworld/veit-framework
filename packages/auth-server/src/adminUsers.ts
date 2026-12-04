import type { FastifyInstance, FastifyRequest } from 'fastify';
import { isAuthError } from './errors.js';
import { getAuthUser, type FastifyAuth } from './fastify.js';

/**
 * Die Benutzerliste des Adminbereichs: alle Konten dieser App mit Rollen und letzter Anmeldung, nur lesend. Rollen
 * vergibt das zentrale Konto (ZITADEL); `users.is_admin` und `users.idp_roles` setzt jeder Login neu.
 */

/** Ein Konto in der Liste, wie `GET {prefix}/users` es schickt (Zeiten als ISO-Text). */
export type AdminUserJson = {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  picture_url: string | null;
  is_admin: boolean;
  /** Rollen dieses Projekts beim letzten Login über das zentrale Konto, z. B. `['admin', 'user']`. */
  roles: string[];
  /** Mit dem zentralen Konto verknüpft (`users.idp_subject`). */
  sso: boolean;
  email_verified_at: string | null;
  created_at: string;
  /** Letzte Anmeldung in dieser App (jüngste Sitzung), null ohne Sitzung. */
  last_login_at: string | null;
};

/** Antwort von `GET {prefix}/users`. */
export type AdminUsersResponse = {
  users: Array<AdminUserJson & Record<string, unknown>>;
  /** Wo Admins die Rollen vergeben (Konsole des zentralen Kontos), null ohne SSO. */
  manage_url: string | null;
};

/** Was `listAdminUsers` braucht: ein `pg.Pool` oder ein Client. */
export type AdminUsersDb = {
  query: (text: string, values?: unknown[]) => Promise<{ rows: unknown[] }>;
};

type Row = {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  picture_url: string | null;
  is_admin: boolean;
  idp_roles: string[] | null;
  idp_subject: string | null;
  email_verified_at: Date | null;
  created_at: Date;
  last_login_at: Date | null;
};

const iso = (value: Date | null) => (value ? value.toISOString() : null);

/** Alle nicht gelöschten Konten (Tabellen von `AUTH_SCHEMA_SQL`), neueste Anmeldung zuerst. */
export async function listAdminUsers(db: AdminUsersDb): Promise<AdminUserJson[]> {
  const { rows } = await db.query(
    `SELECT u.id::text AS id, u.email, u.first_name, u.last_name, u.picture_url, u.is_admin, u.idp_roles, u.idp_subject,
            u.email_verified_at, u.created_at, s.last_login_at
       FROM users u
       LEFT JOIN (SELECT user_id, max(login_time) AS last_login_at FROM user_sessions GROUP BY user_id) s ON s.user_id = u.id
      WHERE u.deleted_at IS NULL
      ORDER BY s.last_login_at DESC NULLS LAST, u.id`,
  );
  return (rows as Row[]).map((row) => ({
    id: row.id,
    email: row.email,
    first_name: row.first_name,
    last_name: row.last_name,
    picture_url: row.picture_url,
    is_admin: row.is_admin,
    roles: row.idp_roles ?? (row.is_admin ? ['admin'] : []),
    sso: row.idp_subject !== null,
    email_verified_at: iso(row.email_verified_at),
    created_at: row.created_at.toISOString(),
    last_login_at: iso(row.last_login_at),
  }));
}

/** Die Konsole des zentralen Kontos (ZITADEL), in der Admins Rollen vergeben: `${issuer}/ui/console`. */
export function zitadelConsoleUrl(issuer: string): string {
  return `${issuer.replace(/\/+$/, '')}/ui/console`;
}

export type FastifyAdminUsersOptions = {
  /** Rückgabe von `registerFastifyAuth`: `requireAdmin` schützt die Routen, `service.deleteAccount` löscht. */
  auth: FastifyAuth;
  db: AdminUsersDb;
  /** Präfix des Adminbereichs, z. B. `/v1/admin` oder `/api/v1/admin`; die Routen sind `{prefix}/users`. */
  prefix: string;
  /** Wo die Rollen vergeben werden, z. B. `zitadelConsoleUrl(process.env.SSO_ISSUER)`; null ohne SSO. */
  manageUrl?: string | null;
  /** Eigene Spalten der App je Konto, z. B. `{ lamp_count: 3 }`; Schlüssel ist die id. */
  extend?: (ids: string[]) => Promise<Map<string, Record<string, unknown>>>;
  /**
   * `DELETE {prefix}/users/:id` löscht das Konto in dieser App mit ihren Daten (`AuthService.deleteAccount`, also
   * mit `beforeDeleteUser` und Soft-Delete des Stores). Meldet sich die Person wieder an, entsteht ein leeres Konto.
   * 400 `auth.admin_delete_self` für das eigene Konto, 400 `auth.last_admin`, 404 `auth.user_not_found`. Standard aus.
   */
  allowDelete?: boolean;
};

/**
 * `GET {prefix}/users` (Liste mit `manage_url`) und mit `allowDelete` `DELETE {prefix}/users/:id`, beide nur für
 * Admins. Gegenstück im Browser: `VeitAdminUsersPage` aus `@veit/react-admin`.
 */
export function registerFastifyAdminUsers(app: FastifyInstance, options: FastifyAdminUsersOptions): void {
  const base = `${options.prefix.replace(/\/+$/, '')}/users`;
  const admin = { preHandler: options.auth.requireAdmin };

  app.get(base, admin, async (): Promise<AdminUsersResponse> => {
    const users = await listAdminUsers(options.db);
    const extra = options.extend ? await options.extend(users.map((user) => user.id)) : null;
    return {
      users: users.map((user) => ({ ...(extra?.get(user.id) ?? {}), ...user })),
      manage_url: options.manageUrl ?? null,
    };
  });

  if (!options.allowDelete) return;
  app.delete(`${base}/:id`, admin, async (req: FastifyRequest<{ Params: { id: string } }>, reply) => {
    const id = req.params.id;
    const fail = (status: number, code: string) => reply.status(status).send({ error: code, code });
    if (!/^\d+$/.test(id)) return fail(404, 'auth.user_not_found');
    if (String(getAuthUser(req)?.id) === id) return fail(400, 'auth.admin_delete_self');
    try {
      await options.auth.service.deleteAccount(id);
    } catch (error) {
      if (isAuthError(error)) return fail(error.status, error.code);
      throw error;
    }
    return reply.status(204).send();
  });
}
