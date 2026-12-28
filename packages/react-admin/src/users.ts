import { veitFetchJson } from '@veit/react-auth/core';
import type { VeitAdminUser } from './userList.js';

export type VeitAdminUsersClient = {
  list: () => Promise<{ users: VeitAdminUser[]; manage_url: string | null }>;
  /** Nur wenn der Server `allowDelete` hat. */
  remove?: (id: string) => Promise<unknown>;
};

export function createRestAdminUsersClient(baseUrl: string, { allowDelete = false }: { allowDelete?: boolean } = {}): VeitAdminUsersClient {
  return {
    list: () => veitFetchJson(baseUrl),
    remove: allowDelete ? (id) => veitFetchJson(`${baseUrl}/${encodeURIComponent(id)}`, { method: 'DELETE' }) : undefined,
  };
}
