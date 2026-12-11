# @veit/react-theme

Eine Darstellungs-Steuerung für alle Projekte: **System, Hell, Dunkel**. Standard ist System; das Design folgt der Systemeinstellung, auch live bei einer Änderung. Ein Icon-Knopf im App-Header schaltet System → Hell → Dunkel → System durch (Monitor, Sonne, Mond).

**Projekte haben keine eigene Theme-Logik mehr.** Kein eigenes `prefers-color-scheme`, kein eigenes Setzen von `data-theme`, `color-scheme` oder `theme-color`, kein eigener Storage-Key, keine Klassen `light`/`dark`. `scripts/check-theme-logic.mjs` findet solche Stellen.

## Was einheitlich ist

| | |
|---|---|
| Speicher | `localStorage["veit-theme"]` = `light` oder `dark`. System = kein Eintrag. |
| Dokument | `<html data-theme="light">` bzw. `"dark"`, immer gesetzt. |
| `color-scheme` | über CSS in `@veit/react-controls/theme.css` (`:root` dunkel, `[data-theme="light"]` hell), kein JS |
| `theme-color` | `<meta name="theme-color">` bekommt die Farbe des aktiven Modus; Farben je Projekt |
| Bedienung | `VeitThemeSwitch` in `actions` von `VeitHeaderBar`: erste Aktion, vor Sprache und Konto |
| Beschriftung | „Darstellung: System/Hell/Dunkel“ bzw. „Appearance: System/Light/Dark“ (`veitThemeTexts`) |

## API

```ts
import { VeitThemeProvider, VeitThemeSwitch, useVeitTheme } from '@veit/react-theme';
```

- **`<VeitThemeProvider themeColors? legacyStorageKeys?>`** einmal außen um die App.
  - `themeColors?: { light: string; dark: string }`: Farben für `theme-color`. Ohne Angabe gelten `data-light`/`data-dark` an der Meta in `index.html` (setzt das Vite-Plugin).
  - `legacyStorageKeys?: string[]`: alte Keys des Projekts. Ein Wert `light`/`dark` wird einmal nach `veit-theme` übernommen (ein vorhandener `veit-theme`-Wert gewinnt), danach werden die alten Keys gelöscht.
- **`useVeitTheme()`** → `{ choice, resolved, setChoice, cycle }`
  - `choice`: `'system' | 'light' | 'dark'` (Wahl im Header)
  - `resolved`: `'light' | 'dark'`, die tatsächliche Darstellung, z. B. für Karten-Stile
  - `setChoice(choice)`, `cycle()` (System → Hell → Dunkel → System)
- **`<VeitThemeSwitch locale? texts? size? variant? className?>`**: Icon-Knopf auf Basis von `VeitIconButton`. `locale` `'de' | 'en'` (Standard `de`), `texts` statt `veitThemeTexts[locale]` (z. B. aus dem Host-Katalog), `size` Standard `sm`, `variant` Standard `ghost`.
- Ohne React: `VEIT_THEME_STORAGE_KEY`, `readVeitThemeChoice`, `resolveVeitTheme`, `applyVeitTheme` usw. aus `core.ts`. Nur für Sonderfälle; die App nutzt den Provider.
- Vite: `veitThemeBoot({ themeColors, legacyStorageKeys? })` aus `@veit/react-theme/vite`.

## Einbau in ein Projekt

### 1. Paket eintragen

`apps/web/package.json`:

```json
"@veit/react-theme": "workspace:*"
```

Wie die anderen React-Pakete als Quelltext einbinden: Vite- und TS-Alias `@veit/react-theme` → `veit-framework/packages/react-theme/src/index.ts` (falls das Projekt Aliase je Paket pflegt). `@veit/react-theme/vite` wird nur in `vite.config.ts` gebraucht und über die normale Paketauflösung gefunden. Tailwind: `@source "…/veit-framework/packages/react-theme/src";` zu den anderen `@source`-Zeilen.

### 2. Boot-Skript (kein Aufblitzen beim Laden)

Das Skript `boot/veit-theme-boot.js` setzt vor React `data-theme` und `theme-color`. Es ist ein externes, klassisches Skript (CSP `script-src 'self'` reicht, kein Inline-Skript).

**Empfohlen: Vite-Plugin** in `apps/web/vite.config.ts`:

```ts
import { veitThemeBoot } from '@veit/react-theme/vite';

export default defineConfig({
  plugins: [
    react(),
    veitThemeBoot({
      themeColors: { light: '#f4f7fb', dark: '#0b1220' },
      legacyStorageKeys: ['plenivo_theme'], // nur wenn es alte Keys gibt
    }),
  ],
});
```

Das Plugin liefert `/veit-theme-boot.js` im Dev-Server und im Build aus (immer der Stand des Framework-Pins, keine Kopie) und setzt an den Anfang von `<head>`:

```html
<meta name="theme-color" content="#0b1220" data-light="#f4f7fb" data-dark="#0b1220" />
<script src="/veit-theme-boot.js" data-legacy-keys="plenivo_theme"></script>
```

Eine vorhandene `<meta name="theme-color">` in `index.html` wird ersetzt; am besten dort löschen. Mit `base` in der Vite-Konfiguration stimmt der Pfad automatisch. Projekte mit Android-TWA: `scripts/sync-twa-theme.mjs` erkennt `veitThemeBoot` in `vite.config` und verlangt dann keine Meta in `index.html`; Web-Manifest und TWA behalten die feste Markenfarbe.

**Ohne Vite** (oder eigenes Setup): `veit-framework/packages/react-theme/boot/veit-theme-boot.js` beim Build nach `public/` kopieren (z. B. im `prebuild`-Skript, nicht einchecken) und die zwei Zeilen oben selbst in den `<head>` schreiben, vor jedes andere Skript und Stylesheet. Kein `type="module"`, kein `defer`/`async`.

### 3. Provider

`main.tsx`:

```tsx
import { VeitThemeProvider } from '@veit/react-theme';

<VeitThemeProvider>
  <App />
</VeitThemeProvider>
```

Mit dem Vite-Plugin kommen Farben und alte Keys aus `vite.config.ts`; der Provider braucht dann keine Props. Ohne Plugin: `themeColors={{ light: '…', dark: '…' }}` und `legacyStorageKeys={['…']}` hier angeben. Doppelt angeben schadet nicht, die Werte müssen dann aber gleich sein.

### 4. Knopf im Header

```tsx
import { VeitHeaderBar } from '@veit/react-controls';
import { VeitThemeSwitch } from '@veit/react-theme';

<VeitHeaderBar
  brand={…}
  menu={…}
  actions={
    <>
      <VeitThemeSwitch locale={locale} />
      {/* Sprache, Konto */}
    </>
  }
/>
```

Der Knopf steht als erste Aktion vor Sprache und Konto. Bei wenig Platz wandert er mit den übrigen Aktionen in den Hamburger der Kopfzeile und zeigt dort „Darstellung: …“ als Zeile. Siehe [docs/header-bar.md](../../docs/header-bar.md). Kein zweiter Schalter in Kontoeinstellungen oder auf der Landingpage.

### 5. Farben und CSS

- Die Paletten kommen aus `@veit/react-controls/theme.css` und der Brand-Datei: dunkel unter `:root`, hell unter `[data-theme="light"]`. Eigene Farben (Marke, Kategorien, Shops) legt das Projekt als Theme-Tokens an: [docs/theme-tokens.md](../../docs/theme-tokens.md). Brand-Dateien setzen nur Custom Properties für diese beiden Selektoren; Klassen `.light`/`.dark` und `@media (prefers-color-scheme)` entfallen.
- `color-scheme` setzt `theme.css`; das Projekt setzt es nicht selbst.
- Was die tatsächliche Darstellung braucht (Kartenstil, Diagrammfarben), liest `useVeitTheme().resolved`.

### 6. Alte Logik entfernen

Eigenen ThemeContext, `theme.ts`, eigene Storage-Keys, Schalter in Einstellungen löschen; alte Keys in `legacyStorageKeys` eintragen. Prüfen:

```sh
node veit-framework/scripts/check-theme-logic.mjs --src apps/web/src --strict
```

Einzelne Zeilen, die bewusst bleiben, mit `theme-logic-ignore` markieren.

## Tests

`pnpm test` (vitest, jsdom): Standard System, Durchschalten, Speichern, alte Keys, Reaktion auf `matchMedia`, theme-color, anderer Tab, Vite-Plugin, und dass das Boot-Skript in allen Fällen dasselbe Ergebnis liefert wie `core.ts`.
