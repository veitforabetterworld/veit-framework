# Inhalt

Kleine Fachbausteine in `@veit/react-controls` für Listen und Lesetexte. Reine Logik (Nachladen, Sternfüllung,
Tastatur, Randschatten) liegt in `veitInfiniteScroll.ts`, `veitRatingLogic.ts` und `veitCodeBlockLogic.ts` mit Tests
(`pnpm --filter @veit/react-controls test`). Texte kommen über `texts` (de/en-Standard, `locale` wählt).

## VeitLoadMore und useVeitInfiniteScroll

Ende einer endlos scrollenden Liste (aus dem Lampdesigner übernommen).

```tsx
<VeitLoadMore hasMore={hasMore} busy={loading} error={error} onMore={loadNext} endLabel={t('allLoaded')} />
```

| Prop | |
|---|---|
| `hasMore`, `busy`, `onMore` | weitere Seiten, Laden läuft, nächste Seite holen |
| `error` | Text des letzten Fehlers: Meldung mit „Erneut versuchen“, Nachladen hält an |
| `endLabel` | Hinweis am Ende (weglassen bei nur einer Seite) |
| `restoreScrollTop`, `onScrollTop` | Scroll-Position nach dem Zurücknavigieren wiederherstellen und laufend merken |
| `locale`, `texts` | `loading`, `retry`, `loadMore` |

Verhalten: Ein unsichtbarer Sentinel wird mit 600 px Vorlauf im nächsten scrollenden Vorfahren beobachtet (nicht nur
im Fenster; Apps scrollen oft in `<main>`). Ist er nach einer geladenen Seite noch im Vorlauf, folgt die nächste
ohne weiteres Scrollen. Ohne `IntersectionObserver` erscheint der Knopf „Mehr laden“. Der Vorlauf ist fest.

`useVeitInfiniteScroll({ hasMore, busy, failed, onMore, restoreScrollTop, onScrollTop })` → `{ sentinelRef, supported }`
für eigene Listenenden.

## VeitRating und VeitRatingInput

Sterne-Bewertung (aus dem Lampdesigner `Stars.tsx`).

```tsx
<VeitRating value={lamp.ratingAverage} count={lamp.ratingCount} size="sm" />
<VeitRatingInput value={myRating} onChange={(stars) => (stars === null ? unrate() : rate(stars))} />
```

- `VeitRating value count size emptyLabel`: Durchschnitt als fünf Sterne mit Teilfüllung auf Viertel, dahinter Zahl
  und Anzahl (`4,5 · 12`). `role="img"` mit Namen „4,5 von 5 Sternen, 12 Bewertungen“. `value={null}` oder
  `count={0}` zeigt `emptyLabel` (Standard „Noch keine Bewertung“). `size`: `sm` (Karten) oder `md` (Detailseite).
- `VeitRatingInput value onChange disabled labelFor ariaLabel`: fünf Sterne als Radiogruppe mit 44-px-Knöpfen.
  Antippen setzt die Bewertung, **derselbe Stern noch einmal nimmt sie zurück** (`onChange(null)`). Tastatur: Pfeile
  ±1, Pos1/Ende, Ziffern 1–5, Entf/Rücktaste/0 nimmt zurück; nur der gewählte Stern ist im Tab-Fokus. `labelFor(n)`
  ersetzt den Namen eines Sterns („1 Stern“, „{stars} Sterne“).
- Texte: `empty`, `summary`, `summaryOne`, `summaryMany`, `starOne`, `starMany`, `group`.

## VeitCodeBlock

Code zum Lesen und Kopieren (API-Doku, Key-Beispiel, Einbettungscode).

```tsx
<VeitCodeBlock label="Anfrage mit curl" language="bash" code={curlExample} />
```

- Kopf mit `label`, Sprache als kleine Marke und **Kopieren immer sichtbar** (auch auf Touch). Danach zwei Sekunden
  „Kopiert“ (bzw. „Kopieren nicht möglich“), per `aria-live` angesagt. `copy={false}` blendet den Knopf aus.
- Der Code bricht nicht um und scrollt waagrecht; an den Rändern, hinter denen noch Code liegt, erscheint ein
  weicher Schatten (gemessen an Scroll-Position und Größe). Die Fläche ist fokussierbar (`role="region"` mit
  `label`), damit Tastaturnutzer scrollen können.
- Keine Syntaxhervorhebung, kein eigener Rahmen (Grundregel 2), nur eine ruhige `bg-muted`-Fläche.
- Texte: `copy`, `copied`, `copyFailed`.

## `VeitPersonAvatarThumb` (`@veit/react-controls`)

```tsx
<VeitPersonAvatarThumb src={me.avatarUrl} initial={veitPersonAvatarInitial(name)} size="xl"
  previewAriaLabel={t('showPicture')} closeAriaLabel={t('close')} />
```

Rundes Profilbild (ohne Bild der Anfangsbuchstabe); ein Klick öffnet die Vorschau. `size`: `sm` (32 px) und `md`
(40 px, Standard) in Listen, `lg` (56 px) in Köpfen, `xl` (80 px) für Profil und Kontoübersicht. Im Konto-Menü der
Kopfzeile nicht verwenden (dort `account.leading` mit einem einfachen `<img>`).

## `VeitAvatar` (`@veit/react-controls`)

```tsx
<VeitAvatar name="Anna Schmidt" />            {/* „AS“ */}
<VeitAvatar name={person.name} size="lg" />
```

Runder Initialen-Avatar ohne Bild und ohne Klick (schmückend, `aria-hidden`; der Name steht daneben). `size`: `sm`
(32 px), `md` (40 px, Standard, Listen), `lg` (56 px, Kopf eines Details). Initialen aus erstem und letztem Wort
(`veitPersonInitials`, getestet). Mit Bild und Vorschau: `VeitPersonAvatarThumb`.

## `useVeitToast`: Aktion im Hinweis (`@veit/react-controls`)

```tsx
const toast = useVeitToast();
toast.show('success', t('linked'), { action: { label: t('undo'), onClick: () => void unlink(id) } });
```

- `show(kind, text, { durationMs?, action? })`: `action` (`{ label, onClick }`) steht als Textknopf rechts im
  Hinweis, vor „Schließen“. Ein Klick führt die Aktion aus und schließt den Hinweis.
- Gedacht für „Rückgängig“ nach einer Aktion, die eine Karte aus einer Liste entfernt (Abgleich, Ignorieren). Die
  Dauer bleibt die des Tons (Grundregel 6); wer länger Zeit geben will, setzt `durationMs`.

