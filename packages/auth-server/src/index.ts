export { AuthError, authFail, isAuthError } from './errors.js';
export {
  AuthService,
  normalizeEmail,
  normalizeLocaleClaim,
  sha256hex,
  type AuthServiceOptions,
  type AuthSession,
  type IdpIdentity,
  type LocalAccount,
} from './service.js';
export type { AuthStore, AuthUserPatch, AuthUserRecord, NewAuthUser, NewSession, RequestInfo, SessionRecord, UserId } from './types.js';
