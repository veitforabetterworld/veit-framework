/**
 * Pure helpers of the account sections (no React, no DOM, no runtime imports); tested in `accountLogic.test.ts`.
 */

/** Section ids, also the sub-routes of the central account (`/konto/sicherheit` …) and anchors (`#sicherheit`). */
export const VEIT_ACCOUNT_SECTION_IDS = {
  profile: 'profil',
  security: 'sicherheit',
  devices: 'geraete',
  services: 'dienste',
  delete: 'loeschen',
} as const;

export type VeitAccountSectionKey = keyof typeof VEIT_ACCOUNT_SECTION_IDS;

/** Built-in order; host sections pick an `order` in between (e.g. 15 between profile and security). */
export const VEIT_ACCOUNT_SECTION_ORDER: Record<VeitAccountSectionKey, number> = {
  profile: 10,
  security: 20,
  devices: 30,
  services: 40,
  delete: 100,
};

/** Order of a host section without `order`: after the built-in ones, before the danger zone. */
export const VEIT_ACCOUNT_DEFAULT_ORDER = 50;

/** Deep link into the central account, e.g. `https://konto.example/konto` + `security` → `…/konto/sicherheit`. */
export function veitAccountDeepLink(manageUrl: string, section: VeitAccountSectionKey): string {
  const [base, hash = ''] = manageUrl.split('#', 2);
  const [path, query = ''] = (base ?? '').split('?', 2);
  const joined = `${(path ?? '').replace(/\/+$/, '')}/${VEIT_ACCOUNT_SECTION_IDS[section]}`;
  return `${joined}${query ? `?${query}` : ''}${hash ? `#${hash}` : ''}`;
}

/** Sorted by `order` (stable; without `order` {@link VEIT_ACCOUNT_DEFAULT_ORDER}). */
export function sortVeitAccountSections<T extends { order?: number }>(sections: readonly T[]): T[] {
  return sections
    .map((section, index) => ({ section, index }))
    .sort(
      (a, b) =>
        (a.section.order ?? VEIT_ACCOUNT_DEFAULT_ORDER) - (b.section.order ?? VEIT_ACCOUNT_DEFAULT_ORDER) ||
        a.index - b.index,
    )
    .map(({ section }) => section);
}

/**
 * Second line of a session row: `detail` (or "seit …" from `since`), then "zuletzt aktiv …" from `lastSeen`, joined
 * with " · ". Formatting and templates come in, so this stays free of Intl and React.
 */
export function veitAccountSessionLine(
  session: { detail?: string; since?: Date | string | number; lastSeen?: Date | string | number; isCurrent?: boolean },
  format: {
    since: (value: Date | string | number) => string;
    lastSeen: (value: Date | string | number) => string;
  },
): string {
  const parts: string[] = [];
  if (session.detail) parts.push(session.detail);
  else if (session.since != null && session.since !== '') parts.push(format.since(session.since));
  if (session.lastSeen != null && session.lastSeen !== '') parts.push(format.lastSeen(session.lastSeen));
  return parts.join(' · ');
}

/** The two methods of the older single-method status (`mfaEnabled` + `mfaMethod`) as on/off per method. */
export function veitAccountMfaFromStatus(status: { mfaEnabled: boolean; mfaMethod: 'totp' | 'email' | null } | null): {
  totp: boolean;
  email: boolean;
} {
  if (!status?.mfaEnabled) return { totp: false, email: false };
  return { totp: status.mfaMethod === 'totp', email: status.mfaMethod === 'email' };
}

/** Base64url (WebAuthn JSON) → bytes. */
export function veitBase64UrlToBytes(value: string): Uint8Array {
  const b64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/** Bytes → base64url without padding. */
export function veitBytesToBase64Url(buffer: ArrayBuffer | ArrayBufferView | null | undefined): string {
  if (!buffer) return '';
  const bytes = buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
