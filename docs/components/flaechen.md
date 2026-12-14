# Flächen: Dock-Panel, Bühne, Arbeitsbereich, Karte

Bausteine für Seiten, deren Inhalt eine **Fläche** ist (Karte, 3D-Bühne, Bauplan, Editor) mit Panels daneben oder
darüber (Komponenten 18–20 und 43 des Komponentenplans, Konflikte K1, K3, K7). Ein Mechanismus für alle:
Tracker, Hochwasserdienst, Plenivo-Karte, Brass-Werkbank und Lampdesigner nutzen dasselbe Panel mit denselben
Rastpunkten, Breiten und demselben Inset.

| Baustein | Paket | Aufgabe |
|---|---|---|
| `VeitWorkspace` | react-controls | Layout: Fläche + `main` + Panels `start`/`end` + Fußleiste, gemessen am Container |
| `VeitDockPanel` | react-controls | Panel: Seitendock (einklappbar zur Leiste) oder nicht-modales Sheet mit peek/half/full, Drill-in-Stapel |
| `VeitStage` | react-controls | Fläche mit Overlay-Plätzen im Glas-Stil, rückt um verdeckte Ränder ein |
| `useVeitDockInset()` | react-controls | verdeckter Rand der Fläche (`{ top, right, bottom, left }` in px) |
| `VeitMap` | react-map | Karte als `VeitStage`; Kartenknöpfe als Glas-Overlays, Inset als Kamera-`padding` |

`VeitToolShell` (Seitenrahmen mit Kopf, Reitern, Filterleiste, [werkzeug-rahmen.md](werkzeug-rahmen.md)) rendert
seinen Inhalt über `VeitWorkspace`; seine Detailspalte ist `end`.

Reine Logik mit Tests (`veitSurface.test.ts`, `pnpm --filter @veit/react-controls test`): `veitDock.ts`
(Rastpunkte, Loslassen, Tasten, Inset), `veitStage.ts` (Zuklappen der Overlay-Plätze), `veitWorkspace.ts`
(Anordnung je Stufe, Teiler). Texte kommen über `texts` (de/en-Standard, `locale` wählt).

## Feste Werte (Grundregel 6)

Keine Props für Breiten, Rastpunkte, Schwellen oder Höhen. Braucht ein Dienst etwas anderes, ändert sich der Standard
für alle.

| Wert | Konstante / Token | |
|---|---|---|
| 21rem / 23.75rem | `--veit-dock-medium` / `--veit-dock-wide` (`w-dock-medium`/`w-dock-wide`), `VEIT_DOCK_MEDIUM_PX`/`_WIDE_PX` | Seitendock auf mittel / breit |
| 3.5rem | `--veit-dock-rail` (`w-dock-rail`), `VEIT_DOCK_RAIL_PX` | eingeklapptes Seitendock (Leiste) |
| 96–168 px | `--veit-dock-peek-min/-max`, `VEIT_DOCK_PEEK_MIN_PX`/`_MAX_PX` | Rastpunkt peek: Kopf + `peek`-Inhalt, begrenzt |
| 50 % | `--veit-dock-half`, `VEIT_DOCK_HALF_RATIO` | Rastpunkt half (Anteil der Fläche) |
| ganze Fläche | – | Rastpunkt full (der Arbeitsbereich liegt unter der Kopfzeile) |
| 6 px | `VEIT_DOCK_DRAG_SLOP_PX` | Ziehen am Kopf statt Tippen |
| 0,5 px/ms | `VEIT_DOCK_FLING_PX_PER_MS` | Wurf: ein Rastpunkt weiter in Wurfrichtung |
| 240 ms | `VEIT_DOCK_SNAP_MS` | Einrasten (ohne Animation bei `prefers-reduced-motion`) |
| 14.75rem (236 px) | `--veit-stage-sticky` (`h-stage-sticky`) | Bühne kompakt, klebend (Lampdesigner-Editor, Frage 48) |
| `min(36rem, 70svh)` | `--veit-stage-expanded` (`h-stage-expanded`) | klebende Bühne nach „Vergrößern“ |
| 19.875rem (318 px) | `--veit-stage-static` (`h-stage-static`) | Bühne kompakt, scrollt mit (Lampdesigner-Lampe) |
| 2.75rem | `--veit-stage-strip` (`h-stage-strip`) | Streifen der einklappbaren Bühne (Brass, Frage 41) |
| ein Drittel | `h-1/3` | eingeblendete Bühne im Modus `strip` |
| 40 % (20–75 %), Schritt 5 % | `VEIT_WORKSPACE_SPLIT_*` | Teiler Fläche/`main` ab mittel |
| 2.25rem / 2.75rem | `--veit-overlay-target(-coarse)` | Overlay-Knöpfe (Maus / Touch) |
| 0.75rem | `--veit-overlay-inset` | Abstand der Overlays und schwebenden Docks zum Rand |
| `env(safe-area-inset-bottom)` | `--spacing-safe-bottom` (`pb-safe-bottom`, einmal im Integrationsblock von `theme.css`) | Sheet über dem Home-Balken |

## VeitWorkspace

```tsx
<VeitWorkspace
  surface={<VeitMap basemap={basemap} theme={theme} onBasemapChange={setBasemap} />}
  surfaceMode="fill"
  start={{ title: t('situation'), ariaLabel: t('situation'), collapsible: true, peek: <Summary />, content: <WarningList /> }}
  end={{
    ariaLabel: t('gauge'),
    open: gauge != null,
    onClose: () => setGauge(null),
    stack: [
      { id: 'gauge', title: gauge?.name, content: <GaugeDetail /> },
      ...(reach ? [{ id: 'reach', title: reach.name, back: gauge?.name, content: <ReachDetail /> }] : []),
    ],
    onBack: () => setReach(null),
  }}
/>
```

| Prop | |
|---|---|
| `surface` | die Fläche (`VeitStage`, `VeitMap`) |
| `surfaceMode` | `fill` (Standard): Fläche vollflächig, Seitendocks schweben darüber und melden ihren Rand (Karten). `top`: Fläche oben bzw. in der Mitte, Panels daneben (Bühnen). Mit `main` gilt immer `top`. |
| `main`, `mainFill` | Hauptbereich unter der Fläche; `mainFill` = füllt die Höhe ohne eigenes Scrollen (Zeichenfläche mit `useVeitCanvasGestures`) |
| `mainTabs`, `mainTab`, `onMainTabChange` | Reiter über `main` (`VeitTabBar overflow="scroll"`: eine wischbare Zeile, gleichrangige Modi bleiben sichtbar statt im „Mehr“); Panels mit `compact: 'tabs'` hängen sich als weiterer Reiter an |
| `start`, `end` | Panels (`VeitWorkspacePanel`, siehe unten) |
| `footer`, `footerIn` | Leiste unten (`VeitPageActionBar`); `page` unter allem, `end` unten in der `end`-Spalte (ab mittel). Mit `footer` gilt in der Mitte `--veit-action-bar-h: 0px` (die Leiste liegt nie über der Fläche). |
| `floating` | schwebender Knopf unten am Ende der Mitte (Primäraktion von `VeitToolShell`): über `safe-area`, einer klebenden Aktionsleiste und dem Sheet bei `peek` (`useVeitDockInset`), unter dem weiter aufgezogenen Sheet (z-20 < z-30), nie über einem Seitendock |
| `stage` | Bühne bei `top`: `{ compact: 'sticky'\|'static'\|'strip'\|'hidden', collapsed, onCollapsedChange, expandable, split }` |
| `locale`, `texts` | `veitWorkspaceTexts` (Bühne ein-/ausblenden, Vergrößern/Verkleinern, Teiler, Reiter) |

`VeitWorkspacePanel`: `content` oder `stack` (+ `onBack`), `title`, `actions`, `footer`, `peek`, `collapsible` (+ `collapsed`/
`onCollapsedChange`, wenn der Host das Seitendock selbst einklappt, z. B. Brass im Bauplan),
`compact: 'sheet'|'inline'|'tabs'` (Standard `sheet`), `snapValue`/`onSnapChange`, `open` (nur `end`, Standard
`true`), `onClose`, `ariaLabel`. Keine Breiten, keine Rastpunkte.

### Verhalten je Stufe (gemessen am Container, `useVeitContainerStage`)

| Stufe | Panels | Fläche und `main` |
|---|---|---|
| **kompakt** < 700 px | `start` und `end` zusammen in **einem** Sheet (`end` liegt auf dem Stapel von `start`; Zurück bzw. Browser-Zurück führt zu `start`). `compact: 'inline'` steht unter der Fläche und scrollt mit (nicht bei `fill` oder `mainFill`), `compact: 'tabs'` wird ein Reiter neben `mainTabs`. Inline und als Reiter hat der Inhalt denselben festen Innenabstand wie im `VeitDockPanel`; Hosts legen keinen eigenen Rand um `content`. | `fill`: Fläche vollflächig. `top`: eine Spalte – Fläche nach `stage.compact`, darunter inline-Panels, Reiter (klebend), `main`. Mit `mainFill` füllt `main` den Rest. |
| **mittel** 700–1099 px | ein Seitendock: `end`, wenn gesetzt und offen (dann liegt `start` als Stapel darin), sonst `start` (einklappbar). `start` mit `compact: 'tabs'` bleibt ein Reiter. | Fläche oben, `main` darunter, Teiler verschiebbar (Pfeiltasten, gemerkt mit `stage.split`). Ohne `main` füllt die Fläche die Mitte. |
| **breit** ≥ 1100 px | `start` links und `end` rechts gleichzeitig (Frage 6: zwei Panels auf breiten Kartenseiten); `collapsible` klappt zur Leiste. | wie mittel |

Seitendocks bei `fill` schweben mit Randabstand über der Karte (Panel Kartenfarbe, Leiste Glas); sonst stehen sie
als Spalten neben der Mitte. Eingeklappte Docks merkt sich der Arbeitsbereich über Stufenwechsel hinweg.

### Bühne auf kompakt (`stage.compact`)

| Wert | Verhalten | Nutzer |
|---|---|---|
| `sticky` (Standard) | klebt oben, 236 px; mit `expandable` steht „Vergrößern“ unten links in der Bühne (`VeitStage` liest es aus dem Arbeitsbereich), dann `min(36rem, 70svh)` | Lampdesigner-Editor (Frage 48) |
| `static` | 318 px, scrollt mit | Lampdesigner-Lampe |
| `strip` | Streifen „Bühne einblenden“; eingeblendet oberes Drittel, der Streifen wird „Bühne ausblenden“ | Brass-Werkbank (Frage 41) |
| `hidden` | keine Fläche | |

Frage 41 („eingeklappt, ‚3D‘ blendet ein, Wahl wird gemerkt“):

```tsx
const stageState = useVeitWorkspaceStageState('brass-werkbank'); // Start eingeklappt, gemerkt in localStorage
<VeitWorkspace
  surfaceMode="top"
  surface={<VeitStage topStart={<VeitStagePanel>{name} · {ms} ms</VeitStagePanel>}>{canvas3d}</VeitStage>}
  stage={{ compact: 'strip', ...stageState, split: 'brass-werkbank' }}
  mainTabs={modes}
  mainTab={mode}
  onMainTabChange={setMode}
  mainFill
  main={<Blueprint />}
  start={{ title: t('sound'), ariaLabel: t('sound'), compact: 'tabs', collapsible: true, content: <SoundPanel /> }}
  end={{ title: t('inspector'), ariaLabel: t('inspector'), content: <Inspector /> }}
/>
// „3D“ in der Werkzeugleiste: onClick={() => stageState.onCollapsedChange(!stageState.collapsed)}
```

Frage 48 (Lampdesigner-Editor):

```tsx
<VeitWorkspace
  surfaceMode="top"
  stage={{ compact: 'sticky', expandable: true }}
  surface={<VeitStage topStart={<VeitStagePanel>{triangles}</VeitStagePanel>} bottomEnd={<GridAndReset />}>{lamp3d}</VeitStage>}
  end={{ title: t('newLamp'), ariaLabel: t('inspector'), compact: 'inline', content: <Inspector /> }}
  footer={<VeitPageActionBar … />}
  footerIn="end"
/>
```

**Kompakt (schmale Breiten):** Einklappbare Bühne (`stage.compact: 'strip'`): mit Reitern ein Icon-Knopf rechts in der
Reiterzeile („Bühne einblenden/ausblenden“, `aria-expanded`), ohne Reiter eine 32-px-Leiste (grober Zeiger 44 px).
Inline-Panels ohne `title` haben keinen Kopf mehr; ihre `actions` stehen rechts über dem Inhalt. Neu: `meta` am Panel
(eine Zeile unter dem Titel, gekürzt; Sheet-, Dock- und Inline-Kopf).

## VeitDockPanel

Normalerweise wählt `VeitWorkspace` die Form. Von Hand (z. B. ein Panel über einer eigenen Fläche):

```tsx
<VeitDockInsetProvider>
  <div className="relative h-full">
    <VeitMap … />
    <VeitDockPanel placement="sheet" ariaLabel={t('trackers')} title={t('trackers')} peek={<Summary />}>
      <TrackerList />
    </VeitDockPanel>
  </div>
</VeitDockInsetProvider>
```

| Prop | |
|---|---|
| `placement` | `side` (Seitendock über die volle Höhe) oder `sheet` (nicht-modal, unten, ohne Backdrop) |
| `side` | `start` / `end` (Schreibrichtung) |
| `title`, `actions` | Kopf; je Ebene überschreibbar über `stack[i].title`/`.actions` |
| `children` oder `stack` | Inhalt bzw. Drill-in `[{ id, title, content, back?, actions?, peek?, footer? }]`; die letzte Ebene ist sichtbar, `back` beschriftet ihren Zurück-Knopf, ihr `footer` ersetzt den des Panels |
| `onBack` | eine Ebene zurück (Host nimmt die oberste vom Stapel) |
| `peek` | Inhalt des Sheets bei `peek` (Zusammenfassung); ohne: Anfang des Inhalts, abgeschnitten |
| `snapValue`, `onSnapChange` | Rastpunkt `peek`/`half`/`full` (ohne: intern, Start `peek`) |
| `collapsible`, `collapsed`, `onCollapsedChange` | Seitendock zur Leiste einklappen |
| `onClose`, `footer` | Schließen-Knopf; Leiste unten (bei `peek` ausgeblendet). Ein Panel von `VeitWorkspace` gibt seinen `footer` als Fuß seiner Ebene weiter (z. B. Speichern/Abbrechen eines Editors in der Detailspalte) |
| `overlay` | Seitendock schwebt über einer Fläche und meldet seinen Rand (setzt `VeitWorkspace` bei `fill`) |
| `history` | Browser-Zurück geht eine Ebene zurück (Standard an) |
| `modal={false}`, `dragFrom="handle"` | fest: nie modal, gezogen wird nur an Griff und Kopf |
| `ariaLabel`, `locale`, `texts` | `veitDockTexts` |

Verhalten:

- **Sheet:** Rastpunkte peek/half/full, Höhe animiert. Ziehen nur an **Griff und Kopf** (`touch-none` nur dort), ab
  6 px; Bewegung und Loslassen laufen über `window`, Knöpfe im Kopf bleiben klickbar. Loslassen rastet am nächsten
  Punkt ein, ein Wurf (≥ 0,5 px/ms) springt in Wurfrichtung. Regler, Listen und Karten im Inhalt behalten ihre Gesten
  (`useVeitSwipe`, `useVeitCanvasGestures`, `input[type=range]`). Tippen auf den Griff: peek → half → full → peek;
  Tippen auf freie Stellen des Kopfs bei peek öffnet half. Inhalt scrollt bei half/full innen (`VeitScrollArea`).
- **Griff** ist ein `role="slider"` mit `aria-valuetext` (eingeklappt/halb/ganz): ↑/Bild↑ höher, ↓/Bild↓ niedriger,
  Pos1 peek, Ende full.
- **Stapel:** Zurück-Knopf im Kopf; jede Ebene über der Wurzel hat einen Verlaufseintrag im Stapel der Dialoge
  (`useVeitHistoryDepth` aus `@veit/react-dialog`). Browser-/Telefon-Zurück ruft `onBack`; ein Dialog über dem Panel
  schließt zuerst. Geht der Host selbst zurück, werden die Einträge still mit abgebaut. Nach einem Ebenenwechsel geht
  der Fokus auf den Titel, wenn er im Panel war.
- **Inhalt** hat in beiden Formen einen festen Innenabstand (seitlich 16 px wie die `peek`-Zusammenfassung, oben
  12 px, unten 16 px); Hosts legen keinen eigenen Rand um `content`.
- **Seitendock:** Breite je Stufe (`w-dock-medium`/`w-dock-wide`), Inhalt scrollt innen, `collapsible` zeigt
  „Einklappen“ im Kopf; eingeklappt eine Leiste mit „Aufklappen“. Ohne Titel, Aktionen, Zurück, Einklappen und
  Schließen hat das Seitendock keinen Kopf (der Inhalt bringt seinen eigenen mit, z. B. Lampdesigner-Lampe mit
  „‹ Galerie“ und `h1`); `ariaLabel` benennt es weiter.
- **Inset:** Ein Sheet meldet seine eingerastete Höhe unten, ein schwebendes Seitendock Breite plus Randabstand
  links/rechts (nicht bei jedem Bild während des Ziehens).

**Kompakt (schmale Breiten):** Im Sheet liegt der Griff auf der Oberkante des Kopfs (keine eigene Zeile, ziehen lässt
sich weiter der ganze Kopf); das spart 12–20 px Chrom, auch bei `peek`. Neu: `meta` je Stapel-Ebene
(`VeitDockStackEntry`), eine gekürzte Zeile unter dem Titel.

## useVeitDockInset

```ts
const { top, right, bottom, left } = useVeitDockInset();
```

Verdeckter Rand der Fläche in px vom nächsten `VeitDockInsetProvider` (setzt `VeitWorkspace`), ohne Provider 0. Je
Seite gilt das größte Panel. `VeitStage` rückt damit seine Overlays ein, `VeitMap` setzt ihn als Kamera-`padding`. Eine
Zeichenfläche als `main` (Brass-Bauplan) nutzt `bottom`, um den gewählten Knoten in den freien Teil zu schwenken.
Die Fläche oben bei `surfaceMode="top"` auf kompakt sieht das Sheet nicht (eigener, leerer Bereich), `main` darunter
schon.

## VeitStage

```tsx
<VeitStage
  topStart={<VeitStagePanel>{name}</VeitStagePanel>}
  topCenter={{ label: t('legend'), content: <VeitLegend … /> }}
  topEnd={<VeitStageButton label={t('sound')} icon={<Volume2 className="size-4" />} />}
  bottomCenter={<VeitTimeScrubber … />}
  bottomEnd={<VeitStageGroup orientation="horizontal">…</VeitStageGroup>}
  tools={<VeitToolbar floating … />}
>
  <Canvas3d />
</VeitStage>
```

| Prop | |
|---|---|
| `topStart`, `topCenter`, `topEnd`, `bottomStart`, `bottomCenter`, `bottomEnd` | Overlay-Plätze; Wert oder `{ content, label, icon? }` (darf zum Knopf zuklappen) |
| `tools` | Werkzeuge mittig am Endrand (senkrecht) |
| `surface` | `stage` (Bühnenfläche `bg-stage`), `map` (Karte zeichnet selbst) oder `none` (reiner Overlay-Rahmen ohne Fläche: durchsichtig, Schrift wie die Umgebung, z. B. über einem Bauplan, der selbst zeichnet) |
| `rounded` | abgerundet mit Linie (Bühne in einer Seite) |
| `children` | die Fläche, füllt den Baustein |
| `locale`, `texts` | `veitStageTexts` |

- Alle Overlays rücken um `useVeitDockInset()`, um `--veit-overlay-inset` und unten um `--veit-action-bar-h`
  (klebende Aktionsleiste) ein (in einem `VeitWorkspace` mit `footer` ist sie 0, siehe oben). Die Ebene der Overlays
  lässt Zeiger durch (`pointer-events-none`), nur die Inhalte fangen; Gesten auf der Fläche bleiben also frei.
- **Passt-Messung je Zeile:** Passen die drei Plätze einer Zeile nicht nebeneinander, klappen Plätze mit `label` zu
  einem Glas-Knopf (der mit der größten Ersparnis zuerst); Tippen zeigt den Inhalt als Feld, Escape oder Tippen
  daneben schließt. Plätze ohne `label` bleiben immer offen.
- Ohne Mitte nehmen die Ecken ihre Breite; mit Mitte teilen sie den Rest gleich, die Mitte bleibt mittig.
- Glas-Bausteine: `VeitStageButton` (rund, 36 px / Touch 44 px, `pressed`), `VeitStageGroup` (eine Glasfläche für
  zusammengehörige Knöpfe, z. B. Zoom ±), `VeitStagePanel` (Text-Feld). Selbst bauen: `bg-glass text-glass-foreground
  border border-glass-border shadow-glass backdrop-blur-glass` (siehe [fundament.md](fundament.md)).

## VeitMap (react-map)

`VeitMap` ist jetzt eine `VeitStage surface="map"`:

| Neu | |
|---|---|
| `navigationControl` | wie bisher `'compass' \| 'zoom-only' \| false`, aber als Glas-Knöpfe oben rechts (Zoom ±, Kompass dreht mit der Karte, Tippen richtet nach Norden aus) statt MapLibre-Steuerelement |
| `locate`, `onLocated` | Knopf „Mein Standort“ (Browser-Standort, fliegt hin) |
| `onBasemapChange` | Knopf „Kartenhintergrund“ öffnet den `BasemapSwitcher` als Glas-Feld (ab zwei Hintergründen) |
| `overlays` | weitere Plätze der Fläche (`topStart` … `bottomEnd`, `tools`); `topEnd` steht vor den Kartenknöpfen |
| `locale`, `texts` | `veitMapTexts` |

Die Karte liest `useVeitDockInset()` und setzt ihn als Kamera-`padding` (`map.setPadding`, bei Änderung mit
`easeTo`, 240 ms). Damit zentrieren `flyTo`/`easeTo` im freien Teil, und `fitBounds` („Alle zeigen“) hält die
Panels frei, ohne eigenes `padding` im Host. `veitMapPadding(inset)` rundet und begrenzt die Werte.

### `frame` (Punkte oder Rahmen zeigen)

```tsx
const mapRef = useRef<VeitMapHandle>(null);
mapRef.current?.frame(markers.map((m) => [m.lng, m.lat]));          // oder [[west, south], [east, north]]
// unter <VeitMap>: const { frame } = useVeitMap();
```

- Hält den verdeckten Rand (Dock, Sheet) **und** einen festen Randabstand von 48 px (`VEIT_MAP_FRAME_MARGIN_PX`) frei,
  damit Marker nicht am Rand kleben. Höchstens Zoom 17 (ein einzelner Punkt); `maxZoom` darf ihn senken.
- **Mit Neigung** (`pitch ≠ 0`, aktuelle oder `options.pitch`): MapLibre rechnet `cameraForBounds` flach; `frame`
  prüft mit einer Kopie der Projektion Ecken und Kantenmitten und zoomt in Schritten von 0,1 heraus, bis alles im
  freien Teil liegt.
- **Padding-Bewegung:** Gleitet die Kamera gerade wegen eines einrastenden Panels (`easeTo` mit `padding`), wartet der
  Sprung, bis die Bewegung fertig ist, statt sie abzubrechen (der letzte Wunsch gilt). Ändert sich der Rand während
  eines `frame`-Sprungs, wird danach mit dem neuen Rand neu gerahmt.
- Optionen (Inhalt): `pitch`, `bearing`, `maxZoom`, `animate: false` (springen). Mit `prefers-reduced-motion` springt
  die Kamera.
- Reine Logik (getestet in `veitMapFrame.test.ts`): `veitMapFramePadding`, `veitMapFrameBounds`,
  `veitMapFrameSamples`, `veitMapFrameFits`, `veitMapFrameZoom`.

## VeitFullscreenView und useVeitWakeLock (`@veit/react-controls`)

Für Arbeitsplätze, an denen das Gerät lange offen bleibt (Kasse, Scanner, Anzeige).

```tsx
const [full, setFull] = useState(false);
<VeitButton onClick={() => setFull(true)}>{t('vollbild')}</VeitButton>
<VeitFullscreenView open={full} onClose={() => setFull(false)} title={t('kasse')} actions={<VeitButton>…</VeitButton>}>
  <Kasse />
</VeitFullscreenView>
```

- `VeitFullscreenView` deckt die ganze Fläche ab (`role="dialog"`, `aria-modal`): Kopf mit Titel, `actions` und
  „Vollbild schließen“ (sichere Zonen oben/seitlich), darunter der Inhalt (scrollt selbst, unten Abstand zum
  Home-Balken). Beim Öffnen schaltet sie das Browser-Vollbild für die ganze Seite ein, wenn möglich (Dialoge und
  Auswahllisten darin bleiben sichtbar), und hält den Bildschirm wach. Escape schließt (Escape in einem Dialog darin
  nicht); verlässt der Nutzer nur das Browser-Vollbild, bleibt die Ansicht offen. Beim Schließen endet das Vollbild,
  der Fokus geht zurück. Texte: `veitFullscreenTexts` (`close`).
- `useVeitWakeLock(active)` → `{ supported, locked }`: Screen Wake Lock, solange `active`; die Sperre endet, wenn die
  Seite verdeckt wird, und wird beim Zurückkehren neu angefordert. Ohne Unterstützung oder bei Ablehnung passiert
  nichts. Reine Logik: `veitWakeLockSupported`, `veitWakeLockWanted` (Tests in `veitWakeLock.test.ts`).
