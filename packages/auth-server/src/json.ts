import type { AuthUserRecord } from './types.js';

/** Wire format of a user (snake_case, like Plenivo's API). */
export function userJson(user: AuthUserRecord) {
  return {
    id: user.id,
    email: user.email,
    first_name: user.firstName,
    last_name: user.lastName,
    display_name: `${user.firstName} ${user.lastName}`.trim() || user.email,
    email_verified_at: user.emailVerifiedAt?.toISOString() ?? null,
    mfa_enabled: user.mfaEnabled,
    mfa_method: user.mfaMethod,
    is_admin: user.isAdmin,
    picture_url: user.pictureUrl,
    locale: user.locale ?? null,
    sso: user.idpSubject !== null,
    created_at: user.createdAt.toISOString(),
  };
}
