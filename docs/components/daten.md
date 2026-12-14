# Daten und Listen

Bausteine für Tabellen, Listen und Zustände ohne Inhalt in `@veit/react-controls`. Alle messen ihren Container
(Passt-Messung über `useVeitFit`, siehe [fundament.md](fundament.md)), nicht den Viewport. Maße, Schwellen und
Hysterese sind fest (Grundregel 6); Props gibt es für Inhalt und Bedeutung.

**Eine Rahmenebene:** Was in einem Bereich mit eigenem Rahmen steht, zeichnet keinen zweiten. Ein solcher Bereich
(z. B. der Inhalt von `VeitPanel`) setzt `<VeitFrameProvider>`; `VeitDataTable` und `VeitEmptyState variant="framed"`
lassen ihren Rahmen dann weg (`useVeitInFrame()` liest das).

## `VeitDataTable`

Tabelle mit Sortieren und Filtern je Spalte, Paginierung, Auswahl und Kartenansicht.

```tsx
<VeitDataTable<Beleg>
  rows={belege}
  getRowKey={(b) => b.id}
  locale={locale}
  columns={[
    { id: 'text', header: t('beleg'), cell: (b) => b.text, sortable: true, sortValue: (b) => b.text, filterable: true, filterValue: (b) => b.text },
    { id: 'date', header: t('datum'), cell: (b) => formatDate(b.date), priority: 3 },
    { id: 'cat', header: t('kategorie'), role: 'badge', cell: (b) => <VeitStatusBadge>{b.cat}</VeitStatusBadge> },
    { id: 'sum', header: t('betrag'), role: 'amount', align: 'right', cell: (b) => formatMoney(b.sum) },
    { id: 'actions', header: <span className="sr-only">{t('aktionen')}</span>, role: 'actions', cell: (b) => <VeitDeleteIconButton … /> },
  ]}
  selectable
  bulkActions={(rows) => <VeitButton size="sm" onClick={() => exportRows(rows)}>{t('exportieren')}</VeitButton>}
  pagination={{ pageSize: 50 }}
/>
```

### Verhalten nach Breite (Passt-Messung)

Die Tabelle rendert eine unsichtbare Messkopie (Kopf und bis zu 50 Zeilen der aktuellen Seite, Zellen höchstens
24 rem breit) und misst die Breite jeder Spalte. Dann nimmt sie die erste Stufe, die passt:

| Stufe | Darstellung |
|---|---|
| `full` | alle Spalten |
| `reduced` | ohne Spalten mit `priority: 3`; ihr Wert steht klein unter dem Titel (nur wenn es solche Spalten gibt) |
| `narrow` | `narrow="cards"` (Standard): Kartenliste; `narrow="scroll"`: Tabelle wie `reduced`, scrollt waagerecht |

- Zurück zu einer breiteren Stufe erst mit 16 px Reserve (`VEIT_DATA_TABLE_HYSTERESIS_PX`), damit ein Scrollbalken,
  der beim Wechsel erscheint, nichts hin- und herschalten lässt.
- Erste Darstellung (SSR, Tests ohne `ResizeObserver`) ist `narrow`: auf dem Handy erscheinen sofort Karten.
- Mit `trailingCell` oder `tableFooter` ist der Standard `narrow="scroll"` (diese Zellen gibt es nur in der Tabelle).

### Kartenansicht

Je Zeile eine Karte (außerhalb eines Rahmens mit Rand, im `VeitPanel` als Liste mit Trennlinien). Die Spalte legt
mit `role` fest, wo ihr Wert steht:

| `role` | Platz in der Karte |
|---|---|
| `title` | oben, kräftig. Standard: erste Spalte ohne `role` |
| `subtitle` | unter dem Titel |
| `meta` | Standard für alle anderen: Meta-Zeile, Teile mit „·“; ist der Spaltenkopf Text, steht er davor („Letzte Anmeldung: heute“) |
| `amount` | rechts neben dem Titel, Ziffern gleich breit |
| `badge` | Fuß links |
| `actions` | Fuß rechts, immer sichtbar (kein Hover); Klicks lösen `onRowClick` nicht aus |

Über den Karten steht eine `VeitFilterBar` (siehe [leisten.md](leisten.md)) mit Sortierauswahl (sortierbare Spalten,
auf-/absteigend) und Knopf „Filter (n)“, der die Filter der filterbaren Spalten im Sheet zeigt (dieselben Filter wie
im Spaltenkopf). Aktive Spaltenfilter stehen als entfernbare Chips darunter, „Zurücksetzen“ leert alle.

### Auswahl

`selectable` zeigt eine Checkbox je Zeile/Karte (Trefferfläche 44 px bei `pointer: coarse`) und im Kopf eine für die
sichtbaren Zeilen (gemischt = `indeterminate`). Ist etwas gewählt, erscheint über der Tabelle „3 ausgewählt“ mit
`bulkActions` (Knoten oder Funktion der gewählten Zeilen) und „Auswahl aufheben“. Gesteuert über `selection` +
`onSelectionChange` (Schlüssel aus `getRowKey`), sonst hält die Tabelle die Auswahl selbst. Auswahl auf anderen
Seiten bleibt beim Umschalten der Kopf-Checkbox erhalten.

### API (neu oder geändert)

| Prop | |
|---|---|
| `columns[].priority` | `1` (Standard), `2`, `3`: `3` verschwindet zuerst |
| `columns[].role` | Platz in der Kartenansicht, siehe oben |
| `narrow` | `'cards'` (Standard) oder `'scroll'` |
| `selectable`, `selection`, `onSelectionChange`, `bulkActions` | Auswahl |
| `stickyFirstColumn` | erste Datenspalte bleibt beim waagerechten Scrollen stehen |
| `ariaLabel` | Name der Tabelle für Screenreader (`aria-label` an `<table>` bzw. an der Kartenliste), z. B. „Benutzer“ |
| `toolbarSlot` | Inhalt links über der Tabelle; in der Kartenansicht am Ende der `VeitFilterBar` (`trailing`). Eine eigene Suche gehört in eine `VeitFilterBar` über der Tabelle. |
| `locale`, `texts` | Texte de/en aus `veitDataTableTexts`, einzelne überschreibbar |
| `loadingLabel`, `emptyLabel` | jetzt optional (Standard aus `texts`); `emptyLabel` darf ein `VeitEmptyState` sein |
| `pagination.labels` | jetzt optional (Standard `texts.pagination`) |
| `labels` | **veraltet**, Alias für `texts` |
| `minWidthClassName` | **veraltet**, wirkt nur noch bei `narrow="scroll"` in der Stufe `narrow` |

Zeilen mit `onRowClick` sind per Tastatur erreichbar (`Tab`, `Enter`/Leertaste). Sortierte Spalten tragen `aria-sort`.

Reine Funktionen (getestet in `veitDataTableLayout.test.ts`): `resolveVeitDataTableLevel(measurement, previous?)`,
`veitDataTableNeed`, `veitDataTableHasReduced`, `resolveVeitDataTableRoles`, `veitDataTableSelectionState`,
`toggleVeitDataTableSelectAll`.

### `VeitAdminUsersPage`

Nutzt die Tabelle mit festen Prioritäten: Person (`title`), E-Mail (`priority: 3`, `subtitle`), Rollen (`badge`),
Zusatzspalten der App, Letzte Anmeldung (`meta`), Löschen (`actions`). Breit: alle Spalten; eng (Tablet): E-Mail unter
dem Namen; schmal (Handy): Karten. Zusatzspalten je App über `columns` (Werte liefert der Server über `extend` von
`registerFastifyAdminUsers`), ohne Angabe mit `priority: 2` und `role: 'meta'`:

```tsx
<VeitAdminUsersPage client={usersClient} locale={locale} errorText={errorText}
  columns={[{ id: 'lamps', header: t('adminLamps'), align: 'right', cell: (u) => String(u.lamp_count ?? 0) }]} />
```

## `VeitListItem`

```tsx
<VeitListItem
  leading={<TrackerDot tracker={tracker} />}
  title={tracker.name}
  badge={<VeitStatusBadge>{t('aktiv')}</VeitStatusBadge>}
  meta={[t('vorMinuten', { n: 2 }), t('akku', { p: 64 }), { code: tracker.endpoint }]}
  trailing={<VeitSelect … />}
/>
<VeitListItem title={lamp.name} meta={[lamp.author, lamp.date]} link={<Link to={`/lampen/${lamp.id}`} />} />
```

| Prop | |
|---|---|
| `description` | zweite Zeile unter dem Titel (Beschreibung, Vorschau), einzeilig und gekürzt; `meta` steht darunter |
| `meta` | Knoten oder **Array von Teilen**: Teile mit „·“ dazwischen; umbrochen wird nur zwischen Teilen (der Punkt bleibt am Zeilenende), ein zu langer Teil wird gekürzt. `{ code: string }` ist ein Code-Teil (Pfad, URL, Schlüssel) in Monospace, der hinter `/` umbrechen darf. Einzeln nutzbar als `VeitMetaParts`. |
| `trailingPlacement` | `'auto'` (Standard): `trailing` steht rechts und rutscht unter den Titel (eingerückt bis unter den Titel), wenn neben ihm weniger als 140 px (`VEIT_LIST_ITEM_MIN_BODY_PX`) für Titel und Meta blieben; mit `badge` zusätzlich dessen Breite + 8 px, damit Titel und Badge nebeneinander Platz haben. `'side'`/`'below'` legen es fest. |
| `badge` | hinter dem Titel; passt es nicht mehr daneben, bricht es unter den Titel um (statt in `trailing` zu ragen) |
| `leading` | steht senkrecht mittig zum Titelblock (auch wenn `trailing` darunter steht) |
| `link` | ganze Zeile als Link: Link-Element ohne Kinder (`<Link to="…" />`, `<a href="…" />`). Dann keine Steuerelemente in `trailing`/`actions` (kein Knopf im Link). |
| `selected` | gewählter Eintrag (z. B. das offene Detail neben der Liste in `VeitSplitView`): Zeile in der Primärfarbe hinterlegt, `aria-current` (`page` bei `link`, sonst `true`). |

Gemessen wird die Zeile selbst (Breiten von `leading`, `trailing`, `actions`, `badge`). Reine Funktionen (getestet in
`veitListItemLayout.test.ts`): `resolveVeitListItemTrailing`, `veitListItemBodyWidth`, `veitListItemMinBody`,
`splitVeitCodeBreaks`.

### Mehrfachauswahl (`selection`, `onLongPress`)

| Prop | |
|---|---|
| `selection` | `{ checked, onChange, label }`: Kontrollkästchen vor der Zeile (Trefferfläche 44 px, nicht im Zeilenknopf). Nur setzen, solange eine Auswahl läuft; der Host schaltet dann auch per Klick auf die Zeile um. |
| `onLongPress` | langes Drücken mit Finger oder Stift (nur mit `onClick`), z. B. um die Auswahl zu beginnen; der Klick danach wird geschluckt. Haltezeit und Toleranz fest (`useVeitLongPress`, [gesten.md](gesten.md)). |

Die Maus beginnt die Auswahl über eine Aktion „Auswählen“ des Hosts. Während der Auswahl steht über der Liste statt
der Filterleiste eine `VeitSelectionBar`:

```tsx
{selecting ? (
  <VeitSelectionBar count={ids.length} onClear={endSelection} onSelectAll={selectAll} allSelected={ids.length === rows.length}
    actions={<VeitButton size="sm" onClick={sendMail}>{t('mail')}</VeitButton>} locale={locale} />
) : <VeitFilterBar … />}
<VeitList>
  {rows.map((r) => (
    <VeitListItem key={r.id} title={r.name}
      selection={selecting ? { checked: ids.includes(r.id), onChange: () => toggle(r.id), label: r.name } : undefined}
      onClick={() => (selecting ? toggle(r.id) : open(r.id))} onLongPress={() => startSelection(r.id)} />
  ))}
</VeitList>
```

`VeitSelectionBar`: `count`, `onClear` (X, „Auswahl beenden“), `onSelectAll` + `allSelected` („Alle“), `actions`
(Gruppe rechts, bricht bei Platzmangel um), `locale`/`texts` (`veitSelectionTexts`, de/en; `veitSelectionCountLabel`).

### Gruppen (`VeitList label`)

`<VeitList label="A – D">` setzt eine kleine Überschrift über die Liste und benennt sie damit (`aria-labelledby`).
Mehrere Listen mit `label` hintereinander ergeben eine gruppierte Liste (alphabetisch, nach Tag).

## `VeitActionGrid`

Schnellaktionen eines Details: gleich breite Kacheln (mind. 64 px hoch) mit Icon über dem Wort, bis vier in einer
Zeile. `items: { id, icon, label, onClick | href, primary?, disabled? }[]`, `ariaLabel` (Name der Gruppe). Mit `href`
ein Link (`tel:`, `mailto:`), ohne Ziel oder mit `disabled` gesperrt; `primary` hebt die Hauptaktion hervor.

```tsx
<VeitActionGrid ariaLabel={t('quickActions')} items={[
  { id: 'call', icon: <Phone className="size-4" />, label: t('call'), href: phone ? `tel:${phone}` : undefined },
  { id: 'mail', icon: <Mail className="size-4" />, label: t('email'), href: email ? `mailto:${email}` : undefined },
  { id: 'tpl', icon: <Send className="size-4" />, label: t('sendTemplate'), onClick: sendTemplate, primary: true },
  { id: 'more', icon: <MoreHorizontal className="size-4" />, label: t('more'), onClick: openMore },
]} />
```

### `VeitListGroup`

```tsx
<VeitListGroup title="Dezember 2026" aside="+1.370,00 €">
  {items.map((r) => <VeitListItem key={r.id} … />)}
</VeitListGroup>
```

Gruppe einer Liste mit Kopfzeile: `title` als Überschrift (`h3`, klein, Großbuchstaben) links, `aside` (z. B. Summe)
rechts, darunter die Zeilen als `VeitList`. Für Monatsgruppen (Rechnungen) oder Buchstabengruppen (Personen). Die
Gruppe ist eine `section`, benannt nach dem Titel.

## `VeitEmptyState`

```tsx
<VeitEmptyState
  tone="error"
  title={t('linkUngueltig')}
  description={t('linkUngueltigText')}
  actions={<><VeitButton onClick={resend}>{t('neuerLink')}</VeitButton><VeitButton variant="secondary" asChild><Link to="/">{t('start')}</Link></VeitButton></>}
/>
```

| Prop | |
|---|---|
| `tone` | `'neutral'` (Standard), `'success'` (Haken), `'error'` (Warnzeichen, `role="alert"`), `'locked'` (Schloss; kein Zugriff, Einbettung ungültig) |
| `icon` | eigenes Icon statt des Standard-Icons des Tons |
| `media` | Bild oder Illustration statt Icon |
| `actions` | mehrere Aktionen (Fragment oder Array): nebeneinander, wenn sie passen (Passt-Messung), sonst untereinander in voller Breite |
| `action` | **veraltet**, eine Aktion (steht vor `actions`) |
| `variant` | `'plain'` (Standard, frei auf der Seite), `'framed'` (gestrichelter Rahmen; im `VeitPanel` ohne), `'embedded'` (knapp, in Liste oder Panel; ersetzt scanGut `EmptyHint`) |
| `embedded` | **veraltet**, Alias für `variant="embedded"` |
| `size` | `'md'` (Standard) oder `'sm'` |

Alles steht mittig. `bemPrefix` (Standard `veit-empty`) bleibt für Host-Selektoren; dazu kommen die Modifier
`--<tone>` und `--<variant>`.

**Kompakt (schmale Breiten):** Auf bekannter kompakter Stufe (Hauptspalte einer `VeitPage`, `VeitToolShell`,
`VeitWorkspace`; `useVeitKnownStage`) immer in der kleinen Form wie `size="sm"` (24 px oben/unten, Icon 40 px).