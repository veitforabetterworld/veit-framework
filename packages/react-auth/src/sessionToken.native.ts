import * as SecureStore from 'expo-secure-store';

/** Sitzungs-Token der App im Android-Keystore, dasselbe wie im Browser das Cookie (`user_sessions`). */
const KEY = 'veit.session';
let token: string | null = null;

/** Einmal beim Start laden; danach ist es ohne Warten da. */
export async function loadSessionToken(): Promise<string | null> {
  token ??= await SecureStore.getItemAsync(KEY).catch(() => null);
  return token;
}

export const currentSessionToken = (): string | null | undefined => token;

export async function saveSessionToken(next: string | null): Promise<void> {
  token = next;
  if (next) await SecureStore.setItemAsync(KEY, next);
  else await SecureStore.deleteItemAsync(KEY).catch(() => undefined);
}
