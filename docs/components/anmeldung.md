# Anmeldung

Rahmen und Formulare der Anmeldeseiten aus `@veit/react-auth` (Komponentenplan Abschnitt 23, Konto-Konzept
`design-vorlagen/konto`). Ein Rahmen für alle: das Plenivo-Konto (eigene Seiten), die Formulare von `@veit/react-auth`
(`LoginForm`, `RegisterForm`, `ForgotPasswordForm`, `ResetPasswordForm`, `VerifyEmailView`) und die SSO-Warte- und
Fehlerseiten aller Apps (`VeitSsoLoginPage`, `veitSsoRoutes`). Er ersetzt den `AuthFrame` des Kontos und den
internen Rahmen von `@veit/react-auth`.

Entscheidungen des Nutzers (FRAGEN.md):

- **Frage 24:** Die Kopfzeile zeigt immer die Marke des Hosts (beim Konto „Plenivo-Konto“), nie das Logo des
  Zieldienstes. Der Zieldienst steht als Zeile „Weiter zu *Tracker*“ in der Karte.
- **Frage 29:** Impressum und Datenschutz verlinken auf die Rechtstexte der Plenivo-Landing (`/impressum`,
  `/datenschutz`). Die Adressen kommen aus der Konfiguration des Hosts (`legal`), nicht aus dem Framework.

## VeitAuthLayout (`@veit/react-auth`)

```tsx
import { VeitHeaderBrand } from '@veit/react-controls';
import { VeitAuthLayout, type VeitAuthFrame } from '@veit/react-auth';

// Einmal je Host (z. B. aus der Konfiguration), für alle Anmeldeseiten gleich:
const frame: VeitAuthFrame = {
  brand: <VeitHeaderBrand logoSrc="/app-icon.svg" name={t('appName')} />,
  actions: <HeaderActions />, // VeitThemeSwitch, VeitLocaleSwitch
  legal: { imprintUrl: config.legal.imprintUrl, privacyUrl: config.legal.privacyUrl },
  locale,
};

<VeitAuthLayout
  {...frame}
  target={service ? { name: service.name, logoSrc: service.logo } : null}
  title={t('loginPasswordTitle')}
  identity={{ label: email, onChange: restart }}
  error={error}
  notice={notice}
  footer={<><FooterLink to="/passwort-vergessen" … /><FooterLink to="/registrieren" … /></>}
>
  <form>…</form>
</VeitAuthLayout>
```

| Prop | |
|---|---|
| `brand` | Marke in der Kopfzeile (`VeitHeaderBar`), immer die des Kontos bzw. der App. Ohne `brand` und `actions` keine Kopfzeile. |
| `actions` | rechts in der Kopfzeile, z. B. `VeitThemeSwitch`, `VeitLocaleSwitch` (passen sich der Breite an) |
| `target` | `{ name, logoSrc? \| logo? }`: Zeile „Weiter zu **Name**“ mit Logo oben in der Karte |
| `title` | Überschrift der Karte (`h1`) |
| `identity` | `{ label, onChange? }`: Identitäts-Chip „anna.berg@example.de · Ändern“ (ersetzt „Andere Adresse“) |
| `error`, `notice` | `VeitAlert` Fehler bzw. Erfolg über dem Inhalt |
| `loading` | `{ label }`: statt des Inhalts Spinner mit Text, z. B. „Weiter zu Tracker …“ (Laden, Weiterleitung) |
| `footer` | unter der Karte, mittig (Links „Passwort vergessen?“, „Konto erstellen“) |
| `legal` | `{ imprintUrl?, privacyUrl? }`: Links „Impressum“ und „Datenschutz“ ganz unten |
| `locale`, `texts` | Sprache der eingebauten Texte (de/en, `veitAuthLayoutTexts`); Standard die Sprache des Dokuments |

`VeitAuthFrame` ist der Teil, der für alle Seiten eines Hosts gleich ist (`brand`, `actions`, `target`, `legal`,
`locale`, `texts`); die Formulare und SSO-Seiten nehmen ihn als `frame`.

### Verhalten je Breite

Gemessen wird die Breite der Seite (des Rahmens selbst, `useVeitWidthAtLeast`), nicht des Viewports.

| Breite | Darstellung |
|---|---|
| ab 480 px (`VEIT_AUTH_CARD_FRAMED_FROM_PX`), Tablet, Desktop | Kopfzeile volle Breite; Karte 440 px (`max-w-auth-card`, Token `--veit-auth-card`) mittig mit Rand, Schatten und Abstand nach oben; Links darunter; Rechtstexte unten |
| unter 480 px, Telefon | Karte randlos in voller Breite (nur Linie unten), Links darunter, Rechtstexte unten |

Abwärts gilt 8 px Hysterese. Vor der ersten Messung (SSR) randlos.

### Barrierefreiheit

- Sprunglink „Zum Inhalt springen“ (`VeitSkipToMain`) auf `main#main-content`.
- Die Karte ist eine `section` mit `aria-labelledby` auf die Überschrift.
- „Ändern“ im Chip hat den Namen „Andere Adresse statt …“ und auf Touch 44 px Höhe.
- Laden: `role="status"` mit sichtbarem Text.
- Rechtstexte in `nav aria-label="Rechtliches"`.

### Feste Werte

| Konstante | Wert | |
|---|---|---|
| `VEIT_AUTH_CARD_FRAMED_FROM_PX` | 480 | ab hier Karte mit Rand |
| `VEIT_AUTH_RESEND_COOLDOWN_SECONDS` | 60 | Wartezeit für „Code/Link erneut senden“ (`VeitButton cooldownSeconds`) |
| `VEIT_AUTH_CODE_LENGTH` | 6 | Stellen des Einmal-Codes (`VeitCodeInput`) |

## Formulare (`@veit/react-auth`)

`LoginForm`, `RegisterForm`, `ForgotPasswordForm`, `ResetPasswordForm` und `VerifyEmailView` stehen im
`VeitAuthLayout` und nehmen dessen festen Teil als `frame`. `renderLogo` bleibt als veralteter Alias für
`frame.brand`; `renderSkipToMain` wird ignoriert (der Rahmen hat den Sprunglink selbst). `renderFooter` steht jetzt
unter der Karte statt in ihr.

```tsx
<LoginForm t={t} parseError={parseError} frame={frame} onSendMfaEmailCode={sendCode}
  renderFooter={() => <><Link to="/passwort-vergessen">…</Link><Link to="/registrieren">…</Link></>} />
<RegisterForm t={t} parseError={parseError} frame={frame} />
```

| Formular | Bausteine |
|---|---|
| `LoginForm` | E-Mail (`VeitField`/`VeitInput`), Passwort (`VeitPasswordField`); Zweiter Schritt mit Identitäts-Chip (Ändern = zurück), `VeitCodeInput` (6 Stellen, Gruppe nach 3, sendet beim letzten Zeichen selbst ab), „Code per E-Mail senden“ als `VeitButton` mit Wartezeit nach dem ersten Senden |
| `RegisterForm` | Vor- und Nachname nebeneinander, sobald die Karte breit genug ist (Container-Query `@xs`, auch randlos auf dem Telefon); Passwort mit `policy={{ minLength: PASSWORD_MIN_LENGTH }}` (Stärke, Regel „Mindestens 10 Zeichen“); Einwilligung als `VeitCheckbox` mit Link auf `frame.legal.privacyUrl` (eigene weiter über `renderPrivacyConsent`, jetzt optional); Absenden erst mit erfüllten Regeln und Einwilligung |
| `ForgotPasswordForm` | nach dem Senden: Erfolg, Adresse als Chip (Ändern = Formular), Hinweis Spam-Ordner, „Erneut senden“ mit Wartezeit |
| `ResetPasswordForm` | neues Passwort mit `policy`; Absenden erst mit erfüllten Regeln; `renderFooter(saved)` z. B. für „Jetzt anmelden“ |
| `VerifyEmailView` | Laden, dann Erfolg oder Fehler im Rahmen; `renderAction(ok)` darunter in der Karte |
| `PasswordLoginForm` | nur Formular (ohne Rahmen), jetzt mit `VeitField`, `VeitAlert`, `VeitButton` |

Die Passwortlänge kommt aus `@veit/password-policy` (`PASSWORD_MIN_LENGTH`), Client und Server verlangen also
dieselbe Länge (vorher war der Knopf ab 8 Zeichen aktiv, die Regel verlangte 10).

Neue Texte in `veitAuthMessages` (de/en): `auth.verify_title`, `auth.privacy_agree_before`, `auth.privacy_link`,
`auth.privacy_agree_after`, `auth.resend`, `auth.forgot_spam_hint`. Hosts mit eigenem `t` ergänzen sie.

## SSO-Seiten

`VeitSsoLoginPage`, `VeitSsoAccountRedirect` und `veitSsoRoutes` nehmen optional `frame`. Ohne `frame` (ohne
Kopfzeile) zeigen sie dieselbe Karte: beim Weiterleiten „Anmelden“ mit Spinner „Weiter zur Anmeldung …“, nach einer
abgelehnten Anmeldung die Meldung als Fehler mit „Erneut anmelden“ und „Zur Startseite“.

```tsx
{veitSsoRoutes({ loginUrl: LOGIN_URL, accountUrl: ACCOUNT_URL, useT: useAuthT,
  frame: { brand: <VeitHeaderBrand logoSrc="/app-icon.svg" name={APP_NAME} />, legal: LEGAL } })}
```
