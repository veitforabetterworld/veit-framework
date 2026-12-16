# Chat

Bausteine für Chats in `@veit/react-chat` (neues Paket): Sprachassistent (Chat mit Werkzeugaufrufen), Plenivo
(Nachrichten, Kanban-Kommentare). Reine Logik (Kleben am Ende, Gruppierung, Eingabehöhe und -tasten, Tipp-Ansage,
Werkzeug-Zusammenfassung, Lauf-Daten, Zeit) liegt in `veitChatLogic.ts` mit Tests (`pnpm --filter @veit/react-chat test`).
Texte kommen über `texts` (de/en-Standard, `locale` wählt); `VeitChat` reicht beides an alle Teile weiter.

Hosts binden das Paket ein und ergänzen in `tailwind.css`
`@source "…/veit-framework/packages/react-chat/src";` (Tokens kommen aus `@veit/react-controls/theme.css`).

```tsx
import {
  VeitChat, VeitChatComposer, VeitChatEmpty, VeitChatMessage, VeitChatToolCalls, VeitChatTranscript, VeitChatTyping,
} from '@veit/react-chat';

<VeitChat locale={locale}>
  <VeitChatTranscript empty={<VeitChatEmpty icon={<Bot className="size-10" />} title={t('chatTitle')} description={t('chatHint')} />}>
    {turns.map((turn) => (
      <Fragment key={turn.id}>
        <VeitChatMessage role="user" time={turn.at}>{turn.question}</VeitChatMessage>
        <VeitChatToolCalls calls={turn.calls} run={turn.run} />
        <VeitChatMessage role="assistant" time={turn.answeredAt} actions={<SpeakButton text={turn.answer} />}>
          {turn.answer}
        </VeitChatMessage>
      </Fragment>
    ))}
    {busy ? <VeitChatTyping phrase={bot.busyPhrase} stillPhrase={bot.stillBusyPhrase} /> : null}
  </VeitChatTranscript>
  <VeitChatComposer onSend={send} busy={busy} trailing={<MicButton />} />
</VeitChat>
```

Feste Werte (Grundregel 6, nicht per Prop änderbar): Klebe-Toleranz 48 px, Gruppenabstand 5 min, Eingabe bis
5 Zeilen, zweite Warteansage nach 8 s, Blasen höchstens 80 % bzw. 36 rem (`--veit-chat-bubble-max`), Eingabe
0,75 rem plus `safe-area-inset-bottom` über dem Rand (`--veit-chat-composer-bottom`).

## VeitChat

Rahmen: füllt die Höhe des Elternteils (`h-full`, Spalte), der Verlauf scrollt, die Eingabe steht unten. Verbindet die
Teile: Senden im Composer springt im Verlauf ans Ende. Misst seinen Container per `@container`; ab der Stufe „mittel“
(700 px) sind die seitlichen Abstände 24 px statt 16 px. Kein eigener Rahmen (steht in einem `VeitPanel` oder füllt
die Seite).

| Prop | |
|---|---|
| `children` | meist `VeitChatTranscript` und `VeitChatComposer` |
| `locale`, `texts` | Sprache und Texte für alle Teile |
| `ariaLabel` | Name der Region |

`useVeitChatFollow()` liefert die Sprung-Funktion für eigene Bedienelemente im selben `VeitChat`.

## VeitChatTranscript

Scrollender Verlauf (`role="log"`, fokussierbar), älteste Nachricht zuerst. Kurze Verläufe stehen unten an der
Eingabe.

- **Klebt am Ende:** Wer unten ist (bis 48 px Abstand), sieht neue Nachrichten und einlaufenden Text sofort, auch
  wenn sich die Fläche verkleinert (Bildschirmtastatur). Wer hochgescrollt hat, bleibt stehen.
- **„Neue Nachrichten ↓“:** erscheint unten mittig, wenn hochgescrollt und am Ende etwas Neues dazukommt (neues
  letztes Element oder das letzte wächst). Aufklappen einer Karte weiter oben zeigt ihn nicht. Klick springt weich
  ans Ende (ohne Animation bei reduzierter Bewegung). Rad, Touch oder Taste unterbrechen das Springen.
- `empty`: Inhalt ohne Kinder, mittig (meist `VeitChatEmpty`).
- `ariaLabel`, `locale`, `texts` (`transcript`, `newMessages`).

Reine Logik: `veitChatStick(state, event)` mit den Ereignissen `scroll`, `grow` (`atEnd`), `follow`, `intent`;
`veitChatIsAtEnd`, `veitChatDistanceToEnd`.

## VeitChatMessage

```tsx
<VeitChatMessage role="other" author="Anna" avatar={<VeitPersonAvatarThumb … />} time={m.createdAt} position={positions[i]}>
  {m.text}
</VeitChatMessage>
```

| Prop | |
|---|---|
| `role` | `user` (eigene, rechts, Blase in Primärfarbe), `other` (andere Person, links, ruhige Blase), `assistant` (links, Text ohne Blase) |
| `children` | Inhalt; reiner Text behält Zeilenumbrüche |
| `author` | Name über der Nachricht (am Anfang einer Gruppe) |
| `avatar` | unten neben der Nachricht (am Ende einer Gruppe; in der Gruppe bleibt der Platz frei) |
| `time` | `Date`, Zeitstempel oder ISO-Text; heute „14:05“, sonst „10.12., 09:30“, anderes Jahr mit Jahr |
| `actions` | Knöpfe unter der Nachricht (z. B. Vorlesen, `VeitIconButton size="sm" variant="ghost"`) |
| `position` | `single` (Standard), `first`, `middle`, `last` aus `veitChatGroupPositions` |

- Breite höchstens 80 % des Verlaufs bzw. 36 rem (`max-w-chat-bubble`).
- **Aktionen:** mit Maus beim Darüberfahren oder Fokus, auf Touch (`pointer: coarse`) immer sichtbar.
- **Gruppen:** `veitChatGroupPositions(items)` fasst aufeinanderfolgende Nachrichten desselben `author` (ohne Autor:
  derselben `role`) mit höchstens 5 min Abstand zusammen; `break: true` beginnt eine neue Gruppe. Innerhalb einer
  Gruppe stehen die Blasen dicht, die Ecke zur Absenderseite ist flacher, Name nur an der ersten, Avatar und Zeit
  nur an der letzten Nachricht.
- Screenreader: ohne sichtbaren Namen wird „Du:“ bzw. „Assistent:“ vorangestellt (`you`, `assistant`).

## VeitChatToolCalls

Werkzeugaufrufe zwischen Frage und Antwort.

```tsx
<VeitChatToolCalls
  calls={[{ id: 'c1', name: 'Termine', status: 'ok', detail: 'Kalender · 240 ms', input: args, output: result }]}
  run={{ steps: 4, tokens: 1240, durationMs: 1800 }}
/>
```

- Eingeklappt eine Zeile „2 Aktionen · Termine, Einschalten“ (Knopf mit `aria-expanded`); Symbol Werkzeug, bei einem
  Fehler Warndreieck, solange einer läuft ein Spinner.
- Aufgeklappt: **Lauf-Daten** („4 Schritte · 1.240 Tokens · 1,8 s“, nur in der aufgeklappten Zeile, Nutzerentscheidung
  zu Frage 32), dann je Aufruf eine Karte mit Name, Status-Badge (ok/Fehler/läuft) und `detail`. Eingabe und
  Ergebnis sind darin noch einmal eingeklappt („Daten zeigen“) und erscheinen als `VeitCodeBlock` (JSON eingerückt).
- `calls[]`: `id`, `name` (lesbar, wie in der Werkzeugliste), `status` (`ok` Standard, `error`, `running`), `detail`,
  `input`, `output`. `run`: `steps`, `tokens`, `durationMs` (jedes optional). `defaultOpen` z. B. bei Fehlern.
- Texte: `toolCallsOne`, `toolCallsMany`, `toolOk`, `toolError`, `toolRunning`, `toolShowData`, `toolHideData`,
  `toolInput`, `toolOutput`, `runStepsOne`, `runStepsMany`, `runTokens`, `runSeconds`, `runMilliseconds`.

## VeitChatTyping

Tipp-Indikator am Ende des Verlaufs: drei Punkte und eine Ansage (`role="status"`).

- `phrase` (Standard „Schreibt …“), `stillPhrase`: nach 8 s fest die zweite Ansage (Sprachassistent:
  `busy_phrase`/`still_busy_phrase` des Chatbots).
- Bei reduzierter Bewegung stehen die Punkte still.

## VeitChatComposer

Eingabe unter dem Verlauf.

| Prop | |
|---|---|
| `onSend(text)` | Text ohne Leerraum am Rand; danach wird geleert und ans Ende gesprungen. `false` (auch als Promise) lässt den Text stehen |
| `value`, `onValueChange` | gesteuert (z. B. Diktat ins Feld); ohne `value` verwaltet das Feld den Text selbst |
| `leading` | vor dem Feld (z. B. Anhängen) |
| `trailing` | zwischen Feld und Senden (z. B. Mikrofon; während der Aufnahme rot mit Zeitzähler, vom Host) |
| `placeholder`, `ariaLabel` | Standard aus den Texten (`composerPlaceholder`, `composerLabel`) |
| `busy` | Antwort läuft: Schreiben geht, Senden nicht |
| `disabled` | ganz gesperrt |
| `hasAttachment` | es hängt etwas an (Bild, Datei, Sprachnachricht, z. B. über `leading` gewählt): Senden geht auch ohne Text, `onSend` bekommt `''` |

- Wächst mit dem Inhalt bis 5 Zeilen, danach scrollt das Feld. **Enter sendet**, Umschalt+Enter bzw. Alt+Enter
  bricht um, während einer IME-Eingabe passiert nichts. `enterkeyhint="send"` für Bildschirmtastaturen.
- Senden ist fest eingebaut (primärer 44-px-Icon-Knopf, ohne Text und ohne `hasAttachment` gesperrt;
  `veitChatCanSend(text, disabled, hasAttachment)`). Der Ref zeigt auf das Textfeld.
- Klebt unten (`sticky`) und hält 0,75 rem plus `safe-area-inset-bottom` Abstand zum Rand. Auf Touch 16 px Schrift,
  damit iOS nicht zoomt. Fokusring um den ganzen Rahmen.

## VeitChatEmpty

Leerzustand im Verlauf (`empty`): Bild/Icon, Titel und Erklärung mittig, ohne Rahmen. **Keine Vorschläge**
(Nutzerentscheidung zu Frage 34).

```tsx
<VeitChatTranscript empty={<VeitChatEmpty icon={<Bot className="size-10" />} title={t('chatTitle')} description={t('chatHint')} />} />
```

## Verhalten je Breite

| | kompakt (< 700 px) | mittel / breit |
|---|---|---|
| Seitenabstand Verlauf und Eingabe | 16 px bzw. 12 px | 24 px |
| Blasen | 80 % des Verlaufs | 80 %, höchstens 36 rem |
| Aktionen | Touch: immer sichtbar | Maus: bei Hover/Fokus |

Plenivo-Kommentare (Kanban) nutzen nur `VeitChatMessage` und `VeitChatComposer` (ohne `VeitChat`: Senden springt dann
nicht, die Liste scrollt der Host).
