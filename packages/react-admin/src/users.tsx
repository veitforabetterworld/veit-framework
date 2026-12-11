import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ExternalLink } from 'lucide-react';
import { formatLocalizedDateTime } from '@veit/intl';
import { useOptionalAuth } from '@veit/react-auth';
import {
  VeitAlert,
  VeitButton,
  VeitDataTable,
  VeitDeleteIconButton,
  VeitPage,
  VeitPersonListRowProfile,
  VeitStatusBadge,
  type VeitDataTableColumn,
} from '@veit/react-controls';
import { resolveVeitAdminTexts, type VeitAdminTexts } from './texts.js';

/** Ein Konto, wie `registerFastifyAdminUsers` aus `@veit/auth-server/fastify` es schickt (plus Spalten der App). */
export type VeitAdminUser = {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  picture_url: string | null;
  is_admin: boolean;
  roles: string[];
  sso: boolean;
  email_verified_at: string | null;
  created_at: string;
  last_login_at: string | null;
  [extra: string]: unknown;
};

export type VeitAdminUsersList = { users: VeitAdminUser[]; manage_url: string | null };

export type VeitAdminUsersClient = {
  list: () => Promise<VeitAdminUsersList>;
  /** Nur wenn der Server `allowDelete` hat; dann zeigt die Liste einen Löschknopf (nicht beim eigenen Konto). */
  remove?: (id: string) => Promise<unknown>;
};

type FetchJson = <T>(url: string, init?: { method?: string; body?: unknown }) => Promise<T>;

/**
 * Client für `GET {baseUrl}` (und mit `allowDelete` `DELETE {baseUrl}/:id`) von `registerFastifyAdminUsers`;
 * `baseUrl` ist z. B. `/api/v1/admin/users`, `fetchJson` ist `veitFetchJson` aus `@veit/react-auth`.
 */
export function createRestAdminUsersClient(
  baseUrl: string,
  fetchJson: FetchJson,
  options: { allowDelete?: boolean } = {},
): VeitAdminUsersClient {
  const base = baseUrl.replace(/\/+$/, '');
  return {
    list: () => fetchJson<VeitAdminUsersList>(base),
    remove: options.allowDelete ? (id) => fetchJson(`${base}/${encodeURIComponent(id)}`, { method: 'DELETE' }) : undefined,
  };
}

export const veitAdminUserName = (user: Pick<VeitAdminUser, 'first_name' | 'last_name'>) =>
  `${user.first_name} ${user.last_name}`.trim();

export type VeitAdminUsersPageProps = {
  client: VeitAdminUsersClient;
  /** Sprache der Texte und der Zeitangaben, z. B. `useI18n().locale`. */
  locale: string;
  errorText: (error: unknown) => string;
  texts?: Partial<VeitAdminTexts>;
  /**
   * Zusatzspalten der App (z. B. Zahl der Lampen oder Tracker) vor „Letzte Anmeldung“; Werte liefert der Server über
   * `extend`. Ohne Angabe gelten `priority: 2` und `role: 'meta'` (in der Kartenansicht „Kopf: Wert“ in der Meta-Zeile).
   */
  columns?: VeitDataTableColumn<VeitAdminUser>[];
  /** Über der Tabelle, z. B. Kennzahlen der App. */
  children?: ReactNode;
};

/**
 * Benutzerliste des Adminbereichs, nur lesend (`VeitDataTable`: breit Tabelle, eng ohne E-Mail-Spalte – die Adresse
 * steht unter dem Namen –, schmal Karten mit Name, Adresse, letzter Anmeldung, Rollen und Löschen im Fuß): Person, E-Mail, Rollen aus dem zentralen Konto, letzte Anmeldung,
 * Spalten der App; Link „Rollen im Konto verwalten“ zur Konsole des zentralen Kontos. Rollen werden dort vergeben,
 * nicht in der App. Mit `client.remove` lässt sich ein fremdes Konto samt Daten in dieser App löschen.
 */
export function VeitAdminUsersPage({ client, locale, errorText, texts: overrides, columns: extraColumns, children }: VeitAdminUsersPageProps) {
  const texts = resolveVeitAdminTexts(locale, overrides);
  const me = useOptionalAuth<{ id: string | number }>()?.user ?? null;
  const [data, setData] = useState<VeitAdminUsersList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await client.list());
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, [client, errorText]);
  useEffect(() => void load(), [load]);

  const remove = useCallback(
    async (id: string) => {
      if (!client.remove) return;
      setBusyId(id);
      try {
        await client.remove(id);
        await load();
      } catch (e) {
        setError(errorText(e));
      } finally {
        setBusyId(null);
      }
    },
    [client, errorText, load],
  );

  const formatTime = useCallback(
    (iso: string | null) => (iso ? formatLocalizedDateTime(locale, iso, { dateStyle: 'medium', timeStyle: 'short' }) : texts.never),
    [locale, texts.never],
  );

  const columns = useMemo((): VeitDataTableColumn<VeitAdminUser>[] => {
    const isMe = (user: VeitAdminUser) => me != null && String(me.id) === user.id;
    const list: VeitDataTableColumn<VeitAdminUser>[] = [
      {
        id: 'person',
        header: texts.colPerson,
        role: 'title',
        sortable: true,
        sortValue: (user) => veitAdminUserName(user).toLowerCase() || user.email,
        filterable: true,
        filterValue: (user) => `${veitAdminUserName(user)} ${user.email}`,
        cell: (user) => (
          <VeitPersonListRowProfile
            displayName={veitAdminUserName(user)}
            profileImageSrc={user.picture_url}
            emptyNameLabel={texts.noName}
            labelHint={user.email}
            isCurrentUser={isMe(user)}
            youLabel={texts.you}
            size="sm"
            nameClassName="text-sm"
            profilePreviewSuffix={texts.colPerson}
            closeAriaLabel={texts.close}
          />
        ),
      },
      {
        id: 'email',
        header: texts.colEmail,
        // Wird es eng, steht die Adresse unter dem Namen; in der Karte als Untertitel.
        priority: 3,
        role: 'subtitle',
        sortable: true,
        sortValue: (user) => user.email.toLowerCase(),
        filterable: true,
        filterValue: (user) => user.email,
        cell: (user) => <span className="break-all text-muted-foreground">{user.email}</span>,
      },
      {
        id: 'roles',
        header: texts.colRoles,
        priority: 2,
        role: 'badge',
        sortable: true,
        sortValue: (user) => (user.is_admin ? 0 : 1),
        filterable: true,
        filterValue: (user) => user.roles.map((role) => texts.roles[role] ?? role).join(' '),
        cell: (user) => (
          <div className="flex flex-wrap gap-1">
            {user.roles.map((role) => (
              <VeitStatusBadge key={role} variant={role === 'admin' ? 'primary' : 'neutral'}>
                {texts.roles[role] ?? role}
              </VeitStatusBadge>
            ))}
            {!user.sso && <VeitStatusBadge variant="inactive">{texts.localAccount}</VeitStatusBadge>}
          </div>
        ),
      },
      ...(extraColumns ?? []).map((column) => ({ priority: 2 as const, role: 'meta' as const, ...column })),
      {
        id: 'last_login',
        header: texts.colLastLogin,
        priority: 2,
        role: 'meta',
        sortable: true,
        sortValue: (user) => (user.last_login_at ? Date.parse(user.last_login_at) : 0),
        cell: (user) => <span className="whitespace-nowrap text-muted-foreground">{formatTime(user.last_login_at)}</span>,
      },
    ];
    if (client.remove) {
      list.push({
        id: 'actions',
        header: <span className="sr-only">{texts.colActions}</span>,
        role: 'actions',
        align: 'right',
        cell: (user) =>
          isMe(user) ? null : (
            <VeitDeleteIconButton
              label={texts.deleteUser}
              disabled={busyId !== null}
              deleteConfirm={{
                title: texts.deleteUserTitle,
                message: texts.deleteUserText.replace('{name}', veitAdminUserName(user) || user.email),
                confirmLabel: texts.delete,
                cancelLabel: texts.cancel,
                closeAriaLabel: texts.close,
                backdropDismissLabel: texts.close,
                destructive: true,
              }}
              onClick={() => void remove(user.id)}
            />
          ),
      });
    }
    return list;
  }, [busyId, client.remove, extraColumns, formatTime, me, remove, texts]);

  return (
    <VeitPage
      title={texts.usersTitle}
      description={texts.usersHint}
      actions={
        data?.manage_url ? (
          <VeitButton asChild variant="secondary">
            <a href={data.manage_url} target="_blank" rel="noreferrer">
              <ExternalLink className="size-4" aria-hidden />
              {texts.manageRoles}
            </a>
          </VeitButton>
        ) : undefined
      }
    >
      {error && <VeitAlert>{error}</VeitAlert>}
      {children}
      <VeitDataTable
        columns={columns}
        rows={data?.users ?? []}
        getRowKey={(user) => user.id}
        locale={locale}
        texts={texts.table}
        loading={data === null && !error}
        loadingLabel={texts.loading}
        emptyLabel={texts.usersEmpty}
        pagination={{ mode: 'client', pageSize: 50, labels: texts.pagination }}
      />
    </VeitPage>
  );
}
