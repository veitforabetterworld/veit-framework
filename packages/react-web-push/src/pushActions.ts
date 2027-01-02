/** `data` einer Mitteilung der App; `actions` ist die JSON-Liste aus `fcmMessage`. */
export type PushActionData = { actions?: unknown };

/** Adresse hinter dem gedrückten Knopf; nur Pfade des eigenen Servers. */
export function postOf(data: PushActionData | undefined, id: string): string | null {
  if (typeof data?.actions !== 'string') return null;
  try {
    const found = (JSON.parse(data.actions) as { id?: unknown; post?: unknown }[]).find((action) => action.id === id);
    return typeof found?.post === 'string' && /^\/(?!\/)/.test(found.post) ? found.post : null;
  } catch {
    return null;
  }
}
