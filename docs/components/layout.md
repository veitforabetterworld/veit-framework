# Seitenlayouts: Liste + Detail, Abschnitte

`VeitSplitView` und `VeitSectionLayout` aus `@veit/react-controls` (Komponentenplan 3.4, Bausteine 16 und 17) und
die darauf umgebauten Kontoabschnitte aus `@veit/react-account` (Baustein 44). Grundlage ist das
[Fundament](fundament.md): beide messen ihren eigenen Container, nie den Viewport.

Maße, Schwellen, Lesekante und Wischverhalten sind fest (Grundregel 6). Es gibt kein `listWidth`, keine
Navigationsbreite und keine Stufen-Props.

Abgrenzung (K11): `VeitSplitView` = Liste + Detail **mit Auswahl** (schmal: Detail als eigene Ansicht).
`VeitPage aside` = Inhalt + Begleitspalte ohne Auswahl. `VeitWorkspace` = Fläche + Panels.

## `VeitSplitView`

```tsx
<VeitSplitView
  fill
  listHeader={{ title: t('chatbots'), actions: <VeitIconButton label={t('add')} icon={<Plus />} onClick={add} /> }}
  list={<VeitList>{bots.map((b) => <VeitListItem key={b.id} title={b.name} link={<Link to={`/chatbots/${b.id}`} />} />)}</VeitList>}
  selectedId={id ?? null}                        // aus der Route /chatbots/:id
  onBack={() => navigate('/chatbots')}
  detailHeader={bot ? { title: bot.name, meta: [bot.provider, bot.voice], actions: settingsButton } : undefined}
  detail={bot ? <Chat bot={bot} /> : null}
  emptyDetail={<VeitEmptyState title={t('pickBot')} />}
/>
```

| Prop | |
|---|---|
| `list` | Liste (meist `VeitList` + `VeitListItem`). |
| `listHeader` | `{ title, badge?, subtitle?, meta?, leading?, count?, actions? }` – Kopf über der Liste (`VeitSplitViewHeader`). |
| `detail`, `detailHeader` | Inhalt und Kopf (`title`, `badge` neben dem Titel, `subtitle` als Unterzeile direkt unter dem Titel, `meta` als Text oder Teile mit „·“ darunter, `leading`, `actions`). Als Sheet (`narrowDetail="sheet"`) stehen `subtitle`/`meta` als Beschreibung, `badge` vor den Aktionen. |
| `selectedId` | Auswahl aus der URL; `null` = keine. |
| `onBack` | Zurück zur Liste (Host-Navigation). Auch Wischen vom Rand und Schließen des Sheets. |
| `emptyDetail` | Breit ohne Auswahl im Detail. |
| `narrowDetail` | `page` (Standard) oder `sheet`. |
| `fill` | Füllt die Höhe des Elternteils; nur Liste und Detail scrollen innen. |
| `detailFill` | Das Detail ist eine füllende Fläche (`VeitChat`): ohne Innenabstand und ohne äußeres Scrollen; der Inhalt bringt seine Abstände mit. |
| `ariaLabel`, `locale`, `texts` | Name der Liste; Texte `veitLayoutTexts` (de/en). |

Verhalten (gemessen mit `useVeitWidthAtLeast(VEIT_SPLIT_TWO_COLUMN_PX)`, 8 px Hysterese):

| Containerbreite | Darstellung |
|---|---|
| ≥ 716 px (Liste 260 + Abstand 16 + Detail 440) | Zwei Karten nebeneinander. Liste `clamp(260 px, 25 %, 360 px)` (`grid-cols-veit-split`), Detail der Rest; ohne Auswahl `emptyDetail`. |
| < 716 px, keine Auswahl | Nur die Liste. |
| < 716 px, Auswahl, `page` | Nur das Detail mit `VeitBackButton` im Kopf; Fokus springt ins Detail. Wischen nach rechts, das am linken Rand (32 px) beginnt, ruft `onBack` (`useVeitSwipe`, nur Touch/Stift). |
| < 716 px, Auswahl, `sheet` | Liste bleibt, Detail als `VeitOverlayDialog` (unten als Sheet); Schließen ruft `onBack`. |

Die Detail-Mindestbreite ist 440 px statt 480 px aus dem Plan, damit ein Tablet (768 px, 24 px Seitenrand) wie im
Zielbild des Sprachassistenten zwei Spalten zeigt. Reine Logik in `veitSplitViewLogic.ts`
(`resolveVeitSplitViewLayout`, `veitSplitListWidth`, `veitSplitEdgeSwipe`; Tests in `veitSplitViewLogic.test.ts`, auch
gegen die Tokens `--veit-split-*` in `theme.css`).

Eine Rahmenebene: Liste und Detail sind die Karten; was darin steht, zeichnet keinen eigenen Rahmen. Das Detail hat
16 px Innenabstand.

**Kompakt (schmale Breiten):** Das Detail als eigene Seite (schmal, `narrowDetail="page"`) ist randlos: keine Karte im
Seitenrand, Kopf und Inhalt bündig mit dem Rand der Seite, Kopf mit 8 px statt 12 px oben/unten, `subtitle` und `meta`
in einer gekürzten Zeile („Unterzeile · Meta“). Breit und als Sheet unverändert (`veitSplitDetailFrame`).

## `VeitSectionLayout`

Abschnitte mit Navigation für Einstellungen (Konto, Organisation, Tool, Kalender) und Lesetexte (FAQ, API-Doku,
Datenschutz). Ersetzt die geplanten VeitSettingsNav/VeitSettingsLayout (K4).

```tsx
// Eine Seite mit Sprungmarken (anchor)
<VeitSectionLayout
  sections={[
    { id: 'allgemein', label: t('general'), icon: <Settings className="size-4" /> },
    { id: 'zugriff', label: t('access'), icon: <Users className="size-4" /> },
    { id: 'gefahr', label: t('danger'), icon: <TriangleAlert className="size-4" />, danger: true },
  ]}
>
  <VeitSettingsSection id="allgemein" title={t('general')}>…</VeitSettingsSection>
  <VeitSettingsSection id="gefahr" title={t('danger')} tone="danger">…</VeitSettingsSection>
  <VeitSettingsSection id="zugriff" title={t('access')}>…</VeitSettingsSection>
</VeitSectionLayout>

// Unterrouten (routes), z. B. das zentrale Konto
<VeitSectionLayout
  mode="routes"
  sections={[
    { id: 'uebersicht', label: t('overview'), path: '/konto', overview: true },
    { id: 'sicherheit', label: t('security'), path: '/konto/sicherheit', summary: t('securitySummary') },
    { id: 'loeschen', label: t('delete'), path: '/konto/loeschen', danger: true },
  ]}
  active={sectionFromRoute}            // null/undefined = Übersicht
  onNavigate={(path) => navigate(path)}
  header={<AccountBadge />}
>
  <Outlet />
</VeitSectionLayout>
```

| Prop | |
|---|---|
| `sections` | `{ id, label, icon?, summary?, badge?, danger?, path?, group?, overview? }[]` in Lesereihenfolge. |
| `mode` | `anchor` (Standard): alle Kinder auf einer Seite, Kinder tragen die gleiche `id`. `routes`: Kinder sind der aktive Abschnitt. |
| `narrow` | Kompakt: `hub` (Standard bei `routes`) oder `select` (Standard bei `anchor`). |
| `active`, `onNavigate`, `hubPath` | Nur `routes`: aktiver Abschnitt, Navigation ohne Seitenwechsel, Ziel von „Zurück“ ohne `overview`-Abschnitt. |
| `back` | Nur `routes`: `{ path, label }` für eine Unterseite im aktiven Abschnitt (Detail eines Eintrags, z. B. `/konto/gruppen/:id`). Zurück führt in jeder Stufe dorthin, als eigene Zeile „← `label`“ über dem Inhalt (auch kompakt statt zur Übersicht). |
| `header` | Über der Abschnittsliste (breit) bzw. der Übersichtsliste (kompakt). |
| `asideExtra` | Unter der Abschnittsliste (breit), sonst nach dem Inhalt. |
| `minSections` | `anchor`: darunter keine Navigation unter „breit“ (Standard 4). |
| `ariaLabel`, `locale`, `texts` | Name der Navigation; Texte `veitLayoutTexts`. |

Verhalten je Containerstufe (`useVeitContainerStage`):

| Stufe | Navigation |
|---|---|
| breit (≥ 1100 px) | Linke, klebende Abschnittsliste (240 px, `grid-cols-veit-section`) mit `header` und `asideExtra`. `anchor`: Scroll-Spy (`aria-current="location"`), Klick springt weich (bei `prefers-reduced-motion` ohne Animation), setzt den Hash und den Fokus. `routes`: aktiver Eintrag `aria-current="page"`. |
| mittel (700–1099 px) | Klebende Reiter `VeitTabBar semantics="nav"` über dem Inhalt (gemessen, Überlauf in „Mehr“). |
| kompakt (< 700 px) | `hub`: Übersichtsliste (Icon, Titel, `summary`, Chevron), jeder Abschnitt eine eigene Ansicht mit Zurück; waagrecht wischen wechselt zum Nachbarabschnitt (`useVeitSwipe`). Bei `anchor` legt das Öffnen einen History-Eintrag (`#id`) an, Browser-Zurück schließt. `select`: klebende Auswahl „Abschnitt“. |

- Gefahrenzonen (`danger`) stehen **immer zuletzt**: in der Navigation (eigene Gruppe mit Trennlinie, rot) und bei
  `anchor` auch im Inhalt (Kinder werden an ihrer `id` erkannt und umsortiert).
- `group`: aufeinanderfolgende Abschnitte mit gleicher Gruppe bekommen eine Überschrift (FAQ, API-Doku).
- `anchor` mit weniger als `minSections` Abschnitten: unter „breit“ keine Navigation. `routes` hat immer eine.
- **Stufe in einer `VeitPage`:** Füllt das Layout die Hauptspalte einer `VeitPage` (`useVeitPageMain`), gilt die
  Stufe der Seite, die ohne ihren Rand gemessen wird. Sonst erreichte es in `VeitPage width="default"` nie „breit“
  (1152 px Seite − 2 × 32 px Rand = 1088 px < 1100 px). Steht es schmaler (Karte, neben einer Begleitspalte), misst es
  sich selbst. Reine Logik: `resolveVeitSectionStage`.
- Lesekante: 16 px unter der klebenden Leiste bzw. dem oberen Rand des scrollenden Vorfahren; am Ende der Seite ist
  der letzte Abschnitt aktiv. Ein Hash beim Laden (`#sicherheit`) springt dorthin (kompakt `hub`: öffnet ihn).
- Reine Logik in `veitSectionLayoutLogic.ts` (`orderVeitSections`, `resolveVeitSectionNav`, `resolveVeitSectionSpy`,
  `veitSectionGroups`, `veitSectionNeighbors`, `veitSectionFromHash`, `veitScrolledToEnd`; Tests in
  `veitSectionLayoutLogic.test.ts`).

**Kompakt (schmale Breiten):** Im `hub` beginnt die Übersicht mit 16 px Abstand. In einem Abschnitt übernimmt der erste
`VeitPanel` mit Titel (also auch `VeitSettingsSection`) „Zurück zur Übersicht“ als Pfeil-Knopf vor seinem Titel (36 px,
grober Zeiger 44 px, `aria-label` „Zurück zur Übersicht“); die eigene Zeile darüber entfällt. Rendert der Abschnitt
keinen Panel mit Titel, bleibt die Zeile wie bisher.

## Kontoabschnitte (`@veit/react-account`)

Alle Abschnitte haben `id`, `locale` und `texts` (`veitAccountTexts` de/en; neue Schlüssel sind in
`VeitAccountTexts` optional und kommen sonst aus `veitAccountTextsFor(locale)`), dazu `embedded` für die Zeilen ohne
eigene Karte (z. B. Passwort und Zwei-Faktor im Abschnitt „Sicherheit“).

| Baustein | Neu |
|---|---|
| `VeitAccountSettings` | Auf `VeitSectionLayout mode="anchor"`: `#profil`, `#sicherheit` (Passwort-Zeile, Zwei-Faktor-Methoden), `#geraete`, `#loeschen` (Gefahrenzone). Host-Abschnitte über `sections={[{ id, label, icon, order, content }]}` (Profil 10, Sicherheit 20, Geräte 30, Löschen 100, ohne `order` 50). `user.hasPassword === false` + `client.setPassword` → „Passwort setzen“. `children` bleibt eine Version (nach dem Profil, ohne Navigation). |
| `VeitAccountSettings`/`VeitSsoAccountSettings` `minSections` | wird an `VeitSectionLayout` durchgereicht (z. B. `3`, damit eine kurze Kontoseite auch auf „mittel“ Reiter bekommt). Auf „breit“ steht die Abschnittsliste unabhängig davon immer. |
| `VeitSsoAccountSettings` | Ebenso (`#profil`, `#geraete`), Links in das zentrale Konto: `veitAccountDeepLink(manageUrl, 'security' \| 'devices' …)` → `…/konto/sicherheit`, `…/konto/geraete`. |
| `VeitAccountPasswordSection` | Zeile „Passwort · gesetzt · Ändern…“ mit Dialog (`hasPassword`, `onChange`, `onSet`, `policy`). Ohne Passwort Modus „setzen“ (nur neues Passwort). Die alte Formular-API (`currentPassword`, `onSubmit` …) gilt eine Version. |
| `VeitAccountMfaSection` | `methods={[{ id, kind: 'totp' \| 'email', enabled, setup?, onEnable?, onDisable?, disableNeedsPassword? }]}`: Zeilen mit Status und Einschalten/Ausschalten; Authenticator-App im `VeitWizardDialog` (QR-Code → `VeitCodeInput`), Ausschalten mit Nachfrage (auf Wunsch mit Passwort). Alte API (`status`, `setupSlot`) eine Version. |
| `VeitAccountPasskeysSection` | Neu (aus dem Konto): Liste mit „hinzugefügt am“, Entfernen mit Nachfrage, Hinzufügen mit Namen im `VeitPromptDialog` (Vorschlag „Firefox · Linux“). WebAuthn: `veitPasskeyCreation`/`veitPasskeyAssertion`, Fehler `VeitPasskeyError` (`cancelled`/`failed`). |
| `VeitAccountSessionsSection` | `AccountSession.since`/`lastSeen` → „seit … · zuletzt aktiv vor 9 Tagen“, dieses Gerät zuerst mit Badge, `confirmRemove` (auch `true` für Standardtexte), `onRevokeOthers` („Alle anderen abmelden“ mit Nachfrage), `actions`, `description`. Label-Props sind optional. |
| `VeitAccountDeletionSection` | `tone="danger"`, `onDelete` + `confirmEmail`: `VeitConfirmDialog` mit `confirmText` (Adresse eintippen). `onRequestDeletion` eine Version. |

`AccountClient` hat neu (optional) `setPassword({ newPassword })` und `revokeOtherSessions()`.
`createRestAccountClient` liefert `since`/`lastSeen` und erledigt „Alle anderen abmelden“ auf dem Client (meldet jede
andere Sitzung einzeln ab), bis der Server einen eigenen Endpunkt hat.
