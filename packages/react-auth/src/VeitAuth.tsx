import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { setApiBase } from './apiBase.js';
import { VEIT_NETWORK_ERROR_STATUS, VeitApiError, veitFetchJson } from './rest.js';
import { createSession } from './session';
import type { VeitNativeSignIn, VeitSignInResult } from './session.types.js';

/** Angemeldete Person, wie `GET /auth/session` (`@veit/auth-server`) sie schickt, plus die Felder der App. */
export type VeitUser = {
  id: string | number;
  email: string;
  first_name: string;
  last_name: string;
  display_name: string;
  is_admin: boolean;
  /** Sprache des Kontos, `@veit/react-i18n` nimmt sie als Sprache der App. */
  locale?: string | null;
  picture_url?: string | null;
};

export type VeitAuth<User extends VeitUser = VeitUser> = {
  user: User | null;
  /** Noch unbekannt, ob jemand angemeldet ist. */
  loading: boolean;
  /** Der Server ist nicht erreichbar; `user` ist die Person, die hier zuletzt angemeldet war. */
  offline: boolean;
  /** Warum die Sitzung nicht geprüft werden konnte, ohne eine gemerkte Person. */
  error: unknown;
  signIn: (options?: { register?: boolean; next?: string }) => Promise<VeitSignInResult>;
  signInLocally: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Änderungen auf dem Gerät, die der Server noch nicht hat; beim Abmelden gingen sie verloren. */
  unsent: () => Promise<number>;
  refresh: () => Promise<User | null>;
  /** Anmeldung am Konto eingerichtet (in der App: Client vorhanden). */
  ready: boolean;
};

export type VeitAuthOptions<User extends VeitUser> = {
  /** Eigene API, z. B. `/api/v1` im Browser, `https://…/api/v1` in der App. */
  apiBase: string;
  native?: VeitNativeSignIn;
  /** Jedes Mal, wenn feststeht, wer angemeldet ist, noch vor dem Zeichnen: Offline-Speicher der Person wählen. */
  onUser?: (user: User | null, reason: { signedOut: boolean }) => void;
  /** Vor dem Abmelden, solange die Sitzung noch gilt: Gerät bei Push abmelden. */
  beforeSignOut?: () => Promise<void>;
  /** Zahl der Änderungen, die noch nicht beim Server sind (`@veit/offline-sync`); vorher noch einmal senden. */
  unsent?: () => Promise<number>;
};

const USER_KEY = 'veit-user';
/** Hängt die Verbindung, gilt sie nach kurzer Zeit als keine, sofern hier schon jemand angemeldet war. */
const PATIENCE_MS = 4000;
const RETRY_MS = 30_000;

function lastUser<User>(): User | null {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) ?? 'null') as User | null;
  } catch {
    return null;
  }
}

function rememberUser(user: unknown): void {
  try {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(USER_KEY);
  } catch {
    /* kein Speicher: ohne Netz startet die App abgemeldet */
  }
}

const refused = (error: unknown) => error instanceof VeitApiError && (error.status === 401 || error.status === 403);

const AuthContext = createContext<VeitAuth | null>(null);

/**
 * Anmeldung am zentralen Konto für eine App, einmal je App aufrufen. Browser: Cookie; App: Token im Keystore. Ohne
 * Netz bleibt die letzte Person angemeldet, nur eine Absage des Servers meldet ab.
 */
export function createVeitAuth<User extends VeitUser = VeitUser>({ apiBase: base, native, onUser, beforeSignOut, unsent = async () => 0 }: VeitAuthOptions<User>) {
  const apiBase = base.replace(/\/$/, '');
  setApiBase(apiBase);
  const session = createSession(apiBase, native);
  type State = Pick<VeitAuth<User>, 'user' | 'loading' | 'offline' | 'error'>;
  const nobody: State = { user: null, loading: false, offline: false, error: null };

  function VeitAuthProvider({ children }: { children: ReactNode }) {
    const [state, setState] = useState<State>({ ...nobody, loading: true });
    const run = useRef(0);

    const refresh = useCallback(async (): Promise<User | null> => {
      const mine = ++run.current;
      const settle = (next: State) => {
        if (mine !== run.current) return next.user;
        onUser?.(next.user, { signedOut: false });
        // Dieselbe Person: das Objekt behalten, sonst lädt alles neu, was daran hängt.
        setState((now) => (now.user && next.user && JSON.stringify(now.user) === JSON.stringify(next.user) ? { ...next, user: now.user } : next));
        return next.user;
      };
      if (!(await session.prepare())) return settle(nobody);
      const last = lastUser<User>();
      const abort = new AbortController();
      const timer = last ? setTimeout(() => abort.abort(), PATIENCE_MS) : undefined;
      try {
        const { user } = await veitFetchJson<{ user: User | null }>(`${apiBase}/auth/session`, { signal: abort.signal });
        if (!user) throw new VeitApiError(401, 'auth.unauthenticated');
        rememberUser(user);
        return settle({ ...nobody, user });
      } catch (error) {
        if (!refused(error)) return settle({ user: last, loading: false, offline: last !== null, error: last ? null : error });
        rememberUser(null);
        if (await session.refused()) return null;
        return settle(nobody);
      } finally {
        clearTimeout(timer);
      }
    }, []);

    useEffect(() => {
      void refresh();
    }, [refresh]);

    // Ohne Netz: wieder fragen, sobald es geht.
    const retry = state.offline || state.error !== null;
    useEffect(() => {
      if (!retry) return;
      const again = () => void refresh();
      const web = typeof document !== 'undefined';
      if (web) window.addEventListener('online', again);
      const timer = setInterval(again, RETRY_MS);
      return () => {
        if (web) window.removeEventListener('online', again);
        clearInterval(timer);
      };
    }, [retry, refresh]);

    const value = useMemo<VeitAuth<User>>(
      () => ({
        ...state,
        unsent,
        ready: native === undefined || typeof document !== 'undefined' || native.clientId !== '',
        refresh,
        signIn: async (options = {}) => {
          const result = await session.signIn(options);
          if (result === 'signed-in') await refresh();
          return result;
        },
        signInLocally: async (email, password) => {
          await session.signInLocally(email, password);
          await refresh();
        },
        signOut: async () => {
          // Die Sitzung endet beim Server; ohne ihn bliebe man dort angemeldet.
          if (state.offline) throw new VeitApiError(VEIT_NETWORK_ERROR_STATUS, 'network');
          await beforeSignOut?.().catch(() => undefined);
          rememberUser(null);
          onUser?.(null, { signedOut: true });
          run.current++;
          await session.signOut();
          setState(nobody);
        },
      }),
      [state, refresh],
    );
    return <AuthContext.Provider value={value as unknown as VeitAuth}>{children}</AuthContext.Provider>;
  }

  return { VeitAuthProvider, useAuth: () => useVeitAuth<User>() };
}

export function useVeitAuth<User extends VeitUser = VeitUser>(): VeitAuth<User> {
  const auth = useOptionalVeitAuth<User>();
  if (!auth) throw new Error('VeitAuthProvider fehlt'); // i18n-ignore: Entwicklerfehler
  return auth;
}

/** Wie `useVeitAuth`, aber `null` ohne Provider (veit-konto verwaltet Personen selbst). */
export function useOptionalVeitAuth<User extends VeitUser = VeitUser>(): VeitAuth<User> | null {
  return useContext(AuthContext) as VeitAuth<User> | null;
}
