# Werkzeuge und Boards

Werkzeugleiste über Flächen (Bühne, Karte, Bauplan) und Kanban-Spalten. Beide messen ihren Container, nie den
Viewport (siehe [fundament.md](fundament.md)). Verhalten und Maße (Knopfgrößen, Abstände, Überlauf, Spaltenbreiten,
Einrasten) sind fest; Props gibt es für Inhalt und Bedeutung (Grundregel 6).

## `VeitToolbar` (`@veit/react-controls`)

Werkzeugleiste aus Icon-Knöpfen (`role="toolbar"`, Komponentenplan Nr. 13). Ersetzt den geplanten
`VeitFloatingToolbar` (= `VeitToolbar floating`). Die Filterleiste mit Suche und Sortierung ist `VeitFilterBar`, nicht
diese Leiste.

```tsx
const [multi, setMulti] = useState(false);
const items: VeitToolbarItem[] = [
  { id: 'undo', icon: <Undo2 />, label: t('undo'), group: 'history', priority: 3, disabled: !canUndo, onClick: undo },
  { id: 'redo', icon: <Redo2 />, label: t('redo'), group: 'history', priority: 3, disabled: !canRedo, onClick: redo },
  { id: 'fit', icon: <Maximize />, label: t('fit'), group: 'view', priority: 2, onClick: fit },
  { id: 'multi', icon: <MousePointer2 />, label: t('multiSelect'), group: 'view', priority: 2, pressed: multi, onClick: () => setMulti(!multi) },
  { id: 'arrange', icon: <LayoutGrid />, label: t('arrange'), group: 'arrange', onClick: arrange },
];

<div className="relative h-full overflow-hidden bg-stage">
  <canvas … />
  <VeitToolbar items={items} floating position="top" ariaLabel={t('planTools')} />
</div>
```

| Prop | | |
|---|---|---|
| `items` | Pflicht | Werkzeuge in Anzeigereihenfolge (Gruppen zusammenhängend) |
| `ariaLabel` | Pflicht | Name der Leiste für Screenreader |
| `floating` | | Glas-Optik (`bg-glass`, `border-glass-border`, `shadow-glass`, Blur) für Leisten über Bühne oder Karte; ohne: flache Leiste im Fluss |
| `position` | `top`, `bottom`, `start` | nur mit `floating`: legt die Leiste über die nächste positionierte Fläche (`relative`), oben Mitte, unten Mitte oder links Mitte (senkrecht); ohne `position` steht sie im Fluss (z. B. im Overlay-Platz von `VeitStage`) |
| `orientation` | `horizontal`, `vertical` | Standard: `vertical` bei `position="start"`, sonst `horizontal` |
| `locale`, `texts` | | `more`, `moreTitle`, `close` (de/en, `veitToolbarTexts`) |
| `className` | | nur für den Platz der Leiste (z. B. `shrink-0`), nicht für Maße |

`VeitToolbarItem`:

| Feld | | |
|---|---|---|
| `id`, `icon`, `label`, `onClick` | Pflicht | `label` ist aria-label, Tooltip und Text im Menü „Mehr“; das Icon setzt die Leiste auf 20 px |
| `group` | | gleiche Gruppe steht zusammen, zwischen zwei Gruppen ein Trenner (auch im Menü) |
| `pressed` | `true`/`false` | macht den Knopf zum Umschalter (`aria-pressed`, Hintergrund `primary`); im Menü `menuitemcheckbox` mit Haken |
| `priority` | Zahl, Standard 0 | höher bleibt länger sichtbar |
| `disabled` | | gesperrt, wird bei den Pfeiltasten übersprungen |

### Verhalten je Breite (Passt-Messung)

- Alle Werkzeuge in einer Reihe, solange sie passen. Sonst so viele, wie neben „Mehr“ (⋯) passen, in dieser
  Reihenfolge: eingeschaltete Umschalter (das gewählte Zeichenwerkzeug verschwindet nie im Menü), dann `priority`
  absteigend, bei Gleichstand von vorn. Ist das nächste Werkzeug zu breit, ist Schluss: ein unwichtigeres steht nie
  sichtbar, während ein wichtigeres im Menü liegt. Sichtbare Werkzeuge bleiben in ihrer Reihenfolge.
- „Mehr“ öffnet ein Menü am Knopf (unter der Leiste, bei `position="bottom"` darüber, senkrecht daneben), auf
  kompaktem Container (< 700 px, `useVeitContainerStage`) ein Sheet. Gemessen wird die Fläche unter der Leiste bzw.
  der nächste `VeitContainerStageProvider`.
- Senkrecht (`position="start"` oder `orientation="vertical"` mit `floating` und `position`) nur, wenn die Fläche
  mindestens 3 Werkzeuge (`VEIT_TOOLBAR_VERTICAL_MIN_TOOLS`) plus „Mehr“ übereinander fasst; sonst waagrecht oben
  links. Im Fluss bleibt eine senkrechte Leiste senkrecht (der Host hat ihr den Platz gegeben); der Überlauf richtet
  sich dann nach ihrer Höhe.
- Im Fluss nimmt die waagrechte Leiste die Breite ihres Platzes und meldet nach außen die Breite aller Werkzeuge
  (`contain-inline-size`, wie `VeitTabBar`).

### Maße

| | Maus | Touch (`pointer: coarse`) |
|---|---|---|
| Knopf | 36 px (`size-overlay-target`) | 44 px (`size-overlay-target-coarse`) |
| Icon | 20 px | 20 px |
| Abstand zum Rand (`position`) | `--veit-overlay-inset` (0,75 rem) plus sichere Zone (`top-overlay-safe-top`, `bottom-overlay-safe-bottom`, `left-overlay-safe-start`, `right-overlay-safe-end`) | |

Die Leiste liegt mit `position` in einer Ebene über der ganzen Fläche, die Klicks durchlässt (`pointer-events-none`);
nur die Leiste selbst nimmt Klicks an. Die Fläche braucht `relative`; ein `overflow-hidden` an ihr beschneidet auch das
Menü „Mehr“ (es ist höchstens 24 rem hoch).

### Tastatur und Screenreader

- Eine Tabulatorstelle für die ganze Leiste (Muster `toolbar`): Pfeil links/rechts (senkrecht: oben/unten) mit
  Umlauf, Pos1, Ende; gesperrte Werkzeuge werden übersprungen. `aria-orientation` folgt der gezeigten Ausrichtung.
- Umschalter haben `aria-pressed`, „Mehr“ `aria-haspopup="menu"`/`aria-expanded`. Im Menü Pfeil oben/unten, Pos1,
  Ende, Escape schließt und setzt den Fokus zurück auf „Mehr“.

### Reine Logik

`resolveVeitToolbarLayout` (Ausrichtung und sichtbare Werkzeuge aus den Messwerten), `resolveVeitToolbarOverflow`,
`veitToolbarPriorityOrder`, `veitToolbarParts`, `veitToolbarNaturalSize`, `veitToolbarKeyTarget`,
`veitToolbarGroupBreaks` in `veitToolbarLayout.ts`, Tests in `veitToolbarLayout.test.ts`.

### Nutzer

- Brass Sandbox, Bauplan: Rückgängig, Wiederholen, Einpassen, Mehrfachauswahl, 3D (sichtbar), Automatisch anordnen,
  Vorlage wiederherstellen (`priority` niedriger, kompakt im Menü).
- Plenivo, Karte: Zeichenwerkzeuge und Verkehrszeichen (bis 11 Werkzeuge, `position="bottom"`, gewähltes Werkzeug
  als `pressed`).
- Lampdesigner, Bühne: Drehen, Gitternetz (`pressed`), Zurücksetzen (`position="start"`).

## `VeitBoardColumns` (`@veit/react-controls`)

Kanban-Spalten (Komponentenplan Nr. 28) auf `VeitNestedBoardDndShell` aus `@veit/react-dnd`. Der Baustein steht in
`@veit/react-controls`, weil er `VeitTabBar` und die Containerstufen braucht und `@veit/react-controls` schon von
`@veit/react-dnd` abhängt (umgekehrt entstünde ein Kreis zwischen den Paketen).

```tsx
<VeitBoardColumns
  columns={lists.map((list) => ({
    id: String(list.id),
    title: list.name,
    count: list.cards.length,
    collapsed: collapsed[list.id],
    actions: <VeitIconButton size="sm" variant="ghost" icon={<Settings2 />} label={t('listSettings')} onClick={…} />,
  }))}
  onCollapse={(id, value) => setCollapsed({ ...collapsed, [id]: value })}
  renderColumn={(column) => (
    <VeitSortableRegion items={cardIds(column.id)} strategy={verticalListSortingStrategy}>
      {cards(column.id).map((card) => <KanbanCard key={card.id} card={card} />)}
    </VeitSortableRegion>
  )}
  renderFooter={(column) => <VeitButton variant="primary" onClick={() => addCard(column.id)}>{t('addCard')}</VeitButton>}
  dnd={{ sortColumns: canEdit, onDragStart, onDragOver, onDragEnd, onDragCancel, overlay }}
  ariaLabel={t('board')}
/>
```

| Prop | | |
|---|---|---|
| `columns` | Pflicht | `{ id, title, count?, collapsed?, actions? }[]` in Anzeigereihenfolge |
| `renderColumn(column)` | Pflicht | Inhalt (Karten); scrollt in der Spalte senkrecht |
| `renderFooter(column)` | | Fuß unter dem scrollenden Inhalt (z. B. „Karte hinzufügen“) |
| `onCollapse(id, collapsed)` | | Knopf „Spalte einklappen“ im Kopf und Klick auf den Streifen; den Zustand hält der Host |
| `dnd` | | Props von `VeitNestedBoardDndShell` (ohne `nestedCollision`) plus `sortColumns` |
| `ariaLabel`, `locale`, `texts` | | `columns`, `collapse`, `expand` (de/en, `veitBoardColumnsTexts`) |

### Verhalten je Containerstufe

| Stufe | Darstellung |
|---|---|
| kompakt (< 700 px) | eine Spalte je Bildschirm, waagrecht wischen mit Einrasten (`snap-mandatory`); darüber Spalten-Reiter (`VeitTabBar overflow="scroll"`, Zähler aus `count`). Reiter scrollt zur Spalte, Wischen wählt den Reiter. Kein Einklappen, kein Verschieben von Spalten |
| mittel (700–1100 px) | zwei Spalten nebeneinander (`w-board-half`), Einrasten; eingeklappte Spalten als Streifen |
| breit (≥ 1100 px) | feste Spaltenbreite 19 rem (`w-board-column`), waagrecht scrollbar ohne Einrasten; eingeklappte Spalten als 44-px-Streifen (`w-board-strip`) mit Zähler und senkrechtem Titel |

Die Stufe misst der Baustein an seinem eigenen Container. Er füllt die Höhe seines Platzes (`h-full`); der Host gibt
ihm eine Höhe (z. B. `flex-1 min-h-0` in `VeitToolShell`).

### Drag and Drop

Mit `dnd` liegt alles in `VeitNestedBoardDndShell` mit `veitKanbanNestedBoardCollision`:

- Spalten sind sortierbar als `list-<id>` (Griff ist der Spaltenkopf bzw. der Streifen), wenn `sortColumns` gesetzt
  ist und der Container nicht kompakt ist.
- Der Körper jeder Spalte ist die Ablage `col-<id>` (`VeitDroppableColumn`), auch wenn sie leer ist.
- Karten registriert der Host in `renderColumn` (`VeitSortableRegion` mit `card-<id>`), ebenso den Spiegel-State in
  `onDragOver` (siehe `VeitNestedBoardDndShell`).

### Maße

| Custom Property | Wert | Tailwind |
|---|---|---|
| `--veit-board-column` | 19rem | `w-board-column` |
| `--veit-board-strip` | 2.75rem (44 px) | `w-board-strip` |
| `--veit-board-gap` | 0.75rem | `gap-board-gap` |
| (berechnet) | `(100% − Abstand) / 2` | `w-board-half` |

### Barrierefreiheit

Bereich `role="region"` mit `ariaLabel`, jede Spalte `section` mit ihrem Titel als Namen. Der Streifen ist ein Knopf
(`aria-expanded="false"`, „Titel: Spalte aufklappen“). Die Spalten-Reiter sind eine `tablist` mit Pfeiltasten.

### Reine Logik

`veitBoardColumnsMode` (Stufe → `pager|pair|row`), `veitBoardColumnCollapsed`, `veitBoardActiveIndex` (aktive Spalte
beim Wischen) in `veitBoardColumnsLogic.ts`, Tests in `veitBoardColumnsLogic.test.ts`.

### Umstieg (Plenivo Kanban)

`KanbanBoard` behält Board-State, Persistenz (eingeklappte Listen je Person) und Karten; die eigene Spaltenhülle
(Breiten `w-min-100vw-…`, `sm:w-80 … 2xl:w-[26rem]`, eingeklappte Spalte, `snap-x`) entfällt zugunsten von
`VeitBoardColumns`. `ColumnDropZone` und `SortableListColumn` werden durch `dnd` ersetzt.

**Kompakt (schmale Breiten):** In `pager` (Reiter) gibt es keinen sichtbaren Spaltenkopf mehr: Titel und Zahl nennen die
Reiter, die Überschrift bleibt für Screenreader, `actions` der aktiven Spalte stehen rechts in der Reiterzeile (Gruppe
mit dem Spaltennamen).