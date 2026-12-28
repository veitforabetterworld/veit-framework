import type { FieldTag } from '@veit/field-tags';

export type TagInput = { name: string; hex_color: string; parent_id: number | null };

const siblingsOf = (rows: readonly FieldTag[], parent: number | null) => rows.filter((row) => (row.parent_id ?? null) === parent);
const nextOrder = (rows: readonly FieldTag[], parent: number | null) => Math.max(-1, ...siblingsOf(rows, parent).map((row) => row.sort_order)) + 1;

/** Neue Tags tragen bis zum Speichern negative Nummern. */
export const addTag = (rows: readonly FieldTag[], fieldId: number, input: TagInput): FieldTag[] => [...rows, { ...input, name: input.name.trim(), id: Math.min(0, ...rows.map(({ id }) => id)) - 1, field_id: fieldId, sort_order: nextOrder(rows, input.parent_id) }];

export const editTag = (rows: readonly FieldTag[], id: number, input: TagInput): FieldTag[] =>
  rows.map((row) => (row.id !== id ? row : { ...row, ...input, name: input.name.trim(), sort_order: (row.parent_id ?? null) === input.parent_id ? row.sort_order : nextOrder(rows, input.parent_id) }));

/** Der Tag und alles darunter. */
export function tagBranch(rows: readonly FieldTag[], id: number): Set<number> {
  const branch = new Set([id]);
  for (let size = 0; size !== branch.size; ) {
    size = branch.size;
    for (const row of rows) if (row.parent_id != null && branch.has(row.parent_id)) branch.add(row.id);
  }
  return branch;
}

export function removeTag(rows: readonly FieldTag[], id: number): FieldTag[] {
  const branch = tagBranch(rows, id);
  return rows.filter((row) => !branch.has(row.id));
}

export const placeTag = (rows: readonly FieldTag[], moved: number, parent: number | null, siblings: readonly number[]): FieldTag[] =>
  rows.map((row) => {
    const order = siblings.indexOf(row.id);
    return order < 0 ? row : { ...row, sort_order: order, parent_id: row.id === moved ? parent : row.parent_id };
  });

const shape = (rows: readonly FieldTag[]) => JSON.stringify(rows.map(({ id, name, hex_color, parent_id, sort_order }) => [id, name, hex_color ?? null, parent_id ?? null, sort_order]).sort((a, b) => Number(a[0]) - Number(b[0])));
export const sameTags = (a: readonly FieldTag[], b: readonly FieldTag[]): boolean => shape(a) === shape(b);
