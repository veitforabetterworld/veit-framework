import { currentSessionToken } from './sessionToken';

let base = '';

/** Adresse der eigenen API; nur dorthin geht die Sitzung. Setzt `createVeitAuth`. */
export function setApiBase(url: string): void {
  base = url.replace(/\/$/, '');
}

export type VeitSessionInit = { credentials: 'include' | 'omit' | 'same-origin'; headers: Record<string, string> };

/** Was eine Anfrage an `url` als angemeldet ausweist: im Browser das Cookie, in der App das Token im Kopf. */
export function sessionInit(url: string): VeitSessionInit {
  if (!base || (url !== base && !url.startsWith(`${base}/`))) return { credentials: 'same-origin', headers: {} };
  return veitSessionInit();
}

/** Wie `sessionInit` für Anfragen, die sicher an die eigene API gehen (oRPC-Client, Bilder). */
export function veitSessionInit(): VeitSessionInit {
  const token = currentSessionToken();
  return token === undefined ? { credentials: 'include', headers: {} } : { credentials: 'omit', headers: token ? { Authorization: `Bearer ${token}` } : {} };
}

/** Bild für `Image`; die App schickt für Dateien der eigenen API die Sitzung mit, im Browser macht das das Cookie. */
export function veitImageSource(uri: string): { uri: string; headers?: Record<string, string> } {
  const { headers } = sessionInit(uri);
  return Object.keys(headers).length > 0 ? { uri, headers } : { uri };
}
