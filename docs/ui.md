# Oberfläche

Alle Apps haben eine Oberfläche in React Native: dieselben Dateien laufen in der Android-App und über `react-native-web`
im Browser. Es gibt kein CSS, kein Tailwind und keine zweite Fassung für die Webseite.

## Einbinden

```ts
// vite.config.ts
import { veitUi } from '@veit/ui/vite';
export default defineConfig({ plugins: [react(), veitUi({ themeColors: { light: '#faf8f5', dark: '#1b1e21' } })] });
```

Start, Seiten und Anmeldung kommen aus `@veit/app` ([app.md](app.md)), das auch `VeitUiProvider` einsetzt.

`brand` nennt je Darstellung nur die abweichenden Farben, dazu `radius` und `fontFamily`. Farbwerte stehen nirgends sonst:
Bausteine nehmen `tone` oder lesen `useVeitTheme().colors`. Abstände kommen aus `SPACE`.

## Regeln

- **Gemessen wird die Fläche, nicht das Fenster.** `useVeitStage()` liefert `compact`, `medium` oder `wide` der
  Umgebung; eine Seitenleiste am Bildschirm verhält sich wie ein Handy.
- **Zurück schließt.** Popups und Panels reagieren von selbst auf die Zurück-Taste und auf „Zurück“ im Browser.
- **Unterschiede zwischen App und Browser** stehen in `name.ts` und `name.native.ts`, nie als zweite Komponente.
- **Fehlt ein Baustein**, kommt er in `@veit/ui`, nicht in die App.
- Reine Logik liegt in `src/logic` ohne Oberfläche und hat Tests.

## Bausteine

| | |
|---|---|
| Seite | `VeitPage` (`subheader` bleibt stehen, `fill`: der Inhalt scrollt selbst), `VeitHeader`, `VeitPanel`, `VeitGrid` mit `VeitCard` und `VeitAddCard`, `VeitTabs`, `VeitWorkspace` (Karte oder Bühne mit einem Panel: Blatt von unten auf dem Handy, sonst Seitenleiste), `VeitToolbar` |
| Große Flächen | in `VeitPage fill`: `VeitSplitView` (Liste und Einzelheiten), `VeitSections` (Einstellungen in Abschnitten), `VeitBoard` (Tafel zum Ziehen), `VeitSwipePager` |
| Liste und Suche | `VeitFilterBar` mit `VeitFilterChips`, `VeitPeriodBar` (Monat, Woche, Jahr), `VeitSelectionBar`, `VeitTable` (auf dem Handy eine Liste) |
| Startseite für Gäste | `VeitLandingHero`, `VeitLandingSection`, `VeitLandingCallToAction` |
| Popup | `VeitPopup` (mit `save`, `remove`, Nachfrage bei ungespeicherten Änderungen über `dirty`), `VeitConfirm`, `VeitRemoveButton` (Papierkorb mit Rückfrage), `useVeitPopupForm` (Entwurf, `dirty`), `VeitMenu`, `VeitPicker`, `VeitFullscreen` (ansehen), `useVeitToast` |
| Eingabe | `VeitButton`, `VeitIconButton`, `VeitField`, `VeitSearchField`, `VeitNumberField`, `VeitDateField`, `VeitTimeField`, `VeitDateTimeField`, `VeitSelect`, `VeitChoice`, `VeitSwitch`, `VeitCheckbox`, `VeitColorField`, `VeitCopyField`, `VeitEditList` (kurze Texte, Checkliste), `VeitHandwritingField` (mehrzeilig, auch mit Stift), `VeitGroup` (Beschriftung um mehrere Eingaben) |
| Inhalt | `VeitText`, `VeitLink`, `VeitList`, `VeitListItem`, `VeitAlert`, `VeitBadge`, `VeitDisclosure`, `VeitEmptyState`, `VeitLoading`, `VeitSpinner`, `VeitProgress`, `VeitDetails` (Angaben zum Lesen), `VeitStat`, `VeitSteps`, `VeitCode`, `VeitImage` (Quelle von `veitAsset` für eigene Dateien oder `veitImageSource` für die API) |
| Bewegen | `VeitSortableList`, `VeitSortableGrid`, `VeitCanvas` |

In einem Popup gehört ein Fehler in `error`, nicht in einen Toast: Der läge in der App darunter.

## Sortieren

```tsx
<VeitSortableList
  items={layers.map((layer) => ({ key: layer.id, item: layer, label: layer.name }))}
  renderItem={(layer) => <VeitListItem title={layer.name} />}
  onSort={({ rows }) => save(rows.map((row) => row.item.id))}
/>
```

Mit Finger, Maus, Pfeiltasten und Screenreader. `depth` rückt ein: Überschriften mit 0 und Einträge mit 1 ergeben
Gruppen, zwischen denen man verschieben kann; `range: [0, Infinity]` erlaubt einen freien Baum. `onSort` nennt auch das
verschobene Element, die neue Eltern-Zeile (`parent`) und deren Einträge (`siblings`).

`VeitSortableGrid` sortiert Kacheln, `VeitBoard` zieht Karten zwischen Spalten: mit der Maus sofort, mit dem Finger nach
kurzem Halten, mit Alt und Pfeiltasten, mit dem Screenreader über Aktionen. Der Strich zeigt, wo es landet.

Diagramme: `VeitTimeChart` und `VeitSankey` aus `@veit/react-charts`. Personen: `VeitAudience`, `VeitPersonPicker`,
`VeitPersonList` aus `@veit/react-groups`.

## Zeichenfläche

```tsx
<VeitCanvas label={t('plan')} view={view} onViewChange={setView} hitTest={({ point }) => nodeAt(point)} onTap={select} onDrag={move}>
  {(active) => <Plan view={view} active={active} />}
</VeitCanvas>
```

Ein Finger schiebt, zwei zoomen, 280 ms Halten hebt ein Ziel an und zieht es. Die Maus zieht Ziele direkt, das Rad
zoomt. Punkte kommen in Koordinaten der Zeichnung; `veitToScreen` und `veitToWorld` rechnen um.

## Chat (`@veit/react-chat`)

```tsx
<VeitChat>
  <VeitChatTranscript empty={<VeitEmptyState icon={Bot} title={t('chatTitle')} />}>
    {messages.map((m, i) => <VeitChatMessage key={m.id} role={m.role} time={m.at} position={positions[i]}>{m.text}</VeitChatMessage>)}
    {busy ? <VeitChatTyping key="typing" /> : null}
  </VeitChatTranscript>
  <VeitChatComposer value={text} onChangeText={setText} onSend={send} busy={busy} />
</VeitChat>
```

Der Verlauf bleibt am Ende, solange man unten ist; sonst erscheint „Neue Nachrichten“. Ältere Nachrichten oben
einzufügen verschiebt nichts. Jedes Kind braucht einen `key`. `veitChatGroupPositions` fasst Nachrichten einer Person
innerhalb von fünf Minuten zusammen. `VeitChatToolCalls` zeigt, was ein Assistent getan hat.

## Karte (`@veit/react-map`)

```tsx
const map = useVeitMapController();
const location = useVeitMapLocation(map);
const draw = useVeitMapDraw({ map, mode, color, onComplete, onCancel });
const content = useMemo(() => [...shapes, location.content, draw.content], [shapes, location.content, draw.content]);

<VeitWorkspace
  surface={
    <VeitMap map={map} basemap={basemap} content={content} onPress={draw.active ? draw.press : ({ hits }) => open(hits[0])} onHover={draw.active ? draw.hover : undefined}>
      <VeitMapMarker position={position} label={name} onPress={open}><Sign /></VeitMapMarker>
      {editing ? <VeitMapHandles points={editing.points} color={color} onMove={movePoint} onMoveAll={moveAll} /> : null}
    </VeitMap>
  }
  topStart={<VeitMapSearch map={map} search={search} local={findOwn} onSelect={openHit} />}
  topEnd={<VeitMapControls map={map} location={location} basemap={{ value: basemap, onChange: setBasemap }} />}
/>
```

- Was auf der Karte liegt, steht als Daten in `content` (`VeitMapContent` aus `@veit/map`), von unten nach oben.
  Unverändertes behält sein Objekt. Marker sind für wenige Ansichten da, die sich nicht zeichnen lassen.
- `map.move` und `map.frame` bewegen die Karte; ein offenes Panel rückt den Ausschnitt von selbst zur Seite.
- `VeitMapPrint` druckt den Ausschnitt mit denselben Inhalten, `VeitMapExport` gibt KML, GPX und GeoJSON aus,
  `useVeitMapImport` liest sie. Im Browser öffnet Drucken den Druckdialog, die App erzeugt ein PDF zum Teilen.
- Die App zeichnet mit MapLibre Native, weit draußen mit einem Globus in einer WebView. Dessen Seite baut
  `veit-map-globe`; das Skript läuft vor `expo start` und `veit-android-prebuild`. In `app.config.ts` gehört
  `plugins: [...veitMapPlugins]` aus `@veit/react-map/expo`. Gelände gibt es nur im Browser.
- Nur für die 3D-Welt: `useVeitWebMap()` liefert in Kindern der Karte die MapLibre-Instanz, in der App `null`.
