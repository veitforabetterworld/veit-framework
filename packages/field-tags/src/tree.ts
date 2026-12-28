export type FieldTag = {
  id: number;
  field_id: number;
  parent_id: number | null;
  name: string;
  sort_order: number;
  hex_color?: string | null;
};

export type FieldDef = {
  id: number;
  tool_id: number;
  name: string;
  sort_order: number;
  allow_multiple: boolean;
  required: boolean;
  system_key?: string | null;
};

export type TagPickerOption = {
  id: number;
  fieldId: number;
  fieldName: string;
  name: string;
  path: string;
  depth: number;
  searchText: string;
  hex_color?: string | null;
};

export function buildTagChildrenMap(tags: FieldTag[]): Map<number | null, FieldTag[]> {
  const m = new Map<number | null, FieldTag[]>();
  for (const tag of tags) {
    const p = tag.parent_id ?? null;
    if (!m.has(p)) m.set(p, []);
    m.get(p)!.push(tag);
  }
  for (const arr of m.values()) {
    arr.sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
  }
  return m;
}

/** Depth-first order (parents before children) — required when persisting new temp IDs. */
export function tagsDepthFirstOrder(tags: FieldTag[]): FieldTag[] {
  const byParent = buildTagChildrenMap(tags);
  const out: FieldTag[] = [];
  const walk = (parentId: number | null) => {
    for (const tag of byParent.get(parentId) ?? []) {
      out.push(tag);
      walk(tag.id);
    }
  };
  walk(null);
  return out;
}

/** 1-based index per tag in depth-first order (for golden-angle default colors). */
export function buildTagColorIndexMap(tags: FieldTag[]): Map<number, number> {
  const ordered = tagsDepthFirstOrder(tags);
  const map = new Map<number, number>();
  ordered.forEach((tag, i) => map.set(tag.id, i + 1));
  return map;
}

export function tagsForField(allTags: FieldTag[], fieldId: number, field?: FieldDef): FieldTag[] {
  if (field?.system_key && fieldId === 0 && allTags.length > 0) {
    const fieldIds = [...new Set(allTags.map((t) => t.field_id))];
    if (fieldIds.length === 1) return allTags.filter((t) => t.field_id === fieldIds[0]);
    return allTags;
  }
  return allTags.filter((t) => t.field_id === fieldId);
}

function flattenFieldTagOptions(
  field: FieldDef,
  byParent: Map<number | null, FieldTag[]>,
  parentId: number | null,
  depth: number,
  pathParts: string[],
): TagPickerOption[] {
  const nodes = byParent.get(parentId) ?? [];
  const out: TagPickerOption[] = [];
  for (const tag of nodes) {
    const pathPartsNext = [...pathParts, tag.name];
    const path = pathPartsNext.join(' › ');
    out.push({
      id: tag.id,
      fieldId: field.id,
      fieldName: field.name,
      name: tag.name,
      path,
      depth,
      searchText: `${field.name} ${path}`.toLowerCase(),
      hex_color: tag.hex_color,
    });
    out.push(...flattenFieldTagOptions(field, byParent, tag.id, depth + 1, pathPartsNext));
  }
  return out;
}

export function buildTagPickerOptions(fields: FieldDef[], allTags: FieldTag[]): TagPickerOption[] {
  const out: TagPickerOption[] = [];
  for (const field of fields) {
    const fieldTags = tagsForField(allTags, field.id, field);
    if (fieldTags.length === 0) continue;
    const byParent = buildTagChildrenMap(fieldTags);
    out.push(...flattenFieldTagOptions(field, byParent, null, 0, []));
  }
  return out;
}

export function tagPickerOptionsById(options: TagPickerOption[]): Map<number, TagPickerOption> {
  return new Map(options.map((o) => [o.id, o]));
}

export function sortFields(fields: FieldDef[]): FieldDef[] {
  return [...fields].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
}

function groupTagsByField(recordTags: FieldTag[]): Map<number, FieldTag[]> {
  const m = new Map<number, FieldTag[]>();
  for (const tag of recordTags) {
    const list = m.get(tag.field_id);
    if (list) list.push(tag);
    else m.set(tag.field_id, [tag]);
  }
  return m;
}

export function tagsById(allTags: FieldTag[]): Map<number, FieldTag> {
  return new Map(allTags.map((t) => [t.id, t]));
}

/** Stored tags plus all ancestor tags (deduplicated, root-first per chain). */
function expandTagsWithAncestors(storedTags: FieldTag[], allTags: FieldTag[]): FieldTag[] {
  const byId = tagsById(allTags);
  const seen = new Set<number>();
  const out: FieldTag[] = [];
  for (const tag of storedTags) {
    const chain: FieldTag[] = [];
    let cur: FieldTag | undefined = tag;
    while (cur) {
      chain.unshift(cur);
      cur = cur.parent_id != null ? byId.get(cur.parent_id) : undefined;
    }
    for (const t of chain) {
      if (seen.has(t.id)) continue;
      seen.add(t.id);
      out.push(t);
    }
  }
  return out;
}

/**
 * Tags stored on a record (by ID), expanded with ancestors for table/card display.
 * Selecting „Werbung › Plakatierung“ yields both parent and child badges.
 */
export function tagsForRecordDisplayByIds(
  storedTagIds: readonly number[],
  allTags: FieldTag[],
  fieldId?: number,
): FieldTag[] {
  const byId = tagsById(allTags);
  const stored = storedTagIds
    .map((id) => byId.get(id))
    .filter((t): t is FieldTag => t != null);
  return tagsForRecordDisplay(stored, allTags, fieldId);
}

/** Stored tag rows on a record, expanded with ancestors for table/card display. */
export function tagsForRecordDisplay(
  storedTags: readonly FieldTag[],
  allTags: FieldTag[],
  fieldId?: number,
): FieldTag[] {
  let out = expandTagsWithAncestors([...storedTags], allTags);
  if (fieldId != null) out = out.filter((t) => t.field_id === fieldId);
  return out;
}

/**
 * Stored record tags grouped by field, with ancestor tags included (standard table display).
 */
export function recordTagsByField(recordTags: FieldTag[], allTags: FieldTag[]): Map<number, FieldTag[]> {
  return groupTagsByField(expandTagsWithAncestors(recordTags, allTags));
}

function buildTagDescendantsMap(allTags: FieldTag[]): Map<number, number[]> {
  const byParent = buildTagChildrenMap(allTags);
  const memo = new Map<number, number[]>();

  function collect(id: number): number[] {
    const cached = memo.get(id);
    if (cached) return cached;
    const ids = [id];
    for (const child of byParent.get(id) ?? []) {
      ids.push(...collect(child.id));
    }
    memo.set(id, ids);
    return ids;
  }

  for (const tag of allTags) collect(tag.id);
  return memo;
}

/** Filter chip IDs expanded to include all descendant tag IDs (for API queries). */
export function expandFilterTagIds(filterIds: number[], allTags: FieldTag[]): number[] {
  const descendants = buildTagDescendantsMap(allTags);
  const out = new Set<number>();
  for (const id of filterIds) {
    for (const d of descendants.get(id) ?? [id]) out.add(d);
  }
  return [...out];
}

/** Tag IDs whose own name or any ancestor name matches the query (for record search). */
export function tagIdsMatchingSearch(allTags: FieldTag[], query: string): number[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const byId = tagsById(allTags);
  const matches = new Set<number>();
  for (const tag of allTags) {
    let cur: FieldTag | undefined = tag;
    while (cur) {
      if (cur.name.toLowerCase().includes(q)) {
        matches.add(tag.id);
        break;
      }
      cur = cur.parent_id != null ? byId.get(cur.parent_id) : undefined;
    }
  }
  return [...matches];
}
