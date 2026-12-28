import { veitFetchJson } from '@veit/react-auth/core';

/** Ein Schlüssel, wie `@veit/api-keys/fastify` ihn schickt. */
export type VeitApiKey = {
  id: string;
  label: string;
  prefix: string;
  permissions: string[];
  all_resources: boolean;
  resources: string[];
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
  /** Auf dem Server verschlüsselt gespeichert, lässt sich also wieder anzeigen. */
  revealable: boolean;
};

export type VeitApiKeyInput = Pick<VeitApiKey, 'label' | 'permissions' | 'all_resources' | 'resources'>;

export type VeitApiKeysClient = {
  list: () => Promise<VeitApiKey[]>;
  create: (input: VeitApiKeyInput) => Promise<{ key: string; apiKey: VeitApiKey }>;
  update: (id: string, input: VeitApiKeyInput) => Promise<unknown>;
  revoke: (id: string) => Promise<unknown>;
  reveal: (id: string) => Promise<string>;
};

export function createRestApiKeysClient(baseUrl: string): VeitApiKeysClient {
  const base = `${baseUrl}/me/api-keys`;
  const one = (id: string) => `${base}/${encodeURIComponent(id)}`;
  return {
    list: async () => (await veitFetchJson<{ keys: VeitApiKey[] }>(base)).keys,
    create: async (body) => {
      const created = await veitFetchJson<{ key: string; api_key: VeitApiKey }>(base, { method: 'POST', body });
      return { key: created.key, apiKey: created.api_key };
    },
    update: (id, body) => veitFetchJson(one(id), { method: 'PATCH', body }),
    revoke: (id) => veitFetchJson(one(id), { method: 'DELETE' }),
    reveal: async (id) => (await veitFetchJson<{ key: string }>(`${one(id)}/key`)).key,
  };
}
