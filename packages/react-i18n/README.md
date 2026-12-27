# @veit/react-i18n

Die Sprache der Oberfläche für alle Projekte: typisierte Kataloge der App (`de`, `en`), die übrigen Sprachen vom Textdienst im Konto, ein Provider, der die Sprache des zentralen Kontos übernimmt, die Sprachwahl für den Header und die allgemeinen Fehlertexte.

**Projekte haben keine eigene Sprachlogik mehr.** Kein eigener `I18nProvider`/LocaleContext, kein `locale.ts`/`translate.ts`, kein Abruf von `/locales`, kein eigener Storage-Key, kein eigener Sprachknopf, kein eigenes `errors.ts` mit Fallback auf die Auth-Texte. Die Kataloge (`src/i18n/de.ts`, `en.ts`) bleiben Daten der App; `check-i18n-literals.mjs` und `check-i18n-hardcodes.mjs` prüfen sie wie bisher, `check-i18n-central.mjs` verbietet die alten Wege (siehe unten).

## Sprachen und Texte

Alle Apps haben dieselben Sprachen: `VEIT_LOCALES = ['de', 'en', 'fr', 'es', 'it', 'pl', 'nl', 'cs']`.

| Sprache | Texte |
|---|---|
| `de` | Katalog der App (Quelle, bestimmt die Schlüssel), sofort da. Überschreibungen aus der Pflege im Konto kommen still nach. |
| `en` | Katalog der App, sofort da, Überschreibungen wie bei `de`. |
| `fr`, `es`, `it`, `pl`, `nl`, `cs` | Textdienst im Konto (`GET https://account.plenivo.de/api/v1/i18n/<app>/<locale>`, maschinell übersetzt aus `en`, im Konto pflegbar). Mit Cache im Browser (`localStorage["veit-i18n:<app>:<locale>"]`) sofort, sonst eine kurze Ladeanzeige (höchstens 4 s, danach Englisch, bis die Texte da sind). |

- Jeder Abruf geht mit `If-None-Match` (ETag = Version); der Cache gilt sofort und wird im Hintergrund erneuert (stale-while-revalidate, einmal je Seitenaufruf und Sprache).
- **Rückfall:** gewählte Sprache → `en` → `de`. Fehlt ein Text überall, ist er leer, **nie der Schlüssel**; in der Entwicklung meldet `console.error` den Schlüssel einmal.
- Schlüssel sind flach (`bereich.name`); Platzhalter `{name}` und `{{name}}` füllt `tf`/`trFormat`.
- Die Quelltexte (`de`, `en`) meldet der Deploy an den Textdienst: `scripts/i18n-sync.mjs`, Input `i18n-app` im wiederverwendbaren Deploy-Workflow (siehe [docs/deploy-release.md](../../docs/deploy-release.md#texte-an-das-konto-melden)).

## Woher die Sprache kommt

| Lage | Sprache |
|---|---|
| Nicht angemeldet | Wahl dieses Browsers (`localStorage["veit-locale"]`), sonst Browser-Sprache (`navigator.languages`), sonst die erste Sprache des Katalogs (`de`) |
| Angemeldet | **die Sprache des Kontos**: `user.locale` aus `/auth/session` bzw. `/me`. `@veit/oidc-client` übernimmt sie bei jedem Login aus dem Claim `locale` (in ZITADEL `preferredLanguage`, geändert in veit-konto). Sie wird auch unter `veit-locale` gespeichert, damit der nächste Start ohne Umspringen in ihr beginnt. |
| Angemeldet, Knopf gedrückt | Die Wahl gilt **sofort und für diesen Tab** (`sessionStorage["veit-locale-session"]`) vor der Kontosprache. Apps haben kein Schreibrecht in ZITADEL; dauerhaft ändert man die Sprache in veit-konto. Nach dem Abmelden oder in einem neuen Tab gilt wieder das Konto. |
| veit-konto | Der Knopf speichert angemeldet im Konto (`onChange`, `PUT /me/language`); die App setzt die Kontosprache selbst mit `setAccountLocale`, weil sie keinen `AuthProvider` hat. |

Ändert jemand die Sprache in veit-konto, sehen die Apps sie beim nächsten Login (dann kommt der neue Claim).

Alte Keys der Apps (`tracker-locale`, `hwd-locale`, …) übernimmt der Provider einmal nach `veit-locale` (`legacyStorageKeys`) und löscht sie.

## API

```ts
import { createVeitI18n, VeitLocaleSwitch, veitErrorText, getActiveLocale } from '@veit/react-i18n';
```

### `createVeitI18n({ app, catalogs: { de, en }, aliases?, legacyStorageKeys?, serviceUrl? })`

Einmal im Host, `src/i18n/index.ts`:

```ts
import { createVeitI18n } from '@veit/react-i18n';
import { de } from './de';
import { en } from './en';

export const { I18nProvider, useI18n, tr, trFormat, errorTexts, getActiveLocale, getBaseLocale } = createVeitI18n({
  app: 'tracker',                       // key aus veit-konto/config/services.json
  catalogs: { de, en },                 // de: Quelle der Schlüssel; en ist Record<MessageKey, string>
  legacyStorageKeys: ['tracker-locale'],
});
```

- **`app`** (Pflicht): Kennung beim Textdienst, `key` aus `veit-konto/config/services.json`.
- **`catalogs`**: flach. Verschachtelte JSON-Kataloge vorher mit `flattenVeitCatalog` flach machen. Kataloge mit `string`-Schlüsseln (viele dynamische Schlüssel) gehen auch; `t` nimmt dann jeden String.
- **`aliases`**: zusammengelegte Texte, `{ 'map.layer_not_found': 'common.msg_not_found' }`: Server-Codes und zusammengesetzte Schlüssel → Schlüssel im Katalog. Feste Aufrufe nehmen gleich den gemeinsamen Schlüssel.
- **Angebotene Sprachen**: `de`, `en` und jede, die der Textdienst für diese App als fertig meldet (`GET <serviceUrl>/<app>`, Cache `veit-i18n:<app>:locales`). Eine Sprache, die einmal fertig war, bleibt in der Auswahl; neue Texte erscheinen bis zur Übersetzung auf Englisch. Ohne Antwort und Cache `de`, `en` und Sprachen, deren Texte der Browser schon hat.
- **`serviceUrl`**: Standard `https://account.plenivo.de/api/v1/i18n`; `null` nur für Tests (dann gibt es nur `de`/`en`).
- **`<I18nProvider accountLocale?>`** einmal außen um die App, **innerhalb** des `AuthProvider` (sonst kennt er die Kontosprache nicht). `accountLocale` nur, wenn die App keinen `AuthProvider` hat oder die Kontosprache anders kennt (Plenivo: `preferred_locale` aus dem eigenen `useAuth`). Er zeigt die Ladeanzeige, solange eine nicht gebündelte Sprache ohne Cache lädt; die App wird erst danach gerendert.
- **`useI18n()`** → `{ locale, locales, setLocale, baseLocale, t, tf, formatTime, formatDate, formatNumber }`. `t(key)` ist auf die Schlüssel des de-Katalogs typisiert, `tf(key, { name })` füllt `{name}`/`{{name}}`. Formatierung über `@veit/intl` mit der gewählten Sprache (auch `fr`, `pl`, …). `baseLocale` (`'de' | 'en'`) für Framework-Komponenten, deren Texte es nur auf Deutsch und Englisch gibt.
- **`tr(key)`, `trFormat(key, values)`**: dasselbe für Code außerhalb von Komponenten (Formatierer, Karten, Fehler). Sie lesen die Sprache, die der Provider beim Rendern setzt.
- **`getActiveLocale()`**: gewählte Sprache (`VeitLocale`). **`getBaseLocale()`**: `'de' | 'en'`, z. B. für `VeitThemeSwitch locale` oder `veitAuthT`, die nur diese beiden kennen.
- **`errorTexts({ codes?, fields? })`** → `{ errorText, codeText }`. `codes`: Server-Code → Schlüssel (`'lamp.not_found': 'errLampNotFound'`), `fields`: Feldname → Schlüssel. Allgemeine Codes nicht eintragen, die kommen aus dem Paket bzw. aus `@veit/react-auth`.

So schrumpft `errors.ts` der App auf eine Tabelle:

```ts
export const { errorText, codeText } = errorTexts({
  codes: { 'tracker.not_found': 'errTrackerNotFound' },
  fields: { name: 'trackerName' },
});
export { veitErrorDetail as errorDetail } from '@veit/react-i18n';
```

### `VeitLocaleSwitch`

```tsx
<VeitHeaderBar actions={<><VeitThemeSwitch locale={locale} /><VeitLocaleSwitch />{/* Konto */}</>} … />
```

Sieht aus wie ein Knopf (`VeitButton`-Klassen, Standard `ghost`/`sm`) mit dem Kürzel der gewählten Sprache („DE“) und öffnet die Auswahl des Systems (natives `<select>`): die angebotenen Sprachen in ihrer eigenen Sprache („Français“, „Čeština“, Namen in `VEIT_LOCALE_NAMES`), auf dem Handy als Liste des Betriebssystems, mit Tastatur und Screenreader bedienbar („Sprache“). Im Hamburger der Kopfzeile ist es eine Zeile „Sprache“ mit der Auswahl; nach der Wahl schließt das Menü. Props: `onChange?(locale)` (nach dem Umschalten, z. B. im Konto speichern), `size`, `variant`, `className`. Projekte ohne `VeitAppHeader` setzen ihn rechts nach dem Theme-Schalter, vor das Konto.

### `veitErrorText(error, { code?, field?, locale? })`, `veitErrorDetail(error)`

Ein lesbarer Satz für alles, was eine Anfrage werfen kann, nie der rohe Code:

1. `validation` mit `fields` → „Bitte prüfe: Name, Intervall.“ (Feldnamen über `field`),
2. Text der App (`code`),
3. Text des Auth-Servers (`auth.*`, `api_keys.*`, … aus `veitAuthMessages`),
4. Texte des Pakets: `validation`, `not_found`, `rate_limited`, `network` (fetch-`TypeError`, Status 0), `server_unavailable` (`http_5xx`), sonst `internal`.

Wer einen allgemeinen Text anders will, liefert ihn unter dem Code (`network`, `internal`, `server_unavailable`, `validation_fields`) in `code`. `veitErrorDetail` gibt `error.detail` (z. B. die Antwort des Mailservers) oder `''`.

### `flattenVeitCatalog(nested)`

`{ nav: { home: 'Start' } }` → `{ 'nav.home': 'Start' }`; Listen mit Index (`steps.0`), Zahlen und Wahrheitswerte als Text, `null` fällt weg. Für verschachtelte JSON-Kataloge (Plenivo):

```ts
import deNested from '../../../../locales/de.json';
import enNested from '../../../../locales/en.json';
const de = flattenVeitCatalog(deNested);
const en = flattenVeitCatalog(enNested);
export const { I18nProvider, useI18n, tr, trFormat } = createVeitI18n({ app: 'plenivo', catalogs: { de, en }, legacyStorageKeys: ['plenivo_locale'] });
```

### Nur die Sprachwahl: `VeitLocaleProvider`, `useVeitLocale`

`createVeitI18n` baut darauf auf; Apps nehmen ihn nicht mehr direkt für Texte (eigene Kontexte und `/locales`-Abrufe verbietet `check-i18n-central.mjs`). `<VeitLocaleProvider locales? legacyStorageKeys? accountLocale?>` regelt Sprache, Speicher, Kontosprache und `<html lang>` (Standard `VEIT_LOCALES`); `useVeitLocale()` → `{ locale, locales, setLocale, accountLocale, setAccountLocale }` (veit-konto: `setAccountLocale` nach dem Speichern). `locales` darf sich ändern: Der Provider bestimmt die Sprache dann neu.

### Ohne React

`VEIT_LOCALES`, `VEIT_BUNDLED_LOCALES`, `VEIT_LOCALE_NAMES`, `veitBaseLocale(locale)`, `isVeitBundledLocale`, `getActiveLocale`, `matchVeitLocale(raw, locales)`, `browserVeitLocale`, `fillPlaceholders`, `VEIT_LOCALE_STORAGE_KEY`, `VEIT_LOCALE_SESSION_KEY`, `veitI18nCacheKey(app, locale)`, `VEIT_I18N_SERVICE_URL`, `VEIT_I18N_LOAD_TIMEOUT_MS`. `VEIT_DEFAULT_LOCALES` (`['de', 'en']`) und `nextVeitLocale` bleiben für alte Aufrufer.

## Einbau

1. `apps/web/package.json`: `"@veit/react-i18n": "workspace:*"`. Tailwind: `@source "…/veit-framework/packages/react-i18n/src";`.
2. `src/i18n/index.ts` wie oben (mit `app`); `I18nProvider.tsx`, `locale.ts`, `translate.ts`, eigene LocaleContexts und `/locales`-Abrufe löschen, Importe auf `./i18n` umstellen. Framework-Komponenten mit `locale: 'de' | 'en'` bekommen `getBaseLocale()` bzw. `baseLocale`.
3. Eigenen Sprachknopf durch `VeitLocaleSwitch` ersetzen, Schlüssel wie `switchLocale` und die allgemeinen Fehlertexte (`errInternal`, `errOffline`, `errServerUnavailable`, `errValidation`, `errValidationFields`, `errNotFound`, `errRateLimited`) aus den Katalogen löschen.
4. `errors.ts` auf `errorTexts({ codes, fields })` umstellen.
5. Server: `@veit/oidc-client` übernimmt `locale` von selbst; `AUTH_SCHEMA_SQL` legt `users.locale` an. Eigene `mapUser` im Web-Client müssen `locale` durchreichen.
6. Deploy: `i18n-app: <key>` im Deploy-Workflow und Secret `VEIT_I18N_SYNC_KEY` (siehe [docs/deploy-release.md](../../docs/deploy-release.md#texte-an-das-konto-melden)).
7. Prüfung: `node ../../veit-framework/scripts/check-i18n-central.mjs --src src` und `check-i18n-texts.mjs` in `typecheck` von `apps/web`, dazu der pre-commit-Hook (siehe [docs/i18n.md](../../docs/i18n.md)).

## Tests

`pnpm test` (vitest, jsdom): Abbildung von Sprachangaben, Start-Reihenfolge, alte Keys, Kontosprache vor Browser-Wahl, Wahl im Tab vor Konto, `onChange`, `accountLocale`, Fehlertexte; Textdienst: Sprache beim ersten Rendern, Cache ohne Ladeanzeige, Ladeanzeige ohne Cache, Timeout → Englisch, ETag/304, neue Version, Rückfallkette, nie Schlüssel, `flattenVeitCatalog`, Typen.
