# Werkzeug-Rahmen: VeitToolShell

Seitenrahmen einer Arbeitsseite (Komponente 21 des Komponentenplans, Konflikt K3): **eine Hülle für alle Werkzeuge**.
Wer ein Werkzeug kann, kann alle: Kopf → Reiter/Ansicht → Filterleiste → Inhalt → optional Panels. Dieselbe Hülle
läuft als Seite, als Widget auf einer Startseite und als öffentliche Einbettung; jeder Teil misst seinen eigenen Platz
(Grundregel 1), keine Breakpoints.

Aufgabenteilung (K3): `VeitToolShell` ist der *Rahmen* (Kopf, Reiter, Ansicht, Filterleiste, Primäraktion,
Varianten). Den *Inhalt* legt immer `VeitWorkspace` an ([flaechen.md](flaechen.md)): Kinder sind `main` bzw. die
Fläche, `start`/`end` gehen unverändert durch, die Detailspalte ist `end`. Es gibt keinen eigenen Panel-Mechanismus.

| Teil | Baustein |
|---|---|
| Kopf | `VeitHeaderBar` (Passt-Messung, [header-bar.md](../header-bar.md)); Widget `variant="panel"` |
| Reiter (Datenbereiche) | `VeitTabBar` (gemessen, „Mehr“), mit `href` als Navigation ([navigation.md](navigation.md)) |
| Ansicht (Darstellung) | `VeitTabBar variant="segmented"` (`radiogroup`) |
| Filterleiste | `VeitFilterBar` als `filterBar` ([leisten.md](leisten.md)) |
| Inhalt, Panels, schwebender Knopf | `VeitWorkspace` (`main`/`surface`, `start`, `end`, `floating`) |

## Beispiel

```tsx
<VeitToolShell
  icon={<CalendarDays className="size-4" />}
  title={tool.name}
  breadcrumbs={[{ label: org.name, to: `/organizations/${org.ref}` }]}
  onNavigate={navigate}
  primaryAction={{ icon: <Plus className="size-4" />, label: t('newEvent'), onClick: openNewEvent }}
  actions={<VeitHeaderAction icon={<SlidersHorizontal className="size-4" />} label={t('manageCalendars')} onClick={manage} />}
  settings={{ link: <Link to="settings" /> }}
  notifications={{ count: unread, link: <Link to="/benachrichtigungen" /> }}
  account={account}
  views={{ items: viewItems, value: view, onChange: setView }}
  period={{ label: monthLabel, onPrev, onNext, onToday }}
  start={{ title: t('calendars'), ariaLabel: t('calendars'), content: <MiniMonthAndCalendars /> }}
  end={{ ariaLabel: t('event'), title: event?.title, open: event != null, onClose: closeEvent, content: <EventDetail /> }}
  content="locked"
>
  <MonthGrid />
</VeitToolShell>
```

Widget auf der Startseite (K6: Board = `VeitGrid` + `VeitSortableGrid` + diese Variante):

```tsx
<VeitToolShell variant="widget" widgetSize="m" icon={icon} title={tool.name} openFullLink={<Link to={toolPath} />} views={views}>
  <UpcomingEvents limit={5} />
</VeitToolShell>
```

Einbettung (`/embed/:token`):

```tsx
<VeitToolShell variant="embed" icon={icon} title={tool.name} context={org.name} brand={<PlenivoMark />} views={views} filterBar={period}>
  <EventList readOnly />
</VeitToolShell>
```

## Props

| Prop | |
|---|---|
| `icon`, `title` | Werkzeug-Icon (`size-4`) und Name; Überschrift `h1` (Widget `h2`) |
| `context` | zweite Zeile unter dem Titel (z. B. Organisation), solange die Kopfzeile Text zeigt |
| `backTo` | Zurück-Link (nur `page`); ohne: die letzte Brotkrume |
| `breadcrumbs` | `[{ label, to }]`; stehen statt `context` in der zweiten Zeile (nur `page`) |
| `onNavigate` | Navigation ohne Seitenwechsel für Zurück, Brotkrumen, Routen-Reiter und das Konto-Menü |
| `primaryAction` | `{ icon, label, onClick \| link }` – Hauptaktion mit Objekt („Neuer Termin“, „Passwort hinzufügen“); Karte: keine |
| `actions` | Seitenaktionen (`VeitHeaderAction`) in fester Reihenfolge: werkzeugeigen → Daten (Import/Export) → Tags |
| `settings` | Zahnrad „Einstellungen“ (`onClick` oder `link`), immer die letzte Seitenaktion |
| `notifications`, `account` | Glocke und Konto-Menü, wenn der Werkzeugkopf zugleich der Seitenkopf ist (wie an `VeitHeaderBar`) |
| `tabs`, `tab`, `onTabChange` | Reiter = Datenbereiche (`VeitTabBarItem`, mit `count`/`badge` für „zu erledigen“); mit `href` je Reiter `semantics="nav"` |
| `views` | `{ items, value, onChange, ariaLabel? }` – Ansicht derselben Daten |
| `period` | Zeitraum „‹ Heute ›“ (`VeitFilterBarPeriod`). Ohne Reiter in **derselben Zeile** wie `views`; passt die Segmentgruppe nicht daneben, wird die Ansicht zur Auswahlliste. Mit Reitern eigene Zeile. |
| `filterBar` | `VeitFilterBar` (Suche, Filter) |
| `start`, `end` | Panels von `VeitWorkspace` (`VeitWorkspacePanel`); `end` mit `open`/`onClose` ist die Detailspalte |
| `content` | `scroll` (Standard), `locked`, `canvas` (siehe unten) |
| `variant` | `page` (Standard), `widget`, `embed` |
| `widgetSize` | nur `widget`: `s`, `m` (Standard), `l` |
| `onOpenFull`, `openFullLink` | nur `widget`: „Vollansicht öffnen“ als Knopf oder Link |
| `brand` | nur `embed`: Marke hinter „Bereitgestellt von“ |
| `locale`, `texts` | `veitToolShellTexts` (`back`, `settings`, `openFull`, `poweredBy`, `tabs`, `views`, `breadcrumbs`), de/en |

Keine Props für Höhen, Abstände, Stufen oder den Ort der Primäraktion (Grundregel 6).

## Verhalten

### Kopf

`VeitHeaderBar` mit Zurück, Icon, Titel und zweiter Zeile links; rechts `actions`, Zahnrad, dann angeheftet
Primäraktion, Glocke, Konto. Die Kopfzeile misst wie überall (Stufe 0–3): erst Icons statt Text, dann die
Seitenaktionen in den Hamburger. Ab Stufe 2 entfällt die zweite Zeile, der Titel kürzt auf `max-w-44`. Reicht auch das nicht (langer Titel bei 375 px),
kürzt der Titel weiter, bis Glocke, Konto und Hamburger ganz in der Leiste stehen (der volle Titel steht im Tooltip).

**Primäraktion (Frage 3):** angeheftet im Kopf. Zeigt die Kopfzeile nur noch Icons (Stufe 2 oder 3), wird sie auf
einer Seite (`page`) zum **schwebenden Knopf mit Text unten rechts** (`h-tool-fab`), über `safe-area`, einer klebenden
Aktionsleiste und dem Sheet bei `peek`; zieht man das Sheet weiter auf, liegt es über dem Knopf. Der Inhalt hält unten
`pb-tool-fab-clearance` frei: bei `scroll` am Ende des Inhalts, bei `locked` fest (die Fläche endet über dem Knopf, so
liegen Spaltenfuß eines Boards oder eine Eingabezeile nie darunter); eine Fläche (`canvas`) läuft darunter durch
(`veitToolShellFabClearance`). Gemessen wird immer *mit* der Primäraktion im Kopf (sie bleibt in der
Messkopie, `useVeitHeaderBar().measuring`), sonst würde der Kopf nach dem Wechsel wieder passen und zurückspringen.
Im Widget bleibt sie als Icon im Kopf, in der Einbettung gibt es keine.

### Reiter und Ansicht

Eine Zeile, wenn alle Reiter und die ganze Ansichtsgruppe nebeneinander passen (Passt-Messung mit Messkopien,
`resolveVeitToolShellRow`); sonst steht die Ansicht unter den Reitern, und die Reiter haben die volle Breite für ihren
eigenen Überlauf „Mehr“. Ohne Reiter steht die Ansicht allein in der Zeile. Reiter ohne `href` sind ein `tablist`,
der Inhalt das zugehörige `tabpanel` (bei `scroll` mit Wischen zum Nachbarreiter, bei `locked` ohne, weil die Fläche
selbst zieht oder waagrecht scrollt).

### Inhalt (`content`)

| Wert | an `VeitWorkspace` | für |
|---|---|---|
| `scroll` | `main`, scrollt; Seitenrand und Abstand | Listen, Tabellen, Karten-Raster |
| `locked` | `main` mit `mainFill`: füllt die Höhe, scrollt selbst | Kanban, Kalender Monat/Woche |
| `canvas` | Kinder sind die Fläche (`surface`, `surfaceMode="fill"`), ohne Rand; Panels schweben darüber | Karte (`VeitMap`), Bühne |

Seitenrand je Containerstufe des Rahmens: 12 / 20 / 28 px (`VEIT_TOOL_SHELL_GUTTER`); Reiterzeile, Filterleiste und
Inhalt fluchten. Die Stufe reicht der Rahmen per `VeitContainerStageProvider` an Kinder weiter.

Panels und Stufen sind die von `VeitWorkspace`: kompakt ein Sheet (`end` auf dem Stapel von `start`), mittel ein
Seitendock (bevorzugt `end`), breit `start` links und `end` rechts.

### Varianten

| | `page` | `widget` | `embed` |
|---|---|---|---|
| Höhe | füllt den Elternteil (`h-full`) | fest: `h-tool-widget-s` 15 rem, `-m` 22,5 rem, `-l` 32 rem | füllt den Host |
| Kopf | `VeitHeaderBar` (Fläche, Linie) | `variant="panel"` mit Linie, „Vollansicht öffnen“ (Icon) | Mini-Kopf, rechts „Bereitgestellt von“ + `brand` (ab Stufe 2 nur die Marke) |
| Zurück, Brotkrumen | ja | nein | nein |
| `actions`, `settings`, Glocke, Konto | ja | nein | nein |
| Primäraktion | Kopf, ab Stufe 2 schwebend | Icon im Kopf | nein |
| Reiter, Ansicht | ja | ja | ja |
| Filterleiste | ja | nein | ja (Zeitraum, Suche) |
| Panels `start`/`end` | ja | nein (ein Sheet in einer Kachel wäre zu eng) | ja |
| Fehlergrenze | nein (Seite des Hosts) | ja: `VeitErrorBoundary` um den Inhalt, ein Absturz zeigt nur im Widget „Erneut versuchen“ | nein |

Das Widget ist eine `section` mit dem Titel als `aria-label`, Rahmen `rounded-xl border bg-card`.

### Verschachtelt (Werkzeug im Widget, in der Einbettung oder in einer anderen Werkzeugseite)

Eine `VeitToolShell` innerhalb einer anderen zeichnet **keinen eigenen Kopf**: Den Kopf (Titel, „Vollansicht öffnen“,
„Bereitgestellt von“, Zurück) hat die äußere. Die innere übernimmt die Variante der äußeren (welche Teile erlaubt
sind, z. B. im Widget keine Filterleiste und keine Panels), zeigt Reiter, Ansicht, Filterleiste und Inhalt mit ihrem
eigenen Seitenrand und hat keine Primäraktion (die Fehlergrenze des Widgets sitzt nur an der äußeren). So kann eine
Werkzeugansicht unverändert als Seite, als Widget und in der Einbettung laufen. Die äußere gibt dem Werkzeug die ganze Fläche mit `content="canvas"`:

```tsx
<VeitToolShell variant="widget" widgetSize="m" icon={icon} title={tool.name} openFullLink={<Link to={toolPath} />} content="canvas">
  <CalendarView toolId={tool.id} embedded /> {/* rendert selbst eine VeitToolShell: hier ohne Kopf */}
</VeitToolShell>
```

`useVeitToolShellNested()` sagt einer Komponente, ob sie in einer `VeitToolShell` läuft. Reine Logik:
`resolveVeitToolShellNesting({ variant, outer })` → `{ variant, header, primary }`.

## Feste Werte (Grundregel 6)

| Wert | Token | |
|---|---|---|
| 15 / 22,5 / 32 rem | `--veit-tool-widget-s/m/l` (`h-tool-widget-s/m/l`) | Widget-Höhen S/M/L |
| 3,5 rem | `--veit-tool-fab` (`h-tool-fab`) | schwebender Knopf |
| 5,5 rem | `--veit-tool-fab-clearance` (`pb-tool-fab-clearance`) | Platz unter dem Inhalt für den Knopf |
| 12 / 20 / 28 px | `VEIT_TOOL_SHELL_GUTTER` (`px-3`/`px-5`/`px-7`) | Seitenrand je Stufe |

**Kompakt (schmale Breiten):** Gestapelte Leisten (Reiter, Zeitraum, Filterleiste) teilen sich einen Abstand: auf eine
Leiste mit 8 px unten folgt die nächste ohne eigenen Abstand oben; der Inhalt beginnt darunter 8 px statt 12 px tiefer
(`veitToolShellBars`).

## Reine Logik (getestet, `veitToolShellLogic.test.ts`)

`resolveVeitToolShellNesting({ variant, outer })` (verschachtelt: ohne Kopf), `veitToolShellFabClearance({ content,
floating })` (Freiraum für den schwebenden Knopf), `veitToolShellParts(variant)` (welche Teile eine Variante zeigt),
`veitToolShellPrimaryPlacement({ variant,
hasPrimary, headerLevel })` → `header|floating|none`, `resolveVeitToolShellRow({ available, gap, tabs, views, period })` →
`single|stacked|select`, `veitToolShellWorkspace(content)` (Abbildung auf `VeitWorkspace`), `veitToolShellTextsFor(locale)`.

## Ersetzt

Plenivo `ToolTabShell` (feste Reiterzeile mit `sm:`/`lg:`-Rändern, `embedded`, `contentScroll`): `contentScroll={false}`
entspricht `content="locked"`, `embedded` der Variante `embed` bzw. `widget`.


## Detail im Vollbild

Zeigt eine `VeitSplitView` im Rahmen schmal nur das Detail (Stufe `detail`), treten Reiter-/Ansichtszeile, Zeitraum,
Filterleiste und der schwebende Knopf zurück; nach „Zurück“ sind sie wieder da. Andere Detailflächen melden das mit
`useVeitToolShellDetailFocus(open)`.

## Ansicht ohne Reiter auf schmalem Rahmen

Hat ein Werkzeug nur `views` (keine Reiter, kein `period`), steht der Umschalter auf schmalem Rahmen als Icon in der
Kopfzeile („Ansicht: Tabelle“ wechselt zur nächsten Ansicht); breit bleibt die Segmentgruppe.
