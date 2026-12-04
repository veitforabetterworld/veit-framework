# Single Sign-on: ein Konto für alle Dienste

Stand 2026-12-04. Konten liegen zentral in ZITADEL auf `account.plenivo.de`. Anmelden, Registrieren, Passwort, Zwei-Faktor, Passkeys und Profil (Name, E-Mail, Bild) laufen dort über die eigene Oberfläche **veit-konto**. Die Apps melden sich per OIDC an und behalten ihre eigene Sitzung.

## Bausteine

| Paket | Rolle |
|---|---|
| `@veit/oidc-client` | `registerFastifyOidc`: `/auth/login`, `/auth/callback`, `/auth/logout`, `/auth/backchannel-logout` |
| `@veit/auth-server` | Konto und Sitzung der App: `signInWithIdp`, `logoutFromIdp`; `localLogin: false` sperrt die lokalen Kontowege |
| `@veit/react-auth` | `createOidcAuthClient`, `VeitSsoLogin`, `ProtectedRoute external` |
| `@veit/react-account` | `VeitSsoAccountSettings`: wer angemeldet ist, Link „Konto verwalten“, Abschnitte der App, Sitzungen dieser App |
| `@veit/zitadel` | Client für veit-konto, die Kontoübernahme und Hosts mit Organisationen |

## Ablauf

1. Ohne Sitzung leitet `ProtectedRoute external` auf `/<prefix>/auth/login?next=…`.
2. Die App leitet zu ZITADEL (Code Flow, PKCE, `state`, `nonce` in einem signierten Cookie `veit_sso_pending`, 10 Minuten).
3. ZITADEL schickt den Browser an veit-konto (`/anmelden?authRequest=…`). veit-konto prüft Passwort, TOTP, E-Mail-Code oder Passkey über die Session-API und schließt den Auth-Request ab.
4. `/auth/callback` tauscht den Code, liest die Claims und ruft `signInWithIdp`:
   - Konto über `users.idp_subject`, sonst über eine **bestätigte** E-Mail verknüpfen, sonst neu anlegen (ohne Passwort).
   - Name, E-Mail, `picture_url` und `is_admin` (Projektrolle `admin`) folgen bei jedem Login dem IdP.
   - Die Sitzung merkt sich `sid` für den Back-Channel-Logout.
5. `requiredRoles` (z. B. `['user']`) macht einen Dienst nur mit Rolle nutzbar; sonst `?sso_error=no_access`.

## In einer App einschalten

```ts
const auth = registerFastifyAuth(app, {
  service: authService, cookieName: 'trk_session', prefix: '/v1',
  localLogin: process.env.LOCAL_LOGIN === '1', // Notfall-Login nur per Instanz-Variable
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

Im Web: `createOidcAuthClient('/v1')`, die Login-Seite wird `<VeitSsoLogin loginUrl="/v1/auth/login" t={t} />`, die Kontoseite `VeitSsoAccountSettings` mit `manageUrl="https://account.plenivo.de/konto"`. Registrieren, Passwort vergessen und E-Mail bestätigen entfallen in der App.

`SSO_CLIENT_ID` und `SSO_CLIENT_SECRET` legt `veit-konto/scripts/provision.ts` in `STATE_DIR/env` der App ab, `SSO_ISSUER` steht in der Instanz-Datei. Alle drei gehören in `REQUIRED_VARS` von `deploy/release.conf`; `release.sh` prüft sie in der Instanz-Datei und in `STATE_DIR/env`. In ZITADEL hat jede App ein Projekt mit den Rollen `admin` und `user`, eine OIDC-App (Web, Basic-Auth, Rollen im ID-Token) mit Redirect-, Post-Logout- und Back-Channel-URI.

## Tests

- `packages/oidc-client`: Fake-IdP (immer), dazu der ganze Weg gegen einen echten ZITADEL mit `ZITADEL_URL` und `ZITADEL_PAT`.
- `packages/auth-server`: `signInWithIdp` und `logoutFromIdp` gegen Postgres (`DATABASE_URL`).
- `packages/zitadel`: gegen einen echten ZITADEL.

Lokal: `docker run … ghcr.io/zitadel/zitadel:v4.21.0 start-from-init` mit `ZITADEL_SERVICEPING_ENABLED=false`, Service-User mit PAT (`ZITADEL_FIRSTINSTANCE_PATPATH`) und den Rollen `IAM_OWNER` und `IAM_LOGIN_CLIENT`.
