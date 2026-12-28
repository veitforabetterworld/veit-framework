/** Ein Konto, wie `registerFastifyAdminUsers` von `@veit/auth-server/fastify` es schickt, samt Werten der App. */
export type VeitAdminUser = {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  picture_url: string | null;
  is_admin: boolean;
  roles: string[];
  sso: boolean;
  created_at: string;
  last_login_at: string | null;
  [extra: string]: unknown;
};

export const userName = (user: Pick<VeitAdminUser, 'first_name' | 'last_name' | 'email'>): string => `${user.first_name} ${user.last_name}`.trim() || user.email;

/** Treffer in Name, Adresse oder Rolle; Admins zuerst, dann nach Namen. */
export function findUsers(users: readonly VeitAdminUser[], query: string): VeitAdminUser[] {
  const needle = query.trim().toLowerCase();
  return users
    .filter((user) => `${userName(user)} ${user.email} ${user.roles.join(' ')}`.toLowerCase().includes(needle))
    .sort((a, b) => Number(b.is_admin) - Number(a.is_admin) || userName(a).localeCompare(userName(b)));
}
