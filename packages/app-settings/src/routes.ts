import { AppSettingsError, type AppSettings } from './index.js';

/** Gemeinsamer Teil der Express- und Fastify-Anbindung: Fehler-JSON, Werte aus dem Body, Speichern. */

export type AppSettingsValidate = (
  values: Record<string, string | null>,
  current: Record<string, string | null>,
) => Promise<{ code: string; key?: string } | null> | { code: string; key?: string } | null;

/** Status und Body eines Fehlers; `null` heißt: unbekannter Fehler (500). */
export function appSettingsErrorBody(error: unknown): { status: number; body: Record<string, unknown> } | null {
  if (!(error instanceof AppSettingsError)) return null;
  // `fields` is what veitFetchJson of '@veit/react-auth' reads (VeitApiError.fieldErrors); `key` stays for older clients.
  const body: Record<string, unknown> = { error: error.code, code: error.code };
  if (error.key !== undefined) {
    body.key = error.key;
    body.fields = { [error.key]: error.code };
  }
  return { status: error.status, body };
}

/** Strings as they are; booleans as '1'/'0'; numbers as text; null clears. Anything else is refused (undefined). */
export function wireValue(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (typeof value === 'string') return value;
  if (typeof value === 'boolean') return value ? '1' : '0';
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return undefined;
}

export async function listSettings(settings: AppSettings, keys: ReadonlySet<string>) {
  return { settings: await settings.listMasked([...keys]) };
}

/** PUT: prüft den Body, validiert, speichert; liefert die gespeicherten Schlüssel. */
export async function saveSettings(
  settings: AppSettings,
  keys: ReadonlySet<string>,
  body: unknown,
  validate?: AppSettingsValidate,
): Promise<string[]> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new AppSettingsError('settings.body_invalid', 400);
  const values: Record<string, string | null> = {};
  for (const [key, raw] of Object.entries(body as Record<string, unknown>)) {
    if (!keys.has(key)) throw new AppSettingsError('settings.unknown_key', 400, key);
    const value = wireValue(raw);
    if (value === undefined) throw new AppSettingsError('settings.value_invalid', 400, key);
    // null reaches validate and set only for secrets (delete); a plain key is cleared with ''.
    values[key] = settings.isSecret(key) ? value : (value ?? '').trim();
  }
  if (validate) {
    const problem = await validate(values, await settings.getMany([...keys]));
    if (problem) throw new AppSettingsError(problem.code, 400, problem.key);
  }
  await settings.setMany(values);
  return Object.keys(values);
}
