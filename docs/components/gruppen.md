# Gruppen

Gruppen werden zentral im Konto (account.plenivo.de) verwaltet; Dienste lesen sie über die Dienst-API des Kontos und
halten eine lokale Projektion. Server-Seite: `@veit/groups` ([README](../../packages/groups/README.md)), Rollen mit
Organisation im Login: `rolesByOrg` aus `@veit/oidc-client` ([sso.md](../sso.md)). Hier die React-Bausteine aus
`@veit/react-groups`.

Regeln: Admin wird nach unten vererbt (Admin einer Gruppe ist effektiv Admin aller Untergruppen), Mitgliedschaft nicht.
Ein Eintrag (Tool, Lampe, Liste) ist **privat** oder gehört einer **Heimatgruppe** (Abo, Verwaltung durch deren
effektive Admins) und wird von weiteren Gruppen mitbenutzt. Gruppen anlegen und Mitglieder verwalten gibt es nur im
Konto; die Bausteine verlinken dorthin.

Reine Logik getestet in `packages/react-groups/src/veitGroupsLogic.ts`; Baum und Pfad kommen aus `@veit/groups/tree`.
Hosts bauen `@veit/groups` mit (`build:deps`).

## VeitGroupPicker (`@veit/react-groups`)

```tsx
<VeitGroupPicker groups={myGroups} value={selectedIds} onChange={setSelectedIds} />
```

Mehrfachauswahl als Baum, Untergruppen eingerückt. Gruppen, deren Elterngruppe ich nicht sehe, stehen auf oberster
Ebene. Ab 8 Gruppen mit Suche; Treffer zeigen ihre Elterngruppen mit. `trailing(group, selected)` ergänzt das Ende
einer Zeile.

## VeitShareTarget (`@veit/react-groups`)

```tsx
const [share, setShare] = useState<VeitShareTargetValue>(VEIT_SHARE_PRIVATE);
<VeitShareTarget value={share} onChange={setShare} groups={myGroups} manageUrl={`${ACCOUNT_URL}/gruppen`} />
// speichern nur, wenn veitShareTargetValid(share)
```

„Privat“ oder „Gruppen“. Die erste gewählte Gruppe, in der ich Admin bin, wird Heimatgruppe; andere übernehmen die Rolle
über das Haus in ihrer Zeile. `effectiveAdmin: false` an einer Gruppe heißt: darf nur mitbenutzen. Wird die Heimatgruppe
abgewählt, rückt die nächste mögliche nach. Wechsel zu „Privat“ und zurück stellt die letzte Wahl wieder her.

## Inhalte je Gruppe (`@veit/groups`, Server)

Die Gruppenseite im Konto zeigt, was in allen Diensten mit der Gruppe geteilt ist. Dazu bietet jeder Dienst mit
Gruppen-Schlüssel einen Endpunkt an; das Konto fragt alle parallel (Pfad je Dienst in `config/services.json`,
`groupsContentPath`).

```ts
import { registerFastifyVeitGroupsContent } from '@veit/groups/fastify';

await registerFastifyVeitGroupsContent(app, {
  apiKey: env.VEIT_GROUPS_API_KEY,
  list: async (groupId, sub, locale) => contentOfGroupVisibleTo(groupId, sub, locale), // VeitGroupContentItem[]
});
```

| Teil | |
|---|---|
| Anfrage | `GET /api/v1/veit/groups/:groupId/content?sub=<viewer-sub>`, `Authorization: Bearer <Schlüssel>`, `Accept-Language` |
| Antwort | `{ items: { id, title, kind, url, relation: 'home' \| 'shared', updatedAt? }[] }` |
| `kind` | lokalisierter Typname („Kalender“) |
| `url` | absolut, öffnet den Inhalt im Dienst |
| Rechte | nur Inhalte, die `sub` sehen darf; unbekannte Gruppe oder Person: `[]` |

Konto-Seite: `fetchVeitGroupContent(baseUrl, path, apiKey, groupId, sub, locale)` (Zeitlimit 5 s,
`VEIT_GROUPS_CONTENT_TIMEOUT_MS`) wirft nie; Fehler ergeben `{ items: [], error: true }`, 404 leer ohne Fehler.
Einträge werden geprüft und gekürzt (höchstens 200, nur http(s)-URLs).
