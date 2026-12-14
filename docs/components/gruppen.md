# Gruppen

Gruppen werden zentral im Konto (account.plenivo.de) verwaltet; Dienste lesen sie über die Dienst-API des Kontos und
halten eine lokale Projektion. Server-Seite: `@veit/groups` ([README](../../packages/groups/README.md)), Rollen mit
Organisation im Login: `rolesByOrg` aus `@veit/oidc-client` ([sso.md](../sso.md)). Hier die React-Bausteine aus
`@veit/react-groups`.

Regeln: Admin wird nach unten vererbt (Admin einer Gruppe ist effektiv Admin aller Untergruppen), Mitgliedschaft nicht.
Ein Eintrag (Tool, Lampe, Liste) ist **privat** oder gehört einer **Heimatgruppe** (Abo, Verwaltung durch deren
effektive Admins) und wird von weiteren Gruppen mitbenutzt. Gruppen anlegen und Mitglieder verwalten gibt es nur im
Konto; die Bausteine verlinken dorthin.

Verhalten und Maße sind fest (Grundregel 6); Props gibt es für Inhalt und Bedeutung. Texte über `texts` mit
de/en-Standard (`veitGroupsTexts`, `veitGroupsTextsFor(locale)`; ohne `locale` die Sprache des Dokuments). Gemessen wird
am eigenen Platz (`useVeitFit`, `useVeitWidthAtLeast`), nie am Viewport. Reine Logik getestet in
`packages/react-groups/src/veitGroupsLogic.ts`; Baum und Pfad kommen aus `@veit/groups/tree`.

Hosts tragen das Paket in Tailwinds `@source` ein und bauen `@veit/groups` mit (`build:deps`), weil die Bausteine
`@veit/groups/tree` aus `dist` laden.

## VeitGroupBadge (`@veit/react-groups`)

```tsx
<VeitGroupBadge name={group.name} path={veitGroupPath(myGroups, group.id).slice(0, -1).map((g) => g.name)} home={isHome} />
```

| Prop | |
|---|---|
| `name` | Name der Gruppe |
| `path` | Namen der Vorfahren, oberste zuerst (ohne die Gruppe selbst); optional |
| `home` | Heimatgruppe: Haus-Icon, Primärfarbe, vorgelesen „Heimatgruppe: …“ |
| `locale`, `texts` | Sprache, einzelne Texte |

Pille mit Personen-Icon (bzw. Haus) und Name, Text gekürzt mit Auslassung, wenn der Platz nicht reicht. Mit `path`
misst der Baustein die Stufen `Verein › Vorstand › Kasse` → (ab vier Ebenen `Verein › … › Vorstand › Kasse`) →
`Verein › … › Kasse` → `Kasse` als Messkopien und zeigt die längste, die passt (`veitGroupPathLevels`). Der volle Pfad
steht im Tooltip und wird vorgelesen. Mit `path` füllt der Baustein die Breite seines Platzes (die Pille bleibt so
breit wie ihr Text); ohne `path` ist er inline.

## VeitGroupPicker (`@veit/react-groups`)

```tsx
<VeitGroupPicker groups={myGroups} value={selectedIds} onChange={setSelectedIds} label={t('visibleFor')} />
```

| Prop | |
|---|---|
| `groups` | meine Gruppen (`VeitGroup[]`, z. B. aus der lokalen Projektion) |
| `value`, `onChange` | gewählte IDs; neu gewählte kommen ans Ende |
| `label` | Überschrift (Standard „Meine Gruppen“) |
| `aside` | `(group, selected) => ReactNode` am Ende einer Zeile (so markiert `VeitShareTarget` die Heimatgruppe) |
| `disabled`, `locale`, `texts` | |

Mehrfachauswahl als Baum: `fieldset` mit `legend` (rechts „2 ausgewählt“, `aria-live`), darunter `VeitCheckbox`-Zeilen
(echte Kontrollkästchen, ≥ 44 px auf Touch), Untergruppen eingerückt, Geschwister nach Name. Gruppen, deren
Elterngruppe ich nicht sehe, stehen auf oberster Ebene. Ab 8 Gruppen (`VEIT_GROUP_PICKER_SEARCH_FROM`) mit
`VeitSearchInput`; die Suche ignoriert Groß-/Kleinschreibung und Akzente, Treffer zeigen ihre Elterngruppen als Kontext
(`veitGroupPickerRows`). Liste höchstens 320 px hoch, dann scrollt sie. Einrückung je Ebene 24 px ab 360 px Breite
(`VEIT_GROUP_PICKER_WIDE_INDENT_PX`), darunter 16 px; höchstens vier Ebenen tief eingerückt. Ohne Gruppen: „Du bist
noch in keiner Gruppe.“

## VeitShareTarget (`@veit/react-groups`)

```tsx
const [share, setShare] = useState<VeitShareTargetValue>(VEIT_SHARE_PRIVATE);
<VeitShareTarget value={share} onChange={setShare} groups={myGroups} manageUrl={`${ACCOUNT_URL}/gruppen`} />
// speichern nur, wenn veitShareTargetValid(share)
```

| Prop | |
|---|---|
| `value`, `onChange` | `{ homeGroupId: string \| null; groupIds: string[] }`; ohne Gruppen privat (`VEIT_SHARE_PRIVATE`) |
| `groups` | meine Gruppen; `effectiveAdmin: false` = darf nicht Heimatgruppe werden (nur mitbenutzen) |
| `manageUrl` | Gruppen-Seite im Konto (öffnet in neuem Tab) |
| `label` | Überschrift (Standard „Teilen mit“) |
| `disabled`, `locale`, `texts` | |

Oben die Wahl „Privat“ / „Gruppen“ (`VeitTabBar variant="segmented"`, `radiogroup`). Bei „Gruppen“ folgt
`VeitGroupPicker`; die erste gewählte Gruppe, in der ich Admin bin, wird Heimatgruppe (Badge „Heimatgruppe“ an der
Zeile), andere gewählte Admin-Gruppen haben den Knopf „Als Heimatgruppe“. Wird die Heimatgruppe abgewählt, rückt die
nächste wählbare nach (`veitShareTargetWithGroups`, `veitShareTargetWithHome`). Ein Hinweis darunter erklärt die
Heimatgruppe bzw. bittet um eine Wahl („Wähle mindestens eine Gruppe.“, „Heimatgruppe kann nur eine Gruppe sein, in der
du Admin bist.“). Wechsel zu „Privat“ setzt den Wert auf privat; zurück zu „Gruppen“ stellt die letzte Gruppenwahl
wieder her. Ganz unten „Gruppen verwaltest du im Konto. Gruppen öffnen“.

Stufe nach gemessener Breite: ab 420 px (`VEIT_SHARE_TARGET_LABELS_PX`) trägt der Knopf „Als Heimatgruppe“ Text,
darunter nur das Haus-Icon (Tooltip, aria-label „Kasse als Heimatgruppe festlegen“). Das Badge „Heimatgruppe“ behält
immer seinen Text, damit es sich vom Knopf unterscheidet.

Reine Logik: `veitShareTargetIsPrivate`, `veitShareTargetValid` (privat, oder Heimatgruppe unter den Gruppen),
`veitShareTargetWithGroups(value, ids, canBeHome)`, `veitShareTargetWithHome(value, id, canBeHome)`.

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
