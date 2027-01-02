# App: eine Oberfläche für Webseite und Android

Jedes Projekt hat ein Paket `apps/app` mit einem Quelltext. Vite baut daraus die Webseite, Expo die Android-App.
Bausteine: [ui.md](ui.md).

## Quelltext

```tsx
// src/main.tsx, Einstieg für beide. @veit/app muss der erste Import sein.
import { createVeitApp, startVeitApp } from '@veit/app';

const App = createVeitApp({
  name: 'Mapvesa',
  brand,
  AuthProvider: auth.VeitAuthProvider,
  i18n,
  pages: {
    '/': HomePage,
    '/maps': { page: MapsPage, signedIn: true },
    '/maps/:id': { page: MapPage, signedIn: true },
    '/datenschutz': PrivacyPage,
    '/privacy': '/datenschutz',
  },
  loading: <FoldingMap />,
  MainHeader: { logo: <Logo />, useNav, useAccountItems },
  SignIn: { logo: <Logo />, useDescription: () => useI18n().t('app.claim') },
  Background: Sync,
});
startVeitApp(App);
```

```ts
// src/auth.ts
export const auth = createVeitAuth({ apiBase: `${veitEnv.origin}/api/v1`, native: veitEnv.signIn });
```

- `signedIn` führt ohne Anmeldung im Browser zum Konto und zurück, in der App erscheint die Anmeldeseite. `/anmelden` gibt
  es immer. Unbekannte Adressen führen zu `/`.
- `veitNavigate('/maps/3?element=5')` öffnet eine Seite, von überall. Liegt sie schon darunter, geht es zu ihr zurück.
  `useVeitPage()` liefert `params` (Teile der Adresse und alles hinter `?`), `setParams` und `back`.
- `VeitMainHeader` ist die Kopfzeile der Hauptseiten: Marke, `useNav` (`{ to, label, icon }`, auf dem Handy im Konto-Menü), `useTools` (Symbole neben dem Konto),
  Darstellung, Sprache und Konto mit `useAccountItems` und Abmelden. Unterseiten nehmen `VeitPageHeader`.
- `loading` ersetzt den Kreis in jedem `VeitLoading` durch die Animation der App.
- `VeitPageHeader` statt `VeitHeader`: mit Zurück und dem Titel im Reiter des Browsers.
- Seiten bleiben offen, wenn eine andere darüber liegt, samt Panels und Eingaben. Große Seiten mit `lazy()` laden.
- `Background` zeigt nichts und läuft auf jeder Seite: Offline-Abgleich, `useVeitPushOpen((path) => void veitNavigate(path))`.
- Die Zeile „Offline“ erscheint von selbst, solange der Server nicht erreichbar ist.

## Android

```ts
// app.config.ts
import { veitExpoConfig } from '@veit/app/expo';
export default veitExpoConfig({ name, id: 'de.plenivo.mapvesa', url: 'https://mapvesa.plenivo.de', colors, icon: './store/icon.png', links: ['/maps/'], plugins: [] });

// metro.config.js
module.exports = require('@veit/app/metro').veitMetroConfig(__dirname);
```

`package.json`: `"main": "src/main.tsx"`, `"prebuild": "veit-android-prebuild"`. `android/` entsteht dabei jedes Mal neu,
mit den Symbolen aus `branding/app-icons.json`, und ist nicht eingecheckt.

| Umgebung beim Bauen | |
|---|---|
| `VEIT_APP_URL` | Server der App, Standard `url`; lokal z. B. `http://10.0.2.2:3090` |
| `VEIT_SSO_CLIENT_ID` | Client der App im zentralen Konto (Typ Native), siehe [sso.md](sso.md) |
| `VEIT_SSO_ISSUER` | zentrales Konto, Standard `https://account.plenivo.de` |
| `VEIT_FCM`, `VEIT_GOOGLE_SERVICES_JSON` | `1` schaltet Mitteilungen über Firebase ein; Pfad zu `google-services.json` |
| `VEIT_VERSION_CODE` | Laufnummer der CI |
| `VEIT_KEYSTORE`, `VEIT_KEYSTORE_PASSWORD`, `VEIT_KEY_ALIAS`, `VEIT_KEY_PASSWORD` | Schlüssel; ohne ihn bleibt der Build unsigniert |

Bauen und Signieren übernimmt `.github/workflows/reusable-android.yml`; Aufruf, Secrets und Variable stehen im Kopf der
Datei. Der Schlüssel eines Projekts gilt für immer: Geht er verloren, lässt sich die App nicht mehr aktualisieren.
