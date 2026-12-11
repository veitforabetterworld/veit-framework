# Navigation und Leisten

Reiter, Segment-Auswahl und der Rahmen des Adminbereichs. Alle Leisten messen ihren Platz mit der Passt-Messung
(`useVeitFit`, siehe [fundament.md](fundament.md)), nie den Viewport. Verhalten und Maße (Abstände, Größen, Überlauf,
Tastatur) sind fest; Props gibt es für Inhalt und Bedeutung.

## `VeitTabBar` (`@veit/react-controls`)

```tsx
const [tab, setTab] = useState<'overview' | 'invoices' | 'budget'>('overview');
const items = [
  { id: 'overview', label: t('overview'), icon: <LayoutGrid className="size-4" /> },
  { id: 'invoices', label: t('invoices'), count: openInvoices },
  { id: 'budget', label: t('budget') },
] as const;

<VeitTabBar value={tab} onChange={setTab} items={items} ariaLabel={t('sections')} panelId="invoice-tabs" />
<VeitTabPanel id="invoice-tabs" value={tab} items={items} onChange={setTab}>…</VeitTabPanel>
```

| Prop | | |
|---|---|---|
| `value`, `items` | Pflicht | aktiver Reiter, Reiter in dieser Reihenfolge |
| `onChange(id)` | | Auswahl (Klick, Pfeiltasten, „Mehr“) |
| `onNavigate(href, id)` | | für Reiter mit `href`: Navigation ohne Seitenwechsel (z. B. `navigate`); ohne Modifikatortaste verhindert die Leiste dann den Seitenwechsel des Browsers |
| `variant` | `underline` (Standard), `segmented` | Reiterleiste mit Linie bzw. kompakte Gruppe |
| `size` | `md` (Standard), `sm` | |
| `overflow` | `measure` (Standard), `scroll` | nur `underline` |
| `semantics` | `tabs` (Standard bei `underline`), `choice` (Standard bei `segmented`), `nav` | `tablist` mit `tab`, `radiogroup` mit `radio`, `nav` mit Links und `aria-current="page"` |
| `sticky` | | klebt oben im scrollenden Bereich (`bg-background`) |
| `fullWidth` | | Reiter teilen die Breite gleichmäßig |
| `panelId` | | bei `tabs`: Id des `VeitTabPanel` (`aria-controls`/`aria-labelledby`) |
| `ariaLabel`, `locale`, `texts` | | Texte `more`, `moreTitle`, `close` (de/en, `veitTabBarTexts`) |

Ein Item: `id`, `label`, `icon?` (vor dem Text), `count?` (Zahl über `VeitCountBadge`, 0 blendet aus), `badge?`
(ReactNode hinter dem Text, z. B. `VeitStatusBadge`), `href?` (Routen-Reiter, als Link gerendert), `disabled?`.

### Verhalten je Breite

- **`measure`** (Standard): Passen alle Reiter, stehen sie in einer Zeile. Sonst bleiben der aktive Reiter und von
  vorn so viele, wie neben „Mehr ▾“ passen (beim ersten, der nicht passt, ist Schluss, damit die Reihenfolge bleibt);
  der Rest steht im Menü „Mehr“. Die Leiste wird nie zweizeilig. „Mehr“ zeigt die Summe der Zähler der verborgenen
  Reiter. Das Menü klappt unter dem Knopf auf; auf kompaktem Container (Stufe des Rahmens aus
  `VeitContainerStageProvider`, sonst die Breite der Leiste < 700 px) kommt es als Sheet (`VeitEntityDialog` im
  Overlay-Modus). Nach der Auswahl wird der Reiter aktiv und damit sichtbar, der Fokus geht auf ihn.
- **`scroll`**: eine wischbare Zeile ohne Scrollbalken, mit Randschatten, solange es links bzw. rechts weitergeht. Der
  aktive Reiter wird waagrecht eingescrollt (die Seite springt nicht; mit `prefers-reduced-motion` ohne Animation).
  Für viele gleichrangige Modi (Brass-Werkbank).
- **`segmented`**: kompakte Gruppe (Ansicht, Zeitraum, Sortierung, Einfach|Profi), so breit wie ihre Segmente
  (höchstens wie der Platz). Passt die Gruppe nicht, bleiben der aktive und von vorn so viele Segmente wie passen mit
  „Mehr ▾“ **in der Gruppe** stehen (Menü bzw. Sheet wie bei `measure`), solange mindestens zwei Segmente sichtbar
  bleiben; sonst wird sie zur Auswahlliste (`VeitSelect`) mit denselben Einträgen. Ersetzt
  `ChoiceButtonGroup variant="segment"` (veraltet). Reine Logik: `resolveVeitSegmentedLayout` (die gemessene Breite
  der ganzen Gruppe entscheidet „alle passen“, damit gerundete Einzelbreiten keinen Überlauf vortäuschen).
- **Mehrere segmentierte Leisten in einer Zeile** (z. B. zwei im `tools`-Platz von `VeitChartFrame` oder zwei in
  `VeitFilterBar chips`): Jede ist nur so breit wie ihre Gruppe, sie teilen sich die Zeile nach Bedarf und fallen
  nicht gemeinsam zur Auswahl zusammen; in einer umbrechenden Zeile (`flex-wrap`) rutscht die zweite in die nächste
  Zeile. Mit `fullWidth` füllt eine Gruppe ihren Platz wie bisher.

Die Leiste nimmt die Breite ihres Platzes (`w-full`, `segmented` ohne `fullWidth`: `w-fit`) und meldet nach außen nur ihre gemessene Breite ohne Überlauf
(`contain: inline-size` mit `contain-intrinsic-inline-size`): In einer Zeile, die sich nach dem Inhalt richtet, wird sie
so breit wie alle Reiter; wird der Platz kleiner, greift der Überlauf. So bestätigt sich die Messung nie selbst.

### Tastatur und Screenreader

- `tabs`/`choice`: ein Tab-Stopp (der aktive Reiter); Pfeil links/rechts wechseln mit Umlauf, Pos1/Ende springen zum
  ersten/letzten, gesperrte werden übersprungen. Auch Reiter im Menü „Mehr“ sind so erreichbar.
- „Mehr“: `aria-haspopup="menu"`, `aria-expanded`; im Menü Pfeil hoch/runter, Pos1/Ende, Escape schließt und gibt den
  Fokus zurück, Klick daneben schließt.
- `nav`: normale Links in der Tab-Reihenfolge, der aktive mit `aria-current="page"`; Mittelklick öffnet einen neuen Tab.
- Trefferflächen bei `pointer: coarse` mindestens 44 px hoch.

Reine Logik in `veitTabBarLayout.ts` (Tests in `veitTabBarLayout.test.ts`): `resolveVeitTabBarOverflow`,
`veitTabBarKeyTarget`, `veitTabBarNeighbors`, `veitTabId`.

### `VeitTabPanel`

Inhalt des aktiven Reiters: `role="tabpanel"`, `id` = `panelId` der Leiste, `aria-labelledby` auf den aktiven Reiter,
fokussierbar. Mit `items` und `onChange` wischt man auf Touch/Stift zum vorherigen/nächsten Reiter
(`useVeitSwipe` aus `@veit/react-dnd`, Komponentenplan Nr. 47; Nachbarn aus `veitTabBarNeighbors`, gesperrte werden
übersprungen). Der Inhalt folgt dem Finger in einer inneren Hülle (das Panel schneidet waagrecht ab), am ersten und
letzten Reiter federt er zurück; senkrechtes Scrollen hat Vorrang, Eingaben und `data-veit-swipe-ignore` wischen
nicht. Schwellen und Rückfederung sind fest ([gesten.md](gesten.md)). Ohne `items`/`onChange` kein Wischen.

### Umstieg

- `badge` als Zahl ist veraltet und wirkt wie `count` (eine Version lang).
- `onChange` ist optional (Routen-Reiter mit `onNavigate`).
- Optik: Standard ist jetzt die Linie unter dem aktiven Reiter statt der hinterlegten Pille; die Leiste bricht nicht
  mehr um. Wer `VeitTabBar` als Sortier- oder Filterumschalter nutzt (z. B. mit `className="border-b-0 pb-0"`), nimmt
  `variant="segmented"`.
- `ChoiceButtonGroup` mit `ChoiceButton variant="segment"` für Ansichts-/Zeitraumwahl → `VeitTabBar variant="segmented"`.

## `VeitAdminLayout` (`@veit/react-admin`)

Rahmen des Adminbereichs (Anmeldung, Admin-Rolle aus dem zentralen Konto, Reiter, Seite). Einen eigenen Zugangsschutz
(`guard`) gibt es nicht: jede App nutzt für `/admin` das zentrale Konto, auch scanGut. Grundlagen in
[../admin.md](../admin.md).

```tsx
<VeitAdminLayout
  loginUrl={LOGIN_URL}
  locale={locale}
  width="wide"
  actions={<VeitButton variant="secondary" size="sm" onClick={logout}>{t('logout')}</VeitButton>}
  items={[
    { path: '/admin/uebersicht', label: t('overview'), icon: <LayoutGrid className="size-4" /> },
    { path: '/admin/meldungen', label: t('reports'), icon: <Flag className="size-4" />, count: openReports },
    { path: '/admin/benutzer', label: t('users'), icon: <Users className="size-4" /> },
    { path: '/admin/einstellungen', label: t('settings'), icon: <Settings className="size-4" /> },
  ]}
/>
```

| Prop | |
|---|---|
| `items` | `{ path, label, icon?, count?, badge? }` |
| `actions` | rechts neben den Reitern (z. B. Abmelden, Link zur Konsole) |
| `width` | `narrow`, `default` (Standard), `wide`, `full`: Reiter und Inhalt gleich breit; `VeitPage` ohne eigenes `width` übernimmt die Breite (`VeitPageWidthProvider`) |
| `fill` | Seiten füllen die Höhe (Karten); die Reiter stehen dann vollbreit |
| `loginUrl`, `locale`, `texts`, `basePath`, `homePath`, `children` | wie bisher |

- Reiter über `VeitTabBar` mit `semantics="nav"`: Links (mit dem `basename` des Routers), Klick navigiert ohne
  Seitenwechsel, gemessen mit Überlauf „Mehr“ (auf kompaktem Container als Sheet), nie zweizeilig.
- Der Rahmen misst die Containerstufe einmal (`useVeitContainerStage`) und reicht sie über `VeitContainerStageProvider`
  an Reiter und Seiten weiter.
- Mit nur einem Reiter gibt es keine Leiste (Aktionen stehen dann allein rechts).
- Ohne Admin-Rolle: `VeitEmptyState tone="locked"` (Schloss) mit „Kein Zugriff“ und Link zur Startseite.
