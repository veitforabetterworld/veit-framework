import type { VeitGroup, VeitGroupDetail, VeitGroupMember, VeitGroupsUser, VeitServiceGrant, VeitUserGroup } from './types.js';

/** Zeitlimit je Anfrage an das Konto (ms). */
export const VEIT_GROUPS_TIMEOUT_MS = 10_000;
/** Höchstens so viele IDs je `GET /service/groups?ids=…`; längere Listen werden aufgeteilt. */
export const VEIT_GROUPS_IDS_PER_REQUEST = 100;

export type VeitGroupsClientOptions = {
  /** Ursprung des Kontos, z. B. `https://account.plenivo.de`; die Pfade `/api/v1/service/…` hängt der Client an. */
  baseUrl: string;
  /** Dienst-Schlüssel (`Authorization: Bearer …`), z. B. aus `VEIT_GROUPS_API_KEY`. */
  apiKey: string;
  /** Eigenes `fetch` (Tests, Proxy); Standard: globales `fetch`. */
  fetch?: typeof fetch;
  /** Zeitlimit je Anfrage in ms; Standard `VEIT_GROUPS_TIMEOUT_MS`. */
  timeoutMs?: number;
};

export type VeitGroupsClient = {
  /** Gruppen einer Person (Mitglied oder effektiv Admin). Unbekannte Person: `[]`. */
  userGroups(sub: string): Promise<VeitUserGroup[]>;
  /** Gruppe mit Mitgliedern, Untergruppen und effektiven Admins; `null`, wenn es sie nicht (mehr) gibt. */
  group(id: string): Promise<VeitGroupDetail | null>;
  /** Mehrere Gruppen ohne Mitglieder; unbekannte IDs fehlen im Ergebnis. */
  groups(ids: readonly string[]): Promise<VeitGroup[]>;
  /** Name und E-Mail einer Person (Anzeige); `null`, wenn unbekannt. */
  user(sub: string): Promise<VeitGroupsUser | null>;
  /**
   * Die Person nutzt diesen Dienst: das Konto stellt die Standardrolle des Dienstes (`defaultRole` in
   * veit-konto/config/services.json) in seinem Projekt sicher, damit er im Konto als verbunden gilt. Idempotent; `null`,
   * wenn es die Person nicht gibt; `{ role: null }` bei Diensten ohne Standardrolle. Beim Login:
   * `ensureVeitUserGrantOnLogin`. Optional nur, damit eigene Fakes des Typs in Tests der Dienste nicht brechen;
   * `createVeitGroupsClient` liefert es immer.
   */
  ensureUserGrant?(sub: string): Promise<VeitServiceGrant | null>;
};

/** Basisklasse aller Fehler des Clients. */
export class VeitGroupsError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'VeitGroupsError';
  }
}

/** Das Konto hat mit einem Fehlerstatus geantwortet (außer 404 bei Lesezugriffen, die `null`/`[]` liefern). */
export class VeitGroupsHttpError extends VeitGroupsError {
  readonly status: number;
  /** Fehlercode aus dem JSON (`{ error }` bzw. `{ code }`), falls vorhanden. */
  readonly code: string | null;
  constructor(status: number, code: string | null, path: string) {
    super(`[veit-groups] ${path}: HTTP ${status}${code ? ` (${code})` : ''}`);
    this.name = 'VeitGroupsHttpError';
    this.status = status;
    this.code = code;
  }
}

/** 401/403: Schlüssel fehlt, ist falsch oder der Dienst ist im Konto nicht freigeschaltet. */
export class VeitGroupsAuthError extends VeitGroupsHttpError {
  constructor(status: number, code: string | null, path: string) {
    super(status, code, path);
    this.name = 'VeitGroupsAuthError';
  }
}

/** Keine Antwort innerhalb des Zeitlimits. */
export class VeitGroupsTimeoutError extends VeitGroupsError {
  constructor(path: string, timeoutMs: number) {
    super(`[veit-groups] ${path}: no answer within ${timeoutMs} ms`);
    this.name = 'VeitGroupsTimeoutError';
  }
}

/** Netzwerkfehler oder Antwort, die nicht zur Schnittstelle passt. */
export class VeitGroupsResponseError extends VeitGroupsError {
  constructor(message: string, options?: { cause?: unknown }) {
    super(`[veit-groups] ${message}`, options);
    this.name = 'VeitGroupsResponseError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === 'object' && !Array.isArray(value);
}

function str(value: unknown, field: string): string {
  if (typeof value !== 'string') throw new VeitGroupsResponseError(`field ${field} is not a string`);
  return value;
}

function strOrNull(value: unknown, field: string): string | null {
  return value == null ? null : str(value, field);
}

function list(value: unknown, field: string): unknown[] {
  if (!Array.isArray(value)) throw new VeitGroupsResponseError(`field ${field} is not a list`);
  return value;
}

/** Prüft und kopiert eine Gruppe aus einer Antwort (zusätzliche Felder fallen weg). */
export function parseVeitGroup(value: unknown): VeitGroup {
  if (!isRecord(value)) throw new VeitGroupsResponseError('group is not an object');
  const id = str(value.id, 'group.id');
  return {
    id,
    name: str(value.name, 'group.name'),
    parentId: strOrNull(value.parentId, 'group.parentId'),
    rootId: value.rootId == null ? id : str(value.rootId, 'group.rootId'),
    createdAt: str(value.createdAt, 'group.createdAt'),
  };
}

function parseUserGroup(value: unknown): VeitUserGroup {
  const group = parseVeitGroup(value);
  const raw = value as Record<string, unknown>;
  const role = raw.role === 'admin' ? 'admin' : raw.role === 'member' ? 'member' : null;
  if (role == null) throw new VeitGroupsResponseError('group.role is neither admin nor member');
  return { ...group, role, effectiveAdmin: raw.effectiveAdmin === true || role === 'admin', isMember: raw.isMember !== false };
}

function parseMember(value: unknown): VeitGroupMember {
  if (!isRecord(value)) throw new VeitGroupsResponseError('member is not an object');
  return {
    sub: str(value.sub, 'member.sub'),
    name: typeof value.name === 'string' ? value.name : '',
    email: strOrNull(value.email, 'member.email'),
    admin: value.admin === true,
  };
}

function parseUser(value: unknown): VeitGroupsUser {
  if (!isRecord(value)) throw new VeitGroupsResponseError('user is not an object');
  return {
    sub: str(value.sub, 'user.sub'),
    name: typeof value.name === 'string' ? value.name : '',
    email: strOrNull(value.email, 'user.email'),
  };
}

/**
 * Client der Dienst-API des Kontos (Server zu Server). Jede Anfrage hat ein Zeitlimit; Fehler kommen als
 * `VeitGroupsError` (`…HttpError`, `…AuthError`, `…TimeoutError`, `…ResponseError`).
 *
 *   const groups = createVeitGroupsClient({ baseUrl: env.SSO_ISSUER, apiKey: env.VEIT_GROUPS_API_KEY });
 *   const mine = await groups.userGroups(user.idpSubject);
 */
export function createVeitGroupsClient(options: VeitGroupsClientOptions): Required<VeitGroupsClient> {
  const base = options.baseUrl.trim().replace(/\/+$/, '');
  if (!/^https?:\/\//.test(base)) throw new TypeError('[veit-groups] baseUrl must be an http(s) URL');
  const apiKey = options.apiKey.trim();
  if (!apiKey) throw new TypeError('[veit-groups] apiKey is required');
  const doFetch = options.fetch ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? VEIT_GROUPS_TIMEOUT_MS;

  /** GET (oder POST ohne Body) auf `/api/v1/service{path}`; 404 → `null`. */
  async function get(path: string, method: 'GET' | 'POST' = 'GET'): Promise<unknown | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response: Response;
    try {
      response = await doFetch(`${base}/api/v1/service${path}`, {
        method,
        headers: { authorization: `Bearer ${apiKey}`, accept: 'application/json' },
        signal: controller.signal,
      });
    } catch (error) {
      clearTimeout(timer);
      if (controller.signal.aborted) throw new VeitGroupsTimeoutError(path, timeoutMs);
      throw new VeitGroupsResponseError(`${path}: request failed`, { cause: error });
    }
    try {
      if (response.status === 404) return null;
      const text = await response.text();
      let body: unknown = null;
      if (text) {
        try {
          body = JSON.parse(text);
        } catch (error) {
          if (response.ok) throw new VeitGroupsResponseError(`${path}: answer is not JSON`, { cause: error });
        }
      }
      if (!response.ok) {
        const code = isRecord(body) ? (typeof body.error === 'string' ? body.error : typeof body.code === 'string' ? body.code : null) : null;
        if (response.status === 401 || response.status === 403) throw new VeitGroupsAuthError(response.status, code, path);
        throw new VeitGroupsHttpError(response.status, code, path);
      }
      return body;
    } catch (error) {
      if (controller.signal.aborted && !(error instanceof VeitGroupsError)) throw new VeitGroupsTimeoutError(path, timeoutMs);
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  const seg = (value: string) => {
    if (!value) throw new TypeError('[veit-groups] empty id');
    return encodeURIComponent(value);
  };

  return {
    async userGroups(sub) {
      const body = await get(`/users/${seg(sub)}/groups`);
      if (body == null) return [];
      if (!isRecord(body)) throw new VeitGroupsResponseError('user groups: not an object');
      return list(body.groups, 'groups').map(parseUserGroup);
    },
    async group(id) {
      const body = await get(`/groups/${seg(id)}`);
      if (body == null) return null;
      if (!isRecord(body)) throw new VeitGroupsResponseError('group: not an object');
      return {
        group: parseVeitGroup(body.group),
        members: list(body.members, 'members').map(parseMember),
        children: list(body.children ?? [], 'children').map(parseVeitGroup),
        effectiveAdmins: list(body.effectiveAdmins ?? [], 'effectiveAdmins').map((s, i) => str(s, `effectiveAdmins[${i}]`)),
      };
    },
    async groups(ids) {
      const unique = [...new Set(ids.filter((id) => id !== ''))];
      const out: VeitGroup[] = [];
      for (let i = 0; i < unique.length; i += VEIT_GROUPS_IDS_PER_REQUEST) {
        const chunk = unique.slice(i, i + VEIT_GROUPS_IDS_PER_REQUEST);
        const body = await get(`/groups?ids=${chunk.map(encodeURIComponent).join(',')}`);
        if (body == null) continue;
        if (!isRecord(body)) throw new VeitGroupsResponseError('groups: not an object');
        out.push(...list(body.groups, 'groups').map(parseVeitGroup));
      }
      return out;
    },
    async user(sub) {
      const body = await get(`/users/${seg(sub)}`);
      return body == null ? null : parseUser(body);
    },
    async ensureUserGrant(sub) {
      const body = await get(`/users/${seg(sub)}/grant`, 'POST');
      if (body == null) return null;
      if (!isRecord(body)) throw new VeitGroupsResponseError('grant: not an object');
      return { role: strOrNull(body.role, 'grant.role'), changed: body.changed === true };
    },
  };
}

/** Protokoll für `ensureVeitUserGrantOnLogin`; Standard `console`. */
export type VeitGrantLogger = { warn: (message: string) => void; info?: (message: string) => void };

let grantFailureLogged = false;

/**
 * Für `onLogin` offener Dienste: `ensureUserGrant` ohne den Login je aufzuhalten. Fehler (Konto nicht erreichbar,
 * Schlüssel falsch, Zeitlimit) werden geschluckt und nur einmal je Prozess gemeldet, bis es wieder klappt. Ohne Client
 * (kein `VEIT_GROUPS_API_KEY`) oder ohne `sub` passiert nichts. Gibt das Ergebnis oder `null` zurück.
 *
 *   onLogin: async (_user, claims) => { await ensureVeitUserGrantOnLogin(groupsClient(), String(claims.sub ?? '')); }
 */
export async function ensureVeitUserGrantOnLogin(
  client: Pick<VeitGroupsClient, 'ensureUserGrant'> | null | undefined,
  sub: string,
  log: VeitGrantLogger = console,
): Promise<VeitServiceGrant | null> {
  if (!client?.ensureUserGrant || !sub) return null;
  try {
    const result = await client.ensureUserGrant(sub);
    if (grantFailureLogged) log.info?.('[veit-groups] ensureUserGrant: account reachable again');
    grantFailureLogged = false;
    return result;
  } catch (error) {
    if (!grantFailureLogged) log.warn(`[veit-groups] ensureUserGrant failed, login continues: ${error instanceof Error ? error.message : String(error)}`);
    grantFailureLogged = true;
    return null;
  }
}
