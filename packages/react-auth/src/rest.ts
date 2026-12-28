import { sessionInit } from './apiBase.js';

/** Status of a VeitApiError when no answer arrived at all (offline, DNS, CORS, aborted). */
export const VEIT_NETWORK_ERROR_STATUS = 0;

/** Optional parts of a JSON error body `{ code, detail?, fields? }`. */
export type VeitApiErrorExtra = {
  /** Technical detail the server sent, for a "Details" line; never the main message. */
  detail?: string;
  /** Names of the invalid fields of a validation error. */
  fields?: string[];
  /** Error code per invalid field, from a body `fields: { name: code }` (e.g. '@veit/app-settings/fastify'). */
  fieldErrors?: Record<string, string>;
  cause?: unknown;
};

/**
 * A failed call to the account API; code is the i18n key the server sent ('auth.invalid_credentials').
 * status is the HTTP status, or VEIT_NETWORK_ERROR_STATUS (0) when the server could not be reached.
 */
export class VeitApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly reasons: string[];
  readonly detail?: string;
  readonly fields?: string[];
  readonly fieldErrors?: Record<string, string>;

  constructor(status: number, code: string, reasons: string[] = [], extra: VeitApiErrorExtra = {}) {
    super(code);
    this.name = 'VeitApiError';
    this.status = status;
    this.code = code;
    this.reasons = reasons;
    if (extra.detail !== undefined) this.detail = extra.detail;
    if (extra.fields !== undefined) this.fields = extra.fields;
    if (extra.fieldErrors !== undefined) this.fieldErrors = extra.fieldErrors;
    // Set by hand: `new Error(msg, { cause })` needs lib ES2022, and hosts compile this source with their own lib.
    if (extra.cause !== undefined) Object.defineProperty(this, 'cause', { value: extra.cause, configurable: true, writable: true });
  }
}

/** True for a request that got no answer. */
export function isVeitNetworkError(error: unknown): boolean {
  if (error instanceof VeitApiError) return error.status === VEIT_NETWORK_ERROR_STATUS;
  return error instanceof TypeError;
}

/**
 * Options of veitFetchJson. Everything of RequestInit except `body` is passed to fetch (cache, signal, keepalive,
 * mode, priority …); `body` is JSON-encoded, a FormData goes as it is.
 */
export type VeitFetchJsonInit = Omit<RequestInit, 'body' | 'headers' | 'method'> & {
  method?: string;
  body?: unknown;
  /** Extra headers (e.g. a CSRF token or a tenant id); they win over the JSON content type. */
  headers?: HeadersInit;
};

function mergeHeaders(json: boolean, session: Record<string, string>, extra: HeadersInit | undefined): Headers {
  const headers = new Headers({ ...session, ...(json ? { 'Content-Type': 'application/json' } : {}) });
  new Headers(extra).forEach((value, key) => headers.set(key, value));
  return headers;
}

/** A body `fields` as a list of names or as `{ name: code }`. */
function parseFields(raw: unknown): Pick<VeitApiErrorExtra, 'fields' | 'fieldErrors'> {
  if (Array.isArray(raw)) return { fields: raw.map(String) };
  if (typeof raw === 'object' && raw !== null) {
    const fieldErrors = Object.fromEntries(Object.entries(raw as Record<string, unknown>).map(([k, v]) => [k, String(v)]));
    return { fields: Object.keys(fieldErrors), fieldErrors };
  }
  return {};
}

/**
 * JSON request with the session (cookie on the web, token in the app, only to the app's own API); throws VeitApiError on
 * a non-2xx answer and when no answer arrived (`network`).
 */
export async function veitFetchJson<T>(url: string, init?: VeitFetchJsonInit): Promise<T> {
  const { method, body: payload, headers, ...requestInit } = init ?? {};
  const session = sessionInit(url);
  const form = payload instanceof FormData;
  let res: Response;
  try {
    res = await fetch(url, {
      credentials: session.credentials,
      ...requestInit,
      method: method ?? 'GET',
      headers: mergeHeaders(payload !== undefined && !form, session.headers, headers),
      body: payload === undefined || form ? (payload as FormData | undefined) : JSON.stringify(payload),
    });
  } catch (err) {
    if (init?.signal?.aborted) throw err;
    throw new VeitApiError(VEIT_NETWORK_ERROR_STATUS, 'network', [], { cause: err });
  }
  const text = await res.text();
  let body: Record<string, unknown> | null = null;
  if (text) {
    try {
      body = JSON.parse(text) as Record<string, unknown>;
    } catch {
      body = null;
    }
  }
  if (!res.ok) {
    const code = typeof body?.code === 'string' ? body.code : typeof body?.error === 'string' ? body.error : `http_${res.status}`;
    throw new VeitApiError(res.status, code, Array.isArray(body?.reasons) ? (body.reasons as string[]) : [], {
      detail: typeof body?.detail === 'string' ? body.detail : undefined,
      ...parseFields(body?.fields),
    });
  }
  return body as T;
}
