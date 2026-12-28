export {
  createAuthProvider,
  useAuth,
  useOptionalAuth,
  veitSessionRefused,
  type AuthContextValue,
  type VeitAuthOfflineOptions,
} from './AuthContext.js';
export { ProtectedRoute, veitLoginPathWithNext } from './ProtectedRoute.js';
export { resolvePostLoginPath, safeNextParam } from './postLoginPath.js';
export { useRedirectIfAuthenticated } from './useRedirectIfAuthenticated.js';
export { LoginForm, RegisterForm, ForgotPasswordForm, ResetPasswordForm, PasswordLoginForm } from './forms.js';
export type { PasswordLoginFormProps } from './forms.js';
export type { AuthClient, AuthLoginResult, AuthRegisterInput, AuthMfaMethod } from './types.js';
export { VerifyEmailView } from './VerifyEmailView.js';
export {
  VeitAuthLayout,
  veitAuthLinkClass,
  type VeitAuthFrame,
  type VeitAuthIdentity,
  type VeitAuthLayoutProps,
  type VeitAuthLegalLinks,
  type VeitAuthTarget,
} from './VeitAuthLayout.js';
export {
  VEIT_AUTH_CARD_FRAMED_FROM_PX,
  VEIT_AUTH_CODE_LENGTH,
  VEIT_AUTH_RESEND_COOLDOWN_SECONDS,
  veitAuthLayoutTexts,
  veitAuthLayoutTextsFor,
  type VeitAuthLayoutLocale,
  type VeitAuthLayoutTexts,
} from './veitAuthLayoutTexts.js';
export {
  createOidcAuthClient,
  useVeitSsoLoginHref,
  VEIT_SSO_DEFAULT_PATHS,
  VeitSsoAccountRedirect,
  VeitSsoLogin,
  VeitSsoLoginLink,
  VeitSsoLoginPage,
  veitSsoRegisterUrl,
  veitSsoRoutes,
  type VeitSsoRoutePaths,
  type VeitSsoRoutesOptions,
} from './sso.js';
export { VEIT_SSO_HINT_COOKIE, VEIT_SSO_SILENT_COOKIE, veitShouldTrySilentLogin, type VeitSilentLoginEnv } from './silentLogin.js';
export {
  createRestAuthClient,
  isVeitNetworkError,
  veitFetchJson,
  VeitApiError,
  VEIT_NETWORK_ERROR_STATUS,
  type VeitApiErrorExtra,
  type VeitFetchJsonInit,
  type VeitRestAuthClient,
  type VeitWireUser,
} from './rest.js';
export { veitAuthMessages, veitAuthT, veitAuthErrorText, type VeitAuthLocale } from './messages.js';
export {
  PASSWORD_MIN_LENGTH,
  PASSWORD_SECURITY_REASONS,
  isPasswordSecurityReason,
  passwordSecurityReasons,
  type PasswordPolicyErrorCode,
  type PasswordSecurityEvaluation,
  type PasswordSecurityReason,
} from '@veit/password-policy/types';
