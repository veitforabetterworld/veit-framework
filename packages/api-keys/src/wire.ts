import type { ApiKeyInput } from './index.js';

/** Body fields of create and update (snake_case wire format). */
export function parseApiKeyInput(body: unknown, partial: boolean): Partial<ApiKeyInput> | null {
  if (typeof body !== 'object' || body === null) return null;
  const b = body as Record<string, unknown>;
  const out: Partial<ApiKeyInput> = {};
  if (b.label !== undefined) {
    if (typeof b.label !== 'string') return null;
    out.label = b.label;
  }
  if (b.permissions !== undefined) {
    if (!Array.isArray(b.permissions) || !b.permissions.every((p) => typeof p === 'string')) return null;
    out.permissions = b.permissions as string[];
  }
  if (b.all_resources !== undefined) {
    if (typeof b.all_resources !== 'boolean') return null;
    out.allResources = b.all_resources;
  }
  if (b.resources !== undefined) {
    if (!Array.isArray(b.resources) || !b.resources.every((r) => typeof r === 'string')) return null;
    out.resources = b.resources as string[];
  }
  if (!partial && (out.label === undefined || out.permissions === undefined || out.allResources === undefined)) return null;
  return out;
}
