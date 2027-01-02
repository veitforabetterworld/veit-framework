import webpush from 'web-push';
import type { FcmSender } from './fcm.js';

/**
 * Push to browsers by Web Push (RFC 8030 with VAPID, RFC 8292; no vendor account) and to the Android app by Firebase
 * Cloud Messaging. Both are subscriptions of the same kind; the app's endpoint is `fcm:` and its token.
 *
 * A user has one subscription per browser or device and one switch for all of them (`enabled`, default on). The host
 * decides what to send; the service sends to every subscription of a user and removes the ones the push service
 * reports as gone (404, 410).
 */

export type UserId = string | number;

/** What PushSubscription.toJSON() gives in the browser; the app sends `{ endpoint: 'fcm:…' }`, its keys are empty. */
export type WebPushSubscriptionInput = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

export type WebPushSubscriptionRecord = {
  id: string;
  userId: UserId;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent: string | null;
  createdAt: Date;
  lastSuccessAt: Date | null;
  lastFailureAt: Date | null;
};

export interface WebPushStore {
  /** Inserts or moves the endpoint to this user (a browser has one endpoint, whoever is signed in). */
  upsert(userId: UserId, input: WebPushSubscriptionInput, userAgent: string | null): Promise<WebPushSubscriptionRecord>;
  /** Removes the endpoint of this user; false when there was none. */
  remove(userId: UserId, endpoint: string): Promise<boolean>;
  removeById(id: string): Promise<void>;
  list(userId: UserId): Promise<WebPushSubscriptionRecord[]>;
  markResult(id: string, ok: boolean): Promise<void>;
  /** Default true when the user never switched. */
  isEnabled(userId: UserId): Promise<boolean>;
  setEnabled(userId: UserId, enabled: boolean): Promise<void>;
}

export type WebPushVapid = { publicKey: string; privateKey: string; subject: string };

/** What the service worker of '@veit/react-web-push' shows. */
export type WebPushPayload = {
  title: string;
  body?: string;
  /** Opened (same origin) when the notification is clicked. */
  url?: string;
  /** A newer notification with the same tag replaces the older one. */
  tag?: string;
  icon?: string;
  badge?: string;
  requireInteraction?: boolean;
  /** Epoch milliseconds of the event the notification is about. */
  timestamp?: number;
  data?: Record<string, unknown>;
  /** Buttons on the notification. The app shows the ones it registered for `category` (`useVeitPushOpen`). */
  category?: string;
  actions?: readonly WebPushAction[];
  /** Nothing is shown; the notification with this `tag` disappears. */
  close?: true;
};

/** A button that calls `post` (path on the same origin, without a session: put a one-time token in it). */
export type WebPushAction = { id: string; label: string; post: string };

export type WebPushSendOptions = {
  /** Seconds the push service keeps an undelivered message; default 24 h. */
  ttl?: number;
  urgency?: 'very-low' | 'low' | 'normal' | 'high';
  /** Only to this endpoint of the user (the test of one device). */
  endpoint?: string;
  /** Send although the user switched notifications off (only for an explicit test). */
  ignoreDisabled?: boolean;
};

export type WebPushSendResult = { sent: number; failed: number; removed: number };

/** Low-level send; the default uses the `web-push` library. Resolves with the push service's status code. */
export type WebPushSender = (
  subscription: WebPushSubscriptionInput,
  payload: string,
  options: { vapid: WebPushVapid; ttl: number; urgency: NonNullable<WebPushSendOptions['urgency']> },
) => Promise<{ statusCode: number }>;

export class WebPushError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code);
  }
}

export const defaultWebPushSender: WebPushSender = async (subscription, payload, options) => {
  try {
    const result = await webpush.sendNotification(subscription, payload, {
      vapidDetails: options.vapid,
      TTL: options.ttl,
      urgency: options.urgency,
    });
    return { statusCode: result.statusCode };
  } catch (error) {
    const statusCode = (error as { statusCode?: unknown }).statusCode;
    if (typeof statusCode === 'number') return { statusCode };
    throw error;
  }
};

/** A fresh VAPID key pair (base64url), e.g. for a setup script: `node -e "…generateVapidKeys()…"`. */
export function generateVapidKeys(): { publicKey: string; privateKey: string } {
  return webpush.generateVAPIDKeys();
}

export type WebPushServiceOptions = {
  store: WebPushStore;
  /** Read on every call; null or empty keys mean push is not set up (the routes say so, nothing is sent). */
  vapid: () => WebPushVapid | null | Promise<WebPushVapid | null>;
  sender?: WebPushSender;
  /** `createFcmSender` of `./fcm`, or a function when the account is a setting; without it the app cannot subscribe. */
  fcm?: FcmSender | null | (() => Promise<FcmSender | null>);
  /** Subscriptions per user; the oldest beyond it are dropped. Default 20. */
  maxPerUser?: number;
  /** Called for every failed delivery that did not remove the subscription. */
  onError?: (error: unknown, subscription: WebPushSubscriptionRecord) => void;
};

const ENDPOINT_MAX = 2048;
const FCM = 'fcm:';
const FCM_RE = /^fcm:[A-Za-z0-9_:%-]{20,1024}$/;
const KEY_RE = /^[A-Za-z0-9_-]+={0,2}$/;

/** Checks a subscription before it is stored: https endpoint with base64url keys, or `fcm:` and a token. */
export function parseWebPushSubscription(body: unknown): WebPushSubscriptionInput | null {
  if (typeof body !== 'object' || body === null) return null;
  const b = body as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  if (typeof b.endpoint !== 'string' || b.endpoint.length > ENDPOINT_MAX) return null;
  if (b.endpoint.startsWith(FCM)) return FCM_RE.test(b.endpoint) ? { endpoint: b.endpoint, keys: { p256dh: '', auth: '' } } : null;
  let url: URL;
  try {
    url = new URL(b.endpoint);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  const p256dh = b.keys?.p256dh;
  const auth = b.keys?.auth;
  if (typeof p256dh !== 'string' || typeof auth !== 'string') return null;
  if (!KEY_RE.test(p256dh) || !KEY_RE.test(auth) || p256dh.length > 200 || auth.length > 100) return null;
  return { endpoint: b.endpoint, keys: { p256dh, auth } };
}

export class WebPushService {
  private readonly sender: WebPushSender;

  constructor(private readonly o: WebPushServiceOptions) {
    this.sender = o.sender ?? defaultWebPushSender;
  }

  private async vapid(): Promise<WebPushVapid | null> {
    const v = await this.o.vapid();
    return v && v.publicKey && v.privateKey && v.subject ? v : null;
  }

  private async fcm(): Promise<FcmSender | null> {
    return (typeof this.o.fcm === 'function' ? await this.o.fcm() : this.o.fcm) ?? null;
  }

  async configured(): Promise<boolean> {
    return (await this.vapid()) !== null || (await this.fcm()) !== null;
  }

  async status(userId: UserId): Promise<{ publicKey: string | null; app: boolean; enabled: boolean; devices: number }> {
    return {
      // The application server key the browser subscribes with.
      publicKey: (await this.vapid())?.publicKey ?? null,
      app: (await this.fcm()) !== null,
      enabled: await this.o.store.isEnabled(userId),
      devices: (await this.o.store.list(userId)).length,
    };
  }

  setEnabled(userId: UserId, enabled: boolean): Promise<void> {
    return this.o.store.setEnabled(userId, enabled);
  }

  async subscribe(userId: UserId, body: unknown, userAgent: string | null = null): Promise<WebPushSubscriptionRecord> {
    const input = parseWebPushSubscription(body);
    if (!input) throw new WebPushError('web_push.subscription_invalid', 400);
    if (input.endpoint.startsWith(FCM) ? !(await this.fcm()) : !(await this.vapid())) throw new WebPushError('web_push.not_configured', 503);
    const record = await this.o.store.upsert(userId, input, userAgent ? userAgent.slice(0, 400) : null);
    const max = this.o.maxPerUser ?? 20;
    const all = await this.o.store.list(userId);
    if (all.length > max) {
      const oldest = [...all].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()).slice(0, all.length - max);
      for (const old of oldest) await this.o.store.removeById(old.id);
    }
    return record;
  }

  unsubscribe(userId: UserId, endpoint: string): Promise<boolean> {
    return this.o.store.remove(userId, endpoint);
  }

  /** Status code of the push service; 410 when the device is gone. */
  private async deliver(subscription: WebPushSubscriptionRecord, payload: WebPushPayload, channels: { vapid: WebPushVapid | null; fcm: FcmSender | null }, options: { ttl: number; urgency: NonNullable<WebPushSendOptions['urgency']> }): Promise<number> {
    const { endpoint, p256dh, auth } = subscription;
    if (endpoint.startsWith(FCM)) {
      const sent = await channels.fcm!.send(endpoint.slice(FCM.length), payload, options);
      return sent.ok ? 200 : sent.invalidToken ? 410 : sent.status;
    }
    return (await this.sender({ endpoint, keys: { p256dh, auth } }, JSON.stringify(payload), { vapid: channels.vapid!, ...options })).statusCode;
  }

  /** Sends to the user's subscriptions (or one of them); nothing when push is off for the user or not set up. */
  async sendToUser(userId: UserId, payload: WebPushPayload, options: WebPushSendOptions = {}): Promise<WebPushSendResult> {
    const result: WebPushSendResult = { sent: 0, failed: 0, removed: 0 };
    if (!options.ignoreDisabled && !(await this.o.store.isEnabled(userId))) return result;
    let subscriptions = await this.o.store.list(userId);
    if (options.endpoint !== undefined) subscriptions = subscriptions.filter((s) => s.endpoint === options.endpoint);
    // Kanäle ohne Zugangsdaten auslassen; ihre Anmeldungen bleiben für später.
    const channels = { vapid: await this.vapid(), fcm: await this.fcm() };
    const reachable = subscriptions.filter((s) => (s.endpoint.startsWith(FCM) ? channels.fcm : channels.vapid));
    await Promise.all(
      reachable.map(async (subscription) => {
        try {
          const statusCode = await this.deliver(subscription, payload, channels, { ttl: options.ttl ?? 24 * 3600, urgency: options.urgency ?? 'normal' });
          if (statusCode >= 200 && statusCode < 300) {
            result.sent += 1;
            await this.o.store.markResult(subscription.id, true);
            return;
          }
          if (statusCode === 404 || statusCode === 410) {
            result.removed += 1;
            await this.o.store.removeById(subscription.id);
            return;
          }
          result.failed += 1;
          await this.o.store.markResult(subscription.id, false);
          this.o.onError?.(new WebPushError(`web_push.status_${statusCode}`, 502), subscription);
        } catch (error) {
          result.failed += 1;
          await this.o.store.markResult(subscription.id, false).catch(() => undefined);
          this.o.onError?.(error, subscription);
        }
      }),
    );
    return result;
  }
}

/** In-memory store for tests and small tools. */
export function createMemoryWebPushStore(): WebPushStore {
  const rows = new Map<string, WebPushSubscriptionRecord>();
  const disabled = new Set<string>();
  let next = 1;
  return {
    async upsert(userId, input, userAgent) {
      const existing = [...rows.values()].find((r) => r.endpoint === input.endpoint);
      const record: WebPushSubscriptionRecord = {
        id: existing?.id ?? String(next++),
        userId,
        endpoint: input.endpoint,
        p256dh: input.keys.p256dh,
        auth: input.keys.auth,
        userAgent,
        createdAt: existing?.createdAt ?? new Date(),
        lastSuccessAt: existing?.lastSuccessAt ?? null,
        lastFailureAt: existing?.lastFailureAt ?? null,
      };
      rows.set(record.id, record);
      return record;
    },
    async remove(userId, endpoint) {
      const found = [...rows.values()].find((r) => String(r.userId) === String(userId) && r.endpoint === endpoint);
      if (!found) return false;
      rows.delete(found.id);
      return true;
    },
    async removeById(id) {
      rows.delete(id);
    },
    async list(userId) {
      return [...rows.values()].filter((r) => String(r.userId) === String(userId));
    },
    async markResult(id, ok) {
      const row = rows.get(id);
      if (!row) return;
      if (ok) row.lastSuccessAt = new Date();
      else row.lastFailureAt = new Date();
    },
    async isEnabled(userId) {
      return !disabled.has(String(userId));
    },
    async setEnabled(userId, enabled) {
      if (enabled) disabled.delete(String(userId));
      else disabled.add(String(userId));
    },
  };
}
