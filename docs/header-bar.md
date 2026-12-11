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

Ändert sich der Inhalt (z. B. nach der Anmeldung ein Name statt „Anmelden“), wird neu gemessen. Die Logik steht in
`resolveVeitHeaderBarLevel` (`packages/react-controls/src/veitHeaderBarLayout.ts`, mit Tests), die Messung selbst ist
der allgemeine Hook `useVeitFit` ([components/fundament.md](components/fundament.md)).

`VeitMenuBar` allein (z. B. als Bereichsnavigation unter der Kopfzeile) misst genauso: passen die Einträge in den
Platz, stehen sie in einer Zeile, sonst ein Hamburger. Innerhalb der Kopfzeile nicht `VeitMenuBar` einsetzen, sondern
das Prop `menu`, damit Menü und Aktionen einen gemeinsamen Hamburger haben.

## Beispiel

```tsx
import { Link } from 'react-router-dom';
import { LogIn, LogOut, Plus, UserRound } from 'lucide-react';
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
            {user ? (
              <>
                <VeitHeaderAction icon={<UserRound className="size-4" />} label={t('navAccount')} link={<Link to="/konto" />} />
                <VeitHeaderAction icon={<LogOut className="size-4" />} label={t('logout')} onClick={() => void logout()} />
              </>
            ) : (
              <VeitHeaderAction icon={<LogIn className="size-4" />} label={t('login')} onClick={signIn} />
            )}
          </>
        }
        pinned={<VeitHeaderAction variant="primary" icon={<Plus className="size-4" />} label={t('newLamp')} link={<Link to="/neu" />} />}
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
| `variant` | `app` (Standard): Kopf der Seite mit Fläche und Linie. `panel`: Kopf einer Karte oder eines Widgets ohne eigene Fläche. |
| `locale`, `texts` | Sprache der eingebauten Texte (Menü öffnen/schließen, Navigation); `de`/`en`, `de-DE` geht auch. |

Die Fläche (`bg-card`, `border-border`) und alle Farben kommen aus dem Theme der App. Eine eigene Fläche (z. B.
`sticky top-0`, halbtransparent) ersetzt die Standardfläche über `surfaceClassName`; Zusätze ohne Ersatz (`shrink-0`)
gehen über `className`.

Messkopien: Branding, `actions` und `pinned` werden zum Messen unsichtbar mitgerendert. Was dort Daten lädt oder pollt
(z. B. ein Zähler an der Glocke), holt die Daten deshalb im Layout und reicht sie als Prop hinein.

### `VeitHeaderBrand`

`logoSrc` (quadratisches App-Icon, meist `/app-icon.svg` aus `veit-app-icons`) oder `logo` (eigenes Element, z. B. ein
breites Wortmarken-SVG), `name`, optional `tagline`. Bei wenig Platz bleibt nur das Logo, der Name ist dann nur noch
für Screenreader da. `useVeitHeaderBar()` liefert `compact` und `roomy` für eigene Brand-Inhalte.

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
