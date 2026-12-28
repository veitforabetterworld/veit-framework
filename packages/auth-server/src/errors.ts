/**
 * A failure the client should see. code is an i18n key ('auth.invalid_credentials'); status the HTTP status.
 */
export class AuthError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, status: number) {
    super(code);
    this.name = 'AuthError';
    this.code = code;
    this.status = status;
  }
}

export function isAuthError(error: unknown): error is AuthError {
  return error instanceof AuthError;
}

export function authFail(code: string, status: number): never {
  throw new AuthError(code, status);
}
