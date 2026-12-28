# Oberfläche

Alle Apps haben eine Oberfläche in React Native: dieselben Dateien laufen in der Android-App und über `react-native-web`
im Browser. Es gibt kein CSS, kein Tailwind und keine zweite Fassung für die Webseite.

## Einbinden

```ts
// vite.config.ts
import { veitUi } from '@veit/ui/vite';
export default defineConfig({ plugins: [react(), veitUi({ themeColors: { light: '#faf8f5', dark: '#1b1e21' } })] });
```

```tsx
<VeitAuthProvider>
  <I18nProvider>
    <VeitUiProvider brand={brand} locale={locale}>…</VeitUiProvider>
  </I18nProvider>
</VeitAuthProvider>
```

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
| Seite | `VeitPage`, `VeitHeader`, `VeitPanel`, `VeitGrid`, `VeitTabs`, `VeitWorkspace` (Karte oder Bühne mit einem Panel: Blatt von unten auf dem Handy, sonst Seitenleiste), `VeitToolbar` |
| Popup | `VeitPopup` (mit `save`, `remove`, Nachfrage bei ungespeicherten Änderungen über `dirty`), `VeitConfirm`, `VeitMenu`, `VeitPicker`, `useVeitToast` |
| Eingabe | `VeitButton`, `VeitIconButton`, `VeitField`, `VeitSearchField`, `VeitSelect`, `VeitChoice`, `VeitSwitch`, `VeitCheckbox`, `VeitColorField`, `VeitCopyField` |
| Inhalt | `VeitText`, `VeitList`, `VeitListItem`, `VeitAlert`, `VeitBadge`, `VeitDisclosure`, `VeitEmptyState`, `VeitLoading`, `VeitProgress` |
| Bewegen | `VeitSortableList`, `VeitCanvas` |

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
