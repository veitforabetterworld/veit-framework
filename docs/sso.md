# Single Sign-on: ein Konto für alle Dienste

Stand 2026-12-04. Konten liegen zentral in ZITADEL auf `account.plenivo.de`. Anmelden, Registrieren, Passwort, Zwei-Faktor, Passkeys und Profil (Name, E-Mail, Bild) laufen dort über die eigene Oberfläche **veit-konto**. Die Apps melden sich per OIDC an und behalten ihre eigene Sitzung.

## Bausteine

| Paket | Rolle |
|---|---|
| `@veit/oidc-client` | `registerFastifyOidc`: `/auth/login`, `/auth/callback`, `/auth/logout`, `/auth/backchannel-logout` |
| `@veit/auth-server` | Konto und Sitzung der App: `signInWithIdp`, `logoutFromIdp`; mit `localLogin` dazu die Anmeldung mit Passwort ohne zentrales Konto |
| `@veit/react-auth` | `createOidcAuthClient`, `veitSsoRoutes` (`VeitSsoLoginPage`, `VeitSsoAccountRedirect`), `useVeitSsoLoginHref`/`VeitSsoLoginLink`, `ProtectedRoute external` |
| `@veit/react-account` | `VeitSsoAccountSettings`: wer angemeldet ist, Link „Konto verwalten“, Abschnitte der App, Sitzungen dieser App |
| `@veit/zitadel` | Client für veit-konto, die Kontoübernahme und Hosts mit Organisationen |

## Ablauf

1. Ohne Sitzung leitet `ProtectedRoute external` auf `/<prefix>/auth/login?next=…`.
2. Die App leitet zu ZITADEL (Code Flow, PKCE, `state`, `nonce` in einem signierten Cookie `veit_sso_pending`, 10 Minuten).
3. ZITADEL schickt den Browser an veit-konto (`/anmelden?authRequest=…`). veit-konto prüft Passwort, TOTP, E-Mail-Code oder Passkey über die Session-API und schließt den Auth-Request ab.
4. `/auth/callback` tauscht den Code, liest die Claims und ruft `signInWithIdp`:
   - Konto über `users.idp_subject`, sonst über eine **bestätigte** E-Mail verknüpfen, sonst neu anlegen (ohne Passwort).
   - Name, E-Mail, `picture_url` und `is_admin` (Projektrolle `admin`) folgen bei jedem Login dem IdP. `locale` (Claim `locale`, in ZITADEL `preferredLanguage`) auch, wenn der Claim kommt; ohne Claim bleibt die gespeicherte. `@veit/react-i18n` nimmt sie als Sprache der Oberfläche, siehe [packages/react-i18n/README.md](../packages/react-i18n/README.md#woher-die-sprache-kommt).
   - Die Sitzung merkt sich `sid` für den Back-Channel-Logout.
5. `requiredRoles` (z. B. `['user']`) macht einen Dienst nur mit Rolle nutzbar; sonst `?sso_error=no_access`.

## In einer App einschalten

```ts
const auth = registerFastifyAuth(app, {
  service: authService, cookieName: 'trk_session', prefix: '/v1',
  localLogin: process.env.LOCAL_LOGIN === '1', // lokal, selbst gehostet, Notfall; Konten: authService.saveLocalAccount
});
const sso = oidcOptionsFromEnv();             // SSO_ISSUER, SSO_CLIENT_ID, SSO_CLIENT_SECRET; null ohne (nicht in Produktion)
if (sso) registerFastifyOidc(app, {
  ...sso, auth, prefix: '/v1',
  redirectUri: `https://${process.env.DOMAIN}/v1/auth/callback`,
  postLogoutRedirectUri: `https://${process.env.DOMAIN}/`,
  requiredRoles: ['user'],                    // weglassen bei offenen Diensten
  deniedPath: '/anmelden',
});
```

## Im Web: überall dieselbe Anmeldung

Keine App hat eine eigene Login-Seite. Alles kommt aus `@veit/react-auth`:

```tsx
export const API_BASE = '/api/v1';
export const LOGIN_URL = `${API_BASE}/auth/login`;          // Server-Route von @veit/oidc-client
export const ACCOUNT_URL = import.meta.env.VITE_ACCOUNT_URL || 'https://account.plenivo.de/konto';
export const authClient = createOidcAuthClient<User>(API_BASE);

<Routes>
  <Route path="/" element={<Home />} />
  {veitSsoRoutes({ loginUrl: LOGIN_URL, accountUrl: ACCOUNT_URL, useT: useAuthT })}
</Routes>

<ProtectedRoute loginPath={LOGIN_URL} external>…</ProtectedRoute>   // ohne Sitzung direkt zum Konto
<VeitSsoLoginLink loginUrl={LOGIN_URL}>Anmelden</VeitSsoLoginLink>  // im Header: …/auth/login?next=<diese Seite>
authClient.logout()  /  useAuth().logout()                          // zentraler Logout
```

- **Anmelden** (Header, Buttons): `VeitSsoLoginLink` oder `useVeitSsoLoginHref(LOGIN_URL, next?)` zeigen direkt auf `LOGIN_URL?next=<aktuelle Seite>`. Kein Umweg über eine Seite der App.
- **`veitSsoRoutes`** liefert die `<Route>`-Elemente für die alten Pfade; react-router (v6, v7) nimmt das Array in `<Routes>` wie einzelne Routen.
  - `/anmelden`: `VeitSsoLoginPage`, ganze Seite ohne App-Rahmen (`AppShell variant="center"`). Ohne `?sso_error=` geht sie sofort weiter zu `LOGIN_URL?next=…`; mit Fehler zeigt sie ihn, „Erneut anmelden“ und „Zur Startseite“. Das ist auch der `deniedPath` von `registerFastifyOidc`.
  - `/registrieren`: Registrierung beim Konto (`prompt=create`, `?next=` bleibt). Wer schon angemeldet ist, landet auf `next` in der App.
  - `/passwort-vergessen`, `/passwort-neu`, `/e-mail-bestaetigen`: ins zentrale Konto.
  - `paths: { login, register, account }` fügt Aliase hinzu, z. B. englische Pfade (`login: ['/login']`). Die Standardpfade stehen in `VEIT_SSO_DEFAULT_PATHS`.
  - Texte: `t` (z. B. `veitAuthT(locale)`) oder `useT`, ein Hook, der in den Seiten läuft (für Apps, deren Sprache in einem Kontext unterhalb von `<Routes>` liegt). Ohne beides nach `<html lang>`.
- Die Kontoseite ist `VeitSsoAccountSettings` mit `manageUrl={ACCOUNT_URL}`. Registrieren, Passwort vergessen und E-Mail bestätigen gibt es in der App nicht.

**Rollen mit Organisation:** `rolesOf(claims)` liefert wie bisher nur die Rollennamen. `rolesByOrg(claims, claim?)` behält die Organisation (`{ <orgId>: ['admin', 'member'] }`); `onLogin(user, claims, req, login)` bekommt beides als `login.roles` und `login.rolesByOrg`. Gruppen (eine Gruppe ist im Konto eine ZITADEL-Organisation) liest ein Dienst trotzdem über die Konto-API (`@veit/groups`), weil Tokens nur den Stand beim Login tragen ([gruppen.md](gruppen.md)).

`SSO_CLIENT_ID` und `SSO_CLIENT_SECRET` legt `veit-konto/scripts/provision.ts` in `STATE_DIR/env` der App ab, `SSO_ISSUER` steht in der Instanz-Datei. Alle drei gehören in `REQUIRED_VARS` von `deploy/release.conf`; `release.sh` prüft sie in der Instanz-Datei und in `STATE_DIR/env`. In ZITADEL hat jede App ein Projekt mit den Rollen `admin` und `user`, eine OIDC-App (Web, Basic-Auth, Rollen im ID-Token) mit Redirect-, Post-Logout- und Back-Channel-URI.

## Stille Anmeldung beim ersten Besuch

Wer im Konto angemeldet ist, soll in jeder App angemeldet ankommen, auch wenn er sie direkt aufruft (wie bei Google
oder Microsoft: zentrale Anmeldung, je App eine eigene Sitzung).

1. veit-konto setzt beim Anmelden einen Hinweis `veit_sso_hint=1` für die Elterndomain (`Domain=plenivo.de`,
   `SSO_HINT_DOMAIN`), ohne Geheimnis; beim Abmelden ist er weg.
2. Findet `createOidcAuthClient` keine Sitzung und sieht den Hinweis, geht die Seite einmal je Browsersitzung (Cookie
   `veit_sso_checked`) zu `/auth/login?prompt=none&next=<diese Seite>`.
3. Ist man im Konto angemeldet, kommt man angemeldet zurück; sonst führt `@veit/oidc-client` ohne Fehlerseite zurück
   nach `next`.

Nicht für Bots, automatisierte Browser (Tests), iFrames, die installierte App (`display-mode: standalone`, dort blockiert
Chrome Weiterleitungen ohne Antippen) und nach `?sso_error=`. Nach dem Abmelden in der App nicht mehr in dieser
Browsersitzung. Dienste auf anderen Domains sehen den Hinweis nicht und prüfen nicht still; dort führen die Kacheln des
Kontos (`…/auth/login?next=/`) und „Anmelden“ ohne Eingabe hinein. `createOidcAuthClient(base, map, { silentLogin: false })`
schaltet es ab.

## Native Apps (Android, iOS)

Eine native App ist kein BFF-Client: Sie meldet sich mit einem **eigenen öffentlichen Client** im selben
ZITADEL-Projekt an (Typ *Native*, Auth-Methode *None*, PKCE im System-Browser nach RFC 8252, Redirect auf ein eigenes
Schema wie `de.plenivo.mapvesa:/oauth2redirect`, Post-Logout `de.plenivo.mapvesa:/signed-out`, „User roles inside ID
Token“ an). Danach tauscht sie das frische ID-Token gegen eine Sitzung des Dienstes:

1. `registerFastifyOidc(app, { …, nativeClientIds: ['<client-id der App>'] })`, aus der Env `SSO_NATIVE_CLIENT_IDS`
   (kommagetrennt; `oidcOptionsFromEnv` liest sie mit).
2. Die App ruft `POST <prefix>/auth/native/session` mit `{ id_token, nonce, access_token? }`. Geprüft werden
   Signatur (JWKS des Issuers), Issuer, Zielgruppe (eine der App-Clients, `azp` ebenso), Nonce und Alter (≤ 10 min);
   Rollen, `requiredRoles` und `onLogin` gelten wie im Browser. Antwort `{ token, expires_at, user }`, kein Cookie.
3. Jede Anfrage der App trägt `Authorization: Bearer <token>`; `registerFastifyAuth` liest den Header wie das Cookie
   (auch für WebSockets). Abmelden über `POST <prefix>/auth/logout` mit demselben Header.

Die Sitzung steht wie jede andere in `user_sessions` (Liste „Sitzungen“, Back-Channel-Logout des Kontos beendet sie über
`sid`). Den Client legt `veit-konto/config/services.json` an (`nativeClients` des Dienstes).

## Gruppen

Gruppen (Verein, Vorstand, Planungsteam …) verwaltet nur das Konto (`account.plenivo.de`, Bereich „Gruppen“). In
ZITADEL ist eine Gruppe eine Organisation mit den Metadaten `veit_group=1`, `display_name` und optional
`parent_group_id` (Untergruppe); Mitglied ist, wer im gemeinsamen Projekt `gruppen` einen User-Grant `member` in dieser
Organisation hat, Gruppen-Admin zusätzlich `admin` (wird nach unten vererbt). Dienste lesen Gruppen über die
Dienst-API des Kontos (`/api/v1/service/…`, Schlüssel je Dienst) und bekommen Änderungen per Webhook
(`X-Veit-Signature: sha256=<HMAC>`); den ZITADEL-Zugriff kapselt `@veit/zitadel` (`orgs.metadata`, `grants.ofProject` …).

## Tests

- `packages/oidc-client`: Fake-IdP (immer), dazu der ganze Weg gegen einen echten ZITADEL mit `ZITADEL_URL` und `ZITADEL_PAT`.
- `packages/auth-server`: `signInWithIdp` und `logoutFromIdp` gegen Postgres (`DATABASE_URL`).
- `packages/zitadel`: gegen einen echten ZITADEL.

Lokal: `docker run … ghcr.io/zitadel/zitadel:v4.22.0 start-from-init` mit `ZITADEL_SERVICEPING_ENABLED=false`, Service-User mit PAT (`ZITADEL_FIRSTINSTANCE_PATPATH`) und den Rollen `IAM_OWNER` und `IAM_LOGIN_CLIENT`.
