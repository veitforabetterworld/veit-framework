# Kopfzeile und Menü

Alle Apps haben dieselbe Kopfzeile (`VeitHeaderBar`) und dasselbe Menü (`VeitMenuBar`) aus `@veit/react-controls`.
Das Projekt bringt nur sein Branding mit (Logo, Name, Farben aus der Brand-Datei) und die Einträge. Eigene Header,
Nav-Links mit eigenen Klassen, eigene Hamburger oder `flex-wrap`-Navigationen gibt es in den Apps nicht.

## Responsiv nach Inhalt, nicht nach Breakpoints

Die Kopfzeile misst die echte Breite ihrer Teile (unsichtbare Messkopien, `ResizeObserver`) und nimmt die erste Stufe,
in der alles in eine Zeile passt:

| Stufe | Branding | Menü | Aktionen |
|---|---|---|---|
| reichlich Platz | Logo, Name, Tagline | in der Leiste | mit Text |
| 0 | Logo, Name | in der Leiste | mit Text |
| 1 | Logo, Name | im Hamburger | mit Text |
| 2 | nur Logo | im Hamburger | nur Icons |
| 3 | nur Logo | im Hamburger | im Hamburger (angeheftete bleiben als Icon) |

Angeheftet sind `pinned`, die Glocke (`notifications`) und das Konto-Menü (`account`): Sie bleiben in jeder Stufe in
der Leiste, auf Stufe 0 und 1 mit Text (Konto: Avatar und Name), ab Stufe 2 nur als Icon.

Reicht selbst Stufe 3 nicht (z. B. ein langer Werkzeugtitel in `VeitToolShell` bei 375 px), schrumpft das Branding und
kürzt seinen Text mit Auslassungszeichen; angeheftete Knöpfe und der Hamburger bleiben immer ganz in der Leiste. Die
Messkopien messen weiter die volle Breite, die Stufe springt dadurch nicht.

Ändert sich der Inhalt (z. B. nach der Anmeldung ein Name statt „Anmelden“), wird neu gemessen. Die Logik steht in
`resolveVeitHeaderBarLevel` (`packages/react-controls/src/veitHeaderBarLayout.ts`, mit Tests), die Messung selbst ist
der allgemeine Hook `useVeitFit` ([components/fundament.md](components/fundament.md)).

`VeitMenuBar` allein (z. B. als Bereichsnavigation unter der Kopfzeile) misst genauso: passen die Einträge in den
Platz, stehen sie in einer Zeile, sonst ein Hamburger. Innerhalb der Kopfzeile nicht `VeitMenuBar` einsetzen, sondern
das Prop `menu`, damit Menü und Aktionen einen gemeinsamen Hamburger haben.

## Beispiel

```tsx
import { Link } from 'react-router-dom';
import { LogIn, Plus } from 'lucide-react';
import { AppShell, VeitHeaderAction, VeitHeaderBar, VeitHeaderBrand } from '@veit/react-controls';
import { useVeitMenuNav } from '@veit/react-navigation';
import { VeitLocaleSwitch } from '@veit/react-i18n';
import { VeitThemeSwitch } from '@veit/react-theme';

export function Layout({ children }: { children: ReactNode }) {
  const { t, locale } = useI18n();
  const { user, logout } = useAccount();
  const nav = useVeitMenuNav([
    { to: '/', label: t('navGallery') },
    ...(user ? [{ to: '/meine-lampen', label: t('navMine') }] : []),
    ...(user?.is_admin ? [{ to: '/admin', label: t('navAdmin') }] : []),
  ]);
  return (
    <AppShell variant="fixed">
      <VeitHeaderBar
        className="shrink-0"
        locale={locale}
        brand={
          <Link to="/" className="text-inherit no-underline">
            <VeitHeaderBrand logoSrc="/app-icon.svg" name={t('appName')} />
          </Link>
        }
        menu={nav.items}
        onNavigate={nav.onNavigate}
        menuAriaLabel={t('mainNavigation')}
        actions={
          <>
            <VeitThemeSwitch locale={locale} />
            <VeitLocaleSwitch />
            {user ? null : <VeitHeaderAction icon={<LogIn className="size-4" />} label={t('login')} onClick={signIn} />}
          </>
        }
        pinned={<VeitHeaderAction variant="primary" icon={<Plus className="size-4" />} label={t('newLamp')} link={<Link to="/neu" />} />}
        account={user ? { label: user.name, description: user.email, href: '/konto', onLogout: () => void logout() } : undefined}
      />
      <main id="main" className="min-h-0 flex-1 overflow-auto">{children}</main>
    </AppShell>
  );
}
```

## Bausteine

### `VeitHeaderBar`

| Prop | |
|---|---|
| `brand` | Branding des Projekts, meist `<Link to="/"><VeitHeaderBrand …/></Link>`. |
| `menu`, `onNavigate`, `menuAriaLabel` | Hauptmenü als Liste von `VeitMenuItem` (`id`, `label`, `href`, `active`, `icon`, `badge`, `onSelect`). Mit React Router liefert `useVeitMenuNav` beides. |
| `center`, `centerClassName` | Bereich zwischen Menü und Aktionen, der mitwächst (Suchfeld, Anker-Navigation). Seine Mindestbreite (`centerClassName`, Standard `min-w-40`) zählt bei der Messung mit. |
| `actions` | Rechts: Theme, Sprache, Konto, Anmelden/Abmelden … Bei wenig Platz nur Icons, bei sehr wenig Platz im Hamburger. |
| `pinned` | Bleibt immer in der Leiste (z. B. Plus-Knopf für „Neu“); bei wenig Platz nur Icon. |
| `notifications` | Glocke mit Zähler, angeheftet rechts neben `pinned` (siehe unten). |
| `account` | Konto-Menü, angeheftet ganz rechts (siehe unten). |
| `variant` | `app` (Standard): Kopf der Seite mit Fläche und Linie. `panel`: Kopf einer Karte oder eines Widgets ohne eigene Fläche. |
| `onLevelChange` | meldet die gemessene Stufe (0–3), nur zur Beobachtung (z. B. `VeitToolShell`: ab Stufe 2 wird die Primäraktion zum schwebenden Knopf). |
| `locale`, `texts` | Sprache der eingebauten Texte (Menü öffnen/schließen, Navigation, Konto-Menü, Konto, Abmelden, Benachrichtigungen, Schließen); `de`/`en`, `de-DE` geht auch. |

Die Fläche (`bg-card`, `border-border`) und alle Farben kommen aus dem Theme der App. Eine eigene Fläche (z. B.
`sticky top-0`, halbtransparent) ersetzt die Standardfläche über `surfaceClassName`; Zusätze ohne Ersatz (`shrink-0`)
gehen über `className`.

Messkopien: Branding, `actions`, `pinned`, Glocke und Konto-Knopf werden zum Messen unsichtbar mitgerendert. Was dort
Daten lädt oder pollt, holt die Daten deshalb im Layout und reicht sie als Prop hinein (z. B. `notifications.count`).

### Konto-Menü (`account`)

Ein Avatar-Knopf mit Menü, immer angeheftet: In der Leiste Avatar und Name (solange Platz ist, sonst nur der Avatar),
Name als Tooltip und im aria-label („Konto-Menü (Veit Götz)“). Ersetzt die Aktionen „Konto“ und „Abmelden“ in
`actions` und den Eintrag „Konto“ im Hauptmenü.

| Feld | |
|---|---|
| `label` | Name der Person oder Wallet; im Knopf und als Kopf des Menüs. |
| `description` | Zweite Zeile im Kopf, z. B. die E-Mail-Adresse. |
| `leading` | Avatar oder Farbfeld; füllt einen runden Platz in Icon-Größe (`<img className="size-full object-cover" alt="" …/>`, Farbfeld mit `size-full`). Ohne: Anfangsbuchstabe von `label`. Kein `VeitPersonAvatarThumb` (der öffnet selbst eine Vorschau). |
| `href` | Link zur Kontoseite: Eintrag „Konto“ (Framework-Text) oben im Menü. |
| `items` | Weitere Einträge (`VeitMenuItem`: `id`, `label`, `href`, `icon`, `badge`, `active`, `onSelect`). Aufeinanderfolgende Einträge bilden einen Abschnitt; eine Gruppe `{ id, label?, items }` einen eigenen mit Überschrift. Setzt ein Eintrag `selected`, ist der Abschnitt eine Auswahl: Haken am gewählten Eintrag, `aria-current="true"` (Organisationen, Wallets). |
| `extras` | Inhalte wie im Hamburger (`surface: 'menu'`), z. B. `VeitThemeSwitch`, `VeitLocaleSwitch`, `VeitHeaderAction`; als Zeilen mit Text vor „Abmelden“. |
| `onLogout` | Eintrag „Abmelden“ (Framework-Text) ganz unten. |
| `ariaLabel` | aria-label des Knopfs, wenn „Konto-Menü (label)“ nicht passt (Wallet: „Wallet wechseln (Haushalt)“). |

Verhalten (fest, nicht per Prop änderbar):

- **Breiter Container** (ab 700 px, `useVeitContainerStage` an der Leiste): Popover rechtsbündig unter der Leiste wie
  der Hamburger, mit Kopf (Avatar, Name, Beschreibung). Schließt bei Escape (Fokus zurück auf den Knopf), Klick
  daneben und Auswahl. Mit der Tastatur geöffnet, steht der Fokus auf dem ersten Eintrag.
- **Kompakter Container** (unter 700 px): `VeitSheetDialog` von unten mit Name und Beschreibung als Titel; Zurück-Taste,
  Wischen, X und Escape schließen es. Nach einer Auswahl läuft die Aktion (Navigation, `onSelect`, Abmelden) erst,
  wenn das Sheet seinen Verlaufseintrag abgebaut hat, sonst würde das Zurück die neue Seite wieder verlassen.
- Die Darstellung wird beim Öffnen festgelegt; ändert sich die Breite bei offenem Menü, bleibt es, wie es ist.
- `href`-Einträge navigieren über `onNavigate` der Kopfzeile (ohne Seitenwechsel), sonst normal; mit Strg/Cmd/Umschalt
  öffnet der Browser einen neuen Tab und das Menü bleibt offen.
- Einträge haben bei `pointer: coarse` 44 px Höhe.

Wer was ins Konto-Menü legt (Entscheidung zu Frage 2 der Designvorlagen):

| Dienst | `account` | Darstellung, Sprache |
|---|---|---|
| Plenivo | `href`, Gruppe „Meine Organisationen“ (Auswahl), Feedback, Admin, `onLogout` | als `extras` im Konto-Menü |
| Sprachassistent, Tracker, Lampdesigner, Hochwasserdienst, Brass, Konto | `href` (im Konto-Dienst entfällt er), `onLogout` | eigene Aktionen in `actions` |
| scanGut | aktive Wallet: `leading` Farbfeld, Wallets als Auswahl, „Wallets verwalten“; kein `onLogout` | eigene Aktionen in `actions` |

„Konto“ steht in keinem Dienst mehr im Hauptmenü. Auf Anmeldeseiten (ohne Sitzung) gibt es kein `account`; dort stehen
Darstellung und Sprache immer als eigene Aktionen in der Kopfzeile.

```tsx
// scanGut: aktive Wallet im Kopf
<VeitHeaderBar
  …
  pinned={<VeitHeaderAction variant="primary" icon={<ScanLine className="size-4" />} label={t('scan')} onClick={openScanner} />}
  account={{
    label: wallet.name,
    ariaLabel: tf('switchWallet', { name: wallet.name }),
    leading: <span className="size-full" style={{ backgroundColor: wallet.color }} />,
    items: [
      { id: 'wallets', label: t('wallets'), items: wallets.map((w) => ({ id: w.id, label: w.name, selected: w.id === wallet.id, onSelect: () => setWallet(w.id) })) },
      { id: 'manage', label: t('manageWallets'), href: '/wallets', icon: <Wallet className="size-4" /> },
    ],
  }}
/>
```

### Benachrichtigungen (`notifications`)

`{ count, link?, onClick?, active? }`: Glocke, immer nur Icon, mit `VeitCountBadge` (ab 100 „99+“, bei 0 ohne Badge).
aria-label und Tooltip „Benachrichtigungen (3 ungelesen)“. `link` wie bei `VeitHeaderAction` (`<Link to="…" />`).
Den Zähler lädt das Layout und reicht ihn herein (die Messkopie lädt nichts).

Reine Funktionen (getestet in `veitHeaderAccount.test.ts`): `veitHeaderAccountSections` (Einträge zu Abschnitten),
`veitHeaderNotificationsLabel`, `veitHeaderAccountPresentation` (`compact` → `sheet`, sonst `popover`).

### `VeitHeaderBrand`

`logoSrc` (quadratisches App-Icon, meist `/app-icon.svg` aus `veit-app-icons`) oder `logo` (eigenes Element, z. B. ein
breites Wortmarken-SVG), `name`, optional `tagline`. Bei wenig Platz bleibt nur das Logo, der Name ist dann nur noch
für Screenreader da. `useVeitHeaderBar()` liefert `compact` und `roomy` für eigene Brand-Inhalte, dazu `measuring`
(`true` in den unsichtbaren Messkopien): Ein Baustein, der je nach Stufe woanders erscheint, bleibt in der Messkopie
stehen, damit die Stufe nicht hin und her springt (so die Primäraktion von `VeitToolShell`).

**Kompakt (schmale Breiten):** Auf Stufe 2/3 (nur Logo) zeigt die Marke ihren Namen gekürzt, solange neben Logo, Icons
und Hamburger noch mindestens 72 px frei sind (`resolveVeitHeaderBarCompactName`); sonst nur für Screenreader. Die Stufe
selbst ändert sich dadurch nicht.

### `VeitHeaderAction`

Eine Aktion für `actions` und `pinned`: `icon` (`size-4`), `label`, optional `title` (Tooltip, wenn es mehr sagen
soll), `onClick` oder `link` (`<Link to="…" />`, `<a href="…" />`), `variant` (`ghost`, `secondary`, `primary`),
`active`, `iconOnly` (in der Leiste nie Text). In der Leiste mit Text, bei wenig Platz nur Icon, im Hamburger als
Zeile mit Text. `VeitThemeSwitch` und `VeitLocaleSwitch` verhalten sich genauso.

Eigene Bausteine lesen dafür `useVeitInlineActionLayout()` (`showInlineLabels`) und `useVeitInlineActionMenu()`
(`surface` `inline` oder `menu`, `closeMenu`); `VeitInlineActionMenuOnly`/`VeitInlineActionInlineOnly` zeigen
Inhalte nur an einer der beiden Stellen.

### `VeitMenuBar`

`items`, `onNavigate`, `locale`/`texts`, `ariaLabel`. Für Menüs außerhalb der Kopfzeile.

### `useVeitMenuNav` (`@veit/react-navigation`)

`useVeitMenuNav([{ to, label, icon?, badge?, exact? }])` → `{ items, onNavigate }`: markiert den aktuellen Bereich
(`/` nur exakt, sonst auch Unterseiten) und navigiert ohne Seitenwechsel.

## Ersetzt

`VeitAppHeader` (Slots mit festen `sm:`-Breakpoints) und `VeitResponsiveInlineActionBar` (Messung nur für die
Aktionen) sind entfernt. `VeitAppFooter` bleibt.
