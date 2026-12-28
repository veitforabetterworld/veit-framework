import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { VeitApiError } from './rest.js';
import type { AuthClient, AuthLoginResult, AuthRegisterInput } from './types.js';

export interface AuthContextValue<User> {
  user: User | null;
  loading: boolean;
  /** The server could not be asked; `user` is the person who was signed in last on this device (`offline` option). */
  offline: boolean;
  login: (email: string, password: string) => Promise<AuthLoginResult>;
  completeMfaLogin: (mfaToken: string, code: string) => Promise<{ passwordInsecure?: boolean; passwordSecurityReasons?: string[] }>;
  register: (input: AuthRegisterInput) => Promise<string>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<User | null>;
}

/** Remembering the last person, so the app also starts without a connection. */
export type VeitAuthOfflineOptions<User> = {
  /** localStorage key of the last signed-in person. */
  storageKey: string;
  /**
   * Before the app renders with this person (or, with null, without one): open or delete their data on the device.
   * `signedOut` is true when someone chose to sign out, false when the server no longer knows the session.
   */
  onUser?: (user: User | null, info: { signedOut: boolean }) => void;
};

/** Only an answer of the server signs out: no session (401) or no access (403). */
export function veitSessionRefused(error: unknown): boolean {
  return error instanceof VeitApiError && (error.status === 401 || error.status === 403);
}

function readUser<User>(key: string): User | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as User | null;
  } catch {
    return null;
  }
}

function writeUser(key: string, user: unknown): void {
  try {
    if (user === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(user));
  } catch {
    /* no storage: the app starts online only */
  }
}

/** With a remembered person a connection that hangs counts as none after a short while. */
const SESSION_PATIENCE_MS = 4000;

function answerInTime<T>(request: Promise<T>, remembered: boolean): Promise<T> {
  if (!remembered) return request;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new TypeError('timeout')), SESSION_PATIENCE_MS); // i18n-ignore: nur intern
    request.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

const AuthContext = createContext<AuthContextValue<unknown> | null>(null);

export function createAuthProvider<User>(
  client: AuthClient<User>,
  normalizeUser?: (user: User) => User,
  options: { offline?: VeitAuthOfflineOptions<User> } = {},
) {
  const remember = options.offline;
  return function AuthProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const [offline, setOffline] = useState(false);
    const refreshGen = useRef(0);

    const mapUser = useCallback((value: User) => (normalizeUser ? normalizeUser(value) : value), []);

    const refreshUser = useCallback(async (): Promise<User | null> => {
      const gen = ++refreshGen.current;
      try {
        const me = await (remember ? answerInTime(client.getCurrentUser(), readUser<User>(remember.storageKey) !== null) : client.getCurrentUser());
        const normalized = mapUser(me);
        if (remember) {
          writeUser(remember.storageKey, normalized);
          remember.onUser?.(normalized, { signedOut: false });
        }
        setUser(normalized);
        setOffline(false);
        return normalized;
      } catch (error) {
        if (gen !== refreshGen.current) return null;
        const last = remember && !veitSessionRefused(error) ? readUser<User>(remember.storageKey) : null;
        if (remember) {
          if (!last && veitSessionRefused(error)) writeUser(remember.storageKey, null);
          remember.onUser?.(last, { signedOut: false });
        }
        // Keep the object while asking again, so nothing reloads just because of that.
        setUser((current) => (last && current ? current : last));
        setOffline(last !== null);
        return last;
      } finally {
        if (gen === refreshGen.current) setLoading(false);
      }
    }, [mapUser]);

    useEffect(() => {
      void refreshUser();
    }, [refreshUser]);

    // Signed in from memory: ask again as soon as there is a connection.
    useEffect(() => {
      if (!offline) return;
      const retry = () => void refreshUser();
      window.addEventListener('online', retry);
      const timer = window.setInterval(retry, 30_000);
      return () => {
        window.removeEventListener('online', retry);
        window.clearInterval(timer);
      };
    }, [offline, refreshUser]);

    const login = useCallback(
      async (email: string, password: string): Promise<AuthLoginResult> => {
        const result = await client.login(email, password);
        if (result.needsMfa) return result;
        await refreshUser();
        return result;
      },
      [refreshUser]
    );

    const completeMfaLogin = useCallback(
      async (mfaToken: string, code: string) => {
        const result = await client.completeMfaLogin(mfaToken, code);
        await refreshUser();
        return result;
      },
      [refreshUser]
    );

    const register = useCallback(async (input: AuthRegisterInput) => {
      const msg = await client.register(input);
      await refreshUser();
      return msg;
    }, [refreshUser]);

    const logout = useCallback(async () => {
      if (remember) {
        writeUser(remember.storageKey, null);
        remember.onUser?.(null, { signedOut: true });
      }
      try {
        await client.logout();
      } finally {
        setUser(null);
      }
    }, []);

    return (
      <AuthContext.Provider
        value={{ user, loading, offline, login, completeMfaLogin, register, logout, refreshUser } as AuthContextValue<unknown>}
      >
        {children}
      </AuthContext.Provider>
    );
  };
}

/** Like `useAuth`, but `null` outside an `AuthProvider` (for framework pages that also work without one). */
export function useOptionalAuth<User>(): AuthContextValue<User> | null {
  return useContext(AuthContext) as AuthContextValue<User> | null;
}

export function useAuth<User>() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx as AuthContextValue<User>;
}
