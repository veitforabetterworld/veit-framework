# Leisten: Suche, Filter, Aktionen

Bausteine in `@veit/react-controls` (Komponentenplan Nr. 11, 12, 14). Alle messen ihren eigenen Container
(Passt-Messung über `useVeitFit`, siehe [fundament.md](fundament.md)), nicht den Viewport. Stufen, Abstände und
Höhen sind fest (Grundregel 6); Props gibt es für Inhalt und Bedeutung. Texte de/en über `locale`/`texts`.

## `VeitSearchInput`

Suchfeld mit Lupe und Leeren-Knopf.

```tsx
<VeitSearchInput value={query} onChange={setQuery} placeholder={t('werkzeugeSuchen')} locale={locale} />
```

| Prop | |
|---|---|
| `value`, `onChange(value)` | gesteuert |
| `placeholder`, `ariaLabel` | `ariaLabel` Standard: `placeholder`, sonst `texts.search` („Suchen“) |
| `onClear` | nach dem Leeren (Knopf oder Escape); `onChange('')` kommt immer vorher |
| `autoFocus`, `id`, `name`, `inputRef` | wie am `<input>` |
| `size` | `md` (Standard, 44 px wie `VeitSelect`) oder `sm` (32 px); auf Touch immer 44 px und 16 px Schrift |
| `locale`, `texts` | `search`, `clearSearch` |

- Der Leeren-Knopf erscheint nur mit Inhalt (44 px auf Touch) und gibt den Fokus ans Feld zurück; Escape leert auch.
- `role="searchbox"` statt `type="search"`, damit kein Browser-eigener Leeren-Knopf daneben steht.
- `veitSearchInputClass(showIcon)` (Klassen des Felds) ist von `@veit/react-dialog` hierher gezogen. Dort bleibt eine
  gleiche Kopie für `VeitSearchPickerPanel` und alte Importe (kein Paket-Kreis; ein Test prüft die Gleichheit).

## `VeitFilterBar`

Filterleiste über Listen, Rastern und Tabellen: Suche, Chips, Filter, Sortierung, Zeitraum, Trefferzahl.

```tsx
<VeitFilterBar
  sticky
  search={{ value: query, onChange: setQuery, placeholder: t('lampenSuchen') }}
  sort={{ value: sort, onChange: setSort, items: [{ value: 'new', label: t('neueste') }, { value: 'top', label: t('beliebt') }] }}
  count={t('lampenAnzahl', { n: total })}
  locale={locale}
/>

<VeitFilterBar
  search={{ value: query, onChange: setQuery }}
  chips={<VeitFieldTagFilterBar … />}
  filters={<><VeitSelect aria-label={t('status')} … /><VeitSelect aria-label={t('rolle')} … /></>}
  activeFilterCount={active.length}
  activeFilters={active.map((f) => ({ id: f.id, label: f.label, onRemove: () => clear(f.id) }))}
  onReset={clearAll}
  trailing={<VeitButton onClick={add}>{t('neu')}</VeitButton>}
/>
```

| Prop | |
|---|---|
| `search` | `{ value, onChange, placeholder?, ariaLabel? }` → `VeitSearchInput` |
| `chips` | häufigster Filter als Chips (höchstens etwa 6, z. B. `VeitFieldTagFilterBar`). Bausteine darin erfahren über `useVeitFilterBarChips()`, dass sie in der Leiste stehen, und zeichnen nur ihre Chips (ohne eigenen Rahmen und Kopf) |
| `filters` | weitere Filter, einzeilige Steuerelemente (`VeitSelect`); jedes mit eigenem `aria-label` |
| `activeFilterCount` | Zahl für „Filter (n)“ |
| `activeFilters` | `{ id, label, onRemove }[]`: entfernbare Chips, sobald die Filter im Sheet stehen |
| `onReset` | „Zurücksetzen“ neben den aktiven Filtern und im Sheet (nur wenn etwas aktiv ist) |
| `sort` | `{ value, onChange, items: VeitSelectOption[], ariaLabel?, variant? }` → `VeitSelect`; mit `variant: 'segmented'` (für 2–4 Optionen) eine segmentierte Gruppe neben der Suche (`VeitTabBar variant="segmented"`, fällt bei Platzmangel selbst auf „Mehr“ bzw. die Auswahlliste zurück; im Sheet und in `layout="aside"` als volle Gruppe bzw. Auswahl) |
| `period` | Zeitraum, siehe unten |
| `count` | Trefferzahl (`aria-live`, wird beim Ändern vorgelesen) |
| `trailing` | Aktion am Ende der Zeile (z. B. „Spalte hinzufügen“) |
| `sticky` | klebt oben am Scroll-Container (mit Hintergrund) |
| `layout` | `bar` (Standard) oder `aside`, siehe unten |
| `ariaLabel`, `locale`, `texts` | `veitFilterBarTexts` (de/en) |

### Verhalten nach Breite (Passt-Messung)

Die Leiste misst ihre Teile als unsichtbare Messkopien; die Suche zählt mit 12 rem Mindestbreite und wächst in den
Rest. Es gilt die erste Stufe, deren erste Zeile passt:

| Stufe | Darstellung |
|---|---|
| `inline` | eine Zeile: Suche, Chips, Filter, Sortierung, Zeitraum, Trefferzahl, `trailing`, Zurücksetzen |
| `split` | Zeile 1: Suche, Sortierung, „Filter (n)“, Zeitraum, Trefferzahl, `trailing`; darunter Chips als waagrecht wischbare Zeile, dann aktive Filter |
| `stacked` | Zeile 1: Suche, Sortierung, „Filter (n)“, `trailing`; Zeitraum in eigener Zeile; Trefferzahl rechts neben den aktiven Filtern |
| `minimal` | wie `stacked`, die Sortierung steht mit im Sheet (nur mit `filters`) |

- Ab `split` stehen die `filters` im Sheet „Filter (n)“ (`VeitEntityDialog`, schmal von unten), mit „Zurücksetzen“
  und „Fertig“. Die aktiven Filter stehen als entfernbare Chips unter der Leiste und im Sheet.
- Passt auch `minimal` nicht, schrumpft die Suche.
- Erste Darstellung (vor der Messung, SSR) ist die schmalste Stufe.
- Alle Steuerelemente der Leiste sind 44 px hoch (wie `VeitSelect`).
- Das Suchfeld bleibt bei einem Stufenwechsel eingehängt (Fokus und Eingabe bleiben).

### Zeitraum (`period`)

```tsx
<VeitFilterBar
  period={{ label: monthLabel, onPrev: prevMonth, onNext: nextMonth, onToday: goToday, isCurrent, onPick: openPicker }}
/>
<VeitPeriodSwipeArea period={{ onPrev: prevMonth, onNext: nextMonth }}>
  <MonthGrid … />
</VeitPeriodSwipeArea>
```

| Feld | |
|---|---|
| `label` | aktueller Zeitraum („Dezember 2026“, „8.–14. Dez.“), `aria-live` |
| `onPrev`, `onNext` | Pfeile ‹ › |
| `onToday` | Knopf „Heute“ zwischen den Pfeilen; gesperrt bei `isCurrent` |
| `onPick` | die Beschriftung wird zum Knopf (z. B. Datumswähler) |
| `canPrev`, `canNext` | Standard `true`; sonst Pfeil gesperrt, Wischen federt nur |

- Darstellung: „‹ Heute ›“ und daneben die Beschriftung; ab `stacked` als eigene Zeile, Beschriftung mittig.
- `VeitPeriodSwipeArea` ist eine Spalte (`flex-col`), ihr Inhalt füllt sie: Mit `className="min-h-0 flex-1"` füllt
  ein Monats- oder Wochenraster die Höhe einer festen Fläche (`VeitToolShell content="locked"`).
- **Wischen** (`useVeitSwipe` aus `@veit/react-dnd`, siehe [gesten.md](gesten.md)): über die Beschriftung, und mit
  `VeitPeriodSwipeArea` über den Inhalt des Zeitraums. Nach rechts = vorheriger, nach links = nächster Zeitraum;
  nur Touch/Stift, Schwellen fest. Die Pfeile bleiben immer.

### `layout="aside"` (Filterspalte)

In der Begleitspalte einer `VeitPage` (`aside`) steht die Leiste, solange die Spalte **neben** dem Inhalt steht, als
Filterspalte: alles untereinander, Filter immer sichtbar (kein Sheet), Chips umbrechend. Rückt die Spalte über den
Inhalt (schmaler Container), wird sie wieder die normale Leiste. `VeitPage` meldet das über
`useVeitPageAsideBeside()` (Provider `VeitPageAsideProvider`).

```tsx
<VeitPage asidePosition="start" aside={<VeitFilterBar layout="aside" search={…} chips={…} filters={…} count={…} />}>
  <VeitGrid item="card">…</VeitGrid>
</VeitPage>
```

Reine Funktionen (getestet in `veitFilterBarLayout.test.ts`): `resolveVeitFilterBarLevel(measurement)`,
`veitFilterBarHasSheet`, `veitFilterBarButtonLabel`, `veitFilterBarTextsFor`.

### In `VeitDataTable`

Die Kartenansicht der Tabelle nutzt die Leiste für Sortierung (Auswahl „Spalte · Aufsteigend/Absteigend“) und
Spaltenfilter (immer im Sheet „Filter (n)“, aktive Spaltenfilter als entfernbare Chips). `toolbarSlot` steht dort als
`trailing` am Ende der Leiste. Siehe [daten.md](daten.md).

**Kompakt (schmale Breiten):** Ohne Suche stehen die Chips (wischbar) in Zeile 1 links neben „Filter (n)“, solange
daneben mindestens 120 px frei sind (`veitFilterBarChipsInRow`). Die Trefferzahl steht in `stacked`/`minimal` nur
sichtbar, während gesucht oder gefiltert wird (Suchtext, `activeFilterCount`, `activeFilters`), sonst nur für
Screenreader (wird weiter vorgelesen, `veitFilterBarCountPlacement`).

## `VeitPageActionBar`

Aktionsleiste am unteren Rand einer Seite (Editor, Teil-Editor, Lampe kompakt).

```tsx
<VeitPageActionBar
  error={saveError}
  notice={dirty ? t('ungespeichert') : undefined}
  back={{ label: t('zurueck'), onClick: prevStep }}
  secondary={<VeitButton variant="secondary" onClick={save}>{t('speichern')}</VeitButton>}
  primary={<VeitButton onClick={nextStep}>{t('weiter')}</VeitButton>}
  align="stretch"
  locale={locale}
/>
```

| Prop | |
|---|---|
| `primary` | Hauptaktion rechts |
| `secondary` | weitere Knöpfe vor `primary` |
| `back` | `{ label?, onClick }`: links; Standard-Text `texts.back` („Zurück“) |
| `error` | über den Knöpfen, `role="alert"` |
| `notice` | Hinweis über den Knöpfen, `aria-live` |
| `align` | `end` (Standard) oder `stretch`: auf kompaktem Container nimmt `primary` die restliche Breite |
| `ariaLabel`, `locale`, `texts` | `veitPageActionBarTexts` (`back`, `bar`) |

- Klebt am unteren Rand des Scroll-Containers (`sticky bottom-0`), Glas-Optik (`bg-glass`, `backdrop-blur-glass`),
  unten 0,75 rem plus `safe-area-inset-bottom` (Token `--veit-action-bar-bottom`, Tailwind `pb-action-bar`).
- **Höhe:** solange die Leiste eingehängt ist, steht ihre Höhe als `--veit-action-bar-h` an `<html>`
  (`VEIT_ACTION_BAR_HEIGHT_VAR`). Inhalt und `VeitDockPanel` halten damit Abstand: Tailwind `pb-action-bar-inset`
  (ohne Leiste 0). `VeitStage` rückt seine unteren Overlays darum ein, der schwebende Knopf von `VeitWorkspace`
  (`floating`) ebenso. Steht die Leiste als `footer` in einem `VeitWorkspace`, liegt sie unter bzw. neben der Fläche,
  nie darüber: Der Arbeitsbereich setzt den Wert für seine Mitte dann auf 0, Bühne und Knopf rücken nicht doppelt ein.
- **Kompakt** (Container < 700 px, Grenze `kompakt` der Containerstufen): „Zurück“ nur als Pfeil (mit aria-label),
  `stretch` in voller Breite. Passen Zurück, `secondary` und `primary` nicht in eine Zeile, steht `secondary` darüber
  (Passt-Messung). Reine Funktion: `resolveVeitPageActionBarLayout` (getestet).

`VeitDialogStickyActions` (`leading`, `children`) ist jetzt ein **veralteter Alias** derselben Leiste im Dialog: ohne
Kleben und Glas, Trennlinie oben, `leading` links, `children` rechts.


**Sortierung als Segment:** `sort.variant: 'segmented'` zeigt die Gruppe nur in der Stufe `inline` (alles in einer Zeile); in `split`, `stacked` und `minimal` steht die Auswahlliste, damit das Suchfeld auf schmalen Breiten nutzbar bleibt.

**Kompakt (schmale Breiten):** `notice` steht links neben den Knöpfen (höchstens zwei Zeilen), wenn dort mindestens 120
px frei sind; sonst (oder bei `align="stretch"` kompakt) wie bisher darüber (`veitPageActionBarNoticeInRow`).