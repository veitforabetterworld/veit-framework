import { veitFetchJson } from './rest.js';
import type { VeitNativeSignIn, VeitSessionClient } from './session.types.js';
import { veitMarkSilentLoginTried, veitShouldTrySilentLogin, veitSilentLoginEnv } from './silentLogin.js';

/** Adresse der Anmeldung am Konto (`@veit/oidc-client`); danach geht es auf `next` weiter. */
export function veitSignInUrl(apiBase: string, next: string, prompt?: 'create' | 'none'): string {
  const query = new URLSearchParams({ ...(prompt ? { prompt } : {}), next });
  return `${apiBase}/auth/login?${query}`;
}

const here = () => `${window.location.pathname}${window.location.search}${window.location.hash}`;
/** Die Seite wechselt; das Versprechen bleibt offen, damit nichts mehr aufblitzt. */
const leave = (to: string) =>
  new Promise<never>(() => {
    window.location.assign(to);
  });

/** Browser: Die API meldet am Konto an und setzt das Sitzungs-Cookie. In der App gilt `session.native.ts`. */
export function createSession(apiBase: string, _native?: VeitNativeSignIn): VeitSessionClient {
  return {
    prepare: async () => true,
    refused: async () => {
      const env = veitSilentLoginEnv();
      if (!env || !veitShouldTrySilentLogin(env)) return false;
      veitMarkSilentLoginTried();
      return leave(veitSignInUrl(apiBase, here(), 'none'));
    },
    signIn: ({ register, next }) => leave(veitSignInUrl(apiBase, next ?? here(), register ? 'create' : undefined)),
    signInLocally: async (email, password) => {
      await veitFetchJson(`${apiBase}/auth/login`, { method: 'POST', body: { email, password } });
    },
    signOut: () => {
      // Sonst wäre man über die stille Prüfung gleich wieder drin.
      veitMarkSilentLoginTried();
      return leave(`${apiBase}/auth/logout`);
    },
  };
}
