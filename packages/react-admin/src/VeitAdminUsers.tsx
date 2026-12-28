import { formatLocalizedDateTime } from '@veit/intl';
import { VeitAvatar } from '@veit/react-account';
import { useVeitAuth, veitAuthErrorText } from '@veit/react-auth/core';
import { useVeitTexts, useVeitUiLocale, VeitAlert, VeitBadge, VeitButton, VeitConfirm, VeitEmptyState, VeitIconButton, VeitList, VeitListItem, VeitLoading, VeitSearchField, VeitText } from '@veit/ui';
import { Trash2 } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { adminTexts } from './texts.js';
import { findUsers, userName, type VeitAdminUser } from './userList.js';
import type { VeitAdminUsersClient } from './users.js';

/**
 * Reiter „Benutzer“: Konten mit Rollen und letzter Anmeldung. Rollen vergibt das zentrale Konto. `details` nennt Werte
 * der App (z. B. „3 Karten“). Mit `client.remove` lässt sich ein fremdes Konto samt Daten in dieser App löschen.
 */
export function VeitAdminUsers({ client, details }: { client: VeitAdminUsersClient; details?: (user: VeitAdminUser) => string }) {
  const locale = useVeitUiLocale();
  const texts = adminTexts(locale);
  const ui = useVeitTexts();
  const me = useVeitAuth().user;
  const [data, setData] = useState<Awaited<ReturnType<VeitAdminUsersClient['list']>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [removing, setRemoving] = useState<VeitAdminUser | null>(null);
  const load = useCallback(async () => {
    try {
      setData(await client.list());
      setError(null);
    } catch (cause) {
      setError(veitAuthErrorText(locale, cause));
    }
  }, [client, locale]);
  useEffect(() => void load(), [load]);
  const remove = async () => {
    try {
      if (removing) await client.remove?.(removing.id);
    } catch (cause) {
      setError(veitAuthErrorText(locale, cause));
      return;
    }
    await load();
  };
  const users = findUsers(data?.users ?? [], query);
  const manageUrl = data?.manage_url;
  return (
    <>
      <VeitText tone="muted">{texts.usersHint}</VeitText>
      {error ? <VeitAlert action={<VeitButton variant="secondary" title={ui.retry} onPress={() => void load()} />}>{error}</VeitAlert> : null}
      {manageUrl ? <VeitButton variant="secondary" title={texts.manageRoles} href={manageUrl} onPress={() => void Linking.openURL(manageUrl)} /> : null}
      <VeitSearchField value={query} onChangeText={setQuery} />
      {users.length > 0 ? (
        <VeitList>
          {users.map((user) => {
            const name = userName(user);
            const lastLogin = `${texts.lastLogin}: ${user.last_login_at ? formatLocalizedDateTime(locale, user.last_login_at) : texts.never}`;
            return (
              <VeitListItem
                key={user.id}
                leading={<VeitAvatar name={name} uri={user.picture_url} />}
                title={name}
                description={[name === user.email ? null : user.email, details?.(user), lastLogin].filter(Boolean).join(' · ')}
                badge={
                  <>
                    {user.id === me?.id ? <VeitBadge>{texts.you}</VeitBadge> : null}
                    {user.roles.filter((role) => role !== 'user').map((role) => <VeitBadge key={role} tone={role === 'admin' ? 'primary' : undefined}>{texts.roles[role] ?? role}</VeitBadge>)}
                    {user.sso ? null : <VeitBadge tone="warning">{texts.localAccount}</VeitBadge>}
                  </>
                }
                trailing={client.remove && user.id !== me?.id ? <VeitIconButton icon={Trash2} label={`${texts.deleteUser}: ${name}`} onPress={() => setRemoving(user)} /> : null}
              />
            );
          })}
        </VeitList>
      ) : data ? (
        <VeitEmptyState title={ui.noResults} />
      ) : error ? null : (
        <VeitLoading />
      )}
      <VeitConfirm
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title={texts.deleteUserTitle}
        message={texts.deleteUserMessage.replace('{name}', removing ? userName(removing) : '')}
        confirmLabel={ui.delete}
        destructive
        onConfirm={remove}
      />
    </>
  );
}
