# @veit/react-i18n

Die Sprache der Oberfläche für alle Projekte: typisierte Kataloge der App, ein Provider, der die Sprache des zentralen Kontos übernimmt, der Knopf „EN/DE“ für den Header und die allgemeinen Fehlertexte.

**Projekte haben keine eigene Sprachlogik mehr.** Kein eigener `I18nProvider`, kein `locale.ts`/`translate.ts`, kein eigener Storage-Key, kein eigener Sprachknopf, kein eigenes `errors.ts` mit Fallback auf die Auth-Texte. Die Kataloge (`src/i18n/de.ts`, `en.ts`) bleiben Daten der App; `check-i18n-literals.mjs` und `check-i18n-hardcodes.mjs` prüfen sie wie bisher.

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

### `createVeitI18n({ catalogs, legacyStorageKeys? })`

Einmal im Host, `src/i18n/index.ts`:

```ts
import { createVeitI18n } from '@veit/react-i18n';
import { de } from './de';
import { en } from './en';

export const { I18nProvider, useI18n, tr, trFormat, errorTexts, getActiveLocale } = createVeitI18n({
  catalogs: { de, en },                 // de zuerst: Standardsprache; en ist Record<MessageKey, string>
  legacyStorageKeys: ['tracker-locale'],
});
```

- **`<I18nProvider accountLocale?>`** einmal außen um die App, **innerhalb** des `AuthProvider` (sonst kennt er die Kontosprache nicht). `accountLocale` nur, wenn die App keinen `AuthProvider` hat oder die Kontosprache anders kennt.
- **`useI18n()`** → `{ locale, locales, setLocale, t, tf, formatTime, formatDate, formatNumber }`. `t(key)` ist auf die Schlüssel des de-Katalogs typisiert, `tf(key, { name })` füllt `{name}`. Formatierung über `@veit/intl`.
- **`tr(key)`, `trFormat(key, values)`**: dasselbe für Code außerhalb von Komponenten (Formatierer, Karten, Fehler). Sie lesen die aktive Sprache, die der Provider beim Rendern setzt.
- **`getActiveLocale()`**: aktive Sprache, typisiert (`'de' | 'en'`), z. B. für `VeitThemeSwitch locale` oder `veitAuthT`.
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
<VeitAppHeader themeSwitch={<VeitThemeSwitch locale={locale} />} localeSwitch={<VeitLocaleSwitch />} tools={…} />
```

Knopf (`VeitButton`, Standard `ghost`/`sm`) mit dem Kürzel der nächsten Sprache („EN“/„DE“); Screenreader hören „Sprache wechseln: English“. Props: `onChange?(locale)` (nach dem Umschalten, z. B. im Konto speichern), `size`, `variant`, `className`. Projekte ohne `VeitAppHeader` setzen ihn rechts nach dem Theme-Schalter, vor das Konto.

### `veitErrorText(error, { code?, field?, locale? })`, `veitErrorDetail(error)`

Ein lesbarer Satz für alles, was eine Anfrage werfen kann, nie der rohe Code:

1. `validation` mit `fields` → „Bitte prüfe: Name, Intervall.“ (Feldnamen über `field`),
2. Text der App (`code`),
3. Text des Auth-Servers (`auth.*`, `api_keys.*`, … aus `veitAuthMessages`),
4. Texte des Pakets: `validation`, `not_found`, `rate_limited`, `network` (fetch-`TypeError`, Status 0), `server_unavailable` (`http_5xx`), sonst `internal`.

Wer einen allgemeinen Text anders will, liefert ihn unter dem Code (`network`, `internal`, `server_unavailable`, `validation_fields`) in `code`. `veitErrorDetail` gibt `error.detail` (z. B. die Antwort des Mailservers) oder `''`.

### Ohne Kataloge: `VeitLocaleProvider`, `useVeitLocale`

Für Apps, deren Texte zur Laufzeit kommen (Plenivo lädt sie vom Server und hat mehr als zwei Sprachen): `<VeitLocaleProvider locales={[…]} legacyStorageKeys?>` regelt Sprache, Speicher, Kontosprache und `<html lang>`; `useVeitLocale()` → `{ locale, locales, setLocale, accountLocale, setAccountLocale }`. `VeitLocaleSwitch` schaltet dann reihum. `locales` darf sich ändern (Liste vom Server nachgeladen): Der Provider bestimmt die Sprache dann neu, eine gespeicherte Wahl wie `fr` greift, sobald die App sie kennt. Alte Keys werden darum ohne Abgleich mit `locales` übernommen. `createVeitI18n` baut darauf auf.

### Ohne React

`getActiveLocale`, `matchVeitLocale(raw, locales)`, `browserVeitLocale`, `nextVeitLocale`, `fillPlaceholders`, `VEIT_LOCALE_STORAGE_KEY`, `VEIT_LOCALE_SESSION_KEY`.

## Einbau

1. `apps/web/package.json`: `"@veit/react-i18n": "workspace:*"`. Tailwind: `@source "…/veit-framework/packages/react-i18n/src";`.
2. `src/i18n/index.ts` wie oben; `I18nProvider.tsx`, `locale.ts`, `translate.ts` löschen, Importe auf `./i18n` umstellen.
3. Eigenen Sprachknopf durch `VeitLocaleSwitch` ersetzen, Schlüssel wie `switchLocale` und die allgemeinen Fehlertexte (`errInternal`, `errOffline`, `errServerUnavailable`, `errValidation`, `errValidationFields`, `errNotFound`, `errRateLimited`) aus den Katalogen löschen.
4. `errors.ts` auf `errorTexts({ codes, fields })` umstellen.
5. Server: `@veit/oidc-client` übernimmt `locale` von selbst; `AUTH_SCHEMA_SQL` legt `users.locale` an. Eigene `mapUser` im Web-Client müssen `locale` durchreichen.

## Tests

`pnpm test` (vitest, jsdom): Abbildung von Sprachangaben, Start-Reihenfolge, alte Keys, Kontosprache vor Browser-Wahl, Wahl im Tab vor Konto, `onChange`, `accountLocale`, Fehlertexte.
