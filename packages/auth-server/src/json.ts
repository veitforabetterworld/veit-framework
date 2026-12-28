import type { AuthUserRecord } from './types.js';

/** Wire format of a user (snake_case). */
export function userJson(user: AuthUserRecord) {
  return {
    id: user.id,
    email: user.email,
    first_name: user.firstName,
    last_name: user.lastName,
    display_name: `${user.firstName} ${user.lastName}`.trim() || user.email,
    is_admin: user.isAdmin,
    picture_url: user.pictureUrl,
    locale: user.locale,
    sso: user.idpSubject !== null,
    created_at: user.createdAt.toISOString(),
  };
}
