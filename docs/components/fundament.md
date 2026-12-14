# Fundament: Messung und Tokens

Grundlage aller Layout-Bausteine in `@veit/react-controls`. Jeder Baustein misst seinen eigenen Container
(`ResizeObserver`), nie den Viewport. Breakpoint-Klassen (`sm:`, `lg:`) und `useVeitMediaQuery` gibt es für Struktur
nicht; `useVeitMediaQuery` bleibt für die Eingabeart (`pointer: coarse`, `prefers-reduced-motion`).

Es gibt zwei Messarten:

| Messart | Hook | Für |
|---|---|---|
| **Passt-Messung** | `useVeitFit` | Leisten und Zeilen: Kopfzeile, Menü, Reiter, Filter- und Werkzeugleiste, Panel- und Seitenkopf, Listenzeile, Tabelle |
| **Stufen-Messung** | `useVeitContainerStage` | Flächen-Layouts: Arbeitsfläche mit Panels, Liste/Detail, Seiten mit Begleitspalte, Tool-Hülle |

Raster (`VeitGrid`) und Liste/Detail rechnen ihre Spalten aus festen Mindestbreiten und brauchen keine Stufe.

Grenzen, Hysterese, Abstände, Mindestbreiten, Rastpunkte und Höhen sind im Framework festgelegt und nicht per Prop
änderbar (Grundregel 6 des Komponentenplans). Braucht ein Dienst etwas anderes, wird der Standard für alle geändert.

## `useVeitContainerStage`

```ts
const ref = useRef<HTMLDivElement>(null);
const stage = useVeitContainerStage(ref); // 'compact' | 'medium' | 'wide'
```

| Stufe | Innenbreite des Containers |
|---|---|
| `compact` | unter 700 px |
| `medium` | ab 700 px, unter 1100 px |
| `wide` | ab 1100 px |

- **Hysterese:** Aufwärts wechselt die Stufe genau an der Grenze, abwärts erst, wenn die Breite mehr als 8 px darunter
  liegt. Ein Scrollbalken, der beim Wechsel erscheint, lässt das Layout also nicht hin- und herspringen.
- **Erste Darstellung** ohne Messung (SSR, Thumbnail, erstes Rendern) ist `compact`.
- Gemessen wird die Innenbreite (ohne Padding) des Elements hinter `ref`; ein später eingehängtes Element wird beim
  nächsten Rendern übernommen.
- **Ohne `ref`** misst der Hook nicht, sondern liest die Stufe des nächsten `VeitContainerStageProvider` (sonst
  `compact`). Rahmen wie `VeitAdminLayout`, `VeitToolShell` oder `VeitWorkspace` messen einmal und reichen die Stufe
  weiter, damit Seiten darunter nicht doppelt messen:

```tsx
function Frame({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const stage = useVeitContainerStage(ref);
  return (
    <div ref={ref} className="min-w-0 flex-1">
      <VeitContainerStageProvider stage={stage}>{children}</VeitContainerStageProvider>
    </div>
  );
}

function Page() {
  const stage = useVeitContainerStage(); // vom Rahmen
  return stage === 'compact' ? <SingleColumn /> : <TwoColumns />;
}
```

Reine Funktionen (ohne DOM, getestet in `veitContainerStage.test.ts`):

| Export | |
|---|---|
| `resolveVeitContainerStage(width, previous?)` | Stufe für eine Breite, mit `previous` inklusive Hysterese |
| `veitStageAtLeast(stage, min)` | z. B. `veitStageAtLeast(stage, 'medium')` für „ab mittel“ |
| `VEIT_CONTAINER_STAGE_MEDIUM_PX` (700), `VEIT_CONTAINER_STAGE_WIDE_PX` (1100), `VEIT_CONTAINER_STAGE_HYSTERESIS_PX` (8) | die festen Werte |
| `VEIT_CONTAINER_STAGES`, `VEIT_CONTAINER_STAGE_INITIAL` | `['compact', 'medium', 'wide']`, `'compact'` |

Für Feinheiten ohne Strukturwechsel (z. B. die Mindestbreite eines Rasters je Stufe) gibt es dieselben Grenzen als
Container-Query-Varianten: `@container` am Rahmen, dann `@stage-medium:` und `@stage-wide:` an den Kindern. Diese
Varianten haben keine Hysterese; was zwischen Layouts umschaltet, nimmt den Hook.

### `useVeitKnownStage`

Bekannte Stufe ohne eigene Messung: Hauptspalte einer `VeitPage`, sonst der nächste `VeitContainerStageProvider`
(`VeitToolShell`, `VeitWorkspace`); `null`, wenn keine bekannt ist. Kleine Bausteine (`VeitEmptyState`,
`VeitStatTile`, `VeitHead`) richten sich danach, ohne Stufe bleiben sie, wie sie sind.

## `useVeitWidthAtLeast`

Für Bausteine mit **einer** festen Grenze statt der drei Stufen (z. B. `VeitNumberField` inline ab 420 px,
`VeitDisclosureGroup expandWide` ab 900 px, `VeitAuthLayout` Karte ab 480 px):

```ts
const { ref, atLeast } = useVeitWidthAtLeast(VEIT_NUMBER_FIELD_INLINE_FROM_PX);
<div ref={ref}>{atLeast ? <Inline /> : <Stacked />}</div>
```

Misst die Innenbreite des Elements hinter `ref` (über `useVeitFit` ohne Messkopien), mit derselben Hysterese wie die
Stufen (aufwärts genau an der Grenze, abwärts erst mehr als 8 px darunter). Vor der ersten Messung `false`. Die Grenze
ist eine Konstante des Bausteins, kein Prop. Reine Funktion: `veitWidthAtLeast(width, minPx, previous?)` (getestet in
`veitContainerStage.test.ts`).

## `useVeitFit`

Die Passt-Messung aus `VeitHeaderBar`, als allgemeiner Hook: Der Baustein rendert jede Stufe einmal als unsichtbare
Messkopie (`VeitMeasureHost`), misst Container und Kopien und nimmt die erste Stufe, in der alles in eine Zeile passt.
Weil die Kopien unabhängig vom gerade gezeigten Zustand sind, flackert nichts. Ändert sich eine Breite (Fenster, neuer
Inhalt einer Kopie, z. B. nach der Anmeldung), wird neu ausgewertet.

```tsx
const PARTS = ['title', 'actionsLabeled', 'actionsIcon'] as const;
type Part = (typeof PARTS)[number];

// Stufe 0: Aktionen mit Text neben dem Titel, 1: nur Icons, sonst 2: Aktionen unter dem Titel.
const resolve = veitFitLevels<Part>(({ parts }) => [
  [parts.title, parts.actionsLabeled],
  [parts.title, parts.actionsIcon],
], 2);

function Toolbar({ title, actions }: { title: ReactNode; actions: ReactNode }) {
  const { level, rootRef, measure } = useVeitFit({ parts: PARTS, resolve, initial: 0 });
  return (
    <div ref={rootRef} className="flex min-w-0 items-center gap-2">
      <VeitMeasureHost>
        <div ref={measure('title')} className="w-max">{title}</div>
        <div ref={measure('actionsLabeled')} className="flex w-max gap-1">{/* Aktionen mit Text */}</div>
        <div ref={measure('actionsIcon')} className="flex w-max gap-1">{/* Aktionen nur Icon */}</div>
      </VeitMeasureHost>
      {/* sichtbarer Inhalt je nach level */}
    </div>
  );
}
```

| Option | |
|---|---|
| `parts` | Namen der gemessenen Teile. |
| `resolve(measurement)` | Reine Funktion von `{ available, gap, parts }` zum Ergebnis (meist eine Stufe, auch ein Objekt wie `{ level, roomy }`). Es gilt immer die Funktion des letzten Renderns, sie darf also Props lesen. |
| `initial` | Ergebnis vor der ersten Messung. |
| `read` | Abweichende Messung je Teil, z. B. `{ center: readMinWidth }` für einen wachsenden Bereich, der mit seiner Mindestbreite zählt. Standard: Breite der Kopie, leer = `0` („gibt es nicht“). |
| `deps` | Werte, bei deren Änderung neu ausgewertet wird, auch ohne Größenänderung. |

Ergebnis: `level` (Ergebnis von `resolve`, neu gesetzt nur bei Änderung; Objekte werden flach verglichen),
`rootRef` (an den Container; seine Innenbreite ist `available`, sein `column-gap` ist `gap`), `measure(part)`
(Callback-Ref je Teil; das kann auch ein echtes, sichtbares Element sein).

Messkopien werden mitgerendert. Was dort Daten lädt oder pollt, holt die Daten im Baustein darüber und reicht sie als
Prop hinein. Kopien sind `aria-hidden` und `inert`; Links und Knöpfe darin zusätzlich mit `tabIndex={-1}`.

Reine Funktionen (getestet in `veitFit.test.ts`, die Kopfzeile in `veitHeaderBarLayout.test.ts`):

| Export | |
|---|---|
| `veitFitNeed(parts, gap)` | Platzbedarf: Summe der vorhandenen Teile (`> 0`) plus ein `gap` zwischen je zwei |
| `veitFits(parts, gap, available)` | passt es (mit 0,5 px Rundungsreserve, `VEIT_FIT_SLACK_PX`)? |
| `resolveVeitFitLevel(levels, available, gap)` | Index der ersten passenden Stufe, `-1` wenn keine; `null`/`false` überspringt eine Stufe |
| `veitFitLevels(levels, fallback?)` | baut daraus `resolve` für den Hook; ohne Treffer `fallback` bzw. die letzte Stufe |
| `sameVeitFit(a, b)` | Vergleich, mit dem der Hook unnötiges Neurendern vermeidet |
| `readInnerWidth`, `readRowGap`, `readContentWidth`, `readMinWidth` | Leser für Container und Teile |

`resolveVeitHeaderBarLevel` (Kopfzeile) und `resolveVeitMenuBarCollapsed` (Menüleiste) sind Spezialfälle davon;
`VeitHeaderBar` und `VeitMenuBar` messen über `useVeitFit`.

## Tokens in `theme.css`

Alle Werte stehen als Custom Properties in `theme.css` und als Tailwind-Theme-Werte, damit Bausteine und Hosts Klassen
ohne Arbitrary Values schreiben. Maße sind in beiden Modi gleich (eigener `:root`-Block), Farben stehen im dunklen
(`:root`) und hellen Block (`[data-theme="light"]`).

### Containerstufen

| Custom Property | Wert | Tailwind |
|---|---|---|
| `--veit-stage-medium` | 700px | `@stage-medium:` (mit `@container` am Rahmen) |
| `--veit-stage-wide` | 1100px | `@stage-wide:` |

### Raster je `VeitGrid`-`item`

Mindestbreite je Stufe, höchstens so viele Spalten, Abstand. Die Spaltenzahl folgt aus Containerbreite und
Mindestbreite (`auto-fill`), gedeckelt auf das Maximum.

| `item` | kompakt | mittel | breit | max. Spalten | Abstand | Beispiel (Spalten bei 343 / 1400 px) |
|---|---|---|---|---|---|---|
| `choice` | 10rem | 11rem | 12rem | 4 | 0.75rem | Auswahlkacheln im Wizard (2 / 4) |
| `choice-icon` | 4rem | 4.5rem | 5rem | 8 | 0.5rem | schmale Symbol-Kacheln (Symbol + Wort), 4 Spalten auch im 336-px-Inspector (4 / 8) |
| `stat` | 9rem | 10rem | 11rem | 7 | 0.75rem | Kennzahlen (2 / 7) |
| `tile` | 9rem | 10rem | 11rem | 8 | 0.75rem | App-Kacheln, Tool-Kacheln (2 / 7) |
| `card` | 15rem | 16rem | 18rem | 4 | 1rem | klickbare Karten, Tarife (1 / 4) |
| `media` | 9.5rem | 12.5rem | 13.25rem | 6 | 1rem | Karten mit Bild, z. B. Lampen-Galerie (2 / 6) |
| `companion` | 18rem | 20rem | 22rem | 2 | 1rem | Begleitkarten (1 / 2) |

- Custom Properties: `--veit-grid-<item>-min-compact|medium|wide`, `--veit-grid-<item>-max`, `--veit-grid-<item>-gap`.
- Tailwind: `grid-cols-veit-<item>-compact|medium|wide` (fertige Spaltenvorlage mit Deckel) und `gap-grid-<item>`.

```tsx
<div className="@container">
  <ul className="grid grid-cols-veit-media-compact gap-grid-media @stage-medium:grid-cols-veit-media-medium @stage-wide:grid-cols-veit-media-wide">…</ul>
</div>
```

(Das ist, was `VeitGrid` intern tut; Seiten nehmen `VeitGrid`, siehe [raster.md](raster.md).)

### Dock und Sheet (`VeitDockPanel`, `VeitWorkspace`)

| Custom Property | Wert | Tailwind | |
|---|---|---|---|
| `--veit-dock-medium` | 21rem | `w-dock-medium` | Seitendock auf mittel |
| `--veit-dock-wide` | 23.75rem | `w-dock-wide` | Seitendock auf breit |
| `--veit-dock-rail` | 3.5rem | `w-dock-rail` | eingeklapptes Dock (schmale Leiste) |
| `--veit-dock-peek-min` | 6rem | `min-h-dock-peek-min` | Rastpunkt peek, untere Grenze (Höhe folgt dem `peek`-Inhalt) |
| `--veit-dock-peek-max` | 10.5rem | `max-h-dock-peek-max` | Rastpunkt peek, obere Grenze |
| `--veit-dock-half` | 50% | `h-dock-half` | Rastpunkt half (Anteil der Fläche) |

`full` reicht bis unter die Kopfzeile und braucht keinen Token.

### Widget-Höhen (`VeitToolShell variant="widget"`)

| Custom Property | Wert | Tailwind |
|---|---|---|
| `--veit-widget-s` | 14rem | `h-widget-s` |
| `--veit-widget-m` | 22rem | `h-widget-m` |
| `--veit-widget-l` | 28rem | `h-widget-l` |
| `--veit-widget-l-wide` | 36rem | `h-widget-l-wide` (L auf breitem Container) |

### Bühne (`VeitStage`)

Fläche hinter 3D-Ansichten, Karten und Vorschaubildern. Die Brand-Datei darf die Farben ersetzen (z. B. warmes Papier
statt Blaugrau); dann auch `--stage-text` und `--stage-text-muted` prüfen.

| Custom Property | dunkel | hell | Tailwind |
|---|---|---|---|
| `--stage` | `#070d18` | `#e9eef5` | `bg-stage` |
| `--stage-line` | Weiß 8 % | Tinte 10 % | `border-stage-line` |
| `--stage-floor` | `#16203a` | `#d5dde8` | `bg-stage-floor` |
| `--stage-text` | `#e8eef7` (16,7:1) | `#0f172a` (15,3:1) | `text-stage-foreground` |
| `--stage-text-muted` | `#93a0b5` (7,4:1) | `#475569` (6,5:1) | `text-stage-muted-foreground` |

Kontraste auf `--stage`; auf `--stage-floor` liegen sie bei mindestens 5,5:1.

Overlay-Maße: `--veit-overlay-target` 2.25rem (`size-overlay-target`, Maus) und `--veit-overlay-target-coarse` 2.75rem
(`pointer-coarse:size-overlay-target-coarse`, Touch, 44 px), Abstand zum Rand `--veit-overlay-inset` 0.75rem
(`inset-overlay-inset`, `p-overlay-inset`).

### Glas (Overlays auf Bühnen und Karten)

| Custom Property | Wert | Tailwind |
|---|---|---|
| `--glass` | `--card` zu 85 % | `bg-glass` |
| `--glass-text` | `--foreground` | `text-glass-foreground` |
| `--glass-text-muted` | `--muted-foreground` mit 30 % `--foreground` | `text-glass-muted-foreground` |
| `--glass-border` | `--foreground` zu 12 % | `border-glass-border` |
| `--glass-shadow` | Schattenfarbe je Modus | `shadow-glass` |
| `--veit-glass-blur` | 12px | `backdrop-blur-glass` |

Die Schrift hält 4,5:1 auch im ungünstigsten Fall (Glas über reinem Weiß oder Schwarz): mit den Standardfarben
dunkel 9,4:1 / 5,5:1 (Text / gedämpft), hell 12,6:1 / 6,2:1. Ein Overlay ist also
`bg-glass text-glass-foreground border border-glass-border shadow-glass backdrop-blur-glass`.

### Untere Sicherheitsfläche und feste Maße

Was unten am Rand klebt, hält Abstand zum Home-Balken (Grundregel 3): `pb-safe-bottom` bzw. `mb-safe-bottom`
(`--spacing-safe-bottom` = `env(safe-area-inset-bottom, 0px)`). Eingebaut in `VeitDialog` als Sheet
(`variant="responsive"` unter 700 px), `VeitSheetDialog` (am Fensterrand, d. h. ohne eigenes `bottomDockRoot`),
`VeitToast` (unten), die Bildansicht von `VeitImagePicker`; `VeitChatComposer` hat es über `pb-chat-composer`.

Feste Maße statt Arbitrary Values (Grundregel 4), in `theme.css`:

| Token | Wert | Tailwind | Wo |
|---|---|---|---|
| `--max-height-dialog` | `min(96dvh, calc(100svh - 2rem))` | `max-h-dialog` | `VeitDialog` |
| `--radius-sheet` | 1.25rem | `rounded-t-sheet` | Dialog als Sheet |
| `--blur-dialog`, `--blur-hairline` | 2px, 1px | `backdrop-blur-dialog`, `backdrop-blur-hairline` | Hintergrund des Dialogs, Ladeschleier im Bildwähler |
| `--max-height-picker-list` | `min(22rem, 50dvh)` | `max-h-picker-list` | Option-, Sprach-, Personenauswahl |
| `--max-height-tag-list` | `min(22rem, 40dvh)` | `max-h-tag-list` | Liste im Feld-Tag-Editor |
| `--max-height-viewer`, `--max-width-viewer` (`-media`) | 88vh/96vw (85vh/95vw) | `max-h-viewer` … | Bildansicht |
| `--text-2xs` | 0.625rem | `text-2xs` | Zähler, kleine Badges |
| `--grid-template-columns-description` | `minmax(7rem, 38%) 1fr` | `grid-cols-description` | `VeitDescriptionList` |

Die Grenze, unter der `VeitDialog variant="responsive"` und Popover mit `anchor` als Sheet erscheinen, ist
`VEIT_DIALOG_SHEET_BELOW_PX` (700) in `@veit/react-dialog`, gemessen an der Fensterbreite mit derselben Hysterese wie
die Containerstufen (`useVeitDialogAsSheet`). Ein Test in react-controls prüft die Gleichheit mit
`VEIT_CONTAINER_STAGE_MEDIUM_PX` (react-dialog kann react-controls nicht importieren).
