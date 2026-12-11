# Adminbereich: ein Rahmen für alle Apps

Stand 2026-12-04. Jede App hat denselben Adminbereich: Rahmen mit Prüfung der Admin-Rolle und Reitern, Benutzerliste, Einstellungen mit Mailversand. Fachliche Seiten (Lampen, Stationen, Chatbots …) hängt die App als Reiter dazu.

## Rollen kommen aus dem zentralen Konto

Admin ist, wer im zentralen Konto (ZITADEL, `account.plenivo.de`) die Projektrolle `admin` hat. `@veit/oidc-client` setzt bei jedem Login `users.is_admin` und `users.idp_roles` aus dem Token. Apps haben **keinen** eigenen Admin-Schalter: er wäre beim nächsten Login wieder überschrieben. `AuthService.setAdmin` gibt es deshalb nicht mehr. Rollen vergibt ein Admin in der Konsole (`zitadelConsoleUrl(SSO_ISSUER)` → `…/ui/console`), die Benutzerliste verlinkt dorthin.

## Server (`@veit/auth-server/fastify`)

```ts
const auth = registerFastifyAuth(app, { service, cookieName, prefix: '/v1', localLogin });
registerFastifyAdminUsers(app, {
  auth, db: pool, prefix: '/v1/admin',                       // GET /v1/admin/users
  manageUrl: sso ? zitadelConsoleUrl(sso.issuer) : null,
  extend: async (ids) => lampCounts(ids),                     // eigene Spalten, optional
  allowDelete: true,                                          // DELETE /v1/admin/users/:id, optional
});
registerFastifyAppSettings(app, {
  settings, keys, prefix: '/v1/admin/settings', guard: auth.requireAdmin,
  testMail: { sender: createSmtpSender(smtp), to: (req) => getAuthUser(req)?.email, appName: 'Tracker' },  // POST …/test-mail
});
```

- Admin-Routen schützt immer `auth.requireAdmin` (401 `auth.unauthenticated`, 403 `auth.admin_required`), kein eigenes `isAdmin`/`requireAdmin` im Host.
- `GET {prefix}/users` → `{ users: AdminUserJson[], manage_url }`, Konten ohne `deleted_at`, mit `roles`, `sso`, `last_login_at` (jüngste Sitzung). `listAdminUsers(pool)` liefert dieselbe Liste für Hosts ohne REST (oRPC).
- Fehlertexte für `auth.*` und `settings.*` bringt das Framework mit (`veitErrorText` aus `@veit/react-i18n` fällt auf `@veit/react-auth` zurück); Apps tragen dafür keine eigenen ein.
- `allowDelete`: löscht über `AuthService.deleteAccount` (mit `beforeDeleteUser`, Soft-Delete des Stores). Eigenes Konto 400 `auth.admin_delete_self`, letzter Admin 400 `auth.last_admin`.

## Web (`@veit/react-admin`)

```tsx
const usersClient = createRestAdminUsersClient(`${API_BASE}/admin/users`, veitFetchJson, { allowDelete: true });
const settingsClient = createRestAppSettingsClient(`${API_BASE}/admin/settings`, veitFetchJson);

<Route element={<Layout />}>                                   {/* Kopfzeile der App mit Link „Admin“ */}
  <Route path="/admin" element={<VeitAdminLayout loginUrl={LOGIN_URL} locale={locale} items={[
      { path: '/admin/benutzer', label: t('adminUsers') },
      { path: '/admin/lampen', label: t('adminLamps') },          // fachlich
      { path: '/admin/einstellungen', label: t('adminSettings') },
    ]} />}>
    <Route path="benutzer" element={<VeitAdminUsersPage client={usersClient} locale={locale} errorText={errorText} />} />
    <Route path="lampen" element={<LampsPage />} />
    <Route path="einstellungen" element={<VeitAdminSettingsPage client={settingsClient} locale={locale} errorText={errorText}
        groups={appGroups} />} />
  </Route>
</Route>
```

- `VeitAdminLayout`: ohne Sitzung zum Login (`ProtectedRoute external`), ohne `is_admin` überall dieselbe Meldung „Kein Zugriff“, Reiter aus `items` (mit `icon`, `count`, `badge`; gemessen mit Überlauf „Mehr“), `actions` neben den Reitern, `width` für Reiter und Seiten, `/admin` führt zum ersten Reiter. `fill` für Kartenseiten (volle Höhe, Reiter vollbreit). Kein eigener Zugangsschutz. Details in [components/navigation.md](components/navigation.md#veitadminlayout-veitreact-admin).
- `VeitAdminUsersPage`: Tabelle (Person, E-Mail, Rollen, eigene `columns`, letzte Anmeldung), Link „Rollen im Konto verwalten“, Löschen nur mit `client.remove` und nie beim eigenen Konto.
- `VeitAdminSettingsPage`: `VeitSettingsGroups` mit den Gruppen der App und dem SMTP-Abschnitt samt Test-Mail (Fehler mit der Antwort des Mailservers), `notice` darüber, `children` darunter. Client ist ein `VeitAppSettingsClient` (REST oder eigener); die Test-Mail kommt aus `client.testMail` oder `smtp.onTestMail`.
- Texte de/en in `veitAdminTexts`, einzelne über `texts` überschreibbar; `locale` steuert auch die Zeitangaben.

## Einbinden

Wie die anderen React-Pakete als Quelltext: `"@veit/react-admin": "workspace:*"` in `apps/web/package.json` (Export zeigt auf `src/index.ts`; wo die App Aliase pflegt, dort ergänzen) und `@source "…/veit-framework/packages/react-admin/src"` in der Tailwind-Datei.
