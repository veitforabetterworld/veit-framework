# Gesten

Bausteine in `@veit/react-dnd` für Flächen, die Gesten selbst auswerten, und für das Wischen zum Nachbarn. Beide
folgen derselben Aufteilung: Die Erkennung (Tippen, Halten, Ziehen, Zoomen, Wischen, Richtung, Schwellen) ist ein
reiner Zustandsautomat mit Tests (`veitCanvasGestures.ts`, `veitSwipe.ts`, `pnpm --filter @veit/react-dnd test`);
die Hooks binden nur Pointer-Events daran.

**Feste Werte (Grundregel 6, nicht per Prop änderbar)** in `constants.ts`:

| Wert | Konstante | |
|---|---|---|
| 280 ms | `VEIT_DND_TOUCH_DELAY_MS` | Touch: Halten bis zum Anheben (wie Sortierlisten) |
| 8 px | `VEIT_DND_TOUCH_TOLERANCE_PX` | Touch: erlaubte Bewegung beim Halten und vor dem Schieben |
| 4 px | `VEIT_GESTURE_POINTER_DRAG_PX` | Maus/Stift: Ziehen statt Klick |
| 32 px, 14 px/Bild | `VEIT_GESTURE_EDGE_PX`, `VEIT_GESTURE_EDGE_SPEED_PX` | Rand-Schwenk beim Ziehen |
| 0,2 … 4 | `VEIT_GESTURE_MIN_ZOOM`, `VEIT_GESTURE_MAX_ZOOM` | Zoom, wenn der Host keine Grenzen nennt |
| 10 px, 1,2 | `VEIT_SWIPE_SLOP_PX`, `VEIT_SWIPE_AXIS_RATIO` | Wischen: Richtungsentscheidung |
| 80 px / 35 % | `VEIT_SWIPE_COMMIT_PX`, `VEIT_SWIPE_COMMIT_RATIO` | Wischen: Strecke zum Weiterschalten |
| 0,4 px/ms ab 24 px | `VEIT_SWIPE_FLING_PX_PER_MS`, `VEIT_SWIPE_FLING_MIN_PX` | Wischen: schneller Wisch |
| 25 %, 200 ms | `VEIT_SWIPE_RESISTANCE`, `VEIT_SWIPE_SPRING_MS` | Gummiband ohne Nachbarn, Rückfederung |

## useVeitCanvasGestures

Gesten einer Fläche: Bauplan, Whiteboard, Karte mit eigenen Objekten, Schnitt mit Griffpunkten.

```ts
const { bind, dragging, lifted, toScreen, toWorld } = useVeitCanvasGestures<Target>({
  ref, view, onViewChange, hitTest, onTap, onDragStart, onDrag, onDragEnd, onContext,
  minZoom, maxZoom, multiSelect, mode, // mode: 'surface' (Standard) | 'handles'
});
```

- `view` `{ x, y, zoom }` ist kontrolliert: Bildschirm = Welt × `zoom` + (`x`, `y`). `onViewChange` bekommt jede
  neue Ansicht (Schieben, Zoomen, Rand-Schwenk).
- `hitTest(point, screen, pointerType)` liefert das Ziel an einem Weltpunkt (Knoten, Anschluss, Kabel, Griff) oder
  `null`. Trefferflächen auf dem Schirm (z. B. Anschluss 22 px Radius unabhängig vom Zoom) rechnet der Host mit
  `screen` bzw. `toScreen`.
- Rückrufe bekommen Weltpunkte: `onTap(target | null, { point, screen, pointerType, additive })`,
  `onDragStart/onDrag(target, { point, start, delta, … })`, `onDragEnd(target, { …, cancelled })`,
  `onContext(target | null, { point, screen, pointerType })`.
- `dragging` ist das gezogene Ziel, `lifted` das per Touch angehobene (zum Anheben-Zeichnen, z. B. Schatten).
- `toScreen`/`toWorld` rechnen mit der Ansicht des aktuellen Renders (für Overlays und Griffe).
- `bind` auf die Fläche spreaden (Pointer-Handler, `className` mit `touch-action`). Der Hook setzt `touch-action`
  zusätzlich direkt am Element, damit es auch ohne `@source` auf `@veit/react-dnd` in Tailwind wirkt. Das Mausrad
  hängt er selbst an `ref` (nicht passiv).

| Eingabe | Verhalten |
|---|---|
| Touch, Tippen | `onTap(Ziel)`; auf leerer Fläche `onTap(null)` (Auswahl aufheben) |
| Touch, ein Finger ziehen | schiebt immer die Ansicht, auch über einem Ziel |
| Touch, Halten 280 ms | hebt das Ziel an (`lifted`, kurzes Vibrieren); danach zieht der Finger es. Loslassen ohne Bewegung = Tippen |
| Touch, zwei Finger | zoomen um die Mitte und schieben; bricht ein Anheben ab. Bleibt ein Finger, schiebt er weiter |
| Maus/Stift | direkt: Ziel ab 4 px ziehen, leere Fläche ziehen schiebt, Klick = Tippen; Umschalt/Strg/Cmd = `additive` |
| Mausrad | zoomt um den Zeiger (nur `surface`) |
| Rechtsklick, Doppelklick | `onContext` (Maus/Stift); auf Touch unterdrückt der Hook das Kontextmenü des Browsers |
| Ziehen in den Rand (32 px) | die Ansicht schwenkt mit, `onDrag` meldet den neuen Weltpunkt |
| `multiSelect` | jedes Tippen ist `additive` (sichtbarer Knopf „Mehrfachauswahl“ als Tipp-Weg) |

**`touch-action`** (Ursache des Brass-Fehlers: `touch-none` auf einer ganzen Fläche in einem Scroll-Container):

- `mode="surface"`: Die Fläche bekommt `touch-none` nur, wenn kein Vorfahre tatsächlich scrollt (geprüft beim
  Einhängen und bei jeder Größenänderung). Liegt sie doch in einem scrollenden Container, fällt sie auf `touch-pan-y`
  zurück, damit die Seite bedienbar bleibt. Die Fläche gehört deshalb in einen Bereich, der den Rest des Schirms
  füllt (`VeitWorkspace`, `VeitStage`), nicht in eine Scroll-Liste.
- `mode="handles"`: Die Fläche ist `touch-pan-y` und scrollt mit der Seite; nur Griffe fangen. Griffe bekommen
  `VEIT_GESTURE_HANDLE_CLASS` (`touch-none`) und 44 px Trefferfläche. Touch auf einem Griff zieht sofort (kein Halten),
  Touch daneben gehört dem Browser; kein Zoom, kein Mausrad. Weil Chromium `touch-action` an SVG-Elementen (`<circle>`)
  nicht auswertet, ruft der Hook zusätzlich bei einem `touchstart` auf einem Griff (laut `hitTest`) `preventDefault`;
  so scrollt die Seite auch bei SVG-Griffen nicht mit.

Beispiel (Bauplan):

```tsx
const ref = useRef<HTMLDivElement>(null);
const [view, setView] = useState({ x: 0, y: 0, zoom: 1 });
const gestures = useVeitCanvasGestures<GraphHit>({
  ref,
  view,
  onViewChange: setView,
  hitTest: (point, screen) => graph.hit(point, { portRadius: 22 / view.zoom }),
  onTap: (hit, { additive }) => select(hit, additive),
  onDrag: (hit, { delta }) => hit.kind === 'node' && moveNode(hit.id, delta),
  onDragEnd: (hit, { cancelled }) => (cancelled ? revert() : commit()),
  onContext: (_hit, { point }) => openAddPart(point),
  multiSelect,
});
return <div ref={ref} {...gestures.bind} className={`${gestures.bind.className} h-full`}>…</div>;
```

Schnitt mit Griffen in einer scrollenden Seite:

```tsx
const gestures = useVeitCanvasGestures<number>({ ref, view, hitTest: handleAt, onDrag: moveHandle, mode: 'handles' });
<svg ref={ref} {...gestures.bind}>
  {handles.map((h) => <circle key={h.id} className={VEIT_GESTURE_HANDLE_CLASS} r={22} … />)}
</svg>
```

## useVeitSwipe

Ein Wisch-Muster für alle Dienste: waagrecht wischen = vor/zurück zum Nachbarn (Monat/Woche/Tag im Kalender,
Reiterinhalt, Schritte, nächster Gutschein, Zeitraum).

```ts
const { bind, offset } = useVeitSwipe({ ref, onPrev, onNext, canPrev, canNext });
```

- Nur Touch und Stift; die Maus nutzt die sichtbaren Knöpfe (vor/zurück bleibt immer zusätzlich als Knopf).
- Senkrechtes Scrollen hat Vorrang: `bind.className` ist `touch-pan-y`, der Browser scrollt senkrecht. Erst nach
  10 px klar waagrechter Bewegung (|dx| > 1,2 × |dy|) folgt der Inhalt; Gleichstand gilt als Scrollen.
- Der Hook verschiebt `ref` selbst (`transform`) ab dem Entscheidungspunkt, also ohne Sprung. Das Elternelement
  sollte `overflow-hidden` haben. `offset` meldet die Verschiebung je Bild (z. B. für einen Randhinweis).
- Weiterschalten beim Loslassen ab 80 px (höchstens 35 % der Breite) oder bei schnellem Wisch (0,4 px/ms ab 24 px);
  nach rechts `onPrev`, nach links `onNext`. Sonst federt der Inhalt in 200 ms zurück (ohne Animation bei
  `prefers-reduced-motion`).
- `canPrev`/`canNext` (Standard: Rückruf vorhanden): ohne Nachbarn folgt der Inhalt nur zu 25 % (Gummiband) und
  schaltet nicht.
- Ein zweiter Finger bricht ab. Kein Start auf Eingabefeldern, Reglern (`role="slider"`), editierbarem Text und
  Elementen mit `data-veit-swipe-ignore` (z. B. eine waagrecht scrollende Tabelle). Waagrecht scrollende Kinder
  behalten ihr Scrollen (der Browser bricht das Wischen dann ab).
- **Scroll-Container im Wischbereich brauchen selbst `touch-pan-y`** (auch `overflow-y-auto` und `overflow-auto`). Der
  Browser wertet `touch-action` nur bis zum nächsten Scroll-Container aus; ohne die Klasse übernimmt Chrome auf
  Android die waagrechte Geste dort selbst (`pointercancel`), und das Wischen geht nicht.
- Nach einem Wisch wird der folgende Klick geschluckt (kein versehentliches Öffnen eines Eintrags).

```tsx
const ref = useRef<HTMLDivElement>(null);
const swipe = useVeitSwipe({ ref, onPrev: previousMonth, onNext: nextMonth });
<div className="overflow-hidden">
  <div ref={ref} {...swipe.bind}>{month}</div>
</div>
```

Fest eingebaut ist es in `VeitStepperSwipeArea` (Schritte, siehe [formular.md](formular.md)); kommen sollen
`VeitTabBar` (Reiterinhalt), `VeitSplitView` kompakt (Detail) und die Zeitraum-Navigation von `VeitFilterBar`
(Komponentenplan 47). Diese Bausteine nutzen den Hook, Hosts brauchen ihn nur für eigene Ansichten wie den Kalender.

## useVeitLongPress

```tsx
const longPress = useVeitLongPress(() => startSelection(id)); // null ohne Callback
<button {...(longPress ?? {})} onClick={open}>…</button>
```

Langes Drücken mit Finger oder Stift (die Maus nicht): nach `VEIT_LONG_PRESS_MS` (500 ms) ohne Bewegung über
`VEIT_DND_TOUCH_TOLERANCE_PX` hinaus (sonst scrollt der Finger). Der Klick danach wird geschluckt, das Kontextmenü des
Browsers unterdrückt. Reine Logik: `veitLongPressArmed(pointerType)`, `veitLongPressMoved(start, point, tolerance)`
(getestet). Eingebaut in `VeitListItem onLongPress`.
