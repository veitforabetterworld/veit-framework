export { AuthError, authFail, isAuthError } from './errors.js';
export { AuthService, normalizeEmail, normalizeLocaleClaim, sha256hex, type AuthServiceOptions, type LoginResult, type ProfilePatch } from './service.js';
export { createAesGcmSecretBox } from './secretBox.js';
export {
  clientKindFromUserAgent,
  describeUserAgent,
  parseUserAgent,
  sessionClientFromUserAgent,
  type VeitBrowserKind,
  type VeitClientKind,
  type VeitSessionClient,
  type VeitUserAgentInfo,
} from './userAgent.js';
export type {
  AuthMailer,
  AuthStore,
  AuthUserPatch,
  AuthUserRecord,
  MfaChallengeRecord,
  MfaMethod,
  NewAuthUser,
  NewSession,
  PasswordResetRecord,
  RequestInfo,
  SecretBox,
  SessionRecord,
  UserId,
} from './types.js';
