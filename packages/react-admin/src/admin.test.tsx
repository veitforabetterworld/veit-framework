import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAuthProvider, type AuthClient } from '@veit/react-auth';
import type { VeitAppSettingsClient } from '@veit/react-app-settings';
import { VeitAdminLayout, veitAdminActivePath } from './VeitAdminLayout.js';
import { VeitAdminSettingsPage, veitTestMailErrorText } from './settings.js';
import { VeitAdminUsersPage, createRestAdminUsersClient, type VeitAdminUser, type VeitAdminUsersClient } from './users.js';

afterEach(() => cleanup());

type User = { id: string; is_admin: boolean };

function withAuth(user: User | null) {
  const client = {
    getCurrentUser: async () => {
      if (!user) throw new Error('401');
      return user;
    },
  } as unknown as AuthClient<User>;
  const AuthProvider = createAuthProvider<User>(client);
  return ({ children }: { children: ReactNode }) => <AuthProvider>{children}</AuthProvider>;
}

const ITEMS = [
  { path: '/admin/benutzer', label: 'Benutzer' },
  { path: '/admin/lampen', label: 'Lampen', count: 3 },
  { path: '/admin/einstellungen', label: 'Einstellungen' },
];

function renderAdmin(user: User | null, path: string, extra: { actions?: ReactNode } = {}) {
  const Auth = withAuth(user);
  return render(
    <Auth>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/admin" element={<VeitAdminLayout items={ITEMS} loginUrl="/v1/auth/login" locale="de" {...extra} />}>
            <Route path="benutzer" element={<p>Seite Benutzer</p>} />
            <Route path="lampen" element={<p>Seite Lampen</p>} />
          </Route>
          <Route path="/" element={<p>Start</p>} />
        </Routes>
      </MemoryRouter>
    </Auth>,
  );
}

describe('VeitAdminLayout', () => {
  it('zeigt Admins die Reiter und die Seite', async () => {
    renderAdmin({ id: '1', is_admin: true }, '/admin/lampen');
    expect(await screen.findByText('Seite Lampen')).toBeTruthy();
    const nav = screen.getByRole('navigation', { name: 'Adminbereich' });
    const tabs = within(nav).getAllByRole('link');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Benutzer', 'Lampen3', 'Einstellungen']);
    expect(tabs.map((tab) => tab.getAttribute('href'))).toEqual(['/admin/benutzer', '/admin/lampen', '/admin/einstellungen']);
    expect(tabs[1]!.getAttribute('aria-current')).toBe('page');
    expect(tabs[0]!.getAttribute('aria-current')).toBeNull();
  });

  it('wechselt den Reiter ohne Seitenwechsel und zeigt Aktionen neben den Reitern', async () => {
    renderAdmin({ id: '1', is_admin: true }, '/admin/lampen', { actions: <button type="button">Abmelden</button> });
    expect(await screen.findByText('Seite Lampen')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Abmelden' })).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: 'Benutzer' }));
    expect(await screen.findByText('Seite Benutzer')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Benutzer' }).getAttribute('aria-current')).toBe('page');
  });

  it('geht von /admin zum ersten Reiter', async () => {
    renderAdmin({ id: '1', is_admin: true }, '/admin');
    expect(await screen.findByText('Seite Benutzer')).toBeTruthy();
  });

  it('zeigt Konten ohne Admin-Rolle dieselbe Meldung', async () => {
    renderAdmin({ id: '2', is_admin: false }, '/admin/lampen');
    expect(await screen.findByText('Kein Zugriff')).toBeTruthy();
    expect(screen.queryByText('Seite Lampen')).toBeNull();
    expect(screen.getByRole('link', { name: 'Zur Startseite' }).getAttribute('href')).toBe('/');
  });

  it('findet den längsten passenden Reiter', () => {
    const items = [{ path: '/admin', label: 'A' }, { path: '/admin/x', label: 'X' }];
    expect(veitAdminActivePath(items, '/admin/x/1')).toBe('/admin/x');
    expect(veitAdminActivePath(items, '/admin/y')).toBe('/admin');
    expect(veitAdminActivePath(items, '/adminx')).toBeUndefined();
  });
});

const user = (over: Partial<VeitAdminUser>): VeitAdminUser => ({
  id: '1',
  email: 'a@example.org',
  first_name: 'Anna',
  last_name: 'A',
  picture_url: null,
  is_admin: false,
  roles: ['user'],
  sso: true,
  email_verified_at: null,
  created_at: '2026-01-01T00:00:00Z',
  last_login_at: '2026-12-01T10:00:00Z',
  ...over,
});

describe('VeitAdminUsersPage', () => {
  it('listet Konten mit Rollen, Link zur Konsole und Löschen nur bei fremden Konten', async () => {
    const remove = vi.fn(async () => undefined);
    const client: VeitAdminUsersClient = {
      list: async () => ({
        users: [
          user({ id: '1', is_admin: true, roles: ['admin', 'user'] }),
          user({ id: '2', email: 'b@example.org', first_name: 'Bert', roles: [], sso: false, last_login_at: null, lamp_count: 4 }),
        ],
        manage_url: 'https://account.example.org/ui/console',
      }),
      remove,
    };
    const Auth = withAuth({ id: '1', is_admin: true });
    render(
      <Auth>
        <VeitAdminUsersPage
          client={client}
          locale="de"
          errorText={String}
          columns={[{ id: 'lamps', header: 'Lampen', cell: (row) => String(row.lamp_count ?? 0) }]}
        />
      </Auth>,
    );
    expect(await screen.findByText('b@example.org')).toBeTruthy();
    const link = screen.getByRole('link', { name: /Rollen im Konto verwalten/ });
    expect(link.getAttribute('href')).toBe('https://account.example.org/ui/console');
    // Ohne Messung (jsdom, erste Darstellung) zeigt die Tabelle Karten: Name, Adresse, Meta-Teile, Rollen, Löschen.
    const cards = screen.getAllByRole('listitem');
    expect(cards).toHaveLength(2);
    expect(within(cards[0]!).getByText('Admin')).toBeTruthy();
    expect(within(cards[0]!).getByText('Du')).toBeTruthy();
    expect(within(cards[0]!).queryByRole('button', { name: 'Konto löschen' })).toBeNull();
    expect(within(cards[1]!).getByText('lokal')).toBeTruthy();
    expect(within(cards[1]!).getByText('nie')).toBeTruthy();
    expect(cards[1]!.textContent).toContain('Letzte Anmeldung: nie');
    expect(cards[1]!.textContent).toContain('Lampen: 4');
    expect(within(cards[1]!).getByRole('button', { name: 'Konto löschen' })).toBeTruthy();
  });

  it('REST-Client: Liste und Löschen unter derselben Adresse', async () => {
    const calls: Array<[string, string | undefined]> = [];
    const fetchJson = (async (url: string, init?: { method?: string }) => {
      calls.push([url, init?.method]);
      return { users: [], manage_url: null };
    }) as <T>(url: string, init?: { method?: string; body?: unknown }) => Promise<T>;
    const client = createRestAdminUsersClient('/api/v1/admin/users/', fetchJson, { allowDelete: true });
    await client.list();
    await client.remove!('7');
    expect(calls).toEqual([
      ['/api/v1/admin/users', undefined],
      ['/api/v1/admin/users/7', 'DELETE'],
    ]);
    expect(createRestAdminUsersClient('/v1/admin/users', fetchJson).remove).toBeUndefined();
  });
});

describe('VeitAdminSettingsPage', () => {
  it('zeigt die Gruppen der App und den Mailversand in einer Liste', async () => {
    const client: VeitAppSettingsClient = {
      list: async () => ({ smtp_host: 'mail.example.org', smtp_port: '465', smtp_from: 'x@example.org', smtp_password: { stored: true }, speed: '3' }),
      save: async () => ({}),
      reveal: async () => '',
    };
    render(
      <VeitAdminSettingsPage
        client={client}
        locale="de"
        errorText={String}
        groups={[{ id: 'speed', title: 'Tempo', fields: [{ key: 'speed', label: 'Tempo', kind: 'number' }] }]}
        smtp={{ onTestMail: async () => undefined }}
      />,
    );
    await waitFor(() => expect(screen.getByText('mail.example.org:465, Absender x@example.org')).toBeTruthy());
    expect(screen.getByText('Tempo')).toBeTruthy();
    expect(screen.getByText('E-Mail-Versand')).toBeTruthy();
  });

  it('hängt die Antwort des Mailservers an den Fehler', () => {
    const text = veitTestMailErrorText(() => 'Test-Mail ging nicht');
    expect(text(Object.assign(new Error('x'), { detail: '535 Auth failed' }))).toBe('Test-Mail ging nicht (535 Auth failed)');
    expect(text(new Error('x'))).toBe('Test-Mail ging nicht');
  });
});
