# @veit/groups

Gruppen des zentralen Kontos (account.plenivo.de) für Dienste, serverseitig. Eine Gruppe ist im Konto eine
ZITADEL-Organisation; Dienste sehen nur die Konto-API (v1). Admin wird nach unten vererbt, Mitgliedschaft nicht.

```ts
import { createVeitGroupsClient, veitApplyGroupsWebhook, veitSyncUserGroups } from '@veit/groups';
import { registerFastifyVeitGroupsWebhook } from '@veit/groups/fastify';

const groups = createVeitGroupsClient({ baseUrl: env.SSO_ISSUER, apiKey: env.VEIT_GROUPS_API_KEY });
// Login (onLogin von registerFastifyOidc):  await veitSyncUserGroups(groups, store, claims.sub)
// Offener Dienst (ohne requiredRoles), im Konto als verbunden zeigen:  await ensureVeitUserGrantOnLogin(groups, claims.sub)
await registerFastifyVeitGroupsWebhook(app, { apiKey: env.VEIT_GROUPS_API_KEY, onEvent: (e) => veitApplyGroupsWebhook(groups, store, e) });
```

- **Client** `createVeitGroupsClient({ baseUrl, apiKey, fetch?, timeoutMs? })`: `userGroups(sub)`, `group(id)`,
  `groups(ids)` (aufgeteilt zu je 100), `user(sub)` gegen `/api/v1/service/…` mit `Authorization: Bearer`. 404 ergibt
  `null` bzw. `[]`. Zeitlimit 10 s (`VEIT_GROUPS_TIMEOUT_MS`). Fehler: `VeitGroupsError` mit `VeitGroupsHttpError`
  (`status`, `code`), `VeitGroupsAuthError` (401/403), `VeitGroupsTimeoutError`, `VeitGroupsResponseError` (Netz,
  unpassende Antwort). Antworten werden geprüft und auf die Typen reduziert.
- **Nutzung melden** (offene Dienste ohne `requiredRoles`): `ensureUserGrant(sub)` (`POST /service/users/:sub/grant`)
  lässt das Konto die Standardrolle des Dienstes (`defaultRole` in veit-konto/config/services.json) im Projekt genau
  dieses Dienstes sicherstellen; daraus zeigt das Konto „Verbundene Dienste“. Idempotent, `null` für unbekannte
  Personen, `{ role: null }` ohne Standardrolle. Im `onLogin`: `ensureVeitUserGrantOnLogin(client, sub, log?)`, das nie
  wirft (Konto nicht erreichbar → Login geht weiter, Meldung einmal je Prozess, bis es wieder klappt).
- **Webhook** `verifyVeitGroupsWebhook(rawBody, signatureHeader, apiKey)`: `X-Veit-Signature: sha256=<hex HMAC>` über
  die rohen Bytes, Vergleich in konstanter Zeit. `parseVeitGroupsWebhook`, `readVeitGroupsWebhook` (beides),
  `signVeitGroupsWebhook` (für das Konto und Tests). `@veit/groups/fastify`: `registerFastifyVeitGroupsWebhook` mit
  eigenem Roh-Parser nur für die Route (Standard `/api/v1/veit/groups/webhook`), 204 / 401 / 500 (Konto stellt erneut zu).
- **Baum** (auch im Browser, `@veit/groups/tree`): `veitGroupPath`, `veitGroupTree`, `veitFlattenGroupTree`,
  `veitGroupDescendantIds`, `veitEffectiveAdmins(groups, membersByGroup, id)`, `veitIsEffectiveAdmin`,
  `veitCompareGroups`. Vertragen fehlende Elterngruppen und Zyklen.
- **Projektion** ohne DB-Bindung: der Dienst setzt `VeitGroupsProjectionStore` um (`upsertGroups`,
  `replaceGroupMembers`, `replaceUserGroups`, `deleteGroup`); `veitSyncUserGroups` (Login), `veitSyncGroup` (nächtlich),
  `veitApplyGroupsWebhook` (Webhook, gleicht bei Mitglieder-/Gruppenänderungen auch Untergruppen ab, wegen vererbter
  Admins).
- **Inhalte je Gruppe** (was ein Dienst für eine Gruppe freigibt; das Konto zeigt es auf der Gruppenseite):
  `GET <dienst>/api/v1/veit/groups/:groupId/content?sub=<viewer-sub>` mit `Authorization: Bearer <Schlüssel>` und
  `Accept-Language` → `{ items: VeitGroupContentItem[] }`. Dienst: `registerFastifyVeitGroupsContent(app, { apiKey,
  path?, list: (groupId, sub, locale, req) => items })` aus `@veit/groups/fastify` (401 ohne Schlüssel, 400 ohne `sub`,
  `no-store`). Konto: `fetchVeitGroupContent(baseUrl, path, apiKey, groupId, sub, locale)` wirft nie, Zeitlimit 5 s,
  Fehler → `{ items: [], error: true }`, 404 → leer ohne Fehler; Einträge werden geprüft (nur http(s)-URLs).
  Hilfen `veitGroupsBearerMatches`, `veitGroupsContentLocale`, `parseVeitGroupContent`.
- **Typen** `VeitGroup`, `VeitGroupMember`, `VeitUserGroup`, `VeitGroupDetail`, `VeitGroupsUser`, `VeitGroupsWebhookEvent`,
  `VeitGroupContentItem`.
  In `VeitUserGroup` entscheidet `isMember` über den Zugriff (direkte Mitgliedschaft), `effectiveAdmin` über die
  Verwaltung; Gruppen, die man nur über eine Elterngruppe verwaltet: `role: 'admin'`, `isMember: false`.

React-Bausteine: `@veit/react-groups` ([docs/components/gruppen.md](../../docs/components/gruppen.md)).
