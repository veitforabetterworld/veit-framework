import type { AppSettings } from './index.js';

/** Same shape as SmtpSettings of '@veit/auth-server/smtp' (structurally, so this package does not depend on it). */
export type AppSmtpSettings = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  from: string;
  tlsRejectUnauthorized?: boolean;
};

/** Setting keys of the SMTP fields. */
export const SMTP_SETTING_KEYS = {
  host: 'smtp_host',
  port: 'smtp_port',
  secure: 'smtp_secure',
  user: 'smtp_user',
  password: 'smtp_password',
  from: 'smtp_from',
  tlsRejectUnauthorized: 'smtp_tls_reject_unauthorized',
} as const;

export type SmtpFromSettingsOptions = {
  /** Sender when none is stored, e.g. 'Plenivo <noreply@localhost>'. */
  defaultFrom?: string;
  /** Default 587. */
  defaultPort?: number;
};

const TRUE = new Set(['1', 'true', 'yes', 'on']);
const FALSE = new Set(['0', 'false', 'no', 'off']);

/** The SMTP settings from stored values, or null when no host is set. */
export function smtpSettingsFromValues(
  values: Readonly<Record<string, string | null | undefined>>,
  options: SmtpFromSettingsOptions = {},
): AppSmtpSettings | null {
  const keys = SMTP_SETTING_KEYS;
  const read = (key: string) => (values[key] ?? '').trim();
  const host = read(keys.host);
  if (!host) return null;
  const port = Number(read(keys.port));
  const tls = read(keys.tlsRejectUnauthorized).toLowerCase();
  const settings: AppSmtpSettings = {
    host,
    port: Number.isInteger(port) && port > 0 && port < 65536 ? port : (options.defaultPort ?? 587),
    secure: TRUE.has(read(keys.secure).toLowerCase()),
    user: read(keys.user),
    // Passwords keep their spaces.
    password: values[keys.password] ?? '',
    from: read(keys.from) || (options.defaultFrom ?? ''),
  };
  if (FALSE.has(tls)) settings.tlsRejectUnauthorized = false;
  return settings;
}

/**
 * The settings getter that createSmtpSender of '@veit/auth-server/smtp' takes. The password key
 * should be one of the AppSettings' secretKeys; it is decrypted on every read.
 */
export function smtpSettingsFromAppSettings(
  settings: AppSettings,
  options: SmtpFromSettingsOptions = {},
): () => Promise<AppSmtpSettings | null> {
  return async () => smtpSettingsFromValues(await settings.getMany(Object.values(SMTP_SETTING_KEYS)), options);
}
