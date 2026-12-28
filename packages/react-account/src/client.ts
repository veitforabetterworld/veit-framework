import type { VeitBrowserKind, VeitClientKind } from '@veit/intl';
import { veitFetchJson } from '@veit/react-auth/core';

export type VeitAccountSession = {
  id: string;
  isCurrent: boolean;
  /** Gerät oder Browser, z. B. „Firefox · Windows“. */
  name: string;
  detail?: string;
  clientKind?: VeitClientKind;
  browser?: VeitBrowserKind;
  /** Kleine Marken hinter dem Namen, z. B. „Push aktiv“. */
  badges?: readonly string[];
  since: string;
  lastSeen: string;
};

export type VeitAccountClient = {
  listSessions: () => Promise<VeitAccountSession[]>;
  revokeSession: (id: string) => Promise<void>;
};

type WireSession = { id: string | number; login_time: string; last_used_at: string; ip_address: string | null; device: string; client_kind: VeitClientKind; browser?: VeitBrowserKind; is_current: boolean };

/** Sitzungen dieser App über `@veit/auth-server` unter `baseUrl`. */
export function createRestAccountClient(baseUrl: string): VeitAccountClient {
  return {
    listSessions: async () => {
      const { sessions } = await veitFetchJson<{ sessions: WireSession[] }>(`${baseUrl}/me/sessions`);
      return sessions.map((s) => ({
        id: String(s.id),
        isCurrent: s.is_current,
        name: s.device || s.ip_address || '—',
        detail: s.device ? (s.ip_address ?? undefined) : undefined,
        clientKind: s.client_kind,
        browser: s.browser,
        since: s.login_time,
        lastSeen: s.last_used_at,
      }));
    },
    revokeSession: async (id) => {
      await veitFetchJson(`${baseUrl}/me/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },
  };
}
