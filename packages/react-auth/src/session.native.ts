import * as AuthSession from 'expo-auth-session';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { veitFetchJson } from './rest.js';
import type { VeitNativeSignIn, VeitSessionClient } from './session.types.js';
import { loadSessionToken, saveSessionToken } from './sessionToken.native.js';

/** Projektrollen im ID-Token: Admins kommen aus dem Konto. */
const SCOPES = ['openid', 'profile', 'email', 'urn:zitadel:iam:org:project:roles'];

/**
 * App: Anmeldung am Konto im System-Browser, dann Tausch des ID-Tokens gegen eine Sitzung der eigenen API
 * (`POST /auth/native/session`, `nativeClientIds` in `@veit/oidc-client`). Tokens des Kontos behält die App nicht.
 */
export function createSession(apiBase: string, native?: VeitNativeSignIn): VeitSessionClient {
  if (!native) throw new Error('createVeitAuth: native fehlt'); // i18n-ignore: Entwicklerfehler
  const redirectUri = `${native.scheme}:/oauth2redirect`;
  const signedOutUri = `${native.scheme}:/signed-out`;
  return {
    prepare: async () => (await loadSessionToken()) !== null,
    refused: async () => {
      await saveSessionToken(null);
      return false;
    },
    signIn: async ({ register }) => {
      const discovery = await AuthSession.fetchDiscoveryAsync(native.issuer);
      const nonce = Crypto.randomUUID();
      const request = new AuthSession.AuthRequest({
        clientId: native.clientId,
        redirectUri,
        scopes: SCOPES,
        usePKCE: true,
        extraParams: { nonce, ...(register ? { prompt: 'create' } : {}) },
      });
      const result = await request.promptAsync(discovery);
      if (result.type === 'error') throw result.error ?? new Error('sign_in_failed'); // i18n-ignore: wird zum allgemeinen Fehlertext
      if (result.type !== 'success') return 'cancelled';
      const tokens = await AuthSession.exchangeCodeAsync(
        { clientId: native.clientId, code: result.params.code!, redirectUri, extraParams: { code_verifier: request.codeVerifier ?? '' } },
        discovery,
      );
      const session = await veitFetchJson<{ token: string }>(`${apiBase}/auth/native/session`, {
        method: 'POST',
        body: { id_token: tokens.idToken ?? '', nonce, access_token: tokens.accessToken },
      });
      await saveSessionToken(session.token);
      return 'signed-in';
    },
    signInLocally: async (email, password) => {
      const response = await fetch(`${apiBase}/auth/login`, { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
      const cookie = /(?:^|[,;]\s*)[a-z]+_session=([^;,\s]+)/.exec(response.headers.get('set-cookie') ?? '')?.[1];
      if (!cookie) throw new Error(`local login: ${response.status}`); // i18n-ignore: nur in der Entwicklung
      await saveSessionToken(decodeURIComponent(cookie));
    },
    signOut: async () => {
      await veitFetchJson(`${apiBase}/auth/logout`, { method: 'POST' }).catch(() => undefined);
      await saveSessionToken(null);
      if (!native.clientId) return;
      try {
        const { endSessionEndpoint } = await AuthSession.fetchDiscoveryAsync(native.issuer);
        if (!endSessionEndpoint) return;
        const query = new URLSearchParams({ client_id: native.clientId, post_logout_redirect_uri: signedOutUri });
        await WebBrowser.openAuthSessionAsync(`${endSessionEndpoint}?${query}`, signedOutUri);
      } catch {
        // Konto nicht erreichbar: in der App ist man trotzdem abgemeldet.
      }
    },
  };
}
