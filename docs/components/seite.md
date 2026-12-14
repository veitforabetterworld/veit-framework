# Seite, Kopf und Panel

`VeitPageHeader`, `VeitPage`, `VeitPanel` und `VeitSettingsSection` aus `@veit/react-controls` (Komponentenplan
3.2, Bausteine 1–4). Alle vier teilen **ein Kopfmuster** (K8): dieselben Props `title`, `description`, `leading`,
`badge`, `count`, `actions` und dieselbe Passt-Messung. Grundlage ist das [Fundament](fundament.md).

Maße, Abstände und Grenzen sind fest (Grundregel 6); Props gibt es nur für Inhalt und Bedeutung.

## Kopfmuster

```
[leading] Titel [count] [badge]                 [actions]
          Beschreibung
```

- **Passt-Messung** (`useVeitFit`): Titelzeile (Icon, Titel, Zähler, Badge, ungebrochen) und Aktionen werden als
  unsichtbare Kopien gemessen. Passen beide nebeneinander, stehen die Aktionen rechts, sonst **unter** dem Titel
  (dort dürfen sie umbrechen). Kein Breakpoint, kein `flex-wrap` der Kopfzeile. Ohne Aktionen wird nicht gemessen.
- Einzeiliger Kopf (ohne Beschreibung) richtet Titel und Aktionen mittig aus, mit Beschreibung oben.
- Das Icon in `leading` sitzt mittig zur ersten Titelzeile (`h-lh`).
- `count` zeigt `VeitCountBadge` (0 wird ausgeblendet), `badge` ist frei (z. B. `VeitStatusBadge`).
- **Beschreibung zählt mit:** Mit Beschreibung braucht die Textspalte neben den Aktionen mindestens die Breite der
  Beschreibung (einzeilig gemessen), höchstens aber 320 px (`VEIT_HEAD_DESCRIPTION_MIN_PX`). Sonst gehen die Aktionen
  unter den Titel, statt die Beschreibung zu einem schmalen Streifen zu drücken (z. B. `VeitAdminUsersPage` auf
  375 px).
- Reine Logik: `resolveVeitHeadLayout({ available, gap, parts: { title, description, actions } })` →
  `'inline' | 'stacked'`, `veitHeadTextNeed` (Tests in `veitHeadLayout.test.ts`).

## `VeitPageHeader`

Seitenkopf mit `h1`.

| Prop | |
|---|---|
| `title` | Titel (`h1`) |
| `description` | Text darunter; `subtitle` ist ein veralteter Alias |
| `leading` | vor dem Titel, z. B. `VeitBackButton` |
| `actions` | Knöpfe; `trailing` ist ein veralteter Alias |
| `eyebrow` | kleine Rubrik über dem Titel (Großbuchstaben, Primärfarbe) |
| `breadcrumbs` | `{ label, to }[]`, übergeordnete Seiten von oben nach unten; die aktuelle Seite ist der Titel |
| `size` | `default` (24 px) oder `display` (Hero) |
| `badge`, `count` | neben dem Titel |
| `onNavigate` | Brotkrumen ohne Seitenwechsel: `useVeitNavigate()` aus `@veit/react-navigation` |
| `locale`, `texts` | eingebaute Texte (`veitPageTexts`: `breadcrumbs` = aria-label der Navigation), de/en |

Verhalten je Containerstufe (vom umgebenden `VeitPage` bzw. `VeitContainerStageProvider`, sonst eigene Messung):

| | kompakt (< 700 px) | mittel | breit (≥ 1100 px) |
|---|---|---|---|
| Brotkrumen | nur „‹ Elternteil“ (letzter Eintrag) | Kette `Karte / Main / Würzburg` | Kette |
| `size="display"` | 30 px | 42 px | 54 px |

`display` setzt die Schrift `font-display`: die Brand-Datei bestimmt sie in ihrem `@theme inline`
(`--font-display: "Outfit", …`); ohne Angabe ist es die normale Schrift. Brotkrumen sind echte Links (`<a href>`,
Strg-Klick öffnet einen Tab), mit `onNavigate` navigiert ein einfacher Klick ohne Seitenwechsel. Auf Touch sind sie
mindestens 44 px hoch. Die aktuelle Seite steht in der Kette mit `aria-current="page"`, wenn `title` ein Text ist.

```tsx
<VeitPageHeader
  title="Würzburg"
  description="Main · Bayern · Pegel der WSV"
  breadcrumbs={[{ label: t('map'), to: '/' }, { label: 'Main', to: '/gewaesser/main' }]}
  onNavigate={useVeitNavigate()}
  badge={<VeitStatusBadge variant="info">{t('live')}</VeitStatusBadge>}
  actions={<VeitButton>{t('watch')}</VeitButton>}
/>
```

**Kompakt (schmale Breiten):** Brotkrumen kompakt als Pfeil-Knopf „‹“ vor dem Titel (`aria-label` „Zurück zu
{Elternteil}“, Text `texts.backTo`), keine eigene Zeile. `size="display"` erst ab Stufe mittel, kompakt normale
Seitentitelgröße. Die Beschreibung ist kompakt auf zwei Zeilen gekürzt (Text als Tooltip). Eine kurze Aktion (≤ 160 px,
z. B. „Auf Karte“) bleibt neben dem Titel, solange die Textspalte daneben mindestens 160 px hat
(`VEIT_HEAD_SHORT_ACTIONS_PX`, `VEIT_HEAD_SHORT_TEXT_MIN_PX`); das gilt für alle Köpfe (`VeitPanel`, `VeitSplitView`).

## `VeitPage`

Zentrierte Seitenspalte mit Rand, optional mit Kopf und Begleitspalte. Mit `title` (oder `breadcrumbs`) beginnt sie
mit einem `VeitPageHeader`; die Kopf-Props `description`, `leading`, `actions`, `eyebrow`, `breadcrumbs`,
`headerSize`, `badge`, `count`, `onNavigate`, `locale`, `texts` werden durchgereicht.

| Prop | |
|---|---|
| `width` | Höchstbreite: `compact` (36 rem), `narrow` (48 rem), `default` (72 rem), `wide` (80 rem), `full`; gilt für die ganze Seite einschließlich Begleitspalte |
| `padded` | `false`: kein eigener Rand (wenn das Layout drumherum schon einrückt) |
| `fill` | füllt die Höhe des Elternteils (Arbeitsplatz mit `VeitSplitView fill`, Chat): der Inhalt unter dem Kopf bekommt die restliche Höhe, die Seite scrollt nicht selbst |
| `aside` | Begleitspalte ohne Auswahl (Überblick, Filter, Kartenausschnitt) |
| `asidePosition` | `end` (Standard) oder `start` |
| `asideWidth` | `sm` 18 rem (Standard) oder `md` 22 rem |
| `asideSticky` | Spalte bleibt beim Scrollen stehen (nur nebeneinander) |
| `tabs` | zwischen Kopf und Inhalt über die ganze Breite (über Haupt- und Begleitspalte), z. B. `VeitTabBar semantics="nav"` für Unterseiten |

Verhalten:

- **Rand** nach Containerstufe der Seite: 16 / 24 / 32 px (kompakt / mittel / breit). Gemessen wird die äußere Hülle
  ohne eigenes Padding, damit der Rand die Stufe nicht zurückverändert. Die Stufe gilt auch für den Kopf.
- **Begleitspalte:** nebeneinander, wenn Hauptspalte (≥ 36 rem) + Abstand (1,5 rem) + Spalte (18/22 rem) in den
  Inhaltsbereich passen, also ab 55,5 bzw. 59,5 rem; zurück untereinander erst 8 px darunter (Hysterese). Sonst steht
  `aside` **über** (`start`) bzw. **unter** (`end`) dem Inhalt, in voller Breite. Die Reihenfolge im DOM folgt
  `asidePosition`, Tastatur und Screenreader lesen also in der sichtbaren Reihenfolge. Die Spalte ist ein
  `<aside>`.
- **Leere Begleitspalte:** `aside` ohne sichtbaren Inhalt (`null`, `false`, `''`, leere Liste) erzeugt keine Spalte;
  rendert eine Komponente in `aside` nichts, ist die Spalte leer und nimmt weder Platz noch Abstand ein (`:empty`).
- **Hauptspalte:** `useVeitPageMain()` liefert in den Kindern `{ hasAside, asideBeside, stage, width }`: ob die
  Begleitspalte gerade daneben steht, die Stufe der Hauptspalte (ohne Spalte daneben die Stufe der Seite, gemessen ohne
  Rand; mit Spalte daneben die der Hauptspalte selbst) und ihre Innenbreite. Außerhalb einer Seite `null`. Damit
  blendet z. B. der Inhalt eine Karte aus, die gerade in der Begleitspalte steht. `VeitSectionLayout` nimmt darüber
  die Stufe der Seite, wenn es die Hauptspalte füllt.
- Für Liste + Detail mit Auswahl gibt es `VeitSplitView`, für Fläche + Panels `VeitWorkspace` (K11).
- Reine Logik: `resolveVeitPageAsideBeside(width, asideWidth, remPx, previous)`, `veitPageAsideNeedPx`.

```tsx
<VeitPage
  width="wide"
  title={gauge.name}
  breadcrumbs={[{ label: t('map'), to: '/' }, { label: river.name, to: `/gewaesser/${river.id}` }]}
  onNavigate={useVeitNavigate()}
  aside={<><VeitPanel title={t('current')}>…</VeitPanel><VeitPanel title={t('thresholds')}>…</VeitPanel></>}
  asideSticky
>
  <VeitPanel title={t('hydrograph')}>…</VeitPanel>
</VeitPage>
```

**Kompakt (schmale Breiten):** Abstand zwischen Kopf, Reitern, Inhalt und Spalten kompakt 16 px, ab mittel 24 px
(`veitPageGap`).

## `VeitPanel`

Fläche für einen Abschnitt (`.card`). Ohne `title` wie bisher eine reine Fläche.

| Prop | |
|---|---|
| `title`, `description`, `leading` (Icon), `count`, `badge`, `actions` | Kopf, siehe Kopfmuster |
| `headingLevel` | 2 (Standard), 3 oder 4 |
| `id` | id des Panels (Anker); die Überschrift bekommt `<id>-title` und benennt das Panel (`aria-labelledby`) |
| `tone` | `default`, `info` (Rand Primärfarbe, Fläche leicht getönt), `danger` (Gefahrenzone: Rand und Icon in `--destructive`, Fläche leicht getönt) |
| `padding` | `none`: Inhalt bündig am Rand (Tabellen, Listen), der Kopf behält seinen Abstand |
| `as` | `section` (Standard), `div`, `aside`, `ul`, `li`; mit `title` nur `section`/`div`/`aside` |

- **Eine Rahmenebene:** Was im Panel steht (Tabelle, Liste, Leerzustand), zeichnet keinen eigenen Rahmen: Das
  Panel (und damit `VeitSettingsSection`) legt seinen Inhalt in `VeitFrameProvider`, `VeitDataTable` und
  `VeitEmptyState variant="framed"` lassen ihren Rand dann weg (siehe [daten.md](daten.md)).
- Icons in `leading` bekommen die Farbe des Tons (Primärfarbe, bei `danger` `--destructive`).
- Flächen der Töne: Tokens `bg-tone-info-surface` und `bg-tone-danger-surface` in `theme.css`.

```tsx
<VeitPanel
  title={t('myVouchers')}
  count={vouchers.length}
  leading={<Ticket className="size-4" aria-hidden />}
  actions={<VeitButton onClick={add}>{t('newVoucher')}</VeitButton>}
>
  …
</VeitPanel>

<VeitPanel title={t('users')} padding="none">
  <VeitDataTable … />
</VeitPanel>
```

**Kompakt (schmale Breiten):** Beschreibung im Kopf kompakt höchstens zwei Zeilen. Erster Panel eines `hub`-Abschnitts
trägt den Zurück-Knopf (siehe `VeitSectionLayout`).

## `VeitSettingsSection`

Preset von `VeitPanel` für Einstellungsseiten: gleiche Optik, gleicher Kopf, Icon als Komponente (`icon={User}`) und
Inhalt mit Abständen (`settings-section-body`, `bodyClassName`).

| Prop | |
|---|---|
| `title`, `description`, `actions`, `count`, `badge`, `id` | wie `VeitPanel` |
| `icon` | Lucide-Icon vor dem Titel; bei `tone="danger"` ohne eigenes Icon ein Warndreieck |
| `tone` | `default`, `info`, `danger` (Gefahrenzone) |
| `variant` | veralteter Alias für `tone` |

```tsx
<VeitSettingsSection
  tone="danger"
  title={t('deleteAccount')}
  description={t('deleteAccountHint')}
  actions={<VeitDeleteButton … />}
>
  …
</VeitSettingsSection>
```

Gefahrenzonen stehen auf einer Seite immer zuletzt.

## `VeitErrorBoundary`

Fehlergrenze um einen Bereich: Stürzt der Inhalt beim Rendern ab, zeigt sie an seiner Stelle einen `VeitEmptyState`
mit `tone="error"` und dem Knopf „Erneut versuchen“, der den Inhalt neu aufbaut. Der Rest der Seite läuft weiter.
`VeitToolShell variant="widget"` setzt sie um seinen Inhalt (`variant="embedded"`).

| Prop | |
|---|---|
| `onError(error, info)` | nach dem Absturz, z. B. zum Melden an ein Fehlerprotokoll |
| `onRetry()` | bei „Erneut versuchen“ vor dem Neuaufbau, z. B. Daten neu laden |
| `resetKeys` | ändert sich ein Wert (Route, gewählter Eintrag), baut die Grenze von selbst neu auf |
| `variant` | wie `VeitEmptyState`: `plain` (Standard), `framed`, `embedded` |
| `locale`, `texts` | `title`, `description`, `retry` (de/en, `veitErrorBoundaryTexts`) |

```tsx
<VeitErrorBoundary resetKeys={[location.pathname]} onError={report}>
  <Diagramm />
</VeitErrorBoundary>
```

Reine Logik: `veitResetKeysChanged`, `veitErrorBoundaryTextsFor` (Tests in `veitErrorBoundaryTexts.test.ts`).
