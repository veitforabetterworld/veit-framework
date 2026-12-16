# Raster, Karten, Kennzahlen

`VeitGrid`, `VeitPanelCard` und `VeitStatTile` aus `@veit/react-controls`. Maße, Spalten, Abstände und Hover-Verhalten
legt das Framework fest (Grundregel 6); Props gibt es für Inhalt und Bedeutung. Tokens und Messung:
[fundament.md](fundament.md).

## `VeitGrid`

Ein Raster für alles, was in Spalten steht: Karten, Kacheln, Kennzahlen, Auswahl, Begleitkarten. Ersetzt die
Wünsche VeitCardGrid, VeitStatGrid, VeitColumns und WizardChoiceTileGroup.

```tsx
<VeitGrid item="media" as="ul" ariaLabel={t('lamps')} busy={loading}>
  <VeitPanelCard variant="add" link={<Link to="/neu" />} />
  {lamps.map((lamp) => <VeitPanelCard key={lamp.id} … />)}
</VeitGrid>

<VeitGrid item="tile">
  <VeitGrid.Item span={2}><VeitPanelCard … /></VeitGrid.Item>
  <VeitPanelCard … />
  <VeitGrid.Item span="full"><h2>…</h2></VeitGrid.Item>
</VeitGrid>
```

| Prop | |
|---|---|
| `item` | `choice` · `choice-icon` · `stat` · `tile` · `card` · `media` · `companion` (Pflicht) |
| `as` | `div` (Standard), `ul`, `ol`. Bei Listen wird jedes Kind zu einem `li`. |
| `ariaLabel`, `busy` | `aria-label`, `aria-busy` (lädt nach) |
| `className` | nur für die Platzierung (Abstand nach außen) |

`VeitGrid.Item` (auch `VeitGridItem`): `span={1 | 2 | 'full'}`. `2` wird bei nur einer Spalte zu `1` (sonst entstünde
eine Zusatzspalte), `full` nimmt immer die ganze Zeile.

Es gibt **keine** Props für Mindestbreite, Spaltenzahl oder Abstand. Je `item`:

| `item` | Mindestbreite kompakt / mittel / breit | max. Spalten | Abstand | Für |
|---|---|---|---|---|
| `choice` | 10 / 11 / 12 rem | 4 | 0,75 rem | `WizardChoiceTile`, Auswahlkacheln |
| `choice-icon` | 4 / 4,5 / 5 rem | 8 | 0,5 rem | schmale Symbol-Kacheln (`WizardChoiceTile layout="stack-center"`: Symbol + Wort), 4 Spalten auch im 336-px-Inspector |
| `stat` | 9 / 10 / 11 rem | 7 | 0,75 rem | `VeitStatTile` |
| `tile` | 9 / 10 / 11 rem | 8 | 0,75 rem | App-, Tool- und Dienste-Kacheln (375 px: 2 Spalten) |
| `card` | 15 / 16 / 18 rem | 4 | 1 rem | klickbare Karten, Tarife, Gutscheine, Bibliothek |
| `media` | 9,5 / 12,5 / 13,25 rem | 6 | 1 rem | Karten mit Bild (Lampen-Galerie 2 / 3 / 5, Brass-Vorlagen) |
| `companion` | 18 / 20 / 22 rem | 2 | 1 rem | Begleitkarten, Hero-Kennzahlen, Einstellungen in zwei Spalten |

### Verhalten

- **Spalten aus der Breite:** `repeat(auto-fill, …)` mit der Mindestbreite der Art, gedeckelt auf die Höchstzahl.
  Die Stufe (kompakt < 700 px ≤ mittel < 1100 px ≤ breit) wählt per Container-Query die Mindestbreite; das Raster
  misst also seinen Container, nicht den Viewport. Wenige Kinder bleiben in ihrer Spaltenbreite (leere Spuren rechts).
- **Gemessene Spaltenzahl:** Ein `ResizeObserver` rechnet dieselbe Spaltenzahl in JS nach (`veitGridColumns`, Werte aus
  den Custom Properties). Sie steht über `useVeitGrid()` den Kindern zur Verfügung (`span`, `VeitPanelCard
  layout="auto"`). Vor der ersten Messung ist sie `null` (wie eine Spalte).
- Felder sind `min-w-0` und strecken ihr Kind auf die Zeilenhöhe; Karten einer Zeile sind gleich hoch.

Reine Funktionen (getestet in `veitGridLogic.test.ts`, auch gegen die Werte in `theme.css`): `veitGridColumns(width,
{ min, max, gap })`, `veitGridSpan(span, columns)`, `veitGridStage(width)` (ohne Hysterese, wie die
Container-Queries), `readVeitGridMetrics(item, width, read, remPx?)`, `parseVeitCssLength(value, remPx?)`,
`VEIT_GRID_ITEM_KINDS`.

## `VeitPanelCard`

Klickbare Karte: Bild oder Icon, Titel, Beschreibung, Meta, Abzeichen, Aktionen, Farbband, Zeile oder Stapel und die
„+ Neu“-Karte.

```tsx
// Lampdesigner: Lampe auf der Bühne mit Abzeichen über dem Bild
<VeitPanelCard
  link={<Link to={`/lampe/${lamp.id}`} />}
  title={lamp.name}
  badges={lamp.remix_of ? <GitFork className="size-3.5" aria-label={t('remix')} /> : undefined}
  media={{ src: lamp.preview_url, alt: tf('previewOf', { name: lamp.name }), aspect: '4/3', surface: 'stage',
           fallback: <Placeholder /> }}
  mediaBadges={lamp.hidden ? <VeitStatusBadge variant="warning">{t('hidden')}</VeitStatusBadge> : undefined}
  meta={<><span>{tf('byAuthor', { name })}</span><StarDisplay … /></>}
/>

// scanGut: Shop-Band, Guthaben als Titel
<VeitPanelCard
  link={<Link to={`/gutschein/${v.id}`} />}
  ariaLabel={`${v.shop}, ${amount}`}
  band={{ className: 'bg-shop-rewe text-shop-rewe-foreground', content: <><span className="flex-1">{v.shop}</span><VeitStatusBadge>{t('exchange')}</VeitStatusBadge></> }}
  title={amount}
  meta={<span className="font-mono">…{v.last4}</span>}
/>

// „+ Neu“
<VeitPanelCard variant="add" link={<Link to="/neu" />} description={t('designOwn')} />
```

| Prop | |
|---|---|
| `title` | Titel; bei `link`/`onClick` der Name des Links bzw. Knopfs. Ohne `title` (und nicht `add`) ist die Karte die alte `.card`-Hülle um `children`. |
| `link` \| `onClick` | Link-Element (`<Link to="…" />`, `<a href="…" />`, bekommt Klassen und Titel) oder Klick. Ohne beides ist die Karte nicht klickbar. |
| `description` | bis zwei Zeilen, gedämpft |
| `meta` | Fußzeile links (Autor, Datum, Bewertung) |
| `badges` | rechts neben dem Titel |
| `actions` | Fußzeile rechts; Klicks darauf öffnen die Karte nicht |
| `media` | `{ src?, alt, aspect: '1/1' \| '4/3' \| '16/9', surface: 'card' \| 'stage', fallback? }` |
| `mediaBadges` | über dem Bild oben links |
| `band` | Klasse aus den App-Tokens (`'bg-shop-rewe'`) für einen schmalen Streifen, oder `{ className, content }` für ein Band mit Inhalt (siehe unten) |
| `leading` | Icon oder Logo vor dem Titel (statt Bild) |
| `layout` | `stack` (Standard, Bild oben), `row` (Bild links, 7 rem = 112 px), `auto` (Zeile in einspaltigem `VeitGrid`, sonst Stapel) |
| `variant` | `default`, `add` (gestrichelt, Plus, Titel Standard „Neu“/„New“) |
| `headingLevel` | Ebene des Titels, 2–4 (Standard 3) |
| `ariaLabel` | Name des Links, wenn der Titel allein nicht reicht |
| `locale`, `texts` | Texte (`veitPanelCardTexts`: `add`) |
| `children` | weiterer Inhalt unter der Beschreibung |
| `className` | nur Platzierung |
| `hover` | **veraltet**, nur für die alte Hülle (`card-hover`) |

### Verhalten

- **Ein Link, ganze Fläche:** Der Titel ist der Link bzw. Knopf und deckt per Pseudo-Element die ganze Karte ab.
  Screenreader hören nur den Titel (oder `ariaLabel`), nicht den ganzen Karteninhalt. Der Fokusring liegt innen auf
  der Karte. `actions` liegen darüber und bleiben eigenständig bedienbar.
- **Hover nur mit Zeigegerät:** Rahmen in Primärfarbe, Schatten, leichtes Anheben, Zoom des Bildes; auf Touch nichts
  davon. Anheben und Zoom entfallen bei `prefers-reduced-motion`.
- **Band mit Inhalt:** trägt den Namen (Shop, Familie); der Titel ist dann der Hauptwert der Karte und groß gesetzt
  (z. B. das Guthaben). Farbe und Kontrast kommen aus der App-Klasse.
- **Fußzeile:** Meta links, Aktionen rechts; unter 13 rem Kartenbreite (Container-Query `@max-card-tight:`, Token
  `--container-card-tight`) stehen sie untereinander.
- **`layout="auto"`** liest die Spaltenzahl des umgebenden `VeitGrid`: bei einer Spalte wird die Karte zur Zeile mit
  Bild links (auf dem Handy passen so mehr Karten auf einen Schirm), sonst gestapelt.
- Der Titel kürzt sich mit „…“ auf eine Zeile.

## `VeitStatTile`

Eine Kennzahl, im `VeitGrid item="stat"` (Hero-Werte auch in `companion`).

```tsx
<VeitGrid item="stat">
  <VeitStatTile label={t('balance')} value={12480.2} format={{ style: 'currency', currency: 'EUR' }} locale={locale}
    delta={{ value: '+4,2 %', direction: 'up', tone: 'success' }} />
  <VeitStatTile label={t('gauge')} value={312} unit="cm" tone="warning" sparkline={<Sparkline … />}
    badge={<VeitStatusBadge variant="warning">{t('level1')}</VeitStatusBadge>} />
</VeitGrid>
<VeitStatTile size="lg" tone="danger" label={t('gauge')} value={687} unit="cm" hint={t('asOf', { time })} />
```

| Prop | |
|---|---|
| `label` | Bezeichnung |
| `value` | Zahl (mit `format`/`locale` geschrieben) oder Text |
| `format` | `Intl.NumberFormatOptions`, z. B. Währung |
| `compactValue` | Kurzform eines Text-Werts |
| `unit` | Einheit hinter dem Wert |
| `delta` | `{ value, direction: 'up' \| 'down' \| 'flat', tone? }`; Pfeil plus Text, Screenreader hören die Richtung |
| `tone` | `default` · `info` · `success` · `warning` · `danger`: färbt den Wert, bei `lg` auch Rahmen und Fläche |
| `hint` | Erklärung unter dem Wert (Stand, Quelle); bricht um, auch innerhalb langer Wörter (Silbentrennung nach `lang`) |
| `badge` | rechts neben dem Label |
| `sparkline` | kleiner Verlauf (`h-8`, volle Breite); die Zeichnung kommt vom Host |
| `size` | `sm` (dichte Raster), `md` (Standard), `lg` (Hero-Wert mit Rahmen in `tone`) |
| `onClick`, `pressed` | Kachel als Filter: die ganze Kachel ist ein Knopf; mit `pressed` ein Umschalter (`aria-pressed`, Rahmen in der Primärfarbe) |
| `locale`, `texts` | Texte (`veitStatTileTexts`: `up`, `down`, `flat`) |

### Verhalten

- **Wert kürzt sich nur, wenn er nicht passt** (Passt-Messung `useVeitFit`): `12.480,20 €` → `12.480 €` →
  `12,5 Tsd. €`. Gekürzt steht der volle Wert im Tooltip und für Screenreader. Deutsch kürzt Tausender mit „Tsd.“
  (CLDR tut das in der kurzen Form nicht), ab Million wie CLDR („Mio.“, „Mrd.“); Englisch `4.8K`, `1.3M`.
- Die Kachel ist eine Gruppe (`role="group"`), benannt nach dem Label.

Reine Funktionen (getestet in `veitStatTileLogic.test.ts`): `formatVeitStatValue(value, locale?, format?)` (Schreibweisen
vom längsten zum kürzesten), `formatVeitCompactNumber(value, locale?, format?)`.

**Kompakt (schmale Breiten):** `size="lg"` hat auf bekannter kompakter Stufe 16 px statt 20 px Innenabstand
(`veitStatTilePadding`).