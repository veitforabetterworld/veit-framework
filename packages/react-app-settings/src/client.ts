import { veitFetchJson } from '@veit/react-auth/core';
import type { VeitSettingsPatch, VeitSettingsValues } from './values.js';

export type VeitAppSettingsClient = {
  list: () => Promise<VeitSettingsValues>;
  /** Antwortet mit dem neuen Stand. */
  save: (patch: VeitSettingsPatch) => Promise<VeitSettingsValues>;
  reveal: (key: string) => Promise<string>;
  /** Test-Mail an den angemeldeten Admin. */
  testMail: () => Promise<unknown>;
};

/** Für `registerFastifyAppSettings` von `@veit/app-settings/fastify` unter `baseUrl`. */
export function createRestAppSettingsClient(baseUrl: string): VeitAppSettingsClient {
  return {
    list: async () => (await veitFetchJson<{ settings: VeitSettingsValues }>(baseUrl)).settings,
    save: async (body) => (await veitFetchJson<{ settings: VeitSettingsValues }>(baseUrl, { method: 'PUT', body })).settings,
    reveal: async (key) => (await veitFetchJson<{ value: string }>(`${baseUrl}/${encodeURIComponent(key)}/secret`)).value,
    testMail: () => veitFetchJson(`${baseUrl}/test-mail`, { method: 'POST', body: {} }),
  };
}
