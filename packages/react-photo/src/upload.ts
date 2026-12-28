import { veitFetchJson } from '@veit/react-auth/core';
import type { VeitPickedPhoto } from './pick.types.js';

/** Lädt ein Foto als Feld `file` hoch und liefert die Antwort der API. */
export function uploadVeitPhoto<T>(url: string, { blob, name }: VeitPickedPhoto): Promise<T> {
  const body = new FormData();
  body.append('file', blob, name);
  return veitFetchJson<T>(url, { method: 'POST', body });
}
