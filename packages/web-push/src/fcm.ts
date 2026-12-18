import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { WebPushPayload, WebPushSendOptions } from './index.js';

/**
 * Push an native Apps über Firebase Cloud Messaging (HTTP v1), als zweiter Zustellweg neben Web Push (VAPID). Gleiche
 * Nutzlast wie Web Push (`WebPushPayload`), damit der Host einmal entscheidet, wer was bekommt, und dann an beide
 * Kanäle verteilt:
 *
 *   const fcm = createFcmSender({ account: loadFcmServiceAccount() });   // null ohne Konfiguration
 *   const result = await fcm?.sendToTokens(tokens, { title, body, url, tag });
 *   for (const token of result.invalidTokens) await forgetDevice(token);  // App deinstalliert, Token abgelaufen
 *
 * Anmeldung beim Google-OAuth-Endpunkt mit dem Service-Account (JWT RS256, Scope firebase.messaging); das Zugriffstoken
 * wird bis kurz vor Ablauf wiederverwendet. Keine zusätzliche Abhängigkeit.
 */

/** Felder der Service-Account-JSON aus der Firebase-Konsole, die der Versand braucht. */
export type FcmServiceAccount = {
  project_id: string;
  client_email: string;
  private_key: string;
  token_uri?: string;
};

export type FcmSendResult =
  | { ok: true; name: string }
  /** `invalidToken`: das Gerät gibt es so nicht mehr (UNREGISTERED, ungültiges Token) → Token löschen. */
  | { ok: false; status: number; code: string; invalidToken: boolean };

export type FcmBatchResult = { sent: number; failed: number; invalidTokens: string[] };

export type FcmSender = {
  send(token: string, payload: WebPushPayload, options?: Pick<WebPushSendOptions, 'ttl' | 'urgency'>): Promise<FcmSendResult>;
  sendToTokens(tokens: readonly string[], payload: WebPushPayload, options?: Pick<WebPushSendOptions, 'ttl' | 'urgency'>): Promise<FcmBatchResult>;
};

export type FcmSenderOptions = {
  account: FcmServiceAccount;
  /** Für Tests; Standard globales fetch. */
  fetch?: typeof fetch;
  /** Für Tests; Sekunden seit 1970. */
  now?: () => number;
};

const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const DEFAULT_TOKEN_URI = 'https://oauth2.googleapis.com/token';
const INVALID_TOKEN_CODES = new Set(['UNREGISTERED', 'INVALID_ARGUMENT', 'SENDER_ID_MISMATCH']);

/**
 * Service-Account aus `FCM_SERVICE_ACCOUNT_FILE` (bzw. `path`), sonst null: ohne Datei gibt es keinen FCM-Versand,
 * Web Push läuft weiter. Wirft bei einer Datei ohne die nötigen Felder.
 */
export function loadFcmServiceAccount(path = process.env.FCM_SERVICE_ACCOUNT_FILE?.trim()): FcmServiceAccount | null {
  if (!path) return null;
  const parsed = JSON.parse(readFileSync(path, 'utf8')) as Partial<FcmServiceAccount>;
  if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
    throw new Error(`FCM service account ${path}: project_id, client_email and private_key are required`);
  }
  return { project_id: parsed.project_id, client_email: parsed.client_email, private_key: parsed.private_key, token_uri: parsed.token_uri };
}

const b64url = (value: string | Buffer) => Buffer.from(value).toString('base64url');

/** Das signierte JWT für den Token-Abruf (RFC 7523). */
export function fcmAssertion(account: FcmServiceAccount, nowSec: number): string {
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(
    JSON.stringify({ iss: account.client_email, scope: SCOPE, aud: account.token_uri ?? DEFAULT_TOKEN_URI, iat: nowSec, exp: nowSec + 3600 }),
  );
  const signature = createSign('RSA-SHA256').update(`${header}.${claims}`).sign(account.private_key);
  return `${header}.${claims}.${b64url(signature)}`;
}

/** FCM-Nachricht aus der Web-Push-Nutzlast. `data` nimmt nur Strings, darum werden Werte umgewandelt. */
export function fcmMessage(token: string, payload: WebPushPayload, options: Pick<WebPushSendOptions, 'ttl' | 'urgency'> = {}) {
  const data: Record<string, string> = {};
  for (const [key, value] of Object.entries(payload.data ?? {})) {
    if (value != null) data[key] = typeof value === 'string' ? value : JSON.stringify(value);
  }
  if (payload.url) data.url = payload.url;
  if (payload.tag) data.tag = payload.tag;
  if (payload.timestamp != null) data.timestamp = String(payload.timestamp);
  return {
    message: {
      token,
      notification: { title: payload.title, ...(payload.body ? { body: payload.body } : {}) },
      ...(Object.keys(data).length ? { data } : {}),
      android: {
        priority: options.urgency === 'high' ? 'HIGH' : 'NORMAL',
        ttl: `${options.ttl ?? 24 * 3600}s`,
        ...(payload.tag ? { collapse_key: payload.tag } : {}),
        notification: { ...(payload.tag ? { tag: payload.tag } : {}) },
      },
    },
  };
}

function errorCode(body: unknown): string {
  const error = (body as { error?: { status?: string; details?: Array<{ errorCode?: string }> } } | null)?.error;
  return error?.details?.find((d) => d.errorCode)?.errorCode ?? error?.status ?? 'UNKNOWN';
}

export function createFcmSender(options: FcmSenderOptions): FcmSender {
  const { account } = options;
  const doFetch = options.fetch ?? fetch;
  const now = options.now ?? (() => Math.floor(Date.now() / 1000));
  let cached: { token: string; expiresAt: number } | null = null;

  const accessToken = async (): Promise<string> => {
    if (cached && cached.expiresAt - 60 > now()) return cached.token;
    const res = await doFetch(account.token_uri ?? DEFAULT_TOKEN_URI, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: fcmAssertion(account, now()) }).toString(),
    });
    const body = (await res.json().catch(() => null)) as { access_token?: string; expires_in?: number } | null;
    if (!res.ok || !body?.access_token) throw new Error(`FCM OAuth failed (${res.status})`);
    cached = { token: body.access_token, expiresAt: now() + (body.expires_in ?? 3600) };
    return cached.token;
  };

  const send: FcmSender['send'] = async (token, payload, sendOptions) => {
    const url = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(account.project_id)}/messages:send`;
    const post = async () =>
      doFetch(url, {
        method: 'POST',
        headers: { authorization: `Bearer ${await accessToken()}`, 'content-type': 'application/json' },
        body: JSON.stringify(fcmMessage(token, payload, sendOptions)),
      });
    let res = await post();
    if (res.status === 401) {
      // Token widerrufen oder Uhr verstellt: einmal neu holen.
      cached = null;
      res = await post();
    }
    const body = (await res.json().catch(() => null)) as { name?: string } | null;
    if (res.ok) return { ok: true, name: body?.name ?? '' };
    const code = errorCode(body);
    return { ok: false, status: res.status, code, invalidToken: res.status === 404 || INVALID_TOKEN_CODES.has(code) };
  };

  return {
    send,
    async sendToTokens(tokens, payload, sendOptions) {
      const result: FcmBatchResult = { sent: 0, failed: 0, invalidTokens: [] };
      for (const token of new Set(tokens)) {
        try {
          const r = await send(token, payload, sendOptions);
          if (r.ok) result.sent += 1;
          else {
            result.failed += 1;
            if (r.invalidToken) result.invalidTokens.push(token);
          }
        } catch {
          result.failed += 1;
        }
      }
      return result;
    },
  };
}
