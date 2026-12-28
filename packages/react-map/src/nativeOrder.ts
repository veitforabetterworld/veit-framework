/**
 * In der App kommt eine neue Ebene immer ganz oben hin. Damit eine, die in der Mitte dazukommt, dort auch liegt, bauen
 * sich alle darüber neu auf: Sie bekommen einen neuen Schlüssel.
 */
export function mountKeys(before: ReadonlyMap<string, number>, ids: readonly string[]): Map<string, number> {
  const next = new Map<string, number>();
  const fresh = Math.max(0, ...before.values()) + 1;
  let below = -1;
  let rebuild = false;
  const position = new Map([...before.keys()].map((id, index) => [id, index]));
  for (const id of ids) {
    const at = position.get(id);
    if (at === undefined || at < below) rebuild = true;
    if (at !== undefined) below = Math.max(below, at);
    next.set(id, rebuild ? fresh : before.get(id)!);
  }
  return next;
}
