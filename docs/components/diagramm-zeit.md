# Diagramm und Zeit

Fachbausteine in `@veit/react-controls` für Diagramme, Karten-Legenden und Zeitregler (Komponenten 40–42 des
Komponentenplans). Reine Logik (Darstellung je Stufe, Höhe, Marken, Tastatur, Abspielen, Zeigerposition) liegt in
`veitChart.ts` und `veitTimeScrubberLogic.ts` mit Tests (`veitChartTime.test.ts`, `pnpm --filter @veit/react-controls test`).
Texte kommen über `texts` (de/en-Standard, `locale` wählt).

Feste Werte (Grundregel 6, nicht per Prop änderbar):

| Wert | Konstante / Token | |
|---|---|---|
| 4:3 / 16:8 / 16:7 | `VEIT_CHART_ASPECT` | Seitenverhältnis je Stufe, wenn der Host kein `aspect` nennt |
| 48 px | `VEIT_CHART_MIN_HEIGHT_PX` | kleinste Zeichenhöhe (Sparkline) |
| `100dvh − 11rem` | `--veit-chart-fullscreen` (`h-chart-fullscreen`) | Höhe der Zeichnung im Vollbild-Dialog |
| 600 ms, 1500 ms | `VEIT_TIME_SCRUBBER_FRAME_MS`, `VEIT_TIME_SCRUBBER_END_HOLD_MS` | Abspielen: je Bild, letztes Bild |
| 35rem | `--veit-time-scrubber-max` (`max-w-time-scrubber`) | höchste Breite des Zeitreglers |
| 13.75rem | `--veit-legend-overlay` (`w-legend-overlay`) | Breite der Legende als Overlay |

## VeitLegend

Eine Legende für Karten und Diagramme (K9, statt `VeitMapLegend`).

```tsx
<VeitLegend
  title={t('gauges')}
  items={[
    { label: t('live'), swatch: 'dot', colorClass: 'text-band-0' },
    { label: t('alert'), swatch: 'ring', colorClass: 'text-band-2' },
    { label: t('forecast'), swatch: 'dash', colorClass: 'text-series-forecast' },
  ]}
/>
<VeitLegend title={t('rainRate')} unit="mm/h" ramp={{ stops: ['bg-rain-1', 'bg-rain-2', 'bg-rain-3'], labels: ['0,1', '5', '50'] }} />
<VeitLegend collapsible title={t('depth')} unit="m" ramp={{ stops: ['bg-depth-ramp'], labels: ['0', '1', '2+'] }} />
```

| Prop | |
|---|---|
| `title`, `unit` | Überschrift; Einheit in Klammern dahinter |
| `items` | `{ label, swatch, colorClass, detail? }`; `swatch`: `dot`, `ring`, `square`, `line`, `dash`, `area` |
| `ramp` | `{ stops, labels }`: je Stufe eine Hintergrund-Klasse (oder eine Verlaufs-Klasse für eine stufenlose Skala), Beschriftungen gleichmäßig verteilt |
| `collapsible` | Glas-Overlay für `VeitStage`/Karte, Titel klappt auf und zu |
| `ariaLabel`, `locale`, `texts` | Name ohne Titel; `legend`, `showLegend`, `hideLegend` |

- **Farben** kommen als Textfarb-Klasse aus dem Theme (`text-series-observed`, `text-band-1`, `text-primary`); alle
  Muster zeichnen in `currentColor`. Keine Farbwerte im TS.
- `detail` steht gedämpft hinter dem Namen, z. B. „rechte Achse, m³/s“ für die Serie, die auf kompakter Stufe ihre
  zweite Achse verliert.
- **Im Panel**: Zeile, die umbricht; kein eigener Rahmen (Grundregel 2).
- **`collapsible`**: Glas-Kasten (`bg-glass`, 13.75rem). Auf kompakter Stufe (aus dem umgebenden
  `VeitContainerStageProvider`, z. B. `VeitStage`/`VeitWorkspace`) startet er zu und zeigt nur den Titel, sonst offen.
  Knopf mit `aria-expanded`, Trefferfläche 44 px bei Touch.
- `VeitLegendItems` (Einträge allein, `look="row|list|chips"`) und `VeitLegendSwatchMark` (ein Muster) für eigene
  Listen, z. B. Zeilen in einer `VeitDescriptionList`.

## VeitChartFrame

Rahmen um ein Diagramm (Komponente 40). **Die Zeichnung bleibt beim Host** (SVG, Canvas, Bibliothek): Er bekommt die
gemessene Fläche und weiß je Stufe, wie er zeichnen soll.

```tsx
<VeitPanel>
  <VeitChartFrame
    title={t('waterLevel')}
    caption={t('waterLevelHint')}
    tools={<>{rangeTabs}{parameterTabs}</>}
    period={{ label: rangeLabel, onPrev: earlier, onNext: later, canNext: !atNow }}
    readout={<><span>{time}</span><b className="text-base text-foreground">{value}</b><span>{forecast}</span></>}
    legend={[
      { label: t('measured'), swatch: 'line', colorClass: 'text-series-observed' },
      { label: t('forecast'), swatch: 'dash', colorClass: 'text-series-forecast' },
      ...(simulation ? [{ label: t('simulation'), swatch: 'area', colorClass: 'text-primary', detail: t('rightAxis') }] : []),
    ]}
  >
    {({ width, height, layout }) => <Hydrograph width={width} height={height} layout={layout} />}
  </VeitChartFrame>
</VeitPanel>
```

| Prop | |
|---|---|
| `title`, `caption`, `headingLevel` | Kopf (Standard `h3`); ohne `title` `ariaLabel` setzen |
| `tools` | Werkzeuge über der Zeichnung: Zeitraum, Parameter (`VeitTabBar variant="segmented"`) |
| `period` | `{ label?, onPrev?, onNext?, canPrev?, canNext? }`: Knöpfe ‹ › neben den Werkzeugen und **Wischen** über die Zeichnung (`useVeitSwipe`) |
| `readout` | Ablesezeile über der Zeichnung (`aria-live`) |
| `legend` | `VeitLegend`-Einträge unter der Zeichnung |
| `aspect` | `{ compact?, medium?, wide? }` als Breite / Höhe, Standard 4:3 / 16:8 / 16:7 |
| `fullscreen` | Vollbild-Knopf auf kompakter Stufe (Standard an) |
| `onExpand` | eigene Vergrößerung (z. B. Detailseite) statt des Dialogs; Knopf dann auf jeder Stufe |
| `children` | `({ width, height, compact, stage, fullscreen, layout }) => ReactNode` |

Gemessen wird der **eigene Container** (`useVeitContainerStage`), die Höhe folgt aus Breite und Seitenverhältnis. Vor
der ersten Messung zeichnet der Rahmen nichts. `layout` (`resolveVeitChartLayout(stage)`) sagt dem Host:

| | kompakt (< 700 px) | mittel, breit |
|---|---|---|
| `yLabels` | `inside`: über der Gitterlinie in der Zeichnung | `outside` |
| `xTickStep` | `2`: jede zweite Marke (`veitChartTicks(ticks, step)` behält Anfang und Ende) | `1` |
| `secondaryAxis` | `false`: Serie ohne Achse, als Legendenzeile mit `detail` | `true` |
| `tooltip` | `readout`: kein schwebender Tooltip, Wert in der Ablesezeile | `hover` |
| `legend` | `chips` (Rahmen setzt das selbst um) | `row` |

- **Vollbild** (Nutzerentscheidung Frage 8): auf kompakter Stufe ein Knopf rechts im Kopf. Er öffnet einen
  `VeitOverlayDialog` mit Werkzeugen, Ablesezeile, Zeichnung (füllt `h-chart-fullscreen`, eigene Stufe im Dialog) und
  Legende. Im Hochformat steht „Gerät quer halten für mehr Platz“ darüber; wo der Browser es erlaubt, dreht der
  Dialog selbst ins Querformat (`screen.orientation.lock`, beim Schließen frei). Die Render-Funktion läuft dann ein
  zweites Mal mit `fullscreen: true`.
- **Wischen**: Mit `period` folgt die Zeichnung auf Touch/Stift dem Finger und schaltet zum vorherigen/nächsten
  Zeitraum (Schwellen und Rückfederung aus `useVeitSwipe`, siehe [gesten.md](gesten.md)); senkrechtes Scrollen hat
  Vorrang, die Maus nimmt die Knöpfe. Eine Zeichnung, die selbst waagrecht zieht (Ablesen per Finger), markiert diese
  Fläche mit `data-veit-swipe-ignore` oder lässt `period` weg.
- Kein eigener Rahmen (Grundregel 2): in ein `VeitPanel` setzen. Steht der Titel schon im Panel-Kopf, `title`
  weglassen und `ariaLabel` setzen.
- Sparkline in einer Kachel: ohne `title`, mit `aspect={{ compact: 6, medium: 6, wide: 6 }}` und `fullscreen={false}`.

**Kompakt (schmale Breiten):** Ohne `title` und `caption` bekommt der Vollbild-/Vergrößern-Knopf keine eigene Zeile: er
steht am Ende der Werkzeugzeile, sonst neben der Ablesezeile (`veitChartExpandPlacement`).

## VeitTimeScrubber

Zeitregler für Radar- und Temperaturbilder (Komponente 42): Hochwasserdienst Karte (Regenradar), Admin
Regenradar/Temperatur.

```tsx
<VeitTimeScrubber
  frames={frames}                       // [{ time, kind: 'observed' | 'forecast' }]
  index={index}
  onIndexChange={setIndex}
  playing={playing}
  onPlayingChange={setPlaying}
  live={index === liveIndex}
  onLive={() => setIndex(liveIndex)}
  formatTime={(time, { compact }) => formatRadarTime(time, compact)}
/>
```

| Prop | |
|---|---|
| `frames`, `index`, `onIndexChange` | Bilder und aktuelles Bild (kontrolliert) |
| `playing`, `onPlayingChange` | Abspielen (ohne `onPlayingChange` kein Abspiel-Knopf); der Regler schaltet selbst weiter |
| `live`, `onLive` | Knopf „Live“ (gedrückt, wenn `live`); ohne `onLive` kein Knopf |
| `formatTime(time, { compact })` | Zeit als Text; `compact` ohne Datum |
| `ariaLabel`, `locale`, `texts` | `timeline`, `previous`, `next`, `play`, `pause`, `live`, `now`, `observed`, `forecast` |

- **Zeit und Art immer sichtbar** (Passt-Messung mit `useVeitFit`): lange Zeit · Art, sonst kurze Zeit · Art, sonst
  kurze Zeit und darunter die Art. Die Art wird nie abgeschnitten.
- **Spur**: ein Strich je Bild, Vorhersage in `series-forecast`; Knopf auf dem aktuellen Bild; darunter erstes Bild,
  „jetzt“ (wenn es Vorhersage gibt) und letztes Bild mit „Vorhersage“. Die Spur ist ein `role="slider"` mit
  `aria-valuetext` („Mi 10.12. · 14:35 · Beobachtung“). Ziehen und Tippen wählen das Bild (`touch-none` nur auf der
  Spur), Trefferhöhe 44 px bei Touch.
- **Tastatur** auf der Spur: ←/→ ein Bild, Bild ↑/↓ fünf, Pos1/Ende, Leertaste spielt/hält an.
- **Abspielen**: 600 ms je Bild, das letzte steht 1,5 s, dann von vorn. Zurück, Weiter, Tippen oder Tastatur halten das
  Abspielen an. Während des Abspielens schweigt die Zeitzeile für Screenreader (`aria-live="off"`).
- **Optik**: Glas (`bg-glass`, `shadow-glass`), höchstens 35rem breit. Die Lage (unten Mitte 480–560 px, kompakt volle
  Breite über dem Sheet-Peek) bestimmt der Overlay-Platz von `VeitStage`, nicht der Regler.
