import { createHmac, timingSafeEqual } from 'node:crypto';

import { VEIT_GROUPS_WEBHOOK_EVENTS, type VeitGroupsWebhookEvent, type VeitGroupsWebhookEventType } from './types.js';

/** Header mit der Signatur eines Webhooks. */
export const VEIT_GROUPS_SIGNATURE_HEADER = 'x-veit-signature';

type RawBody = string | Uint8Array;

function bytes(body: RawBody): Buffer {
  return typeof body === 'string' ? Buffer.from(body, 'utf8') : Buffer.from(body.buffer, body.byteOffset, body.byteLength);
}

/** Signatur für `X-Veit-Signature`: `sha256=<hex HMAC-SHA256(body, apiKey)>` (für das Konto und Tests). */
export function signVeitGroupsWebhook(rawBody: RawBody, apiKey: string): string {
  return `sha256=${createHmac('sha256', apiKey).update(bytes(rawBody)).digest('hex')}`;
}

/**
 * Prüft die Signatur eines Webhooks gegen den unveränderten Body (die rohen Bytes, nicht neu serialisiertes JSON).
 * Vergleich in konstanter Zeit; fehlender, mehrfacher oder falsch geformter Header ergibt `false`.
 */
export function verifyVeitGroupsWebhook(
  rawBody: RawBody,
  signatureHeader: string | readonly string[] | null | undefined,
  apiKey: string,
): boolean {
  if (!apiKey) return false;
  const header = Array.isArray(signatureHeader) ? (signatureHeader.length === 1 ? signatureHeader[0] : null) : signatureHeader;
  if (typeof header !== 'string') return false;
  const match = /^sha256=([0-9a-f]{64})$/i.exec(header.trim());
  if (!match) return false;
  const given = Buffer.from(match[1]!.toLowerCase(), 'hex');
  const expected = createHmac('sha256', apiKey).update(bytes(rawBody)).digest();
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Liest den Body eines Webhooks; `null`, wenn er nicht zur Schnittstelle passt. Unbekannte Events ergeben `null`. */
export function parseVeitGroupsWebhook(rawBody: RawBody): VeitGroupsWebhookEvent | null {
  let value: unknown;
  try {
    value = JSON.parse(bytes(rawBody).toString('utf8'));
  } catch {
    return null;
  }
  if (value == null || typeof value !== 'object' || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (!VEIT_GROUPS_WEBHOOK_EVENTS.includes(raw.event as VeitGroupsWebhookEventType)) return null;
  if (typeof raw.groupId !== 'string' || raw.groupId === '') return null;
  if (raw.sub != null && typeof raw.sub !== 'string') return null;
  if (typeof raw.at !== 'string') return null;
  return {
    event: raw.event as VeitGroupsWebhookEventType,
    groupId: raw.groupId,
    ...(typeof raw.sub === 'string' ? { sub: raw.sub } : {}),
    at: raw.at,
  };
}

/** Signatur prüfen und Body lesen in einem Schritt; `null` bei falscher Signatur oder unpassendem Body. */
export function readVeitGroupsWebhook(
  rawBody: RawBody,
  signatureHeader: string | readonly string[] | null | undefined,
  apiKey: string,
): VeitGroupsWebhookEvent | null {
  return verifyVeitGroupsWebhook(rawBody, signatureHeader, apiKey) ? parseVeitGroupsWebhook(rawBody) : null;
}
