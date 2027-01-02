# Änderungen

## Oberfläche in React Native (`@veit/ui`), Altbestand entfernt

Eine Oberfläche für Webseite und Android-App. `@veit/ui` ersetzt `@veit/react-controls`,
`@veit/react-dialog` und `@veit/react-dnd`, die übrigen `react-*`-Pakete bauen darauf auf ([docs/ui.md](docs/ui.md)). Webseiten
binden das Vite-Plugin `veitUi()` aus `@veit/ui/vite` ein (`react-native` ist dort `react-native-web`). Farben kommen als
`brand` an `VeitUiProvider` statt aus CSS.

**Brechend:**

- `@veit/api-keys`: kein Umgang mit alten Hashes mehr. Weg sind `legacyHash`, `needs_rotation`, `columns.hashScheme` und
  `@veit/api-keys/migrate`; in `@veit/react-api-keys` die Texte `needsRotation*`.
- `@veit/react-auth` kennt nur noch die Anmeldung am zentralen Konto. Vorher `createAuthProvider(createOidcAuthClient(base))`,
  nachher `createVeitAuth({ apiBase, native: { issuer, clientId, scheme } })` → `{ VeitAuthProvider, useAuth }` mit
  `signIn`, `signOut`, `refresh`, `offline`; in der App mit Token im Keystore statt Cookie. `veitSsoRoutes` und
  `VeitSsoLoginPage` → `VeitSignInScreen`, `ProtectedRoute` → `VeitSignedIn`, `VeitAuthLayout` → `VeitAuthFrame`,
  `veitAuthT(locale)(key)` → `veitAuthText(locale, key)`. `veitFetchJson` hängt die Sitzung selbst an (nur an die eigene
  API) und meldet Verbindungsfehler immer als `VeitApiError(0, 'network')`. Weg: Formulare für eigene Konten, Umleitungen
  alter Konto-Adressen.
- `@veit/react-i18n`: `legacyStorageKeys`, `VEIT_DEFAULT_LOCALES` weg; `browserVeitLocale` → `deviceVeitLocale`. Neu
  `VeitLocaleSelect` für Einstellungsseiten.
- `@veit/react-theme` geht in `@veit/ui` auf: `VeitThemeProvider` → `VeitUiProvider`, `VeitThemeSwitch` →
  `useVeitSchemeTool()` in `actions` der Kopfzeile, `veitThemeBoot` → `veitUi({ themeColors })`.
- `@veit/react-account`: eine Kontoseite für alle Apps. `VeitSsoAccountSettings` → `VeitAccountPage({ client, manageUrl,
  header, children })`, `VeitAccountSessionsSection` → `VeitSessionsPanel`, neu `VeitAvatar`;
  `createRestAccountClient(baseUrl)` ohne `fetchJson`. Passwort, Zwei-Faktor, Passkeys und Löschen gibt es nur im
  zentralen Konto; diese Abschnitte ziehen mit seiner Umstellung nach veit-konto.
- `@veit/react-app-settings`: `createRestAppSettingsClient(baseUrl)`, `VeitSettingsGroups({ client, groups, values,
  onSaved })`, `VeitSmtpSettingsSection`/`veitSmtpSettingsGroup` → `veitMailSettingsGroup(locale, client)`. Weg sind
  eigene Schlüssel für den Mailversand (Plenivo benennt seine per Migration auf `smtp_*` um) und Text-Objekte. Die Gruppe
  E-Mail-Versand hat neu den Schalter „Zertifikat prüfen“.
- `@veit/app-settings/smtp`: `DEFAULT_SMTP_SETTING_KEYS` → `SMTP_SETTING_KEYS`, jetzt mit `smtp_tls_reject_unauthorized`.
  `PLENIVO_SMTP_SETTING_KEYS`, die Option `keys` und die Verbindungs-URL (`smtp_url`, auch in `@veit/auth-server/smtp`) sind weg.
- `@veit/react-admin`: `VeitAdminLayout` → `VeitAdminArea({ tabs, value, onChange, onHome })` ohne Router,
  `VeitAdminUsersPage` → `VeitAdminUsers({ client, details })` (Liste mit Suche statt Tabelle), `VeitAdminSettingsPage` →
  `VeitAdminSettings`. Fehlertexte kommen aus `@veit/react-auth`.
- `@veit/react-navigation`, `@veit/react-dialog-router` und React Router entfallen. Neu `@veit/app`: `createVeitApp({ pages,
  … })` ist der ganze Rahmen für Webseite und Android-App, `veitNavigate(path)` und `useVeitPage()` ersetzen `navigate`,
  `useParams` und `useSearchParams` ([docs/app.md](docs/app.md)). Popups schließen mit der Zurück-Taste von selbst.
- Die Oberfläche liegt in `apps/app` statt `apps/web`: neuer Standard aller Skripte (`check-i18n-texts`, `i18n-sync`,
  pre-commit) und Vorlagen. `WEB_DIST` und Ausnahmen des Archivs im Projekt anpassen.
- Neu in `@veit/app`: `VeitMainHeader` (Kopfzeile mit Navigation und Konto-Menü, Angaben über `MainHeader`) und `loading`
  für die eigene Ladeanimation. In `@veit/ui`: `VeitCard`, `VeitAddCard`, `VeitLanding*`, `veitAsset` und `VeitImage`; in der
  App über `expo-image`, `clearVeitImages()` vergisst nach dem Abmelden alles Geladene.
- `@veit/react-auth`: Abmelden ohne Verbindung wird abgelehnt, bevor etwas gelöscht ist; `useVeitSignOut()` zeigt den
  Grund als Toast.
- `@veit/oidc-client`: `deniedPath` ist ohne Angabe `/anmelden`, die Anmeldeseite von `@veit/app`.
- Neuer Workflow `reusable-android.yml` baut und signiert die Android-App jedes Projekts; Umgebung einheitlich `VEIT_*`.
- `@veit/react-api-keys`: `VeitApiKeysSection` → `VeitApiKeysPanel({ client, permissions, resources, resourceNoun })`,
  `resourceMode="single"` → `single`; `createRestApiKeysClient(baseUrl)`.
- `@veit/react-invite` → `@veit/react-share-link`: `VeitShareableLinkActions` → `VeitShareLink({ label, url, hint })`.
  Einladungslisten und Einlöseseiten sind weg.
- `@veit/react-groups`: `VeitGroupBadge` weg, `VeitGroupPicker` und `VeitShareTarget` ohne Text-Objekte.
- `@veit/react-upload` → `@veit/react-photo`: `VeitImagePicker`, `VeitImageUploadInput` → `VeitPhoto({ uri, onPick,
  onRemove })`, `uploadImageViaFormData` und `normalizeImageForUpload` → `uploadVeitPhoto(url, photo)`. Fotos werden
  beim Auswählen verkleinert. `veitFetchJson` nimmt `FormData`; `veitImageSource(uri)` für Bilder der eigenen API.
- Neu `@veit/react-live-sync`: `useVeitLiveSync(url, { revision, onRevision })` statt eigener WebSocket-Hooks je App.
- Karten sind in der Sprache der Person beschriftet: `loadBasemapStyle(basemap, theme, locale)`, `regionOsmStyle({ locale, … })` und
  `veitMapImage({ locale, … })` verlangen sie. `featuresNear` zählt Brückenflächen nicht mehr als Straße.
- Neu `createNativeRouter()` in `@veit/brouter/native`: Routen ohne Internet auch in der Android-App.
- Autorouten rechnen mit 120 statt 90 km/h Zielgeschwindigkeit, die Fahrzeiten waren deutlich zu lang.
- `errorText` versteht oRPC-Fehler: Der eigene Code aus `data.code` geht vor. Fehler in `VeitPopup` stehen fest unter dem Titel.
- Neu `veitFiles.pick()` und `veitFiles.save()` in `@veit/ui`: Datei wählen und Text als Datei sichern. Die App braucht dafür `expo-file-system` und `expo-sharing`.
- Neu `@veit/react-region-data`: Seite „Offlinekarten“ (`VeitRegions`) und der Hinweis `VeitRegionMissing`. `useVeitPosition()` in `@veit/react-map`: Standort ohne Karte.
- Neu `veitMapImage()` in `@veit/react-map` (Vorschaubilder), `useVeitPhotoPick()` in `@veit/react-photo` und `VeitNumberField` in `@veit/ui`; `useVeitBasemapChoice()` (gemerkter Hintergrund) und `VeitMapDrawBar` (Hinweis, Zurücknehmen, Abbrechen, Fertig) zu `useVeitMapDraw`; `printVeitHtml(html, blatt, name)` druckt eigene Seiten in echter Größe (App und Webseite); `useVeitMapImport(onRead)` (Datei wählen und lesen) zu `VeitMapExport`, dessen `build(format)` auch eine fertige Datei liefern darf; `VeitDateTimeField` in `@veit/ui` (App: `@react-native-community/datetimepicker`).
- `@veit/web-push` stellt auch an die Android-App zu: `new WebPushService({ …, fcm: createFcmSender({ account }) })`, die
  App meldet sich mit `{ endpoint: 'fcm:<Token>' }` an denselben Routen an. Eigene Tabellen für App-Geräte entfallen,
  `sendToTokens` ist weg. `GET /me/push` liefert `app` statt `configured`.
- `@veit/react-web-push`: ein Weg für Browser und App. `VeitWebPushSection` → `VeitPushPanel`, `ensureVeitWebPush` →
  `ensureVeitPush` (liefert den Hinderungsgrund oder `null`), `useVeitWebPushOpen` → `useVeitPushOpen`,
  `createRestWebPushClient` → `createRestPushClient(baseUrl)`, neu `stopVeitPush` fürs Abmelden.
- `@veit/ui`: für Listen, Tafeln und Einstellungen kommen `VeitFilterBar`, `VeitFilterChips`, `VeitPeriodBar`,
  `VeitSwipePager`, `VeitSelectionBar`, `VeitSplitView`, `VeitSections`, `VeitBoard`, `VeitTable`, `VeitSortableGrid`,
  `VeitEditList`, `VeitFullscreen`, `VeitDetails`, `VeitStat`, `VeitSteps`, `VeitCode`, `VeitSpinner`, `VeitDateField` und
  `VeitTimeField` dazu; `VeitPage` mit `subheader` und `fill`, `VeitListItem` mit `checked` und Inhalt darunter, `VeitList`
  mit Überschrift, `VeitLandingSection` mit Stichpunkten und eigenem Inhalt. Außerdem `VeitGroup` (Beschriftung um mehrere
  Eingaben), `VeitRemoveButton` (Papierkorb mit Rückfrage), `useVeitPopupForm` (Entwurf mit „ungespeichert“),
  `VeitHandwritingField` (mehrzeiliges Feld, in das sich auch mit Stift schreiben lässt). `veitFiles.save` nimmt auch fertige
  Dateien (`Blob`).
- `createVeitApp({ errorText })`: `VeitPopup` und `VeitConfirm` zeigen Fehler aus `onSave`, `onRemove` und `onConfirm` damit
  selbst; die App braucht kein `catch` und keinen eigenen Zustand dafür.
- `@veit/intl`: `intlDisplayName(art, code, sprache)` nennt Länder und Währungen beim Namen.
- `@veit/app`: `MainHeader.useTools` stellt Symbole neben das Konto, z. B. eine Glocke mit der Zahl der ungelesenen
  Mitteilungen.
- `@veit/react-charts` ist neu: `VeitTimeChart` (Linien, Stufen, Balken) und `VeitSankey`.
- `@veit/react-field-tags`: `VeitFieldTagFilterBar` → `VeitTagFilter`, `VeitFieldTagFieldsEditor` → `VeitFieldsEditor`.
- `@veit/web-push`: Mitteilungen mit Knöpfen (`category`, `actions: [{ id, label, post }]`) und Wegräumen auf allen Geräten
  (`{ tag, close: true }`). `vapid` und `fcm` dürfen Funktionen mit Promise sein, wenn die Zugangsdaten in den Einstellungen
  liegen; `configured()` liefert ein Promise, `publicKey()` ist weg (steht in `status()`).
- `@veit/react-web-push`: `renewVeitPush(client)` erneuert die Anmeldung beim Start, auch nach einem neuen Serverschlüssel.
  Knöpfe in der App: `useVeitPushOpen(open, { rsvp: [{ id, label }] })` und `import '@veit/react-web-push/background'`
  (braucht `expo-task-manager`).
- `@veit/react-controls`, `@veit/react-dialog`, `@veit/react-dnd` entfallen. Sortierlisten und Boards → `VeitSortableList`
  (Gruppen über `depth`), `useVeitCanvasGestures` → `VeitCanvas`. Wischen und langes Drücken als eigene Hooks sind weg.
- `@veit/react-chat`: Texte und Sprache kommen aus der Umgebung. `VeitChatComposer` immer mit `value` und `onChangeText`,
  `hasAttachment` → `attached`; `VeitChatEmpty` → `VeitEmptyState`; Kinder des Verlaufs brauchen einen `key`.
- `@veit/react-field-tags`: `VeitFieldTagBadge`/`RecordBadges` → `VeitTagBadge`/`VeitTagBadges`, `VeitFieldTagPicker` →
  `VeitTagPicker`, die Editoren → `VeitTagsEditor`. Helfer wie `buildTagTree` nur noch aus `@veit/field-tags`. Feld-Editor
  und Filterleiste nutzt nur Plenivo und übernimmt sie bei der Umstellung.
- `@veit/field-tags`: die Hilfen für dnd-kit (`tagTreeMoveUnchanged` und andere) sind weg.
- `@veit/map`: Inhalte sind Daten (`VeitMapContent`) statt Ebenen, die die App selbst einhängt. Weg sind
  `createBasemapController`, `onStyleReady`, `overlayAnchors`, `topLayers`, Einstellungen je Karte, das Merken des
  Hintergrunds, `elevationProfile`, `navigateMapToSearchTarget` und `downloadExport`. Hintergründe: `attach` → `tilesAt`.
- `@veit/map/print` erzeugt eine HTML-Seite statt eines PDF; `jspdf` und `html2canvas` entfallen. `buildMapPdf` und die
  Zeichenhelfer → `printHtml`, `extraPages` → `sheets`. Webseiten öffnen den Druckdialog statt eine Datei zu laden.
- `@veit/react-map` neu, auch für die App ([docs/ui.md](docs/ui.md#karte-veitreact-map)): `VeitMap` mit
  `useVeitMapController()`, `VeitMarker` → `VeitMapMarker`, `VeitVertexHandles` → `VeitMapHandles`, `BasemapSwitcher` →
  `VeitMapControls`, `useVeitGeolocation` und `VeitLocationMarker` → `useVeitMapLocation`, `VeitMapPrintForm` und
  `useVeitMapPrint` → `VeitMapPrint`, `VeitExportButtons` → `VeitMapExport`. `VeitPolyline` und die übrigen Formen,
  `useMapLayer`, `useMapEvent` und `VeitDrawPreview` → `content`.
- Skripte für CSS, TWA und die alten Popups sind weg: `no-custom-css`, `check-theme-colors`, `check-theme-logic`,
  `check-popups`, `check-react-singleton`, `sync-twa-theme`, `sync-android-web-manifest`.
- `@veit/react-auth-group` geht in `@veit/react-groups` auf: `VeitAuthGroupEditor` → `VeitAudience` (alle, Admins oder
  ausgewählte Personen), `VeitPersonPickerDialog` → `VeitPersonPicker`, `VeitPersonRefRowList` → `VeitPersonList`.
- `@veit/react-address`: nur noch `VeitAddressFields({ value, onChange, disabled, withExtra })`; Typen und Umrechnung kommen
  aus `@veit/address`.
- Der Einstieg einer App importiert als Erstes `@veit/app`.
- `./express` von `@veit/api-keys`, `@veit/app-settings` und `@veit/web-push` ist weg. Nachher: `./fastify`.
- `registerFastifyAppSettings`: nur noch `{prefix}`, nicht mehr zusätzlich `{prefix}/`.
- `@veit/auth-server` führt keine eigenen Konten mehr. Weg sind Registrieren, E-Mail-Bestätigung, Zurücksetzen und Ändern
  des Passworts, Zwei-Faktor, Profil ändern, `DELETE /me`, `requireVerifiedEmail`, `origin`, `createSmtpMailer`,
  `germanMailTexts`, die Prüfung auf den letzten Admin und die Felder `email_verified_at`, `mfa_*`. `new AuthService({ store,
  beforeDeleteUser, sessionLifetimeSec })` braucht weder Mailer noch Secret-Box; User-Agent-Helfer kommen aus `@veit/intl`.
  `localLogin` (Standard jetzt aus) öffnet nur `POST /auth/login`; Konten dafür legt ein Skript mit
  `authService.saveLocalAccount` an, Tests melden sich mit `signInWithIdp` an. `purgeExpired` → `purgeExpiredSessions`,
  läuft jetzt bei jeder Anmeldung (vorher bei zentraler Anmeldung nie). Die App-Migration dazu, danach nicht umkehrbar:

  ```sql
  ALTER TABLE users DROP COLUMN email_verified_at, DROP COLUMN email_verification_token,
    DROP COLUMN email_verification_expires_at, DROP COLUMN mfa_enabled, DROP COLUMN mfa_method,
    DROP COLUMN mfa_totp_secret_enc, DROP COLUMN mfa_totp_setup_secret_enc, DROP COLUMN mfa_totp_setup_expires_at,
    DROP COLUMN mfa_email_setup_code_hash, DROP COLUMN mfa_email_setup_expires_at;
  DROP TABLE user_mfa_challenges, user_password_resets;
  ```
- `@veit/secret-box/migrate` → `/rotate`, nur noch für den Schlüsselwechsel: `reencryptRows({ …, box, from: [alteBox] })`
  statt `sources`, `alreadyCanonical` → `alreadyCurrent`. Alte Formate liest nichts mehr.
- `@veit/file-storage`: `legacyUploadsRoot` ist weg. Wo `STORAGE_LOCAL_ROOT` auf `/uploads` endet (Plenivo), den Teil streichen.
- `@veit/auth-server`: `createAesGcmSecretBox` ist weg. Nachher: `createSecretBox({ key, context })` aus `@veit/secret-box`.
- Neue Regel `docs/agent-rules/sauberer-code.md`: Hosts binden sie in ihrer `CLAUDE.md` neben `texte.md` ein.

## Offlinekarten

- `@veit/map-regions` ist neu (Server): `runRegionWorker` baut Ausschnitte je Region (weltweit rund 100 GB), eigener
  Prozess neben der API; `registerMapRegions` liefert Liste und Dateien.
- `@veit/map/offline`: Downloads verwalten (`createRegionStore`), Regionen suchen, Standardkarte mit Stil, Schriften und
  Symbolen aus der App (`bundledOsmBasemap`, `regionOsmStyle`); `/offline/browser`: Speicher und Kacheln im Browser;
  `/assets`: Vite-Plugin `veitMapAssets` und `copyMapAssets`.
- `configureMap({ planet })`: Quelle der 3D-Gebäude, Standard unverändert OpenFreeMap.

## Web-Apps ohne Netz

**Brechend für `@veit/react-web-push`:** braucht jetzt `@veit/react-dialog` und `lucide-react` als Peers. Das Vite-Plugin
`veitServiceWorker` ersetzt den Aufruf von `veit-web-push-sw` und nimmt die gebaute Seite in den Service Worker auf; die
CLI bleibt für Apps ohne Start ohne Netz.

- `createAuthProvider(client, normalize, { offline: { storageKey, onUser } })`: ein Netzfehler meldet nicht mehr ab,
  `useAuth().offline` sagt es. Ohne die Option ändert sich nichts.
- `@veit/offline-store` ist neu.
- `@veit/react-offline-sync` ist neu: sendet im Hintergrund, zeigt offene Änderungen und Konflikte.
- `createVeitAuth({ unsent })` warnt vor dem Abmelden mit ungesendeten Änderungen.
- `@veit/offline-sync` ist neu: Änderungen warten auf dem Gerät, der Server führt sie Feld für Feld zusammen und meldet
  Konflikte; IDs neuer Objekte sind vorab reserviert.
- `@veit/map`: Lädt der Stil eines Hintergrunds nicht, zeigt die Karte eine leere Fläche mit den eigenen Ebenen statt
  nichts und holt ihn nach, sobald wieder Netz da ist.

## Keine unbenutzten Pakete (`check-unused-deps.mjs`)

**Brechend für pre-commit:** Neue Prüfung, die Vorlage ruft sie auf; in `typecheck` von `apps/web` neben
`check-i18n-texts.mjs` eintragen. Sie lehnt ab: Pakete ohne Verwendung, `@types/x` neben eigenen Typen, `pnpm.overrides` und
Build-Freigaben ohne Paket, ungenutzte Framework-Pakete im Workspace. In `pnpm-workspace.yaml` darum statt
`veit-framework/packages/*` die genutzten Pakete einzeln nennen (die Meldung listet sie auf). Ausnahmen mit Grund:
`"veit": { "unusedDepsAllow": { "paket": "Grund" } }` in der jeweiligen `package.json`.

`react-dom` ist keine Peer-Abhängigkeit von `@veit/react-address` und `@veit/react-auth-group` mehr, `react-router-dom`
keine von `@veit/react-invite`, `tailwindcss` keine von `@veit/react-controls`.

## @veit/react-dialog: ein Popup, eine Rückfrage, eine Auswahl

**Brechend, ohne alte Namen:** Statt rund 20 Dialogen gibt es `VeitPopup`, `VeitConfirm` und `VeitPicker`. Alles, was über der
Seite liegt, hängt am Browser-Verlauf, auch Menüs, Vollbild und Bildansicht. Beschreibung in
`packages/react-dialog/README.md`.

| Bisher | Jetzt |
|---|---|
| `Veit(Overlay\|Entity\|Sheet)(Edit\|Action)Dialog`, `VeitEditDialog`, `VeitActionDialog`, `VeitPickerDialog` | `VeitPopup` |
| `binding={dialog.binding}` / `useManagedOverlayDialog` / `useManagedOverlayDialogBinding(o, c)` | `{...dialog.popup}` / `useVeitPopupState` / `open={o} onClose={c}` |
| `historyMode="entity"`, `VeitEntity*` | `deepLink` |
| `VeitSheet*`, `bottomDockRoot={el}` | `over={el}` |
| `footerProps={{ onSave, saveLabel, saveDisabled, formBaseline, submitFormId }}` | `save={{ onSave, label, disabled, onSaved, formId }}` |
| `footerProps.busy`, `disabled`, `blockBackdropClose` | `busy` |
| `footerProps.saveRequiresDirty: false` | `saveUnchanged` |
| `footerProps.deleteAction`, `leading`, `dismissOnly` | `remove`, `extra`, entfällt (das X schließt) |
| `VeitWizardDialog` `stepper`, `trailing` | `VeitPopup` `subheader`, `actions` |
| `VeitTabbedOverlayEditDialog` | `VeitPopup` mit `subheader={<VeitTabBar … />}` und `error` |
| `VeitConfirmDialog` `confirmText`, `VeitPromptDialog` | `VeitConfirm` `input` |
| `VeitOptionPickerDialog` `swatchColor`, `allowNone`; `VeitSearchPickerDialog` `fetchItems`; `VeitLanguagePickerDialog` | `VeitPicker` `color`, `none`; `items` als Funktion; `veitLanguagePickerItems` |
| `useDialogFormBaseline` → `formBaseline` | `useVeitPopupForm` → `commitBaseline` |
| `createVeitDialogUnsavedConfirm` + Provider | `VeitPopupTextsProvider` (nur für weitere Sprachen) |
| `VeitOverlayShell` | `useVeitOverlayLayer`, bei etwas zum Schließen mit `useVeitPopupHistory` |
| `check-sheet-dismiss.mjs` | `check-popups.mjs` |

- Beschriftungen für Abbrechen, Schließen und Zurück entfallen als Props, ebenso `variant`, `className` und Ähnliches.
- `onSave`, `onRemove` und `onConfirm` werden abgewartet; danach schließt das Popup, ein Fehler (`throw`) hält es offen.
- `@veit/react-map` braucht `@veit/react-dialog` (Hintergrundauswahl am Verlauf).
- `@veit/react-auth-group`, `react-field-tags`, `react-api-keys`, `react-account`, `react-admin`: Texte `cancel`/`close` entfallen,
  wo sie niemand mehr zeigt.

## setup-translate.sh: Sprachmodell statt LibreTranslate

**Brechend für direkte Aufrufer:** An 127.0.0.1:5005 antwortet jetzt Gemma 4 (llama.cpp, `POST /v1/chat/completions`) statt
LibreTranslate (`POST /translate`). Texte übersetzt nur veit-konto, Apps rufen den Dienst nicht direkt auf. Braucht rund
3 GB Arbeitsspeicher (meist Dateicache), solange übersetzt wird; `VEIT_TRANSLATE_LANGS` entfällt. Auf dem Host erneut ausführen, zusammen
mit dem passenden veit-konto.

## CI: fester pnpm-Store auf dem Pi (`.github/actions/setup-pnpm`)

Nicht brechend. Neue Action für pnpm und Node: auf self-hosted Runnern ein fester, gemeinsamer Store
(`/srv/gh-runner/.pnpm-store`) statt Laden und Speichern über den Actions-Cache in jedem Job. `reusable-ci.yml` und
`reusable-deploy.yml` nutzen sie; Projekt-Workflows ersetzen damit `pnpm/action-setup` und `actions/setup-node`.

## Texte: keine doppelten, nur fertige Sprachen

**Brechend für `typecheck` und pre-commit:** `check-i18n-texts.mjs` lehnt doppelte, unbenutzte und fehlende Texte ab. Die
pre-commit-Vorlage ruft es auf; in `typecheck` von `apps/web` neben `check-i18n-central.mjs` eintragen. Regeln für
neue Texte: `docs/agent-rules/texte.md`, in der `CLAUDE.md` des Hosts mit `@veit-framework/docs/agent-rules/texte.md`.

- `createVeitI18n({ aliases })`: Server-Codes und zusammengesetzte Schlüssel auf einen gemeinsamen Text zeigen lassen.
- Die Sprachwahl bietet nur Sprachen an, die das Konto für die App als fertig meldet (`GET …/i18n/<app>`); `useI18n().locales`
  ist diese Liste. `createVeitI18n` gibt `locales` nicht mehr außerhalb von React zurück. Braucht veit-konto mit der neuen
  Route, sonst gibt es nur `de` und `en`.
- `setup-translate.sh`: Nach einem CI-Job startet der Übersetzungsdienst wieder von selbst (die Weiterleitung lief ohne
  Container weiter und lehnte alles ab). Auf dem Host erneut ausführen.

## @veit/react-map: Kompass zeigt auf Android nach Norden

`useVeitGeolocation({ heading: true })` liest zusätzlich `deviceorientationabsolute`; `alpha` ohne Nordbezug
(`absolute: false`, Chrome auf Android) wird verworfen statt als Himmelsrichtung ausgegeben. Der Bildschirmwinkel
(Querformat) ist eingerechnet. `veitHeadingFromOrientation(event, screenAngle?)` liefert ohne `absolute` und ohne
`webkitCompassHeading` jetzt `null`.

## @veit/groups: Nutzung offener Dienste ans Konto melden

Nicht brechend. `createVeitGroupsClient(…).ensureUserGrant(sub)` (`POST /api/v1/service/users/:sub/grant`): das Konto
gibt der Person die Standardrolle des Dienstes (`defaultRole` in veit-konto/config/services.json) in dessen Projekt,
damit offene Dienste ohne `requiredRoles` (Mapvesa, Lampdesigner, Hochwasserdienst) im Konto nicht mehr als „Noch nicht
genutzt“ erscheinen. Für `onLogin`: `ensureVeitUserGrantOnLogin(client, sub)`, wirft nie und meldet Fehler einmal.
Braucht veit-konto mit der neuen Route; ein älteres Konto antwortet 404, das ergibt `null`.

## @veit/file-storage: S3, Bildprüfung, Vorschaubilder, Aufräumen

Nicht brechend. Die Speicherbausteine aus Plenivo, Mapvesa und lampdesigner, damit die Apps keine eigenen Kopien
pflegen; bestehende Aufrufe bleiben gleich.

- `createFileStorageFromEnv(fallbackRoot)`: `STORAGE_DRIVER=local` (Standard) oder `s3`/`r2`/`minio` →
  `S3FileStorage` aus `@veit/file-storage/s3` (`@aws-sdk/client-s3` als optionale Peer-Abhängigkeit, Env wie Plenivo).
  `FileStorage` hat optional `list(prefix)` und `stat(key)` (lokal und S3).
- `resolveStorageRoot(fallback, env, { legacyUploadsRoot: true })` legt eine alte Wurzel `…/uploads` eine Ebene höher.
- `sniffImageMime`, `stripImageMetadata`, `metadataStrippingStorage` (aus Mapvesa), `compressImage` aus
  `@veit/file-storage/image` (`sharp` als optionale Peer-Abhängigkeit, Verhalten wie Plenivo).
- `registerFastifyFileRoutes`: neue Optionen `verifyMagic`, `transform`, `beforeStore` (Kontingent), `cacheControl`;
  Abruf setzt zusätzlich `X-Content-Type-Options: nosniff`. Ohne die Optionen wie bisher.
- `registerFastifyRawImageRoute` und `replaceSingleFile` für ein Bild je Datensatz (Vorschaubilder),
  `sendStoredObject`, `deleteObjectsAfterCommit`, `collectGarbage` (mit echtem Probelauf), `storageHealth` und
  `storageHealthCheck` für `registerHealthRoutes`, `backupFolder` (`<art>-backups/<zeit>/`).

## Native Apps: Sitzung per Bearer-Token

Nicht brechend.

- `@veit/auth-server/fastify`: Die Sitzung gilt auch als `Authorization: Bearer <token>` (Cookie hat Vorrang);
  `sessionToken(req)` liefert beides, `readBearer` ist exportiert.
- `@veit/oidc-client`: Option `nativeClientIds` (Env `SSO_NATIVE_CLIENT_IDS`) mit `POST <prefix>/auth/native/session`:
  tauscht das ID-Token eines öffentlichen App-Clients (PKCE im System-Browser) gegen eine Sitzung. Siehe
  `docs/sso.md` → „Native Apps“. Zuerst genutzt von der Mapvesa-Android-App.
- `@veit/web-push/fcm`: Push an native Apps über Firebase Cloud Messaging (HTTP v1) mit derselben Nutzlast wie Web
  Push: `createFcmSender({ account: loadFcmServiceAccount() })` (Service-Account aus `FCM_SERVICE_ACCOUNT_FILE`),
  `sendToTokens` meldet ungültige Tokens zum Löschen. Ohne Datei kein FCM, Web Push bleibt.
## Neu in @veit/embeds: `renderHtml` für die Einbettungsseite

Nicht brechend. `registerFastifyEmbedPage` nimmt optional `renderHtml(html, { token, found, req })` und verändert damit
die ausgelieferte Seite je Anfrage, etwa für Open-Graph-Tags (`@veit/link-preview`), damit ein geteilter Link
`/embed/<token>` eine Vorschau mit Titel und Bild bekommt. CSP (`frame-ancestors`), Status und Cache-Header bleiben;
wirft die Funktion, geht die unveränderte Seite hinaus. Erster Nutzer: Mapvesa (Vorschaubild der Karte).

## Neu in @veit/react-map: Suche, Standort, Zeichnen, Druckformular

Nicht brechend. Die generischen Kartenbausteine aus Plenivo (Kartenwerkzeug), damit Mapvesa, tracker und
hochwasserdienst keine eigenen Kopien pflegen. Aufbauend auf `@veit/map/search`, `/geo` und `/print`.

- Suche: `VeitMapSearch` (Glas-Knopf, der sich zum Feld öffnet, oder festes Feld in der Kopfzeile),
  `useVeitMapSearch`, `VeitMapSearchPreview`; Standard OpenStreetMap, eigener Anbieter des Hosts über
  `createPlaceSearch`, eigene Objekte als Gruppe (`veitLocalSearch`), Tastatur, Vorschau, Sprung über `frame`.
  „Geocoding bleibt im Host“ gilt nicht mehr.
- Standort: `useVeitGeolocation`, `requestVeitGeolocation`, `VeitLocationMarker` (Punkt oder Pfeil, Genauigkeitskreis).
  Der Knopf „Mein Standort“ von `VeitMap` nutzt sie und zeigt den Standort; `onLocated` bekommt als zweites Argument
  die Position mit Genauigkeit.
- Zeichnen: `useVeitMapDraw` (Punkt, Linie, Polygon, Kreis, Rechteck in Metern, Fangen an Punkten des Hosts),
  `VeitDrawPreview`, `VeitVertexHandles`, `VeitGeodesicPolyline`/`VeitGeodesicPolygon`, `VeitMaskPolygon`,
  `VeitPixelDot`, `useVeitMapInteractionTick`; reine Logik in `veitMapDrawLogic`.
- Druck: `VeitMapPrintForm`, `useVeitMapPrint` (`buildMapPdf` mit `legend`, `extraPages`), `VeitMapPrintRegion`.
- `VeitMarker` folgt jetzt einer geänderten `position` und hat `onDragStart`/`onDrag`; Linien und Flächen
  (`VeitPolyline`, `VeitPolygon`, `VeitCircle`) räumen ihre Ebenen beim Abbau weg. Overlays von `VeitMap` sehen den
  Kartenkontext (`useVeitMapOptional`).

## Neu: Bausteine für die Startseite (`VeitLanding*`)

Nicht brechend. Was Plenivo (`components/landing/*`) und Mapvesa (`LandingBlocks.tsx`) doppelt gebaut hatten, liegt
jetzt in `@veit/react-controls` ([startseite](docs/components/startseite.md)): `VeitLandingHero` (Titel mit Akzent,
Stichpunkte, Knöpfe, Foto, Farbschein), `VeitLandingSection` (Kopf mit Rubrik, optional Foto, beliebiger Inhalt),
`VeitLandingFeatureSection` und `VeitLandingSteps` (Karten mit Symbol), `VeitLandingPhotoStories`,
`VeitLandingCallToAction`, dazu `VeitLandingPhoto`, `VeitLandingPoints`, `VeitLandingIconBadge`. Texte nur über
Props, Symbole als Elemente.

## Neu in @veit/map: geo, import, search, routing, print

Nicht brechend. Generische Kartenlogik aus Plenivo, damit Mapvesa, tracker und hochwasserdienst sie nicht
duplizieren. Alles ohne UI-Texte (Fehler als Codes, Beschriftungen als Parameter mit de/en-Vorgaben).

- `@veit/map/geo`: Haversine, Peilung, Großkreise, geodätische Kreise und Rechtecke, Längen und Flächen, Fangen an
  Punkten, Ringe (`ringAreaM2`, `pointInRing`, `ringBbox` aus `world3d`), Kachelrahmen in Grad und Web-Mercator-Metern.
  Tupel `[lng, lat]`; Plenivo `mapGeodesic` nutzte `[lat, lng]`.
- `@veit/map/import`: GeoJSON, GPX, KML, KMZ in das Exportmodell (`VeitImportDocument`), Host-Metadaten je Merkmal in
  `raw`. Neue Abhängigkeiten `jszip`, `@xmldom/xmldom` (nur ohne `DOMParser`).
- `@veit/map/search`: Photon, Nominatim, eigene Anbieter des Hosts (`VeitPlaceSearchProvider`), POIs über Overpass,
  Kartennavigation zum Treffer.
- `@veit/map/routing`: OSRM-Client mit Zeitlimit, TSP-Reihenfolge, Rundtour aus Teilstrecken.
- `@veit/map/print`: PDF-Kartendruck (Seitenformate, Aufnahme, Maßstab, Nordpfeil, Titel- und Legendenkasten,
  Fußzeilen), Anhänge des Hosts über `extraPages`. `jspdf` und `html2canvas` sind optionale Peer-Abhängigkeiten.
- `world3d/lngLat.ts` reicht die Ring-Helfer aus `world3d/ringMath.ts` weiter (ohne three.js nutzbar).

## Neue Pakete für ausgelagerte Werkzeuge: Dateien, Live-Sync, Einbettungen

Nicht brechend. Was Plenivo je Werkzeug selbst baut (Karten, Kanban, Kalender, Protokolle) und jeder ausgelagerte
Dienst wieder bräuchte, liegt jetzt im Framework; zuerst genutzt von Mapvesa.

- `@veit/file-storage`: Dateien auf der Platte (`STATE_DIR/storage`), `storeFile` räumt bei Fehlern auf;
  `/fastify` `registerFastifyFileRoutes` für Upload und Abruf mit Rechteprüfung des Dienstes (fremde IDs 404, SVG
  ohne Skripte).
- `@veit/live-sync`: Revisions-Pings über WebSocket (`createLiveRooms`, `/fastify` `registerFastifyLiveSync`).
- `@veit/embeds`: Einbettungs-Token (`x-veit-embed-token` bzw. `?embed=`), erlaubte Herkünfte, `frame-ancestors`;
  `/fastify` `registerFastifyEmbedPage`.
- `docs/hosts.md`: Ports von brasslab (3080/3081) und mapvesa (3090).
## Neu: @veit/link-preview (Linkvorschau beim Teilen)

Nicht brechend.

- Manifest der Seiten zur Build-Zeit (`veitLinkPreview` aus `@veit/link-preview/vite`): `link-preview.json` neben
  `index.html`, die Vorschau der Fallback-Seite steht schon in der statischen `index.html`.
- Server (`createLinkPreviewServer`, `registerLinkPreviewRoute` aus `@veit/link-preview/server`): `index.html` mit
  Open-Graph- und Twitter-Tags je URL, Muster wie `/lampe/:id` über Resolver der App (nur öffentliche Inhalte).
- nginx: `packages/link-preview/nginx/veit-link-preview.conf` (Map `$veit_link_preview_bot`) nach
  `/etc/nginx/conf.d/`; Location-Block für die Site in der README des Pakets. Ohne Map und neue Site bleibt alles wie
  bisher.
- Vorschaubilder 1200×630 im einheitlichen Aufbau (`renderLinkPreviewCards` aus `@veit/link-preview/cards`,
  Chromium aus playwright-core der App, sonst Chrome oder Edge).

## CI-Runner: temporäre Dateien auf der Platte, Slice 3,5 GB weich

Nicht brechend. `setup-gh-runner.sh` einmal erneut ausführen (startet die Runner neu, bricht laufende Jobs ab).

- Runner setzen `TMPDIR=/srv/gh-runner/<repo>/.tmp`; `job-completed.sh` räumt es nach jedem Job auf (außer dem
  Compile-Cache von Node). Vorher landeten temporäre Dateien im tmpfs `/tmp` (PrivateTmp) und belegten über alle
  Runner 330 MB nicht auslagerbaren Speicher der Slice.
- Slice `veit-ci.slice`: `MemoryHigh` 3,5 GB statt 3 GB, `MemoryMax` 4 GB statt 3,5 GB. Der Typcheck von
  plenivo/web braucht allein 2,4 GB Heap und hing mit 3 GB weich stundenlang im Reclaim.
- Runner-Unit: `KillMode=control-group` statt `process`. Bisher beendete `systemctl restart` nur `run.sh`; der alte
  Listener lief weiter und der neue hing in "A session for this runner already exists".

## Logikdateien heißen veitXyzLogic.ts, Prüfung auf Dateinamen nur in der Schreibweise verschieden

Nicht brechend für Hosts (Exporte über `index.ts` unverändert); brechend nur für Tiefenimporte der umbenannten Dateien.

- Reine Logik neben einer gleichnamigen Komponente umbenannt: `veitChat.ts` → `veitChatLogic.ts` (react-chat),
  `veitBoardColumns`, `veitCodeBlock`, `veitGrid`, `veitRating`, `veitSectionLayout`, `veitSplitView`, `veitStage`,
  `veitStatTile`, `veitTimeScrubber`, `veitToolShell`, `veitWorkspace` → `…Logic.ts` (react-controls), Tests mit.
  `VeitGrid.tsx` neben `veitGrid.ts` lösten unter Windows und macOS auf dieselbe Datei auf; Hosts bauten dort nicht
  (tsc: „differs … only in casing“, fehlende Exporte).
- `scripts/check-file-name-casing.mjs`: blockt Dateien im selben Ordner, die sich nur in der Groß-/Kleinschreibung
  unterscheiden (auch mit anderer Endung). Läuft in der pre-commit-Vorlage `scripts/git-hooks/pre-commit` für Projekt
  und Framework und in der Framework-CI.

## CI: Framework-Build im Cache, ein Job in reusable-ci

Nicht brechend (Aufrufe ohne `deps-command` verhalten sich wie bisher, bis auf den zusammengelegten Job).

- `.github/actions/build-framework`: baut die Framework-Pakete (`command`, z. B. `pnpm build:deps`) und legt
  `packages/*/dist` im Actions-Cache ab; Schlüssel aus Framework-Commit, Befehl, `pnpm-lock.yaml`, Node, OS und
  Architektur. Auf dem Pi kostete der Build je Job 30–50 s (lokal 350 MB Spitze seriell, 800 MB mit vier
  parallelen `tsc`).
- `reusable-ci.yml`: Check und Build laufen in einem Job (vorher zweiter Job mit eigenem Checkout, Install und
  Framework-Build), neue Eingabe `deps-command`; der Job `ci / build` entfällt.
- `reusable-deploy.yml`: neue Eingabe `deps-command`; Install und Build sind getrennte Schritte.
- Framework-CI: Tests von react-controls, react-auth, react-dialog und react-dnd laufen mit (gut 270 Tests, liefen
  bisher nirgends), ältere Läufe desselben Branches werden abgebrochen.

## Speicher auf dem Host: kleinere DB-Pools, Übersetzungsdienst bei Bedarf, engere CI-Grenzen

Verhaltensänderung, nicht brechend.

- `@veit/db` `createPool`: höchstens 5 Verbindungen statt 10 (pg), solange weder `max` noch `pool.max` gesetzt ist.
  `DATABASE_POOL_MAX` in der Instanz-Datei setzt den Standard je Instanz. Wer mehr braucht, setzt `max`.
- `setup-translate.sh`: LibreTranslate startet erst mit der ersten Anfrage (systemd-Socket an 127.0.0.1:5005) und hält
  nach 15 Minuten Leerlauf an (`VEIT_TRANSLATE_IDLE`); während eines CI-Jobs startet er nicht. Einmal erneut ausführen.
- `ecosystem.cjs`: Node-Prozesse bekommen `--max-old-space-size` mit drei Vierteln von `max_memory_restart`
  (Standard 500M → 375 MB Heap); eigenes `--max-old-space-size` in `node_args` hat Vorrang.
- Neu: `setup-idle-instance.sh` hält eine selten genutzte Instanz (z. B. plenivo-dev) nach `--minutes` ohne
  API-Anfrage an und weckt sie über einen backup-Server im nginx-upstream wieder auf (erste Anfrage 307, einige
  Sekunden).
- `setup-gh-runner.sh`: pnpm baut höchstens zwei Workspace-Pakete gleichzeitig.

## Datenschutz: Kontolöschung erreicht die Dienste, Zugriffslogs ohne Tokens

Nicht brechend.

- `@veit/oidc-client`: Route `POST <prefix>/auth/account-webhook` für Ereignisse des zentralen Kontos (HMAC wie die
  Gruppen-Webhooks, Header `X-Veit-Signature`). `user.deleted` löscht die lokale Person samt Inhalten über
  `AuthService.deleteAccountFromIdp(sub)` (`beforeDeleteUser`, dann `deleteUser`). Schlüssel: Option
  `accountWebhookKey`, sonst `VEIT_ACCOUNT_WEBHOOK_KEY`, sonst `VEIT_GROUPS_API_KEY`; ohne Schlüssel keine Route.
  Dienste ohne Gruppen bekommen `VEIT_ACCOUNT_WEBHOOK_KEY` von `veit-konto/scripts/provision.ts`.
- `scripts/ops/install-log-retention.sh` richtet zusätzlich `conf.d/veit-log-privacy.conf` ein: Zugriffslog ohne
  Query-String und Referer, lange Token-Segmente im Pfad als `***` (`nginx -t`, sonst zurück).
- `prune-retention.sh`: Datei-Sicherungen der Apps unter `STATE_DIR/storage/*-backups/` nach 30 Tagen (neueste bleibt).

## Datenschutz: einheitliche Löschfristen

Nicht brechend.

- `@veit/db/retention`: `VEIT_RETENTION_DAYS` (Protokolle 30 Tage, Sicherungen 30 Tage, abgelaufene Sitzungen 1 Tag),
  `startVeitRetention({ pool, rules })` (täglich, Advisory-Lock, Stapel) und `runRetention`. Siehe
  [docs/datenschutz-fristen.md](docs/datenschutz-fristen.md).
- `backup-before-migrate.sh --max-age-days` (Standard 30, `VEIT_BACKUP_MAX_AGE_DAYS`): ältere Sicherungen werden
  entfernt, die neueste bleibt.
- `scripts/ops/install-log-retention.sh`: logrotate für pm2 und nginx (30 Tage), journald `MaxRetentionSec=30day`,
  Timer `veit-retention` mit `prune-retention.sh` für Sicherungen und alte pm2-Logs.

## Sprache: Prüfskript, Texte beim Deploy melden, pre-commit-Vorlage

Nicht brechend (das Prüfskript schlägt erst an, wenn eine App es einbindet).

- `scripts/check-i18n-central.mjs --src <dir>`: verbietet `/locales`-Abrufe, eigene Sprach-Contexts/-Provider,
  Katalog-Importe außerhalb von `src/i18n/`, `createVeitI18n` ohne `app`, Schlüssel als Text und die alte
  Übersetzungspipeline; Ausnahme `// i18n-central-ignore: …`. Apps nehmen es in `typecheck` von `apps/web` auf.
- `scripts/git-hooks/pre-commit`: Vorlage, prüft nur vorgemerkte Dateien; Einbinden mit
  `sh veit-framework/scripts/git-hooks/pre-commit` in `.githooks/pre-commit` bzw. `.husky/pre-commit`.
- `scripts/i18n-sync.mjs` und in `reusable-deploy.yml` die Eingaben `i18n-app`, `i18n-de`, `i18n-en` sowie das
  optionale Secret `VEIT_I18N_SYNC_KEY` (Apps reichen es ausdrücklich durch). Siehe [docs/i18n.md](docs/i18n.md).

## Sprache: zentrale Texte für alle Apps, acht Sprachen

Brechend.

- `createVeitI18n` braucht `app` (Kennung aus `veit-konto/config/services.json`) und nimmt nur noch
  `catalogs: { de, en }`; neu optional `serviceUrl`. Alle Apps haben die Sprachen `VEIT_LOCALES`
  (`de, en, fr, es, it, pl, nl, cs`): `de`/`en` gebündelt, die übrigen vom Textdienst im Konto
  (`GET https://account.plenivo.de/api/v1/i18n/<app>/<locale>`), gecacht unter `veit-i18n:<app>:<locale>`,
  ohne Cache mit kurzer Ladeanzeige (höchstens 4 s, dann Englisch). Rückfall Sprache → en → de; ein fehlender Text ist
  leer, nie der Schlüssel.
- `getActiveLocale()`/`useI18n().locale` sind jetzt `VeitLocale` (acht Sprachen). Framework-Komponenten mit
  `locale: 'de' | 'en'` (z. B. `VeitThemeSwitch`, `veitAuthT`) bekommen `getBaseLocale()` bzw. `useI18n().baseLocale`.
- `VeitLocaleSwitch` ist eine Auswahl (natives `<select>` hinter dem Kürzel, im Hamburger eine Zeile „Sprache“) statt
  eines Umschalters. `veitI18nTexts.switchLocale` entfällt (neu `language`, `loading`; Texte für alle acht Sprachen).
- `VeitLocaleProvider` nimmt ohne `locales` jetzt `VEIT_LOCALES` statt `['de', 'en']`.
- `fillPlaceholders`/`tf`/`trFormat` füllen auch `{{name}}`.
- Neu: `VEIT_LOCALES`, `VEIT_BUNDLED_LOCALES`, `VEIT_LOCALE_NAMES`, `veitBaseLocale`, `isVeitBundledLocale`,
  `flattenVeitCatalog` (verschachtelte JSON-Kataloge), `veitI18nCacheKey`, `VEIT_I18N_SERVICE_URL`,
  `VEIT_I18N_LOAD_TIMEOUT_MS`.

Migration je App (`apps/web/src/i18n/index.ts`):

```ts
export const { I18nProvider, useI18n, tr, trFormat, errorTexts, getActiveLocale, getBaseLocale } = createVeitI18n({
  app: 'tracker',
  catalogs: { de, en },
  legacyStorageKeys: ['tracker-locale'],
});
```

`getActiveLocale()` an Stellen mit `'de' | 'en'` durch `getBaseLocale()` ersetzen (tsc zeigt sie). Plenivo: Kataloge
mit `flattenVeitCatalog` aus `locales/*.json`, eigener LocaleContext und `/locales`-Abruf entfallen, `accountLocale`
aus dem eigenen `useAuth` an `I18nProvider`.

## Karte: Kartenknöpfe überall gleich, mit Kompass

Brechend.

- `VeitMap` ohne `navigationControl`: Zoom ± und Kompass stehen auf jeder Karte, nicht abschaltbar.
  `VeitMapControls` ohne `navigation`. Hosts entfernen die Prop (`'zoom-only'` gab es in Plenivo und im
  Hochwasserdienst).

## Karte: drehen und neigen um den Punkt unter dem Zeiger

Verhaltensänderung, nicht brechend.

- `VeitMap` setzt `dragRotate: { around: 'pointer' }`: Strg+Ziehen bzw. rechte Maustaste dreht und neigt um den Punkt,
  an dem das Ziehen beginnt; er bleibt unter der Maus. Vorher drehte MapLibre um die Kartenmitte. Zurück mit
  `mapOptions={{ dragRotate: { around: 'center' } }}`.

## Karte: Quellenangabe und gemerkter Hintergrund im Framework

Verhaltensänderung (sichtbar), nicht brechend.

- `VeitMap` zeigt jetzt selbst eine zugeklappte Quellenangabe (MapLibre-Knopf „i“ unten rechts): Hintergrund,
  Gelände, 3D-Gebäude, Quellen der Kartenquellen (z. B. das Land der Flurkarte) und neu `attribution` (Quellen der
  Host-Ebenen, z. B. Radar). `attribution={false}` schaltet sie ab; ein eigenes `mapOptions.attributionControl`
  hat Vorrang. Eigene Quellenzeilen der Hosts entfallen.
- `@veit/map`: `basemapAttribution(basemap, { cadastralSource, long })` (kurz für die Karte, lang für PDF),
  `attributionParts`, `joinAttribution`.
- Hintergrund merken: `readBasemapPreference`, `readStoredBasemapId`, `storeBasemapPreference` (`@veit/map`, mit
  Prüfung gegen erlaubte Ids und alten Werten) und `useBasemapPreference` (`@veit/react-map`) als State-Hook für
  `basemap`/`onBasemapChange`.

## Anmeldung: stille Prüfung beim ersten Besuch

Nicht brechend.

- `createOidcAuthClient`: ohne Sitzung, aber mit dem Hinweis-Cookie des Kontos (`veit_sso_hint`), einmal je
  Browsersitzung still zu `/auth/login?prompt=none` (Ausnahmen und Ablauf in [docs/sso.md](docs/sso.md)). Abschalten
  mit `{ silentLogin: false }`.
- `@veit/oidc-client`: scheitert eine Anmeldung mit `prompt=none`, geht es ohne Fehlerseite zurück nach `next`.
- Neu exportiert: `veitShouldTrySilentLogin`, `VEIT_SSO_HINT_COOKIE`, `VEIT_SSO_SILENT_COOKIE`.

## Karte: Worker als `.js`, keine nginx-Regel für `.mjs` nötig

Nicht brechend.

- `@veit/react-map` holt den MapLibre-Worker mit Vites `?worker&url` statt `?url`. Vite baut ihn als eigenes Bundle
  `assets/maplibre-gl-worker-*.js`. Vorher blieb die Datei `.mjs`; Debians nginx liefert die als
  `application/octet-stream`, der Browser verweigert den Modul-Worker, und der Standard-Hintergrund blieb leer
  (Plenivo). Hosts brauchen keine eigene `types { text/javascript mjs; }`-Regel mehr.

## Karte: ein Hintergrund-Umschalter für alle Apps

Nicht brechend.

- `BasemapSwitcher` (Ebenen-Knopf von `VeitMap` mit `onBasemapChange`) zeigt je Hintergrund Vorschaubild, Name und eine
  Zeile Beschreibung, den gewählten mit Rahmen und Häkchen; das Glas-Feld öffnet unter dem Knopf (passt aufs Handy).
  `showPreview` entfällt (immer an), neu `center` für ortsabhängige Vorschauen.
- `BasemapDefinition`: neu `description` und `previewAt([lng, lat])`; `rasterBasemap` nimmt `description`. Die
  eingebauten Hintergründe haben Beschreibungen, die Flurkarte eine Vorschau und `previewAt` (Land unter der
  Kartenmitte).
- `VeitMap` benennt die eingebauten Hintergründe in der Sprache der Karte (`locale`, de/en, `veitLocalizedBasemaps`);
  Kopien mit eigenem Namen bleiben. Hosts brauchen keine eigenen Texte für Standard, Satellit, Topographie, Amtlich und
  Flurkarte und keinen eigenen Hintergrund-Dialog mehr.

## Karte: Worker und CSS aus `@veit/react-map`, Gewässer nur auf Wunsch

Nicht brechend.

- `VeitMap` setzt den MapLibre-Worker (`setWorkerUrl` mit Vites `?url`) und lädt `maplibre-gl.css` selbst. Ohne
  Worker-URL zeichnen Vektorkarten (Standard, Amtlich, Flurkarte) im Produktions-Build nichts; nur Rasterbilder wie
  Satellit erscheinen. Hosts entfernen ihr eigenes `setWorkerUrl(...)` und den CSS-Import; `configureMap` bleibt für
  Host-Daten.

Verhalten ändert sich:

- Die Gewässer-Hervorhebung des Standard-Hintergrunds (kräftiges Blau, breitere Flüsse, Flüsse und Bäche schon bei
  kleinerem Zoom) ist jetzt aus. Apps, die sie wollen, setzen `configureMap({ waterEmphasis: true })` (Hochwasserdienst);
  alle anderen zeigen Gewässer wie der OSM-Stil.

## Gruppen: Inhalte je Gruppe

Nicht brechend.

- `@veit/groups`: Typ `VeitGroupContentItem`, Schnittstelle „Inhalte je Gruppe“
  (`GET <dienst>/api/v1/veit/groups/:groupId/content?sub=…`, `VEIT_GROUPS_CONTENT_PATH`). Für das Konto
  `fetchVeitGroupContent(baseUrl, path, apiKey, groupId, sub, locale)` (5 s, Fehler → leere Liste + `error`), für
  Dienste `registerFastifyVeitGroupsContent(app, { apiKey, path?, list })` in `@veit/groups/fastify` sowie
  `veitGroupsBearerMatches`, `veitGroupsContentLocale`, `parseVeitGroupContent`. Siehe
  [docs/gruppen.md](docs/gruppen.md).

## Konto: Gruppen in ZITADEL

Nicht brechend.

- `@veit/zitadel`: `orgs.get`, `orgs.rename`, `orgs.remove`, `orgs.metadata`, `orgs.setMetadata`, `orgs.removeMetadata`,
  `projects.grants`, `projects.updateGrant`, `grants.ofProject` (User-Grants eines Projekts über alle freigegebenen
  Organisationen, `withGranted`) und die Typen `ZitadelOrg`, `ZitadelProjectGrant`, `ZitadelUserGrant`. Grundlage der
  Gruppen im zentralen Konto (Gruppe = Organisation mit Metadaten, Mitgliedschaft = User-Grant im Projekt `gruppen`).
- `@veit/groups`: `VeitUserGroup.isMember` (direkt Mitglied; optional, der Client setzt es immer, Standard `true`).
  Zugriff über `isMember`, Verwaltung über `effectiveAdmin`; nur über eine Elterngruppe verwaltete Gruppen kommen mit
  `role: 'admin'`, `isMember: false`.
- `VeitSectionLayout`: neu `back={{ path, label }}` (nur `routes`) für Unterseiten eines Abschnitts (Detail eines
  Eintrags): Zurück führt in jeder Stufe dorthin statt zur Übersicht.

## Gruppen aus dem Konto

Nicht brechend (neue Pakete, zusätzliche Exporte und ein zusätzliches Argument).

- Neu `@veit/groups` (Server): Client der Dienst-API des Kontos (`createVeitGroupsClient`, Zeitlimit, Fehlerklassen),
  Webhook-Prüfung `verifyVeitGroupsWebhook` (konstante Zeit) und Fastify-Route `registerFastifyVeitGroupsWebhook`,
  Baum-Hilfen `veitGroupPath`, `veitGroupTree`, `veitEffectiveAdmins` (auch für den Browser unter `@veit/groups/tree`),
  Projektion ohne DB-Bindung (`VeitGroupsProjectionStore`, `veitSyncUserGroups`, `veitApplyGroupsWebhook`). Siehe
  [packages/groups/README.md](packages/groups/README.md).
- Neu `@veit/react-groups`: `VeitGroupBadge`, `VeitGroupPicker`, `VeitShareTarget` (Privat oder Heimatgruppe + weitere
  Gruppen), Texte `veitGroupsTexts`. Siehe [docs/gruppen.md](docs/gruppen.md). Hosts tragen das
  Paket in `@source` ein und nehmen `@veit/groups` in `build:deps` auf.
- `@veit/oidc-client`: neu `rolesByOrg(claims, claim?)` → `{ <orgId>: string[] }`; `onLogin` bekommt als viertes
  Argument `{ roles, rolesByOrg }`. `rolesOf` unverändert.

## Designvorlagen: Plenivo Rechnungen

- `VeitOptionPickerDialog`: Einträge haben optional `description` (zweite, gedämpfte Zeile). Damit dient die Auswahl
  als Aktions-Sheet mit Erklärung je Wahl. Nicht brechend.
- `VeitListGroup`: Gruppe einer Liste mit Kopfzeile (Titel, Wert rechts), z. B. Monatsgruppen mit Saldo. Neu.
- `useVeitToast().show(…, { action })`: Hinweis mit einer Aktion (z. B. „Rückgängig“); neuer Typ `VeitToastAction`.
  Nicht brechend.

## Werkzeugrahmen: Detail im Vollbild ohne Leisten

- `VeitToolShell` mit nur `views` (ohne Reiter und Zeitraum) auf schmalem Rahmen: der Ansichtsumschalter steht als
  Icon in der Kopfzeile (wechselt zur nächsten Ansicht) statt in einer eigenen Zeile.
- `VeitDeleteIconButton`: zurückhaltend – rotes Icon ohne Füllung, Fläche erst bei Hover/Fokus. **Optik.**

- `VeitSplitView` meldet dem umgebenden `VeitToolShell`, wenn das Detail schmal den ganzen Inhalt einnimmt (Stufe
  `detail`). Der Rahmen blendet dann Reiter-/Ansichtszeile, Zeitraum und Filterleiste sowie den schwebenden Knopf aus;
  das Detail hat seinen eigenen Kopf mit Zurück. Neu (intern nutzbar): `useVeitToolShellDetailFocus(open)`.

## Designvorlagen: Personenverwaltung (Liste mit Auswahl, Detail)

Nicht brechend (neue Bausteine und optionale Props).

- `VeitListItem`: `selection` (Kontrollkästchen vor der Zeile, 44 px) und `onLongPress` (langes Drücken mit Finger
  oder Stift) für Mehrfachauswahl in Listen. Siehe [docs/components/daten.md](docs/components/daten.md).
- `VeitList`: `label` – Gruppenüberschrift (alphabetische oder zeitliche Gruppen), benennt die Liste.
- Neu `VeitSelectionBar` (laufende Auswahl: Beenden, „3 ausgewählt“, „Alle“, Aktionen), Texte `veitSelectionTexts`.
- Neu `VeitActionGrid` (Schnellaktionen eines Details: Anrufen, E-Mail, …).
- Neu `VeitAvatar` (Initialen-Avatar ohne Bild) und `veitPersonInitials`.
- `@veit/react-dnd`: neu `useVeitLongPress`, `VEIT_LONG_PRESS_MS`, `veitLongPressArmed`, `veitLongPressMoved`.



## Kompakter auf schmalen Breiten

Stand 2026-12-14. Weniger senkrechter Platz auf schmalen Containern, ohne neue Props für Feinabstimmung; Trefferflächen
bleiben ≥ 44 px bei grobem Zeiger. Reine Logik in `veitCompact.ts` (getestet), Doku je Baustein unter „Kompakt“.
Nicht brechend für den Typcheck; **Optik/Verhalten** ändert sich wie folgt:

- `VeitSplitView`: Detail als eigene Seite (schmal) randlos ohne Karte, Kopf `py-2`, `subtitle`/`meta` in einer
  gekürzten Zeile. **Optik**: Hosts mit eigenem Rand ums Detail prüfen.
- `VeitPageHeader`/`VeitPage`: Brotkrumen kompakt als Pfeil-Knopf vor dem Titel statt eigener Zeile „‹ Eltern“ (neuer
  Text `backTo`). `headerSize="display"` erst ab mittel. Abstände der Seite kompakt 16 px statt 24 px.
- `VeitHead` (alle Köpfe): Beschreibung kompakt höchstens zwei Zeilen (Tooltip mit vollem Text). Eine kurze Aktion
  (≤ 160 px) bleibt neben dem Titel, solange die Textspalte ≥ 160 px hat (`VEIT_HEAD_SHORT_ACTIONS_PX`,
  `VEIT_HEAD_SHORT_TEXT_MIN_PX`); vorher ging sie mit einer langen Beschreibung unter den Titel.
- `VeitFilterBar`: ohne Suche Chips in Zeile 1 neben „Filter (n)“; die Trefferzahl ist schmal nur beim Suchen/Filtern
  sichtbar (sonst nur vorgelesen). Hosts, die die Zahl deshalb selbst ausgeblendet haben, können das lassen.
- `VeitBoardColumns` (`pager`): kein sichtbarer Spaltenkopf, Spaltenaktionen rechts in der Reiterzeile.
- `VeitWorkspace`: einklappbare Bühne mit Reitern als Icon-Knopf in der Reiterzeile, ohne Reiter 32-px-Leiste (grob
  44 px). Inline-Panels ohne `title` ohne Kopf. Neu: `meta` am Panel.
- `VeitDockPanel`: Sheet-Griff liegt auf der Kopf-Oberkante (keine eigene Zeile). Neu: `meta` je `VeitDockStackEntry`.
- `VeitChartFrame`: ohne Titel/Beschreibung steht der Vollbild-Knopf am Ende der Werkzeuge bzw. neben der Ablesezeile.
- `VeitSectionLayout` (`hub`): „Zurück zur Übersicht“ als Pfeil-Knopf vor dem Titel des ersten `VeitPanel` im
  Abschnitt; Übersicht mit 16 px Abstand.
- `VeitEmptyState`: auf kompakter Stufe immer klein (wie `size="sm"`). `VeitStatTile size="lg"` kompakt `p-4`.
- `VeitToolShell`: gestapelte Leisten mit gemeinsamem Abstand, Inhalt unter einer Leiste 8 px statt 12 px tiefer.
- `VeitPageActionBar`: `notice` links neben den Knöpfen (wenn ≥ 120 px frei), sonst darüber.
- `VeitHeaderBrand`: auf Stufe 2/3 Name gekürzt sichtbar, solange ≥ 72 px neben dem Logo frei sind.
- `VeitHeaderBar`: Ein Link um die Marke (`<Link><VeitHeaderBrand /></Link>`) schrumpft jetzt mit (`*:min-w-0` am
  Slot); vorher lief ein langer Name über Menü und Aktionen, statt gekürzt zu werden.
- Neu: `useVeitKnownStage()` (bekannte Stufe aus `VeitPage`/Provider ohne eigene Messung).

## Werkzeugrahmen: eine Leiste für Ansicht und Zeitraum, ruhigere „Neu“-Karte

- `VeitToolShell`: neue Prop `period` (`VeitFilterBarPeriod`). Ohne Reiter stehen Ansicht und Zeitraum „‹ Heute ›“
  in **einer** Zeile; passt die Segmentgruppe nicht daneben, wird die Ansicht zur Auswahlliste. Mit Reitern steht der
  Zeitraum in einer eigenen Zeile. Hosts, die bisher `filterBar={<VeitFilterBar period={…} />}` nur für den Zeitraum
  gesetzt haben, nutzen `period`.
- `resolveVeitToolShellRow` kennt `period` und liefert zusätzlich `select`. In dieser schmalen Stufe zeigt der
  Zeitraum „‹ Beschriftung ›“ und „Heute“ als Icon-Knopf (`VeitPeriodNav compact`); `period.shortLabel` (z. B.
  „Dez. 2026“) ersetzt dort die Beschriftung.
- `AppShell` (`fixed`, `viewport`): `overflow-clip` statt `overflow-hidden`. Ein Sprung zu einem Abschnitt
  (`scrollIntoView`, z. B. `#members`) verschob vorher die ganze Hülle, und die Kopfzeile rutschte aus dem Bild.
- `VeitPanelCard variant="add"`: so niedrig wie eine Karte ohne Bild, gedämpft, Plus in der Zeile statt großem Kreis.
  **Optik.**

## Designvorlagen: Nachzug-Lücken

- `VeitFilterBar`: `sort.variant: 'segmented'` nur in der Stufe `inline`, sonst Auswahlliste.
- `VeitPage`: Der Hauptspalten-Kontext (`useVeitPageMain`) umfasst jetzt auch Kopf und Reiter.
- `VeitListItem`: schmales `trailing` (≤ 32 px, z. B. Chevron) bleibt immer rechts.
- `VeitFullscreenView`: Titel mit etwas Abstand zum linken Rand.
- `VeitWorkspace`: Ein Panel mit `compact: 'tabs'` bekommt als Reiter denselben festen Innenabstand wie im
  `VeitDockPanel` und inline (`px-4 pt-3 pb-4`). **Optik**: Hosts mit eigenem Rand um `content` entfernen ihn (sonst
  doppelt im Seitendock).

## Designvorlagen: Phase 6 – Plenivo-Zusammenführung

Stand 2026-12-11. Siehe [docs/components/werkzeug-rahmen.md](docs/components/werkzeug-rahmen.md),
[docs/header-bar.md](docs/header-bar.md), [docs/components/raster.md](docs/components/raster.md).

- `VeitToolShell` verschachtelt: Innerhalb einer anderen `VeitToolShell` zeichnet sie keinen eigenen Kopf, übernimmt
  die Variante der äußeren und hat keine Primäraktion (Werkzeug als Widget, in der Einbettung, als Teil einer anderen
  Werkzeugseite). Neu: `useVeitToolShellNested()`, `resolveVeitToolShellNesting()`. Verhaltensänderung nur für Hosts,
  die bisher absichtlich zwei Köpfe übereinander gezeigt haben.
- `VeitToolShell`: Der schwebende Knopf hält auch bei `content="locked"` unten `pb-tool-fab-clearance` frei (vorher nur
  bei `scroll`); er überdeckt keinen Spaltenfuß und keine Eingabezeile mehr. Neu: `veitToolShellFabClearance()`.
- `VeitHeaderBar`: Das Branding schrumpft, wenn selbst Stufe 3 nicht passt, und kürzt seinen Text (`truncate`, auch der
  Name in `VeitHeaderBrand`); angeheftete Knöpfe und der Hamburger werden nicht mehr aus der Leiste geschoben.
  `VeitToolShell` setzt den vollen Titel als Tooltip.
- `VeitStatTile`: `label` und `hint` brechen auch innerhalb langer Wörter um (vorher liefen sie bei 375 px über den
  Rand).
- `VeitDndContext` (`@veit/react-dnd`): Die Screenreader-Hilfen von dnd-kit gehen standardmäßig per Portal an
  `document.body` (`accessibility.container`); vorher landete ein `<div>` in `<tr>`, wenn Spalten im Kopf von
  `VeitDataTable` sortierbar sind (Konsolenfehler „cannot be a child of <tr>“). Ein eigenes `accessibility` geht vor.
- Nicht brechend für den Typcheck.

## Designvorlagen: Phase 6 – Lücken aus den Dienst-Umstellungen

Stand 2026-12-11. Alles nicht brechend (neue, optionale Props; Verhalten wie beschrieben verbessert).

- `VeitHead` (`VeitPageHeader`, `VeitPage`, `VeitPanel`): Die Passt-Messung zählt die Beschreibung mit; die Textspalte
  braucht neben den Aktionen mindestens die Breite der Beschreibung bis 320 px, sonst gehen die Aktionen unter den
  Titel (z. B. `VeitAdminUsersPage` auf 375 px). `VEIT_HEAD_PARTS` hat neu `description`; `veitHeadTextNeed`.
- `VeitDisclosure`: lange Titel brechen um statt gekürzt zu werden.
- `VeitTabBar variant="segmented"`: inhaltsbreit (`w-fit`, mit `fullWidth` wie bisher voll). Passt die Gruppe nicht,
  „Mehr ▾“ in der Gruppe (mindestens zwei Segmente sichtbar), sonst Auswahlliste. Mehrere Gruppen in einer Zeile
  (`VeitChartFrame tools`, `VeitFilterBar chips`) fallen nicht mehr gemeinsam zur Auswahl zusammen. Neu
  `resolveVeitSegmentedLayout`.
- `VeitFilterBar`: `sort.variant: 'segmented'` zeigt die Sortierung als segmentierte Gruppe neben der Suche.
- `VeitDataTable`: `ariaLabel`.
- `VeitListItem`: `description` (zweite, einzeilige Zeile); `badge` zählt in der Messung von `trailing="auto"`
  (`veitListItemMinBody`). Das Badge steckt jetzt in einem `span` (Messung).
- `VeitSplitView`: `VeitSplitViewHeader` hat `badge` und `subtitle` (Unterzeile über `meta`).
- `VeitCodeInput`: `charset: 'numeric' | 'alphanumeric'`; `sanitizeVeitCode(raw, length, charset)`.
- `VeitAccountSettings`/`VeitSsoAccountSettings` (`@veit/react-account`): `minSections` wird an `VeitSectionLayout`
  durchgereicht.
- `VeitSectionLayout`: füllt es die Hauptspalte einer `VeitPage`, gilt die Stufe der Seite (ohne Rand gemessen); damit
  erreicht es in `VeitPage width="default"` die breite Stufe (Abschnittsliste links). `resolveVeitSectionStage`.
- `VeitGrid`: neue Art `item="choice-icon"` (Symbol + Wort, 4 Spalten auch im 336-px-Inspector), Tokens
  `--veit-grid-choice-icon-*`.
- `VeitMap` (`@veit/react-map`): `VeitMapHandle.frame(target, options?)` und `useVeitMap().frame`: Punkte/Rahmen im
  freien Teil zeigen, mit festem Randabstand 48 px, auch mit Neigung; wartet auf eine laufende Padding-Bewegung.
  Reine Logik in `veitMapFrame.ts`; das Paket hat jetzt ein `test`-Skript.
- `VeitStage`: `surface="none"` (reiner Overlay-Rahmen ohne Fläche).
- `VeitPage`: `tabs` (Platz zwischen Kopf und Inhalt); `useVeitPageMain()` (`hasAside`, `asideBeside`, `stage`,
  `width`) für die Hauptspalte; leere `aside` erzeugt keinen Abstand. Neu `useVeitInnerWidth`.
- Neu `VeitErrorBoundary` (Leerzustand `tone="error"` mit „Erneut versuchen“, `resetKeys`, `onError`, `onRetry`);
  `VeitToolShell variant="widget"` setzt sie um seinen Inhalt.
- `VeitChatComposer` (`@veit/react-chat`): `hasAttachment` erlaubt Senden ohne Text; `veitChatCanSend(text,
  disabled, hasAttachment)`.
- Neu `useVeitWakeLock(active)` und `VeitFullscreenView` (Vollbild-Ansicht mit Browser-Vollbild und wachem Bildschirm,
  z. B. „Vollbild für die Kasse“).

## Designvorlagen: Phase 6 – Plenivo-Listen

Stand 2026-12-11. Siehe [docs/components/leisten.md](docs/components/leisten.md).

- `VeitFilterBar` legt den Inhalt von `chips` in einen Kontext; neu `useVeitFilterBarChips()` (`true` innerhalb von
  `chips`).
- `VeitFieldTagFilterBar` (`@veit/react-field-tags`) zeichnet sich innerhalb von `chips` als reine Chip-Reihe
  (`role="group"` mit `title` als Name, ohne Rahmen und Kopf), sonst unverändert als Panel. Chips melden ihren Zustand
  über `aria-pressed`. Nicht brechend.
## Designvorlagen: Phase 6 – Plenivo Fach-Tools

Stand 2026-12-11.

- `VeitWorkspacePanel` und `VeitDockStackEntry`: neues Feld `footer` (Leiste unten im Panel bzw. für diese Ebene; bei
  `peek` ausgeblendet). Damit steht ein Editor mit Speichern/Abbrechen als Detailspalte (`end`) im Arbeitsbereich
  (Plenivo-Karte: Element bearbeiten). Der `footer` einer Ebene ersetzt den des Panels.
- `VeitPeriodSwipeArea`: Hülle und verschobener Inhalt sind Spalten (`flex-col`, Inhalt `flex-1`); mit
  `className="min-h-0 flex-1"` füllt ein Raster die Höhe (Kalender Monat/Woche/Tag in `content="locked"`).
  Verhaltensänderung nur für Inhalte, die auf Blocklayout angewiesen waren (Ränder kollabieren nicht mehr).
- Nicht brechend für den Typcheck.


## Designvorlagen: Phase 6 – Lampdesigner

Stand 2026-12-11. Kleine Ergänzungen, die bei der Umstellung des Lampdesigners aufgefallen sind.

- `VeitDockPanel` (Seitendock) zeichnet keinen leeren Kopf mehr, wenn weder Titel noch Aktionen, Zurück, Einklappen
  oder Schließen gesetzt sind; der Inhalt bringt dann seinen eigenen Kopf mit (z. B. „‹ Galerie“ und `h1`).
- `VeitListItem`: `badge` bricht unter den Titel um, wenn es daneben nicht passt (vorher ragte es in `trailing`).
- Nicht brechend.

## Designvorlagen: Phase 3 – Werkzeug-Rahmen

Stand 2026-12-11. Siehe [docs/components/werkzeug-rahmen.md](docs/components/werkzeug-rahmen.md).

- Neu in `@veit/react-controls`: `VeitToolShell` (`icon`, `title`, `context`, `backTo`, `breadcrumbs`, `onNavigate`,
  `primaryAction`, `actions`, `settings`, `notifications`, `account`, `tabs`/`tab`/`onTabChange`, `views`,
  `filterBar`, `start`, `end`, `content="scroll|locked|canvas"`, `variant="page|widget|embed"`,
  `widgetSize="s|m|l"`, `onOpenFull`/`openFullLink`, `brand`, `locale`, `texts`): Seitenrahmen eines Werkzeugs
  (Komponente 21, K3). Kopf über `VeitHeaderBar` (Widget `variant="panel"`), Reiter und Ansicht (`segmented`) in einer
  Zeile, wenn sie passen, sonst Ansicht darunter; Inhalt immer über `VeitWorkspace` (Detailspalte = `end`).
  Primäraktion angeheftet im Kopf, ab Kopfzeilen-Stufe 2 (nur Icons) auf einer Seite als schwebender Knopf unten
  rechts (Frage 3). Reine Logik `veitToolShellParts`, `veitToolShellPrimaryPlacement`, `resolveVeitToolShellRow`,
  `veitToolShellWorkspace` (Tests in `veitToolShell.test.ts`), Texte `veitToolShellTexts`. Ersetzt Plenivos
  `ToolTabShell`.
- `VeitHeaderBar`: neues Prop `onLevelChange` (meldet die Stufe 0–3); `useVeitHeaderBar()` liefert zusätzlich
  `measuring` (`true` in den Messkopien).
- `VeitWorkspace`: neues Prop `floating` (schwebender Knopf unten am Ende der Mitte, über `safe-area`, Aktionsleiste
  und Sheet bei `peek`). Mit `footer` gilt in der Mitte `--veit-action-bar-h: 0px`: Die eigene Fußleiste liegt nie
  über der Fläche, `VeitStage` rückt seine Overlays deshalb nicht mehr um ihre Höhe ein (**Verhaltensänderung** für
  Arbeitsbereiche mit `footer`, z. B. Lampdesigner-Editor: die Overlays sitzen jetzt am unteren Rand der Bühne).
- `theme.css`: `--veit-tool-widget-s|m|l` (15 / 22,5 / 32 rem, `h-tool-widget-*`), `--veit-tool-fab` (`h-tool-fab`),
  `--veit-tool-fab-clearance` (`pb-tool-fab-clearance`). Der doppelte Token `--spacing-safe-bottom` im Flächen-Block ist
  entfernt; er steht nur noch im Integrationsblock (gleicher Wert, `pb-safe-bottom` unverändert).
- Nicht brechend für den Typcheck.
## Designvorlagen: Phase 6 – Sprachassistent

Stand 2026-12-11.

- `VeitListItem`: neu `selected` (gewählter Eintrag neben dem Detail in `VeitSplitView`): Zeile `bg-primary/10`,
  `aria-current` (`page` bei `link`, sonst `true`), BEM-Modifier `__row--selected`.
- `VeitPage`: neu `fill` (füllt die Höhe des Elternteils, Inhalt unter dem Kopf bekommt die restliche Höhe; für
  `VeitSplitView fill`).
- `VeitSplitView`: neu `detailFill` (Detail ohne Innenabstand und äußeres Scrollen, z. B. für `VeitChat`, das seine
  Abstände selbst mitbringt). Die Liste hat 8 px Innenabstand (Zeilen und die gewählte Zeile stoßen nicht an den
  Rand der Karte). **Optik:** Listen in `VeitSplitView` rücken 8 px ein.
- `VeitTabbedOverlayEditDialog` (`@veit/react-dialog`): reicht das Promise von `onSave` an die Fußzeile weiter. Vorher
  schloss der Dialog sofort beim Klick auf Speichern (auch wenn das Speichern danach fehlschlug), und ein Fehler blieb
  ein unbehandeltes Promise. Jetzt wie `VeitOverlayEditDialog`: schließt erst nach Erfolg, bei Fehler bleibt er offen.
- `VeitApiKeysSection` (`@veit/react-api-keys`): Zeile mit Meta-Teilen (`VeitListItem meta`): Präfix als Code-Teil
  statt neben dem Namen, Rechte, Ressource und „Zuletzt benutzt“ als eigene Teile (umbrechen nur zwischen Teilen).
  **Optik** geändert, API gleich.
- Nicht brechend.
## Designvorlagen: Phase 6 – Plenivo-Konto

Stand 2026-12-11.

- `VeitPersonAvatarThumb`: Größen `lg` (56 px) und `xl` (80 px) für Köpfe, Profil und Kontoübersicht (Konto-Konzept
  „`size="xl"`“); Typ `VeitPersonAvatarSize`. Nicht brechend.
## Designvorlagen: Phase 6 – Brass Sandbox

Stand 2026-12-11.

- `VeitWorkspacePanel`: `collapsed`/`onCollapsedChange` machen das Einklappen eines Seitendocks (`collapsible`)
  kontrollierbar. Brass klappt damit die Klang/Analyse-Leiste im Bauplan auf breit selbst ein (Frage 46); ohne die
  Props merkt sich der Arbeitsbereich den Zustand wie bisher.
- `VeitWorkspace`: Die Reiter über `main` sind `VeitTabBar overflow="scroll"` (wischbare Zeile statt „Mehr“), wie in
  [navigation.md](docs/components/navigation.md) für gleichrangige Modi vorgesehen. **Optik**: Bei Platzmangel
  scrollen die Reiter statt in „Mehr“ zu wandern.
- `VeitWorkspace` mit `mainFill`: Der Reiterinhalt wischt nicht zum Nachbarreiter (die Zeichenfläche wertet ihre
  Gesten selbst aus), und ohne die innere Wisch-Hülle bekommt `main` wieder die volle Höhe (vorher 0 px).
- `useVeitCanvasGestures` `mode="handles"`: Touch auf einem Griff ruft im nicht-passiven `touchstart`
  `preventDefault`, wenn `hitTest` einen Griff trifft. Chromium wertet `touch-action` an SVG-Elementen nicht aus; ohne
  das brach der Browser das Ziehen eines SVG-Griffs nach wenigen Pixeln ab und scrollte die Seite (Brass Teil-Editor).
## Designvorlagen: Phase 6 – Tracker

Stand 2026-12-11.

- `VeitDockPanel`: Inhalt (`children` bzw. `stack[i].content`) bekommt einen festen Innenabstand (`px-4 pt-3 pb-4`, wie
  die `peek`-Zusammenfassung). **Optik**: Hosts mit eigenem Rand um den Inhalt entfernen ihn.
- Nicht brechend in der API.

## Designvorlagen: Integration

Stand 2026-12-11. Verbindet die Bausteine der Phasen 0–5 miteinander (offene Punkte aus den Phasen).

- `VeitPanel` (und damit `VeitSettingsSection`) legt seinen Inhalt in `VeitFrameProvider`: `VeitDataTable` und
  `VeitEmptyState variant="framed"` im Panel zeichnen keinen zweiten Rahmen mehr (Grundregel 2). **Verhaltensänderung**:
  Tabellen in Panels verlieren ihren eigenen Rand bzw. stehen in der Kartenansicht als Liste mit Trennlinien.
- `VeitAdminLayout`: „Kein Zugriff“ als `VeitEmptyState tone="locked"` (Schloss) mit `actions` statt `action`.
- `VeitTabPanel` mit `items`/`onChange`: Wischen zum Nachbarreiter über `useVeitSwipe` (`@veit/react-dnd`).
- `@veit/react-controls`: `@veit/react-dnd` (mit `@dnd-kit/*`) und `@veit/react-upload` sind **nicht mehr optionale**
  Peers (`peerDependenciesMeta` entfernt); der Einstieg nutzt sie (`VeitStepper`, `VeitChartFrame`, `VeitTabPanel`,
  `VeitInlineEditableList`, `VeitPersonListRow`). Hosts brauchen die Pakete im Workspace.
- `VeitTabbedOverlayEditDialog` mit gemessenen Reitern: neuer Export in `@veit/react-controls` (gleiche Props), der die
  `VeitTabBar` einsetzt (Überlauf „Mehr“). `@veit/react-dialog` bekommt dafür den Slot `renderTabs`,
  `VeitTabbedEditDialogTabsSlot` und `veitTabbedEditDialogTabId` (kein Paket-Kreis). Hosts stellen den Import auf
  `@veit/react-controls` um; der alte bleibt nutzbar (scrollende Zeile). Die eigene Höhe (`92vh`/`90vh`) entfällt, es
  gilt die Höhe aller Dialoge.
- `VeitDialog variant="responsive"` ist ein Sheet unter 700 px Fensterbreite (Containerstufe „mittel“, mit Hysterese)
  statt unter `sm` (640 px). Neu exportiert: `VEIT_DIALOG_SHEET_BELOW_PX`, `useVeitDialogAsSheet`; Test in
  react-controls gegen `VEIT_CONTAINER_STAGE_MEDIUM_PX`.
- Untere Sicherheitsfläche (`env(safe-area-inset-bottom)`): neues Token `--spacing-safe-bottom`
  (`pb-safe-bottom`/`mb-safe-bottom`), genutzt im Dialog-Sheet, `VeitSheetDialog` am Fensterrand, `VeitToast` und der
  Bildansicht von `VeitImagePicker`.
- Arbitrary Values im Framework-Code durch Tokens bzw. Standardklassen ersetzt (`max-h-dialog`, `rounded-t-sheet`,
  `backdrop-blur-dialog`, `max-h-picker-list`, `max-h-tag-list`, `max-h-viewer`, `text-2xs`, `grid-cols-description`,
  `min-h-11` statt `min-h-[44px]` usw.; Liste in [docs/components/fundament.md](docs/components/fundament.md)).
  `VeitSwitch` nutzt `aria-checked:` statt `data-[state=…]:`. Kleine Verschiebungen: Auswahllisten einheitlich
  höchstens `min(22rem, 50dvh)`, Handschrift-Status 10 statt 11 px.
- `theme.css`: `--veit-auth-card` stand nach dem Zusammenführen versehentlich in `@keyframes veit-chat-dot`; jetzt in
  `:root` (`max-w-auth-card` wirkt wieder).
- Nicht brechend für den Typcheck.
## Designvorlagen: Phase 3 – Werkzeugleiste und Kanban-Spalten

Stand 2026-12-11. Siehe [docs/components/werkzeuge.md](docs/components/werkzeuge.md).

- Neu in `@veit/react-controls`:
  - `VeitToolbar` (`items` mit `id`, `icon`, `label`, `group`, `pressed`, `disabled`, `priority`, `onClick`;
    `floating`, `position="top|bottom|start"`, `orientation`, `ariaLabel`, `locale`, `texts`): Werkzeugleiste aus
    Icon-Knöpfen (`role="toolbar"`, eine Tabulatorstelle, Pfeiltasten). Passt-Messung: Rest nach `priority` in „Mehr“
    (Menü, kompakt Sheet), eingeschaltete Umschalter bleiben sichtbar; senkrecht nur, wenn die Fläche hoch genug ist.
    Knöpfe 36 px, bei Touch 44 px. Ersetzt den geplanten `VeitFloatingToolbar` (= `VeitToolbar floating`). Reine
    Logik `resolveVeitToolbarLayout`, `resolveVeitToolbarOverflow` u. a. (Tests in `veitToolbarLayout.test.ts`),
    Texte `veitToolbarTexts`.
  - `VeitBoardColumns` (`columns` mit `id`, `title`, `count`, `collapsed`, `actions`; `renderColumn`, `renderFooter`,
    `onCollapse`, `dnd`, `ariaLabel`, `locale`, `texts`): Kanban-Spalten auf `VeitNestedBoardDndShell`. Kompakt eine
    Spalte je Bildschirm mit Spalten-Reitern (`VeitTabBar overflow="scroll"` mit Zählern), mittel zwei, breit feste
    19 rem und waagrecht scrollbar, eingeklappte Spalten als 44-px-Streifen. Steht in `@veit/react-controls` statt
    `@veit/react-dnd` (sonst Kreis zwischen den Paketen). Reine Logik `veitBoardColumnsMode`,
    `veitBoardActiveIndex` (Tests in `veitBoardColumns.test.ts`), Texte `veitBoardColumnsTexts`.
- `theme.css`: `--veit-board-column` (19rem), `--veit-board-strip` (2.75rem), `--veit-board-gap` (0.75rem) mit
  `w-board-column`, `w-board-strip`, `gap-board-gap`, `w-board-half`; Randabstände mit sicherer Zone
  `top-overlay-safe-top`, `bottom-overlay-safe-bottom`, `left-overlay-safe-start`, `right-overlay-safe-end`.
## Designvorlagen: Phase 2 – Leisten (Suche, Filter, Aktionen)

Stand 2026-12-11. Siehe [docs/components/leisten.md](docs/components/leisten.md).

- Neu in `@veit/react-controls`:
  - `VeitSearchInput` (`value`, `onChange`, `placeholder`, `ariaLabel`, `onClear`, `autoFocus`, `size="sm|md"`,
    `inputRef`, `texts`): Lupe, Leeren-Knopf (auch Escape), 44 px auf Touch. `veitSearchInputClass` zieht aus
    `@veit/react-dialog` hierher; dort bleibt eine gleiche Kopie (kein Paket-Kreis, Test prüft die Gleichheit).
  - `VeitFilterBar` (`search`, `chips`, `filters`, `activeFilterCount`, `activeFilters`, `onReset`, `sort`, `period`,
    `count`, `trailing`, `sticky`, `layout="bar|aside"`, `texts`): Passt-Messung mit den Stufen
    `inline|split|stacked|minimal`; schmal Suche + „Filter (n)“, Filter im Sheet, Chips als wischbare Zeile, aktive
    Filter als entfernbare Chips. Zeitraum „‹ Heute ›“ mit Wischen (`useVeitSwipe`), dazu `VeitPeriodSwipeArea` für
    den Inhalt. `layout="aside"` ist in der Begleitspalte einer `VeitPage` eine Filterspalte
    (`useVeitPageAsideBeside`, `VeitPageAsideProvider`; `VeitPage` setzt den Provider um `aside`).
  - `VeitPageActionBar` (`error`, `notice`, `back`, `secondary`, `primary`, `align="stretch|end"`, `texts`): klebt
    unten, Glas, `safe-area`; Höhe als `--veit-action-bar-h` an `<html>` (`VEIT_ACTION_BAR_HEIGHT_VAR`); kompakt
    „Zurück“ nur als Pfeil, `stretch` volle Breite.
  - Reine Funktionen mit Tests (`veitFilterBarLayout.test.ts`): `resolveVeitFilterBarLevel`,
    `veitFilterBarHasSheet`, `veitFilterBarButtonLabel`, `resolveVeitPageActionBarLayout`, Texte
    `veitFilterBarTexts`, `veitPageActionBarTexts`.
- `VeitDataTable`: Sortierung und Spaltenfilter der Kartenansicht laufen über `VeitFilterBar` (Radix-`VeitSelect`
  statt nativem `<select>`, Filter im Sheet statt aufklappendem Bereich, aktive Spaltenfilter als Chips,
  „Zurücksetzen“). `toolbarSlot` steht in der Kartenansicht am Ende der Leiste; in der Tabellenansicht unverändert.
- `VeitDialogStickyActions` ist **veraltet** und jetzt ein Alias von `VeitPageActionBar` für Dialoge (ohne Kleben und
  Glas; `leading` links, `children` rechts; eine Zeile statt Spalte auf schmalen Bildschirmen). Export bleibt.
- `theme.css`: `--veit-action-bar-bottom` (`pb-action-bar`), `pb-action-bar-inset` (`--veit-action-bar-h`, sonst 0).
  Behoben: `--veit-auth-card` stand versehentlich im `@keyframes veit-chat-dot` und war damit nicht gesetzt.
- Nicht brechend.
## Designvorlagen: Phase 2 – Liste/Detail, Abschnitte, Kontoabschnitte

Stand 2026-12-11. Siehe [docs/components/layout.md](docs/components/layout.md).

- Neu in `@veit/react-controls`:
  - `VeitSplitView` (`list`, `listHeader`, `detail`, `detailHeader`, `selectedId`, `onBack`, `emptyDetail`,
    `narrowDetail="page|sheet"`, `fill`): zwei Spalten ab 716 px Containerbreite (Liste 260–360 px, Detail ab 440 px),
    sonst Liste bzw. Detail als eigene Ansicht mit Zurück (Wischen vom linken Rand = Zurück) oder Sheet. Kein
    `listWidth`. Logik `resolveVeitSplitViewLayout` u. a. in `veitSplitView.ts` (Tests).
  - `VeitSectionLayout` (`sections`, `mode="anchor|routes"`, `narrow="hub|select"`, `active`, `onNavigate`, `header`,
    `asideExtra`, `minSections`): breit linke Abschnittsliste mit Scroll-Spy, mittel klebende Reiter, kompakt
    Übersichtsliste mit Unterseiten oder Auswahl; Gefahrenzone immer zuletzt. Logik in `veitSectionLayout.ts` (Tests).
  - Texte `veitLayoutTexts`/`veitLayoutTextsFor` (de/en).
- `theme.css`: Tokens `--veit-split-list-min|max|share`, `--veit-section-nav` mit `grid-cols-veit-split`,
  `grid-cols-veit-section`, `w-section-nav`.
- `@veit/react-account` (Kontoabschnitte, Baustein 44):
  - `VeitAccountSettings` und `VeitSsoAccountSettings` stehen auf `VeitSectionLayout` (Anker `#profil`,
    `#sicherheit`, `#geraete`, `#loeschen`); Host-Abschnitte über `sections` mit `order`. **Darstellung geändert**
    (Navigation, Passwort als Zeile mit Dialog, Zwei-Faktor als Methodenliste, Konto löschen mit Eintippen der Adresse
    statt `window.confirm`); Props bleiben, `children` ist **veraltet** (eine Version, ohne Navigationseintrag).
  - `VeitAccountPasswordSection`: neue Zeilen-API (`hasPassword`, `onChange`, `onSet` = Modus „setzen“); die alte
    Formular-API ist **veraltet**.
  - `VeitAccountMfaSection`: neue API `methods` (mehrere Methoden, Einrichten im `VeitWizardDialog`); `status`/
    `setupSlot` sind **veraltet**.
  - Neu `VeitAccountPasskeysSection`, `veitPasskeyCreation`, `veitPasskeyAssertion`, `VeitPasskeyError` (aus dem
    zentralen Konto).
  - `VeitAccountSessionsSection`: `since`/`lastSeen`, dieses Gerät zuerst, `onRevokeOthers`, `actions`,
    `description`, `id`, `confirmRemove={true}`; Label-Props optional (Texte aus `texts`/`locale`).
  - `VeitAccountDeletionSection`: `tone="danger"` statt `info` (**Optik**), neu `onDelete` + `confirmEmail`
    (`VeitConfirmDialog confirmText`); `onRequestDeletion` ist **veraltet**.
  - `AccountClient`: optional `setPassword`, `revokeOtherSessions`; `AccountSession`: `since`, `lastSeen`.
    `createRestAccountClient` setzt `since`/`lastSeen` und meldet bei „Alle anderen abmelden“ jede andere Sitzung
    einzeln ab; `detail` enthält nur noch die IP, `formatTime` ist **veraltet** (ungenutzt).
  - `VeitAccountTexts` = bisherige Schlüssel + neue optionale (`veitAccountTextsFor(locale, texts)` füllt sie);
    Deep-Links `veitAccountDeepLink(manageUrl, 'security')` → `…/sicherheit`, `VEIT_ACCOUNT_SECTION_IDS`.
- Brechend nur in der Darstellung (siehe oben); TypeScript-API kompatibel.
## Designvorlagen: Phase 3 – Flächen (Dock-Panel, Bühne, Arbeitsbereich, Karte)

Stand 2026-12-11. Siehe [docs/components/flaechen.md](docs/components/flaechen.md).

- Neu in `@veit/react-controls`:
  - `VeitDockPanel` (statt VeitMapPanel, K1): Seitendock über die volle Höhe (einklappbar zur Leiste) oder
    nicht-modales Sheet mit festen Rastpunkten peek (96–168 px nach Inhalt) / half (50 %) / full. Ziehen nur an
    Griff und Kopf (Wurf springt einen Rastpunkt weiter), Griff als Slider mit Pfeiltasten, `stack` als Drill-in mit
    Zurück und Browser-Zurück. Keine `width`/`snap`-Props (Grundregel 6).
  - `useVeitDockInset()` / `VeitDockInsetProvider`: verdeckter Rand der Fläche für Overlays und Kamera.
  - `VeitStage` (K7) mit Overlay-Plätzen `topStart` … `bottomEnd` und `tools` im Glas-Stil, rückt um Inset und
    `--veit-action-bar-h` ein, klappt Plätze mit `label` zum Knopf, wenn eine Zeile nicht passt; dazu
    `VeitStageButton`, `VeitStageGroup`, `VeitStagePanel`.
  - `VeitWorkspace` (K3, K11): Fläche + `main` (+ `mainTabs`) + Panels `start`/`end` + Fußleiste. Kompakt ein Sheet
    für beide Panels (bzw. `inline`/`tabs`), mittel ein Dock (bevorzugt `end`, `start` als Stapel darin), breit
    beide (Frage 6). `surfaceMode="fill|top"`, Bühne kompakt `sticky` (236 px, „Vergrößern“, Frage 48) / `static`
    (318 px) / `strip` (Streifen, eingeblendet oberes Drittel, Frage 41) / `hidden`, Teiler Fläche/`main` gemerkt.
    `useVeitWorkspaceStageState(id)` merkt den Streifen in `localStorage`.
  - Reine Logik mit Tests: `veitDock.ts`, `veitStage.ts`, `veitWorkspace.ts` (`veitSurface.test.ts`).
- `theme.css`: `--veit-stage-sticky|expanded|static|strip` (`h-stage-*`) und `--spacing-safe-bottom`
  (`pb-safe-bottom`).
- Neu in `@veit/react-dialog`: `useVeitHistoryDepth(depth, onBack)` – Verlaufseinträge je Stapelebene im Stapel der
  Dialoge.
- `@veit/react-map` – `VeitMap`: rendert als `VeitStage surface="map"`; Zoom/Kompass sind Glas-Knöpfe statt der
  MapLibre-`NavigationControl` (gleiche Prop `navigationControl`, **Optik und Ort geändert**), neu `locate`,
  `onLocated`, `onBasemapChange` (Hintergrund-Knopf mit `BasemapSwitcher`), `overlays`, `locale`, `texts`. Die Karte
  nutzt `useVeitDockInset()` als Kamera-`padding`; Hosts brauchen für „Alle zeigen“ kein eigenes Panel-`padding`
  mehr (vorhandenes `fitBounds({ padding })` addiert sich – in Phase 6 entfernen). `VeitMapControls`,
  `veitMapTexts`, `veitMapPadding` exportiert.
- Nicht brechend in der API. Hosts, die eigene Kartenknöpfe oben rechts über `VeitMap` legen, kollidieren mit den
  neuen Glas-Knöpfen: `navigationControl={false}` oder in Phase 6 auf `overlays` umstellen.

## Designvorlagen: Phase 1 – Raster, Karten, Kennzahlen

Stand 2026-12-11. Siehe [docs/components/raster.md](docs/components/raster.md).

- Neu in `@veit/react-controls`:
  - `VeitGrid item="choice|stat|tile|card|media|companion" as="div|ul|ol"` mit `VeitGrid.Item span={1|2|'full'}`:
    ein Raster statt VeitCardGrid, VeitStatGrid, VeitColumns und WizardChoiceTileGroup. Mindestbreite je Stufe,
    Höchstzahl Spalten und Abstand kommen aus den Phase-0-Tokens; keine `min`/`max`/`gap`-Props. Gemessene
    Spaltenzahl über `useVeitGrid()`; reine Funktionen `veitGridColumns`, `veitGridSpan`, `veitGridStage`,
    `readVeitGridMetrics`, `parseVeitCssLength` (Tests in `veitGrid.test.ts`, auch gegen `theme.css`).
  - `VeitStatTile` (`label`, `value` als Zahl mit `format`/`locale` oder Text, `unit`, `delta`, `tone`, `hint`,
    `badge`, `sparkline`, `size="sm|md|lg"`, `texts`): Wert kürzt sich nur, wenn er nicht passt
    (`12.480,20 €` → `12.480 €` → `12,5 Tsd. €`); `formatVeitStatValue`, `formatVeitCompactNumber`,
    `veitStatTileTexts` (Tests in `veitStatTile.test.ts`).
- `VeitPanelCard` ist jetzt die klickbare Karte (eigene Datei `VeitPanelCard.tsx`): `title`, `link` | `onClick`,
  `description`, `meta`, `badges`, `actions`, `media` (`aspect`, `surface: card|stage`, `fallback`), `mediaBadges`,
  `band` (Klasse oder `{ className, content }`), `leading`, `layout="stack|row|auto"`, `variant="default|add"`,
  `headingLevel`, `ariaLabel`, `texts` (`veitPanelCardTexts`).
  Ohne `title` bleibt sie die alte `.card`-Hülle um `children` (mit `className`); `hover` ist **veraltet** (nur noch
  für diese Hülle, eine Version lang).
- `theme.css`: Container-Größe `--container-card-tight` (13rem, Variante `@max-card-tight:`) für die Fußzeile der
  Karte.
- Nicht brechend.
## Designvorlagen: Phase 1 – Seite, Kopf, Panel

Stand 2026-12-11. Siehe [docs/components/seite.md](docs/components/seite.md).

- `VeitPageHeader`, `VeitPanel` und `VeitSettingsSection` teilen ein Kopfmuster (`title`, `description`, `leading`,
  `badge`, `count`, `actions`) mit Passt-Messung: Aktionen rechts neben dem Titel, wenn sie passen, sonst darunter
  (statt `flex-wrap`). Reine Logik `resolveVeitHeadLayout` mit Tests (`veitHeadLayout.test.ts`).
- `VeitPageHeader`: neu `description`, `actions`, `eyebrow`, `breadcrumbs` (`{ label, to }[]`; kompakt nur
  „‹ Elternteil“, sonst Kette mit aktueller Seite), `size="default|display"` (30/42/54 px nach Containerstufe, Schrift
  `font-display`), `badge`, `count`, `onNavigate`, `locale`, `texts` (`veitPageTexts`, de/en). `title` nimmt jetzt
  `ReactNode`.
- `VeitPage`: neu `aside`, `asidePosition="start|end"`, `asideWidth="sm|md"` (18/22 rem), `asideSticky`,
  `breadcrumbs`, `headerSize`, `eyebrow`, `badge`, `count`, `onNavigate`, `locale`, `texts`. Begleitspalte daneben, wenn
  Hauptspalte (≥ 36 rem) und Spalte passen, sonst darüber/darunter (`resolveVeitPageAsideBeside`, 8 px Hysterese).
  Rand 16/24/32 px nach Containerstufe statt `p-4 sm:p-6`.
- `VeitPanel`: neu Kopf (`title`, `description`, `leading`, `count`, `badge`, `actions`, `headingLevel`), `id`,
  `aria-labelledby`, `tone="default|info|danger"`, `padding="default|none"`; `children` optional. Ohne `title`
  unverändert.
- `VeitSettingsSection` ist ein Preset von `VeitPanel`: neu `tone` (auch `danger`: Rand und Icon in `--destructive`,
  getönte Fläche, Warndreieck ohne eigenes `icon`), `count`, `badge`.
- `theme.css`: `font-display` (Standard: normale Schrift; die Brand-Datei setzt `--font-display`), `text-display-compact`,
  `text-display-medium`, `text-display-wide`, Flächen `bg-tone-info-surface`, `bg-tone-danger-surface`.
- Neu in `@veit/react-navigation`: `useVeitNavigate()` (Navigation ohne Seitenwechsel für `onNavigate`).
- **Veraltet** (bleiben eine Version als Alias): `VeitPageHeader` `subtitle` → `description`, `trailing` → `actions`;
  `VeitSettingsSection` `variant` → `tone`.
- **Verhaltensänderungen** (nicht brechend für den Typcheck):
  - Icons in `VeitSettingsSection` stehen vor statt in der Überschrift und sind in der Primärfarbe (vorher Schriftfarbe).
  - Die Überschrift von `VeitSettingsSection` hat die id `<id>-title` statt derselben id wie der Abschnitt (vorher
    doppelte id); der Abschnitt ist darüber benannt. Wer `#<id>` als Anker nutzt, ist nicht betroffen.
  - `tone="info"` tönt die Kartenfläche (`--primary` zu 5 % in `--card`) statt durchsichtig über dem Seitenhintergrund.
  - `VeitPage` misst seinen Container: der Rand ist erst ab 1100 px Seitenbreite 32 px.
## Designvorlagen: Phase 1 – Kopfzeile mit Konto-Menü und Benachrichtigungen

Stand 2026-12-11. Siehe [docs/header-bar.md](docs/header-bar.md) (Komponentenplan Nr. 9, K12).

- `VeitHeaderBar`: neue Props `account` (Konto-Menü: `label`, `description?`, `leading?` Avatar/Farbfeld, `href?`
  → Eintrag „Konto“, `items?` mit Gruppen und auswählbaren Einträgen, `extras?` wie im Hamburger, `onLogout?`,
  `ariaLabel?`) und `notifications` (Glocke: `count`, `link?`/`onClick?`, `active?`). Beide immer angeheftet und in
  der Messung enthalten; Menü als Popover, auf kompaktem Container (< 700 px) als `VeitSheetDialog`.
- `VeitMenuItem.selected?` (nur im Konto-Menü: Auswahl mit Haken und `aria-current`).
- `VeitHeaderTexts` hat neue Felder `accountMenu`, `account`, `logout`, `notifications`, `notificationsUnread`, `close`
  (de/en). Eigene vollständige Textobjekte vom Typ `VeitHeaderTexts` brauchen sie ebenfalls; `texts` an
  `VeitHeaderBar`/`VeitMenuBar` bleibt `Partial` (nicht brechend für Props).
- Neue Exporte: Typen `VeitHeaderBarAccount`, `VeitHeaderBarNotifications`, `VeitHeaderAccountEntry`,
  `VeitHeaderAccountGroup`, `VeitHeaderAccountSection`, `VeitHeaderAccountPresentation`; reine Funktionen
  `veitHeaderAccountSections`, `veitHeaderNotificationsLabel`, `veitHeaderAccountPresentation` (Tests in
  `veitHeaderAccount.test.ts`).
- Für Dienste mit Konto (Entscheidung zu Frage 2): „Konto“ aus dem Hauptmenü und „Konto“/„Abmelden“ aus `actions` ins
  Konto-Menü; Darstellung und Sprache bleiben außerhalb von Plenivo eigene Aktionen (auf Anmeldeseiten immer).
- Nicht brechend.
## Designvorlagen: Phase 1 – Reiter und Adminrahmen

Stand 2026-12-11. Siehe [docs/components/navigation.md](docs/components/navigation.md).

- `VeitTabBar` (`@veit/react-controls`) umgebaut:
  - Gemessen statt `flex-wrap` (`overflow="measure"`, Standard): aktiver Reiter + so viele wie passen + „Mehr ▾“
    (Menü, auf kompaktem Container als Sheet), nie zweizeilig. `overflow="scroll"`: wischbare Zeile mit Randschatten,
    aktiver Reiter wird eingescrollt.
  - `variant="underline|segmented"`, `size="sm|md"`, `semantics="tabs|choice|nav"` (tablist / radiogroup / nav mit
    `aria-current`), `sticky`, `fullWidth`, `panelId`, `onNavigate`, `locale`/`texts` (`veitTabBarTexts`, de/en).
    `segmented` wird zur Auswahlliste (`VeitSelect`), wenn die Gruppe nicht passt.
  - Items mit `icon`, `count` (Zahl), `badge` (ReactNode), `href` (Routen-Reiter). Pfeiltasten, Pos1/Ende mit
    Fokusführung; Trefferflächen 44 px bei Touch.
  - Neu `VeitTabPanel` (`role="tabpanel"`, Anschlussstelle für `useVeitSwipe`), reine Funktionen
    `resolveVeitTabBarOverflow`, `veitTabBarKeyTarget`, `veitTabBarNeighbors`, `veitTabId` (Tests in
    `veitTabBarLayout.test.ts`).
  - **Veraltet:** `badge` als Zahl (wirkt wie `count`), `ChoiceButtonGroup`/`ChoiceButton` mit `variant="segment"`
    (→ `VeitTabBar variant="segmented"`).
  - **Optik geändert:** Linie unter dem aktiven Reiter statt hinterlegter Pille, kein Umbruch mehr. Wer die Leiste als
    Sortier-/Filterumschalter nutzt (`className="border-b-0 pb-0"`), stellt auf `variant="segmented"` um.
  - `onChange` ist optional.
- `VeitPage`: ohne `width` gilt die Breite des nächsten `VeitPageWidthProvider` (neu, mit `useVeitPageWidth`,
  `VEIT_PAGE_WIDTH_CLASS`), sonst wie bisher `default`.
- `VeitAdminLayout` (`@veit/react-admin`): Items mit `icon`, `count`, `badge`; `actions` neben den Reitern;
  `width="narrow|default|wide|full"` für Reiter und Seiten (über `VeitPageWidthProvider`); `fill` setzt die Reiter
  vollbreit. Reiter sind jetzt Links in einer `nav` (`aria-current="page"`, Mittelklick öffnet neuen Tab) statt
  `tab`-Knöpfen, gemessen mit „Mehr“. Der Rahmen misst die Containerstufe und reicht sie weiter
  (`VeitContainerStageProvider`). Kein eigener Zugangsschutz (Nutzerentscheidung: auch scanGut nutzt das zentrale
  Konto).
  - **Brechend (nur Tests/Automatisierung):** Die Reiter haben die Rolle `link` statt `tab` (`aria-current` statt
    `aria-selected`). Die API bleibt kompatibel.
## Designvorlagen: Phase 1 – Daten und Listen

Stand 2026-12-11. Siehe [docs/components/daten.md](docs/components/daten.md).

- `VeitDataTable` misst sich selbst (Passt-Messung über `useVeitFit`, Messkopie mit bis zu 50 Zeilen): volle Tabelle →
  ohne Spalten mit `priority: 3` (Wert unter dem Titel) → Kartenliste (`narrow="cards"`, Standard) bzw. waagerechtes
  Scrollen (`narrow="scroll"`; Standard, wenn `trailingCell` oder `tableFooter` gesetzt ist). Hysterese 16 px.
  Neu je Spalte `priority` (1|2|3) und `role` (`title|subtitle|meta|badge|amount|actions`) für die Karten; neu
  `selectable`, `selection`/`onSelectionChange`, `bulkActions`, `stickyFirstColumn`, `toolbarSlot`, `locale`, `texts`
  (de/en in `veitDataTableTexts`). In der Kartenansicht Sortierauswahl und Filterbereich. Zeilen mit `onRowClick` per
  Tastatur bedienbar, `aria-sort` an sortierten Spalten. Reine Logik in `veitDataTableLayout.ts` mit Tests.
- **Verhalten geändert:** Tabellen ohne `narrow` zeigen auf schmalen Containern Karten statt zu scrollen; erste
  Darstellung (SSR, jsdom-Tests ohne `ResizeObserver`) ist die Kartenliste (Tests, die `role="row"` suchen, finden
  dort `listitem`). Wer scrollen will: `narrow="scroll"`.
- Veraltet (eine Version Alias): `labels` → `texts`; `minWidthClassName` wirkt nur noch bei `narrow="scroll"`.
  `labels`, `loadingLabel`, `emptyLabel` und `pagination.labels` sind optional (Standard aus `texts`).
- `VeitAdminUsersPage`: feste Prioritäten und Rollen (E-Mail `priority: 3` → unter dem Namen, Rollen als Badges,
  Letzte Anmeldung als Meta, Löschen im Kartenfuß); auf dem Handy sofort Karten. Zusatzspalten der App weiter über
  `columns` (Frage 10), ohne Angabe `priority: 2`, `role: 'meta'`. `min-w-[40rem]` entfällt.
- `VeitListItem`: `meta` darf ein Array von Teilen sein (`VeitMetaParts`, „·“ dazwischen, Umbruch nur zwischen
  Teilen, `{ code }` bricht hinter `/`); `trailingPlacement="side|below|auto"` (Standard `auto`: unter den Titel, wenn
  daneben < 140 px blieben); `leading` mittig zum Titelblock; `link` macht die ganze Zeile zum Link. Reine Logik in
  `veitListItemLayout.ts` mit Tests.
  **Verhalten geändert:** Zeilen richten sich mittig statt oben aus; `trailing` rutscht auf schmalen Zeilen nach unten.
- `VeitEmptyState`: `tone="neutral|success|error|locked"` (mit Standard-Icon), `media`, `actions` (mehrere;
  nebeneinander wenn sie passen, sonst gestapelt in voller Breite), `variant="plain|framed|embedded"`, `size="sm|md"`;
  `title`/`description` dürfen Knoten sein. Veraltet: `action` → `actions`, `embedded` → `variant="embedded"`.
  **Optik geändert:** Inhalt mittig mit Innenabstand (vorher linksbündig ohne Abstand).
- Neu `VeitFrameProvider`/`useVeitInFrame` (`veitFrame.tsx`): Bereiche mit eigenem Rahmen (z. B. `VeitPanel`) setzen
  ihn, damit Tabelle und `VeitEmptyState variant="framed"` keinen zweiten Rahmen zeichnen.
## Designvorlagen: Phase 5 – Diagramm und Zeit

Stand 2026-12-11. Siehe [docs/components/diagramm-zeit.md](docs/components/diagramm-zeit.md).

- Neu in `@veit/react-controls`: `VeitLegend` (Muster `dot|ring|square|line|dash|area` in `currentColor`, Farbskala
  `ramp` mit `unit`, `collapsible` als Glas-Overlay; dazu `VeitLegendItems`, `VeitLegendSwatchMark`),
  `VeitChartFrame` (Rahmen, Zeichnung beim Host: Höhe aus Seitenverhältnis, `layout` je Stufe, Ablesezeile, Legende,
  Vollbild im `VeitOverlayDialog` auf kompakter Stufe, `period` mit Wischen über `useVeitSwipe`), `VeitTimeScrubber`
  (Zeit + Art immer sichtbar, Spur als Slider, Tastatur, Abspielen mit festem Takt, „Live“). Reine Logik in
  `veitChart.ts`/`veitTimeScrubber.ts` mit Tests.
- `theme.css`: `--veit-time-scrubber-max` (`max-w-time-scrubber`), `--veit-legend-overlay` (`w-legend-overlay`),
  `--veit-chart-fullscreen` (`h-chart-fullscreen`).
- Nicht brechend. `VeitMapLegend` gab es nicht im Framework; Dienste ersetzen eigene Legenden durch `VeitLegend`.
## Designvorlagen: Phase 5 – Chat

Stand 2026-12-11. Siehe [docs/components/chat.md](docs/components/chat.md).

- Neues Paket `@veit/react-chat`: `VeitChat` (Rahmen, verbindet Senden mit dem Sprung ans Ende),
  `VeitChatTranscript` (`role="log"`, klebt am Ende mit 48 px Toleranz, „Neue Nachrichten ↓“ nur bei Neuem am Ende),
  `VeitChatMessage` (`role` `user|other|assistant`, `author`, `avatar`, `time`, `actions`, `position`; Blasen höchstens
  80 % bzw. 36 rem, Aktionen auf Touch immer sichtbar), `VeitChatToolCalls` (Zeile „n Aktionen“, aufgeklappt
  Lauf-Daten und Karten mit Status und eingeklappten Daten), `VeitChatTyping` (zweite Warteansage nach 8 s),
  `VeitChatComposer` (wächst bis 5 Zeilen, Enter sendet, `leading`/`trailing`, `safe-area`) und `VeitChatEmpty`
  (Leerzustand ohne Vorschläge, Nutzerentscheidung zu Frage 34). Texte `veitChatTexts` (de/en).
- Reine Logik mit Tests in `veitChat.ts`: `veitChatStick`, `veitChatGroupPositions`, `veitChatComposerHeight`,
  `veitChatComposerKeyAction`, `veitChatTypingPhrase`, `veitChatToolSummary`, `veitChatRunMetaParts`,
  `veitChatTimeLabel` u. a.; feste Werte als `VEIT_CHAT_*`.
- `theme.css`: Tokens `--veit-chat-bubble-max` (`max-w-chat-bubble`), `--veit-chat-composer-bottom`
  (`pb-chat-composer`) und Animation `animate-chat-dot`.
- Nicht brechend. Hosts mit Chat ergänzen `@source` für `packages/react-chat/src`.
## Designvorlagen: Phase 4b – Anmeldung und gemessene Formular-Bausteine

Stand 2026-12-11. Siehe [docs/components/anmeldung.md](docs/components/anmeldung.md) und
[docs/components/formular.md](docs/components/formular.md).

- Neu in `@veit/react-auth`: `VeitAuthLayout` (Rahmen aller Anmeldeseiten: Kopfzeile `VeitHeaderBar` mit der Marke des
  Hosts, Karte 440 px ab 480 px Seitenbreite, darunter randlos; Ziel-Zeile „Weiter zu …“ (`target`),
  Identitäts-Chip (`identity`), `error`, `notice`, `loading`, `footer`, Rechtstext-Links `legal` mit Adressen aus dem
  Host), Typ `VeitAuthFrame` (fester Teil je Host), Texte `veitAuthLayoutTexts` (de/en), Konstanten
  `VEIT_AUTH_CARD_FRAMED_FROM_PX` (480), `VEIT_AUTH_RESEND_COOLDOWN_SECONDS` (60), `VEIT_AUTH_CODE_LENGTH` (6),
  `veitAuthLinkClass`. Tests mit `pnpm --filter @veit/react-auth test`.
- `@veit/react-auth`-Formulare stehen im `VeitAuthLayout` und nehmen `frame`: `LoginForm` mit `VeitCodeInput` und
  „Code per E-Mail senden“ mit Wartezeit, `RegisterForm` und `ResetPasswordForm` mit `VeitPasswordField policy`
  (`PASSWORD_MIN_LENGTH` statt fest `minLength={10}`; Absenden erst mit erfüllten Regeln), Einwilligung als
  `VeitCheckbox` (Link auf `frame.legal.privacyUrl`; `renderPrivacyConsent` ist jetzt optional),
  `ForgotPasswordForm` mit „Erneut senden“ (Wartezeit) und Chip, `VerifyEmailView` im Rahmen. Neue Texte:
  `auth.verify_title`, `auth.privacy_agree_before`, `auth.privacy_link`, `auth.privacy_agree_after`, `auth.resend`,
  `auth.forgot_spam_hint`.
- `VeitSsoLoginPage`, `VeitSsoAccountRedirect`, `veitSsoRoutes`: optional `frame`; Warte- und Fehlerseite stehen im
  `VeitAuthLayout`.
- `VeitStepper`: Zahl und Wort nebeneinander, wenn alle Schritte so passen (Passt-Messung über `useVeitFit`,
  `veitStepperFitsBeside`). `VeitStepperSwipeArea` wischt mit `useVeitSwipe` zwischen den Schritten.
- `VeitNumberField layout="auto"`: `inline` ab 420 px eigener Breite (`VEIT_NUMBER_FIELD_INLINE_FROM_PX`,
  `resolveVeitNumberFieldLayout`).
- `VeitDisclosureGroup expandWide`: ab 900 px Gruppenbreite alle Abschnitte offen im Raster
  (`VEIT_DISCLOSURE_WIDE_FROM_PX`). Verschachtelte `VeitDisclosure` gehören nicht mehr zur äußeren Gruppe (vorher
  konnte ein innerer Abschnitt im Akkordeon den äußeren zuklappen).
- `VeitOptionPickerDialog anchor`: unter 700 px Fensterbreite Sheet statt Popover (`veitAnchoredAsSheet`,
  `VEIT_ANCHORED_SHEET_BELOW_PX` in `@veit/react-dialog`, gleich `VEIT_CONTAINER_STAGE_MEDIUM_PX`, per Test geprüft).
- Fundament: `useVeitWidthAtLeast(minPx)` und `veitWidthAtLeast(width, minPx, previous?)` für feste Einzelgrenzen mit
  der Hysterese der Containerstufen. `theme.css`: Token `--veit-auth-card` (27.5rem, `max-w-auth-card`).
- **Brechend (Optik/Verhalten, API kompatibel):** Die `@veit/react-auth`-Formulare und SSO-Seiten sehen anders aus
  (Kopfzeile, Karte, Links unter der Karte statt in ihr); `renderFooter` steht unter der Karte, `renderSkipToMain` wird
  ignoriert (der Rahmen hat den Sprunglink), `renderLogo` ist veraltet (Alias für `frame.brand`, erscheint jetzt in der
  Kopfzeile). `PasswordLoginForm` zeigt Fehler als `VeitAlert`. `RegisterForm` ohne `renderPrivacyConsent` zeigt die
  eingebaute Einwilligung. `ResetPasswordForm` `renderFooter` bekommt `saved`.

## Designvorlagen: Phase 0 – Fundament

Stand 2026-12-11. Siehe [docs/components/fundament.md](docs/components/fundament.md).

- Neu in `@veit/react-controls`:
  - `useVeitContainerStage(ref?)` → `'compact' | 'medium' | 'wide'` (Grenzen 700/1100 px fest, 8 px Hysterese abwärts,
    erste Darstellung `compact`), `VeitContainerStageProvider`, `useVeitContainerStageContext`; reine Funktionen
    `resolveVeitContainerStage`, `veitStageAtLeast`, Konstanten `VEIT_CONTAINER_STAGE_*` (Tests in
    `veitContainerStage.test.ts`).
  - `useVeitFit({ parts, resolve, initial, read?, deps? })` → `{ level, rootRef, measure }`: die Passt-Messung aus
    `VeitHeaderBar` als allgemeiner Hook; reine Funktionen `veitFitNeed`, `veitFits`, `resolveVeitFitLevel`,
    `veitFitLevels`, `sameVeitFit`, Leser `readInnerWidth`, `readRowGap`, `readContentWidth`, `readMinWidth` (Tests in
    `veitFit.test.ts`); `VeitMeasureHost` ist jetzt exportiert (eigene Datei; der Re-Export aus `VeitMenuBar.tsx` bleibt).
    `useVeitIsomorphicLayoutEffect` für SSR-sichere Messungen.
  - `VeitHeaderBar` und `VeitMenuBar` messen über `useVeitFit`; `resolveVeitHeaderBarLevel` und
    `resolveVeitMenuBarCollapsed` bauen auf `resolveVeitFitLevel`/`veitFits` auf. Verhalten unverändert.
- `theme.css`: Tokens für Containerstufen (`--veit-stage-medium|wide`, Varianten `@stage-medium:`/`@stage-wide:`),
  Raster-Mindestbreiten, Höchstspalten und Abstände je `VeitGrid`-`item` (`choice`, `stat`, `tile`, `card`, `media`,
  `companion`; Klassen `grid-cols-veit-<item>-<stufe>`, `gap-grid-<item>`), Dock-Breiten und Rastpunkte
  (`w-dock-medium|wide|rail`, `min-h-dock-peek-min`, `max-h-dock-peek-max`, `h-dock-half`), Widget-Höhen
  (`h-widget-s|m|l|l-wide`), Overlay-Maße (`size-overlay-target`, `inset-overlay-inset`), Bühne (`--stage`,
  `--stage-line`, `--stage-floor`, `--stage-text`, `--stage-text-muted`; `bg-stage`, `text-stage-foreground` …) und Glas
  (`--glass`, `--glass-text`, `--glass-text-muted`, `--glass-border`, `--glass-shadow`, `--veit-glass-blur`; `bg-glass`,
  `backdrop-blur-glass`, `shadow-glass` …), hell und dunkel mit Kontrast ≥ 4,5:1.
- `theme.css` hell: `--muted-foreground` von `#64748b` auf `#556274` (vorher 4,1:1 auf `--muted`, jetzt 5,3:1). Apps
  mit eigener Brand-Datei sind nicht betroffen.
- Tests von `@veit/react-controls` laufen mit `node --import ./test/resolve-ts.mjs --test` (löst `.js`-Importe auf die
  `.ts`-Quelle auf), damit getestete Module andere Module importieren dürfen.
- Nicht brechend. Hosts, die `--stage`/`--stage-line`/`--stage-floor` schon in der Brand-Datei setzen, behalten ihre
  Werte (Brand-Datei lädt nach `theme.css`).
## Designvorlagen: Phase 4 – Formular und Dialog

Stand 2026-12-11. Siehe [docs/components/formular.md](docs/components/formular.md).

- Neu in `@veit/react-controls`: `VeitStepper` (bis 4 Schritte Zahl + Wort, ab 5 kompakt „2 von 5 · Wort“),
  `VeitStepperSwipeArea` und `useVeitStepperNav` (Stelle für `useVeitSwipe`), `VeitNumberField` (Zahl + Regler,
  `variant="simple"`, Dezimalkomma je Sprache), `VeitDisclosure`/`VeitDisclosureGroup`, `VeitCheckbox`, `VeitCodeInput`
  (ein `one-time-code`-Feld über den Kästchen), `VeitPasswordStrengthMeter`, Texte `veitFormTexts` (de/en), reine Logik
  in `veitFormLogic.ts` mit Tests.
- `WizardChoiceTile`: `icon`, `layout="start|stack-center"`, `pressed`; Mindesthöhe als Token
  `--min-height-choice-tile` (`theme.css`).
- `VeitButton`: `cooldownSeconds`, `cooldownLabel`, `pressed`, `locale`.
- `VeitPasswordField`: `strength` oder `policy` (`{ minLength: PASSWORD_MIN_LENGTH }`) zeigen Balken und Regeln;
  offene Regeln sperren das Absenden über `setCustomValidity`.
- Neu in `@veit/react-dialog`: `VeitDialog` `subheader` (fester Bereich unter dem Titel) und `anchor` (Popover an
  Klickstelle oder Element, `resolveVeitAnchoredPosition`); `VeitWizardDialog` `stepper`; `VeitConfirmDialog`
  `confirmText` (`veitConfirmTextMatches`); `VeitOptionPickerDialog` `anchor`, `description`;
  `VeitTabbedOverlayEditDialog` `footerProps` (Löschen, `saveRequiresDirty` …), `size`, `variant`, `tabs[].invalid`,
  `texts`/`locale`, Reiter fest unter dem Titel mit Pfeiltasten.
- Abweichung vom Plan: `VeitWizardDialog` bekommt den Stepper als Element (`stepper={<VeitStepper …/>}`) statt
  `showSteps`, weil `@veit/react-dialog` nicht von `@veit/react-controls` abhängt (umgekehrt schon).
- Optik geändert, nicht brechend: Reiter im `VeitTabbedOverlayEditDialog` sind unterstrichen statt als Karteireiter
  und brechen nicht mehr um; `VeitButton` reicht `onClick`/`disabled` weiter wie bisher, ist während einer Wartezeit
  aber gesperrt.
- Offen bis Phase 0 (Containermessung): Stepper nebeneinander, `VeitNumberField layout="auto"`, `expandWide`,
  Sheet statt Popover auf kompaktem Container, gemessene Reiter.
## Designvorlagen: Phase 5a – Gesten und kleine Fachbausteine

Stand 2026-12-11. Siehe [docs/components/gesten.md](docs/components/gesten.md) und
[docs/components/inhalt.md](docs/components/inhalt.md). Keine brechenden Änderungen.

- Neu in `@veit/react-dnd`: `useVeitCanvasGestures` (Komponentenplan 46) – Touch: ein Finger schiebt, Halten 280 ms hebt an und zieht, zwei Finger zoomen; Maus/Stift direkt, Mausrad zoomt, Rechts-/Doppelklick `onContext`, Rand-Schwenk; `mode="handles"` für Griffe in scrollenden Seiten. `touch-none` nur, wenn kein Vorfahre scrollt. `VEIT_GESTURE_HANDLE_CLASS`.
- Neu in `@veit/react-dnd`: `useVeitSwipe` (47) – waagrecht wischen = vor/zurück, nur Touch/Stift, senkrechtes Scrollen hat Vorrang, Gummiband und Rückfederung fest.
- Erkennung als reine Zustandsautomaten `stepVeitCanvasGesture` und `stepVeitSwipe` mit Tests (`pnpm --filter @veit/react-dnd test`, neu). Feste Werte neben den Touch-Konstanten in `constants.ts` (`VEIT_GESTURE_*`, `VEIT_SWIPE_*`), nicht per Prop änderbar.
- Neu in `@veit/react-controls` (Umzug aus dem Lampdesigner): `VeitLoadMore` und `useVeitInfiniteScroll` (26), `VeitRating` und `VeitRatingInput` (27, Teil-Sterne, Radiogruppe, erneutes Tippen nimmt zurück). Neu: `VeitCodeBlock` (39, waagrecht scrollbar mit Randschatten, Kopieren immer sichtbar). Texte `veitLoadMoreTexts`, `veitRatingTexts`, `veitCodeBlockTexts` (de/en).

## Eine Kopfzeile und ein Menü für alle Apps

Stand 2026-12-11. Siehe [docs/header-bar.md](docs/header-bar.md).

- Neu in `@veit/react-controls`: `VeitHeaderBar` (Branding, Menü, Mittelbereich, Aktionen, angeheftete Aktionen; Varianten `app` und `panel`), `VeitHeaderBrand`, `VeitHeaderAction`, `useVeitHeaderBar`, `VeitMenuBar`, `VeitMenuItem`, Texte `veitHeaderTexts` (de/en). Beide messen die echte Inhaltsbreite (`ResizeObserver`) statt Breakpoints: Tagline weg → Menü in den Hamburger → nur Logo und Icons → Aktionen in den Hamburger. Logik in `resolveVeitHeaderBarLevel` mit Tests (`pnpm --filter @veit/react-controls test`).
- `VeitInlineActionMenuProvider` und `VeitInlineActionLayoutProvider` sind exportiert (für eigene Leisten mit denselben Aktionen).
- Neu in `@veit/react-navigation`: `useVeitMenuNav` und `isVeitMenuEntryActive` (Menüeinträge aus Routen, aktiver Bereich, Navigation ohne Seitenwechsel).
- `VeitThemeSwitch` und `VeitLocaleSwitch` erscheinen im Hamburger der Kopfzeile als Zeile mit Text.
- **Brechend:** `VeitAppHeader` und `VeitResponsiveInlineActionBar` (mit `veitInlineActionBarMeasure`) sind entfernt. Hosts stellen auf `VeitHeaderBar` um; `VeitAppFooter` bleibt (jetzt in `VeitAppFooter.tsx`).

## Farbwerte gegen das Theme prüfen

Stand 2026-12-07. Siehe [docs/theme-tokens.md](docs/theme-tokens.md#prüfen).

- Neu: `scripts/check-theme-colors.mjs` (`checkBrandTokens`, `findColorLiterals`, CLI mit `--src`/`--brand`). Test in `scripts/test/check-theme-colors.test.mjs`.
- **Brechend:** `scripts/no-custom-css.mjs` meldet zusätzlich
  - Flächen-Tokens der Brand-Datei (`--stage`, `--card`, `--<gruppe>-surface` …), die im hellen Modus dunkel sind (Luminanz unter 0,2),
  - Paare `--x` / `--x-foreground` (bei Flächen auch `--x-text`) unter WCAG AA 4,5:1 in einem Modus,
  - Hex-, `rgb()`- und `hsl()`-Literale in `.ts`/`.tsx` (z. B. `<color attach="background" args={["#0b0a09"]} />`).
  Hosts setzen helle Werte in `[data-theme="light"]`, ziehen Farben in die Brand-Datei oder markieren bewusste Ausnahmen (Materialfarben, Logo-Vorgaben) mit `theme-color-ignore` und Grund.
- Doku: das Beispiel „Bühne hinter einer 3D-Ansicht“ hat jetzt einen hellen Wert im hellen Modus und zeigt den transparenten Canvas über `bg-(--stage)`.

## TWA-Abgleich mit Boot-Plugin von `@veit/react-theme`

Stand 2026-12-04.

- `scripts/sync-twa-theme.mjs`: Bindet `vite.config` `veitThemeBoot` ein und hat `index.html` keine eigene `theme-color`-Meta, ist das kein Fehler mehr (das Plugin setzt die Farbe je Darstellung). Manifest und TWA behalten die Markenfarbe `TWA_THEME`. Eine vorhandene Meta wird wie bisher angeglichen. Test in `scripts/test/sync-twa-theme.test.mjs`.

## Ein Adminbereich für alle Apps

Stand 2026-12-04. Siehe [docs/admin.md](docs/admin.md).

- Neu: `@veit/react-admin` mit `VeitAdminLayout` (Anmeldung, Prüfung von `is_admin`, einheitliche Meldung ohne Rolle, Reiter aus einer Liste, `/admin` → erster Reiter, `fill` für Kartenseiten), `VeitAdminUsersPage` mit `createRestAdminUsersClient` (Konten mit Rollen, letzter Anmeldung, Spalten der App, optional Löschen, Link „Rollen im Konto verwalten“) und `VeitAdminSettingsPage` (Gruppen der App plus SMTP mit Test-Mail, `veitTestMailErrorText`). Ersetzt `AdminOnly`, `AdminLayout`, `UsersPage` und `SettingsPage` der Apps.
- `@veit/auth-server`:
  - Neu in `/fastify`: `registerFastifyAdminUsers` (`GET {prefix}/users` mit `manage_url`, mit `allowDelete` `DELETE {prefix}/users/:id`, 400 `auth.admin_delete_self`), `listAdminUsers(db)`, `zitadelConsoleUrl(issuer)`.
  - `AUTH_SCHEMA_SQL` ergänzt `users.idp_roles TEXT[]`; `AuthUserRecord.idpRoles?`; `signInWithIdp({ roles })` speichert die Projektrollen.
  - **Brechend:** `AuthService.setAdmin` entfällt. Die Admin-Rolle kommt bei jedem Login aus dem zentralen Konto; ein lokaler Schalter wäre beim nächsten Login überschrieben. Hosts entfernen ihre Routen dafür (z. B. `adminPatchUser`, `setAccountAdmin`).
- `@veit/app-settings/fastify`: Option `testMail` (`POST {prefix}/test-mail`, 400 `settings.smtp_missing`, 502 `settings.test_mail_failed` mit `detail`), `testMailMessage`. Ersetzt die Test-Mail-Routen der Apps.
- `@veit/react-app-settings`: `createRestAppSettingsClient(…).testMail()`.
- `@veit/oidc-client`: gibt alle Rollen des Projekts an `signInWithIdp` weiter.
- `@veit/react-auth`: Texte für `auth.admin_delete_self` und die Codes `settings.*` (Fallback von `veitErrorText`).
- CI: `oidc-client`, `zitadel`, `react-app-settings` und `react-admin` laufen mit (Build, Typecheck, Tests).

## Sprache: nachgeladene Sprachen

Stand 2026-12-04.

- `@veit/react-i18n`: `VeitLocaleProvider` bestimmt die Sprache neu, wenn sich `locales` ändert (Plenivo lädt die Liste vom Server); eine gespeicherte Wahl greift, sobald die App sie kennt. `migrateVeitLocaleLegacyKeys(keys)` übernimmt jedes Sprach-Tag ohne Abgleich (**brechend:** kein zweites Argument mehr), neu `normalizeVeitLocaleTag`.

## Eine Sprachsteuerung für alle Apps

Stand 2026-12-04. Siehe [packages/react-i18n/README.md](packages/react-i18n/README.md).

- Neu: `@veit/react-i18n`: `createVeitI18n({ catalogs, legacyStorageKeys })` (→ `I18nProvider`, `useI18n`, `tr`, `trFormat`, `errorTexts`, `getActiveLocale`), `VeitLocaleProvider`/`useVeitLocale` für Kataloge zur Laufzeit, `VeitLocaleSwitch`, `veitErrorText`, `veitErrorDetail`. Ersetzt `I18nProvider.tsx`, `locale.ts`, `translate.ts`, den Sprachknopf und den Fallback in `errors.ts` der Apps. Speicher `veit-locale` (Wahl im Tab: `sessionStorage["veit-locale-session"]`); alte Keys über `legacyStorageKeys`.
- Angemeldet gilt die Sprache des zentralen Kontos; der Knopf schaltet in den Apps sofort, aber nur für den Tab.
- `@veit/auth-server`: `AUTH_SCHEMA_SQL` ergänzt `users.locale` (auch auf bestehenden Tabellen). `AuthUserRecord.locale?` (optional, eigene Stores passen weiter), `signInWithIdp({ locale })`, `normalizeLocaleClaim`. `/me`, `/auth/session` und die Login-Antworten enthalten `locale`.
- `@veit/oidc-client`: übernimmt den Claim `locale` beim Login.
- `@veit/react-auth`: `VeitWireUser.locale`.
- `@veit/react-controls`: `VeitAppHeader` hat den Slot `localeSwitch` (nach `themeSwitch`, vor `tools`).

## Admin-Einstellungen: kein 404 mehr durch den Schrägstrich

Stand 2026-12-04.

- `@veit/react-app-settings`: `createRestAppSettingsClient` ruft `{baseUrl}` statt `{baseUrl}/` auf. Unter Express war das gleich, unter Fastify gab `{baseUrl}/` 404 („not found“ in den Adminseiten von tracker, sprachassistent und lampdesigner).
- `@veit/app-settings/fastify`: `GET`/`PUT` antworten unter `{prefix}` und `{prefix}/`, damit auch ältere Clients gehen. Mit `ignoreTrailingSlash` registriert es nur eine Route (sonst `FST_ERR_DUPLICATED_ROUTE`, z. B. in hochwasserdienst).

## Einheitliche Anmeldung in allen Apps

Stand 2026-12-04. Siehe [docs/sso.md](docs/sso.md#im-web-überall-dieselbe-anmeldung).

- `@veit/react-auth`:
  - `veitSsoRoutes({ loginUrl, accountUrl, registerUrl?, t?, useT?, paths? })`: die `<Route>`-Elemente für `/anmelden`, `/registrieren`, `/passwort-vergessen`, `/passwort-neu`, `/e-mail-bestaetigen` (plus Aliase). Ersetzt die `AuthPages`/`LoginPage`/`AccountRedirect` der Apps.
  - `VeitSsoLoginPage`: ganze Login-Seite ohne App-Rahmen; leitet sofort weiter, zeigt nur bei `?sso_error=` den Fehler.
  - `VeitSsoAccountRedirect`: sofort zu einer Adresse, mit Spinner; `signedInTo` für schon Angemeldete.
  - `useVeitSsoLoginHref`, `VeitSsoLoginLink`: „Anmelden“ direkt auf `…/auth/login?next=<aktuelle Seite>`.
  - `veitSsoRegisterUrl`, `createOidcAuthClient(…).registerUrl(next)`, `useOptionalAuth`, Text `auth.sso_home`.

## Single Sign-on (ZITADEL)

Stand 2026-12-04. Siehe [docs/sso.md](docs/sso.md).

- Neu: `@veit/oidc-client` (`registerFastifyOidc`) und `@veit/zitadel`.
- `@veit/auth-server`:
  - `AUTH_SCHEMA_SQL` ergänzt `users.idp_subject` (unique), `users.picture_url`, `user_sessions.idp_sid`; `password_hash` darf NULL sein. Auch auf bestehenden Tabellen.
  - `AuthService.signInWithIdp` und `logoutFromIdp`. Konten ohne Passwort antworten bei Passwortänderung und MFA-Abschaltung mit 403 `auth.sso_only`.
  - **Brechend für eigene Stores:** `AuthStore` hat `findUserByIdpSubject`, `insertSsoUser`, `revokeSessionsByIdp`; `AuthUserRecord` hat `idpSubject`, `pictureUrl`; `passwordHash` ist `string | null`.
  - `registerFastifyAuth`: Option `localLogin: false` (lokale Kontowege 403 `auth.sso_only`); die Rückgabe hat `setSession`, `clearSession`, `sessionToken`, `service`. `/me` und die Login-Antworten enthalten `picture_url` und `sso`.
- `@veit/react-auth`: `createOidcAuthClient`, `VeitSsoLogin`, `ProtectedRoute` mit `external`; Texte `auth.sso_*`.
- `@veit/react-account`: `VeitSsoAccountSettings`; Texte `ssoManagedHint`, `ssoManage`, `ssoSessionsHint`.
- `docs/hosts.md`: Bereich 3070–3079 für `account` (3060–3069 ist lampdesigner).
- `@veit/oidc-client`: `oidcOptionsFromEnv()` liest `SSO_ISSUER`, `SSO_CLIENT_ID`, `SSO_CLIENT_SECRET` (in Produktion Pflicht, `https`).
- `release.sh`: `REQUIRED_VARS` dürfen auch aus `STATE_DIR/env` kommen (dort legt `provision.ts` den Client ab).

## Ein Kontomodul für alle Hosts

Stand 2026-12-04. Hosts bauen keine eigene Anmeldung, Admin-Prüfung oder Sitzungstabelle mehr. Alles läuft über `@veit/auth-server` mit `createPgAuthStore` und `registerFastifyAuth`, im Browser über `@veit/react-auth` und `@veit/react-account`.

- **Brechend:** `@veit/auth-server/express` ist entfernt. Hosts nutzen `@veit/auth-server/fastify`.
- **Brechend:** `AuthUserRecord.isAdmin` und die Store-Methoden `countAdmins` und `makeFirstAdmin` sind neu. Eigene `AuthStore`-Implementierungen entfallen; `createPgAuthStore` ist der eine Store.
- `AUTH_SCHEMA_SQL` legt `users.is_admin` und `users.deleted_at` an, auch auf bestehenden Tabellen (`ADD COLUMN IF NOT EXISTS`). Gelöschte Nutzer werden nie gefunden.
- `createPgAuthStore(pool, { softDelete: true })`: Die Zeile bleibt für Fremdschlüssel, Adresse, Namen, Passwort und MFA werden geleert, die Adresse ist wieder frei. Personendaten in Host-Tabellen räumt `beforeDeleteUser` ab.
- `AuthService`: `firstAccountIsAdmin` macht das erste Konto zum Admin, ohne auf die Bestätigung zu warten. Der letzte Admin kann weder gelöscht werden noch die Rolle verlieren (`auth.last_admin`). `setAdmin(userId, on)` vergibt die Rolle. Hosts streichen ihre eigenen `afterRegister`- und `beforeDeleteUser`-Admin-Regeln.
- Login mit unbekannter Adresse dauert so lange wie mit falschem Passwort; die Antwortzeit verrät keine Konten.
- `registerFastifyAuth`:
  - `requireAdmin` (401, 403 `auth.admin_required`) ersetzt Host-Middleware wie `adminAuth.ts`.
  - `is_admin` steht in `/me`, `/auth/session` und den Login-Antworten; `extendUser` dafür entfällt.
  - `requireVerifiedEmail: () => boolean`: Unbestätigte Konten (außer Admins) bekommen auf jeder Route der Instanz 403 `auth.email_not_verified`, auch auf Host-Routen und `/me/api-keys`. Anmelden, Abmelden, Bestätigen, Link neu anfordern und Passwort zurücksetzen bleiben offen. Ersetzt Host-Hooks wie `OPEN_WHILE_UNVERIFIED`.
  - Login-Limit: Login, zweiter Faktor, Registrierung, Bestätigung und Reset höchstens 10-mal je IP in 15 Minuten, Logins zusätzlich je Adresse; danach 429 `auth.rate_limited` mit `Retry-After`. Option `rateLimit`; mit `NODE_ENV=test` ist das Limit ohne ausdrückliche Option aus, damit Vertragstests viele Logins machen können.
- `@veit/react-auth`: `VeitWireUser.is_admin`; Texte für `auth.rate_limited`, `auth.email_not_verified`, `auth.admin_required`.

## VeitSelect in eigenem Modul

Stand 2026-12-03. Exporte unverändert.

- `@veit/react-controls`: `VeitSelect` (mit `VeitSelectOption`, `VeitSelectProps`) liegt jetzt in `VeitSelect.tsx` statt in `VeitFormPrimitives.tsx`. Ein Bundle, das nur `VeitInput`, `VeitField` oder eine der Klassen-Konstanten nutzt, zieht damit nicht mehr Radix Select samt Floating UI mit (in lampdesigner gut 85 kB auf der Startseite). Der Import über `@veit/react-controls` bleibt gleich.

## Einheitliche Darstellung System/Hell/Dunkel (`@veit/react-theme`)

Stand 2026-12-03. Neues Paket, additiv; Projekte stellen nacheinander um (Anleitung in `packages/react-theme/README.md`).

- Neues Paket `@veit/react-theme`: `VeitThemeProvider` (`themeColors`, `legacyStorageKeys`), `useVeitTheme()` mit `choice`, `resolved`, `setChoice`, `cycle`, `VeitThemeSwitch` (Icon-Knopf Monitor/Sonne/Mond, schaltet System → Hell → Dunkel → System, Beschriftung „Darstellung: …“ de/en). Standard ist System, folgt der Systemeinstellung live. Speicher `localStorage["veit-theme"]` = `light`/`dark`, System = kein Eintrag; `data-theme="light|dark"` an `<html>` immer gesetzt; `<meta name="theme-color">` passend zum Modus.
- Boot-Skript `boot/veit-theme-boot.js` gegen Aufblitzen (extern, CSP `script-src 'self'`), eingebunden über das Vite-Plugin `veitThemeBoot` aus `@veit/react-theme/vite`. Ein Test prüft, dass Boot-Skript und Provider in allen Fällen dasselbe Ergebnis liefern.
- `@veit/react-controls`: `VeitAppHeader` hat den Slot `themeSwitch` (rechts, vor `tools`). `theme.css` setzt `color-scheme` (`:root` dunkel, `[data-theme="light"]` hell).
- `scripts/check-theme-logic.mjs`: findet eigene Theme-Logik in Projekten (Warnung, mit `--strict` Fehler).
- CI: Job `react-theme` (Typecheck von react-controls und react-theme, vitest).

## Sicherung nur bei offener Migration, Host-Check-Entwarnung, FSTDEP023

Stand 2026-12-01.

- `veit-db-migrate --check`: Trockenlauf mit Exitcode 0 (nichts offen) bzw. 3 (SQL- oder Code-Migration offen oder Baseline würde verbucht), sonst Fehler. `prepareSteps` zählen nicht (idempotent).
- `release.sh` sichert vor der Migration nur noch, wenn eine ansteht. Bei `MIGRATE_CMD` mit `veit-db-migrate`/`cli-migrate.js` (einfacher Befehl) prüft es vorher mit `--check`; bei Exit 0 steht im Log `Sicherung übersprungen: keine offene Migration`. Jeder andere Exitcode (z. B. ein älterer Runner ohne `--check`), ein eigener `MIGRATE_CMD` ohne `MIGRATE_CHECK_CMD`, ein fehlender `MIGRATE_CMD` oder `BACKUP_ALWAYS=1` führen wie bisher zur Sicherung. Datenbank, `env`, `keys/` und `storage/` werden gemeinsam gesichert oder gemeinsam übersprungen. Neu in `release.conf`: `MIGRATE_CHECK_CMD` (eigener Prüfbefehl, leer = immer sichern), `BACKUP_ALWAYS`. Self-Test ergänzt.
- `host-health-check.sh`: Die Entwarnung nennt die Prüfung lesbar („wieder in Ordnung: Health http://127.0.0.1:3001/v1/health“) statt des internen Schlüssels („http:http://…“). Die Schlüssel in `/var/lib/veit-health/active` bleiben gleich. Test ergänzt und in die CI aufgenommen.
- `@veit/node-server`: `createApp` schaltet das Request-Logging über `logController: new LogController({ disableRequestLogging: true })` ab (Fastify ab 5.10) statt über die veraltete Option `disableRequestLogging` (Warnung FSTDEP023). Fastify vor 5.10 bekommt weiter die alte Option. Verhalten unverändert.

## Ergänzungen aus der Umstellung von sprachassistent (Phase E)

Stand 2026-12-01. Nur additiv, bestehende Aufrufe ändern sich nicht.

- `render-nginx.sh`: Eine Projektvorlage darf weitere Ports der Instanz-Datei als `{{PORT_<NAME>}}` nennen (z. B. `{{PORT_VOICE}}` für einen zweiten Upstream). Fehlt der Wert oder ist er keine Zahl, bricht das Skript ab. Self-Test ergänzt.
- `reusable-deploy.yml`: Eingaben `cache-path` und `cache-key` für einen Actions-Cache vor dem Build (z. B. ein Rust-Cross-Compile im `build-command`). `cache-key` ist ein Präfix: gespeichert wird unter `<Präfix>-<Commit>`, geladen der neueste Stand mit dem Präfix (im Aufrufer gibt es kein `hashFiles`). Ohne `cache-key` kein Cache.

## release.sh: Altbestand nur der eigenen Instanz

Stand 2026-12-01.

- `release.sh` löscht als Altbestand nur noch eigene pm2-Prozesse. Prozesse einer längeren Instanz mit demselben Anfang (`plenivo-dev-*` neben `plenivo`) bleiben stehen. Vorher hat der erste Deploy von `plenivo` nach der Umstellung `plenivo-dev-api` und `plenivo-dev-worker` gelöscht, weil ihr Arbeitsverzeichnis außerhalb von `/srv/veit/plenivo/` liegt. Self-Test ergänzt.

## TOTP-Toleranz und Host-Check

Stand 2026-11-30.

- `@veit/auth-server`: TOTP-Codes gelten ±30 s (`epochTolerance: 30`) bei Login und `confirmTotpSetup`. Vorher scheiterte ein Code, wenn das 30-Sekunden-Fenster zwischen Erzeugen und Prüfen wechselte (Uhrenabweichung, auch der zeitabhängige Test in `fastify.test.ts`).
- `scripts/ops/host-health-check.sh`: externe Prüfungen mit Suchtext (`EXTERNAL_CHECKS`), Heartbeat (`HEARTBEAT_URL`), USV über NUT (`UPS_NAME`), ntfy mit Priorität, `--notify`/`--test`; Fehlermeldung „000000“ bei nicht erreichbaren URLs behoben. Test: `scripts/ops/test/test-host-health-check.sh`.

## Instanzen mit gemeinsamem Namensanfang

Stand 2026-11-29. Nur `scripts/deploy`, keine Paketänderung.

- `release.sh` (Health-Check, `--status`) und `check-ports.sh` ordnen pm2-Prozesse einer längeren Instanz auf demselben Host nicht mehr der kürzeren zu: Neben `plenivo-dev` gehören `plenivo-dev-api`/`-worker` nicht zur Instanz `plenivo`. Vorher hätte ein abgestürzter Prozess von `plenivo-dev` den Deploy von `plenivo` scheitern lassen (Rollback), und ein Port von `plenivo-dev-*` galt für `plenivo` als eigener. Erkannt wird die andere Instanz an `/etc/veit/<instanz>-*/instance.env` (`veit_instance_shadow_prefixes`, `veit_pm2_name_of_instance` in `lib/instance.sh`). Self-Test ergänzt.

## Ergänzungen aus der Umstellung von tracker (Phase D)

Stand 2026-11-29. Additiv, keine neuen Abhängigkeiten.

- `@veit/db/migrate`: `prepare` (`PrepareStep[]`), idempotente Schritte bei jedem Lauf vor Baseline und SQL-Migrationen, z. B. das Schema-SQL der Framework-Pakete, auf das die eigenen Tabellen verweisen. `veit-db-migrate` nimmt sie aus dem Code-Modul (`export const prepareSteps`).
- `@veit/api-keys/fastify`: `routes: false` registriert nur den Hook, der den Key auflöst (`getApiKey`), ohne `/me/api-keys`; für Hosts, die Keys selbst verwalten (wie bisher `createExpressApiKeys` ohne eingehängten `router`).
- `release.sh`: gleichnamige pm2-Prozesse der Instanz aus einem Ordner außerhalb von `STATE_DIR` (Altbestand vor der Umstellung, z. B. `tracker-api` aus `/root/tracker`, später `hochwasserdienst-api`) werden vor dem Start aus dem Release gelöscht; `pm2 startOrReload` hätte sie mit altem Skript und Pfad nur neu geladen. Self-Test erweitert.

## Nachbesserungen aus der Umstellung von plenivo

Stand 2026-11-29. Hosts brauchen ein `pnpm install` (geänderte Abhängigkeiten).

- Laufzeit-Abhängigkeiten sind jetzt `dependencies`, damit `pnpm install --prod` reicht: `nodemailer` und `express` in `@veit/auth-server`, `express` in `@veit/app-settings`, `@veit/api-keys`, `@veit/web-push` (vorher optionale peer-/devDependencies, fehlten in Release-Ordnern).
- `@veit/app-settings/fastify` (`registerFastifyAppSettings`), `@veit/api-keys/fastify` (`registerFastifyApiKeys`, `getApiKey`), `@veit/web-push/fastify` (`registerFastifyWebPush`): gleiche Routen und gleiches JSON wie die Express-Adapter, die als veraltet markiert sind.
- `release.sh`: `INSTALL_FILTER` (je Eintrag `pnpm install --filter`) und `INSTALL_EXTRA_ARGS` in `release.conf`; Schritt-Meldungen an `hook_on_step SCHRITT running|success|failed [MELDUNG]` und `finish`.
- `reusable-deploy.yml`: Eingaben `pre-build-command`, `post-build-command`, `post-deploy-command` (mit `DEPLOY_OUTCOME`), `forward-env` (Variablen an `release.sh` auf dem Host), `force`, `dry-run`.
- `@veit/db/migrate`: Code-Migrationen bekommen `{ client, pool, log }` (`runMigrations({ pool })`, `runMigrationsWithPool` reicht den Pool durch). Nur für Typen brechend: `runMigrationsWithPool` erwartet einen Pool mit `query` und `connect` (wie `pg.Pool`).
- `veit-db-migrate`: `--env-file`/`--env-file-if-exists` (mehrfach), `--migrations-schema`; liest `DATABASE_URL` erst nach dem Code-Modul und beendet sich nach dem Lauf selbst.

## Einheitlicher Deploy (release.sh), Migrations-Runner, Fastify-Bausteine

Stand 2026-11-29. Additiv bis auf `listen` (siehe unten). Hosts brauchen ein `pnpm install` (neue devDependencies `tsx` in `@veit/db` und `@veit/node-server`, `fastify` in `@veit/auth-server`).

- `scripts/deploy/release.sh` (neu): atomarer Deploy einer Instanz in `STATE_DIR/releases/<commit>` mit Vorabprüfung (Platz, Ports), `pnpm install` für die Architektur des Hosts, Sicherung, Migration, Umschalten von `current`, pm2-Reload, Health-Check mit automatischem Rollback und Aufräumen. Dazu `check-ports.sh`, `render-nginx.sh` (+ `templates/nginx-instance.conf`), `ecosystem.cjs` (`instanceEcosystem`), `instance.env.example`, `release.conf.example`, Self-Test. Siehe `docs/deploy-release.md`.
- `scripts/deploy/backup-before-migrate.sh`: `--state-dir` sichert zusätzlich `STATE_DIR/env`, `keys/` (eigene Datei `keys.tar.gz`) und `storage/` (Hardlinks auf die vorige Sicherung); `--no-database`, `--dry-run`. Bisherige Aufrufe bleiben gleich.
- `@veit/db/migrate` (neu): `runMigrations`/`runMigrationsWithPool` für drizzle-Ordner (gleiches Journal wie `drizzle-kit migrate`), Baseline nur verbuchen, wenn das Schema schon existiert, Code-Migrationen in `veit_code_migrations`; CLI `veit-db-migrate`.
- `@veit/secret-box`: `loadMasterKey`, `createMasterKeyFile`, `masterKeyPath` für `STATE_DIR/keys/master.key` (Rechte 600/700 geprüft).
- `@veit/node-server`: `registerErrorHandler` (Fehlerformat `{ error, code, message?, fields? }` wie `@veit/auth-server`), `HttpError` mit optionalem `code`, `registerHealthRoutes` mit `prefix`, `checks` und `GET /health/ready`, `rateLimit`/`registerRateLimit`. **Brechend:** `listen` bindet ohne `host` an `HOST` aus der Umgebung, sonst `127.0.0.1` (bisher `0.0.0.0`). Wer von außen ohne nginx erreichbar sein muss, setzt `HOST=0.0.0.0`.
- `@veit/auth-server/fastify` (neu): `registerFastifyAuth` mit denselben Routen und demselben JSON wie `/express`, `getAuthUser`, `requireUser`. Die Express-Adapter von `auth-server`, `app-settings`, `api-keys` und `web-push` sind als veraltet markiert und bleiben, bis tracker, sprachassistent und hochwasserdienst umgestellt sind.
- `scripts/check-toolchain.mjs` (neu): meldet Abweichungen von pnpm 10, Node 22, Vite 8, TypeScript 5.9.
- `scripts/ops/` (neu, aus dem Phase-0-Ordner übernommen): `host-health-check.sh` mit systemd-Units und Installer, `firewall-ufw.sh` (nur 22/80/443, Standard Trockenlauf). `docs/hosts.md`, `docs/ops.md`.
- `.github/workflows/`: `ci.yml` (Tests des Frameworks), `reusable-ci.yml` und `reusable-deploy.yml` für die Projekte.

## Kartendaten exportieren (KML, GPX, GeoJSON)

Stand 2026-11-09. Additiv, ohne neue Abhängigkeiten.

- `@veit/map/export` (neu): neutrales Modell `VeitExportDocument` aus Punkten, Linien, Flächen und Verläufen (Punkte mit Zeit und Höhe, in Segmente geteilt), Schreiber `toKml`, `toGpx`, `toGeoJson`, `exportDocument(doc, format)`, `VEIT_EXPORT_FORMATS` (Endung, MIME-Typ), `exportFileName` und `downloadExport` (Browser). KML: Ordner nach `folder`, Stil je Farbe/Linienbreite/Deckkraft, Eigenschaften als `ExtendedData`, Verläufe als Linie plus Punkte mit `TimeStamp` (Zeitschieber in Google Earth), optional eigenes Punkt-Icon (`kmlPointIcon`). GPX 1.1: Wegpunkte und Tracks mit `ele`/`time`, Eigenschaften als `extensions`. GeoJSON: Verläufe als `LineString`/`MultiLineString` mit `properties.coordTimes`, `stroke`/`stroke-width`/`fill-opacity` nach simplestyle.
- `@veit/react-map`: `VeitExportButtons` (ein Knopf je Format; der Host liefert das Dokument beim Klick, darf dafür nachladen).

## Web Push (VAPID) als Module

Stand 2026-11-08. Additiv, neue Pakete (`pnpm install`; `@veit/web-push` bringt die Bibliothek `web-push` mit).

- `@veit/web-push` (neu, Node): `WebPushService` mit Abo je Browser/Gerät und Schalter je Konto, Versand an alle Abos eines Nutzers, entfernt abgelaufene Abos (404/410). `WEB_PUSH_SCHEMA_SQL` und `createPgWebPushStore` (`/pg`, Tabellen `web_push_subscriptions` und `web_push_preferences`, `user_id` auf `users(id)`), Express-Routen `/me/push` (`/express`: Status, Schalter, Abo anlegen/löschen, Test-Benachrichtigung). `generateVapidKeys()`.
- `@veit/react-web-push` (neu): `createRestWebPushClient`, `useVeitWebPush`, `VeitWebPushSection` (Kontoseite, Texte de/en in `veitWebPushTexts`), `registerVeitServiceWorker`, `useVeitWebPushOpen` (Klick auf eine Nachricht bei offener App im SPA-Router öffnen), `ensureVeitWebPush` (aus einem Klick: Erlaubnis anfragen und dieses Gerät anmelden, falls nötig; liefert ein Ergebnis für den Hinweis statt zu werfen). CLI `veit-web-push-sw --out public --api /api/v1` erzeugt den Service Worker (`sw.js`, nicht versioniert, wie die App-Icons). Im Android-TWA zeigt Chrome die Nachrichten über die Notification Delegation der App an.

## Browser-Logos in Sitzungslisten, App-Icons aus einem Logo

Stand 2026-11-08. Additiv. Hosts brauchen ein `pnpm install` (neues Paket `@veit/app-icons` mit `@resvg/resvg-js`).

- `@veit/react-account`: `VeitSessionClientIcon` zeigt für Browser das Markenlogo in Markenfarbe auf weißer Kachel (Chrome, Chromium, Firefox, Edge, Opera, Safari, Brave, Vivaldi, Tor, Samsung Internet, Internet Explorer; SVG-Pfade aus Simple Icons, Tabler und Font Awesome, kein Icon-Paket). `AccountSession.browser` sagt, welcher Browser. Für die eigene App (`clientKind: 'app'`) zeigt es `appIconSrc` (Prop an `VeitAccountSessionsSection`, `VeitAccountSettings` und `VeitSessionClientIcon`). Für Markenlogos braucht kein Host mehr ein eigenes `renderClientIcon`.
- `@veit/intl`: `sessionClientFromUserAgent(ua, options)` gibt `{ clientKind, browser? }`, zum Spreaden in eine `AccountSession`.
- `@veit/auth-server/express`: `GET /me/sessions` sendet zusätzlich `browser`; `createRestAccountClient` liest es.
- `@veit/app-icons` (neu): `veit-app-icons` erzeugt alle Icons aus `branding/logo.svg` nach `branding/app-icons.json`. Ein Element mit `id="background"` ist der Hintergrund, der Rest die Marke; ohne Hintergrund braucht die Konfiguration `background`. Maskable- und Adaptive-Icons halten die Marke in der Safe Zone (Kreis mit 40 % bzw. 33/108 dp Radius), Monochrom entsteht aus dem Alpha-Kanal (oder mit `luminance` aus der Helligkeit). Die Ausgaben sind Build-Artefakte und nicht versioniert.
- `scripts/sync-twa-theme.mjs`: `maskableIconUrl` zeigt auf `/icon-512-maskable.png` statt auf das nicht maskierbare `/icon-512.png`.

## Sicherung vor jeder Migration, react-router 7

Stand 2026-11-08. Additiv.

- `scripts/deploy/backup-before-migrate.sh`: Alle Hosts rufen es im Runtime-Reload direkt vor den Migrationen auf. Es sichert die ganze Datenbank (`pg_dump -Fc`, geprüft) und die Schlüssel-Dateien nach `/var/backups/veit/<name>/`. Scheitert es, bricht der Deploy ab. Siehe `docs/deploy-backup.md`.
- devDependencies `react-router-dom` auf `^7.18.0`; alle Hosts nutzen v7.

## VeitPage kompakt, VeitColorInput streng typisiert

Stand 2026-11-08. Additiv.

- `VeitPage`: Breite `compact` (`max-w-xl`) und `padded={false}` für Layouts, die den Inhalt schon einrücken. Ersetzt `!max-w-xl` und `!p-0` in Plenivo.
- `VeitColorInput`: kein ungeprüfter Indexzugriff mehr; Hosts mit `noUncheckedIndexedAccess` können die Quellen wieder mitprüfen.

## Lücken aus der Host-Migration

Stand 2026-11-04. Was beim Umstellen von Plenivo, Scangut, Hochwasserdienst und Sprachassistent gefehlt hat. Additiv, bis auf die Optik von `VeitBackButton` in `@veit/react-navigation`. Hosts brauchen ein `pnpm install` (neue Abhängigkeiten zwischen Framework-Paketen). Wer `@veit/auth-server`, `@veit/react-auth` oder `@veit/react-account` nutzt, braucht `@veit/intl` und `@veit/password-policy` in `build:deps` (bei Sprachassistent, Plenivo, Scangut und Hochwasserdienst schon drin).

- `@veit/app-settings/express`: Validierungsfehler senden zusätzlich `fields: { [key]: code }`; `key` bleibt. `PUT` nimmt `null`: Ein Geheimnis wird gelöscht, ein anderer Wert geleert. `validate` ist eine Methode mit `Record<string, string | null>` (null nur für gelöschte Geheimnisse); Callbacks mit `Record<string, string>` passen weiter.
- `@veit/react-app-settings`:
  - `VeitSettingsGroups` und `VeitSmtpSettingsSection` nehmen `values: null` beim Laden und zeigen dann einen `VeitSpinner`. Bisher machte die Schnittmenge mit den Dialog-Props `null` unmöglich.
  - Feldfehler des Servers (`fieldErrors` von `VeitApiError`, eine Liste `fields` oder das alte `key`) stehen am Feld statt in der Box; Text über `fieldErrorText(code, key)`, sonst `errorText`. `veitSettingsFieldErrors(error)` liest sie.
  - Gespeicherte Geheimnisse haben einen Button „Löschen“; beim Speichern bekommt `onSave` für das Feld `null`. Er erscheint, wenn `texts.clearSecret` gesetzt ist (in `veitSettingsGroupsTexts` und `veitSmtpSettingsTexts` schon); `clearable: false` am Feld blendet ihn aus. Neue optionale Texte `clearSecret`, `secretCleared`, `undoClear`. `onSave` ist eine Methode mit `VeitSettingsPatch` (`Record<string, string | null>`), bestehende Callbacks passen weiter; der REST-Client sendet `null`.
  - Toggle-Felder haben `defaultOn` für einen leeren Wert.
  - `VEIT_PLENIVO_SMTP_SETTING_KEYS` (wie `PLENIVO_SMTP_SETTING_KEYS`): Mit `keys.url` und `keys.tlsRejectUnauthorized` zeigt die SMTP-Gruppe die URL und „Zertifikat prüfen“ (Standard an) selbst; Plenivo braucht kein `extraFields` mehr (gleiche Schlüssel in `extraFields` werden übersprungen). Die Zusammenfassung nennt bei reiner URL Host und Port ohne Zugangsdaten. Neue optionale Texte `url`, `urlHint`, `tlsRejectUnauthorized`, `tlsRejectUnauthorizedHint`.
- `@veit/react-auth`:
  - `veitFetchJson` reicht alle `RequestInit`-Optionen außer `body` an `fetch` durch (`cache`, `signal`, `keepalive`, `mode` …); `credentials` bleibt standardmäßig `include`.
  - `VeitApiError.fieldErrors` aus Fehlerkörpern `fields: { name: code }`; `fields` enthält dann die Namen. Listen wie bisher.
  - `ProtectedRoute` hat `nextParam`: Mit `'next'` geht es nach `/login?next=%2Fseite`; das überlebt Reload und neuen Tab. Ohne Option wie bisher nur Router-State. Neu exportiert: `veitLoginPathWithNext(loginPath, next, param)`, `resolvePostLoginPath`, `safeNextParam`. `LoginForm` und `RegisterForm` lesen `next` schon; schon angemeldete Nutzer landen jetzt auf `afterLoginPath`/`afterRegisterPath` statt auf `/`.
  - Re-exportiert aus `@veit/password-policy/types`: `PASSWORD_MIN_LENGTH`, `PASSWORD_SECURITY_REASONS`, `PasswordSecurityReason`, `PasswordPolicyErrorCode`, `PasswordSecurityEvaluation`, `isPasswordSecurityReason`, `passwordSecurityReasons(list)`. Neue Abhängigkeit `@veit/password-policy` (gebaut).
- `@veit/password-policy`: Unterpfad `/types` ohne Node und zxcvbn; der Paketindex re-exportiert ihn. Web-Apps nehmen die Typen aus `@veit/react-auth`.
- `@veit/react-api-keys`: `VeitApiKey.needs_rotation` (kommt schon aus `apiKeyJson` von `@veit/api-keys`, für Keys mit altem `hash_scheme`): Badge „ersetzen“ an der Zeile und ein `VeitAlert` über der Liste, solange ein aktiver Key betroffen ist. Optionale Texte `needsRotation`, `needsRotationTitle`, `needsRotationHint`; fehlen sie in eigenen Texten, kommen sie nach `locale` aus `veitApiKeysTexts`.
- `@veit/react-navigation`: `VeitBackButton` nutzte Tokens, die `theme.css` nicht kennt (`on-surface-variant`, `outline-variant`, `shadow-level-1`, `font-headline`, `text-label-sm`). Er hat jetzt die Optik von `VeitBackButton` aus `@veit/react-controls` (Pfeil, Ghost); lange Labels werden gekürzt. Props bleiben. **Optik ändert sich** für Hosts, die diese Tokens selbst definiert hatten.
- `@veit/react-controls`: Neu `VeitColorInput` (`value` als `#rrggbb`, `onChange`, `swatches`, `label`, `customLabel`, `swatchLabel`, `showValue`, `disabled`). Die Swatches sind eine Radiogruppe mit Pfeiltasten, die eigene Farbe kommt aus dem nativen Farbwähler im Control; `id` sitzt am nativen Input für `VeitField htmlFor`. Dazu `VEIT_COLOR_SWATCHES` und `normalizeHexColor`. Ersetzt `VeitInput type="color"` (Scangut `WalletList`).
- Geräte und Sitzungen:
  - `@veit/intl`: `parseUserAgent` (Browser- und System-Art mit Namen), `describeUserAgent` („Firefox · Windows“), `clientKindFromUserAgent(ua, { deviceName, appDeviceNames })` (`browser`, `app`, `android`, `ios`, `desktop`, `unknown`), `browserKindName`, `osKindName`. Rein, ein Parser für Server und Browser; erkennt auch Brave, Vivaldi, Samsung Internet, Chromium, iPadOS und ChromeOS.
  - `@veit/auth-server` nimmt den Parser aus `@veit/intl` (`describeUserAgent` bleibt exportiert, dazu `parseUserAgent` und `clientKindFromUserAgent`). `GET /me/sessions` sendet `client_kind`; Option `appDeviceNames` für die eigenen Apps. Neue Abhängigkeit `@veit/intl`.
  - `@veit/react-account`: `AccountSession` hat optional `clientKind` und `badges` (`{ label, variant?, icon? }`, z. B. „Push aktiv“). `VeitAccountSessionsSection` zeigt das Icon (`VeitSessionClientIcon`, eigenes über `renderClientIcon`), fragt mit `confirmRemove` (Konfiguration oder Funktion der Sitzung) in einem `VeitConfirmDialog` nach und hat `embedded` ohne Karte. `onRevoke` darf ein Promise liefern. `createRestAccountClient` übernimmt `client_kind`, `VeitAccountSettings` zeigt die Icons damit automatisch. Der Parser ist re-exportiert; Plenivos `sessionDisplay.ts`/`SessionClientIcon.tsx` und Scanguts `walletDeviceDisplay.ts`/`WalletDeviceList.tsx` können darauf umstellen (Markenlogos bleiben über `renderClientIcon` beim Host). Neue Abhängigkeit `@veit/intl`, neue Peers `@veit/react-dialog` und `lucide-react`.
- Nicht gebaut: ein Helfer zum Umstieg auf `VeitToastProvider`. Die Hosts rufen `useVeitToast().show` direkt auf; ein Adapter wäre nur eine zweite API.

## Ein Verschlüsselungsformat, Einstellungen als Modul

Stand 2026-11-04. **Brechend** für gespeicherte Geheimnisse: Zur Laufzeit gibt es nur noch ein Format. Jeder Host braucht vor dem Update eine einmalige Datenmigration (siehe unten); ohne sie lassen sich TOTP-Secrets und wieder anzeigbare API-Keys nicht mehr öffnen.

- Neu: `@veit/secret-box`. Das eine Format für Geheimnisse in der Datenbank: `enc1:` plus base64 von `{"iv","tag","d"}`, AES-256-GCM, Schlüssel sha256(`${material}|${context}`), das Material getrimmt. Es ist genau das Format von Sprachassistent (`apps/api/src/secrets.ts`, `src/secrets.rs`); der Rust-Leser bleibt unverändert gültig.
  - `createSecretBox({ key, context })` mit `encrypt`, `decrypt`, `isEncrypted`, `enabled`. `key` darf eine Funktion sein und wird bei jedem Aufruf gelesen. `decrypt` wirft (`SecretBoxError` mit `code`) bei allem, was nicht `enc1:` ist, auch bei Klartext; nur `''` bleibt `''`.
  - `@veit/secret-box/migrate` nur für einmalige Migrationen, nicht für Laufzeitcode: `decodeLegacy(stored, sources)` mit den Quellen `auth-json` (altes `createAesGcmSecretBox`, Material ungetrimmt), `compact-sha256` (altes `encryptApiKey`), `compact-raw-hex` (Scangut `crypto.ts`), `canonical` (anderes Material oder anderer Kontext) und `plaintext` (verweigert Werte, die wie Chiffretext aussehen; als letzte Quelle). `reencryptRows({ pool | client, table, idColumn, column, box, sources, where?, params?, jsonFields?, dryRun?, allowFailures? })` stellt eine Spalte in einer Transaktion um, lässt kanonische Werte stehen und liefert `{ converted, alreadyCanonical, empty, failed, committed }`. Scheitert ein Wert, wird nichts geschrieben und `ReencryptError` geworfen (außer mit `allowFailures`). `jsonFields` stellt Felder einer JSON-/JSONB-Spalte um.
- `@veit/auth-server`:
  - `createAesGcmSecretBox` schreibt und liest nur noch `enc1:` und ist `@deprecated`; `AuthService` nimmt `createSecretBox(...)` direkt als `secretBox`. TOTP-Secrets im alten Format öffnen sich nicht mehr (Login mit TOTP schlägt fehl).
  - **Migration je Host, einmal:** Spalten `mfa_totp_secret_enc` und `mfa_totp_setup_secret_enc` der Tabelle `users` (aus `AUTH_SCHEMA_SQL`) mit `reencryptRows`, `box` = die neue Box, `sources: [{ kind: 'auth-json', key: <altes Material>, context: <alter Kontext> }]`. Plenivo (Kontext `plenivo-mfa-totp`) stellt so auch seine übrigen mit `mfa-crypto.ts` verschlüsselten Werte um.
  - `/smtp`: `SmtpSettings` hat optional `url` (Verbindungs-URL statt Host/Port/Benutzer) und `tlsRejectUnauthorized`. Neu: `createSmtpTransport(settings)`, `createSmtpSender(getSettings)` mit `send({ to, subject, text, html?, from?, replyTo? })` und `configured()` (Transport wird wiederverwendet, solange die Einstellungen gleich bleiben), `smtpConfigured(settings)`. Damit schicken Hosts auch ihre eigenen Mails über dieselbe Konfiguration; Plenivos `lib/mailer.ts` lässt sich so ersetzen. `createSmtpMailer` nutzt den Sender und akzeptiert `url` statt `host`.
- `@veit/api-keys`:
  - **Brechend:** `key_enc` steht im Format von `@veit/secret-box` (Kontext `veit-api-keys`, `API_KEYS_SECRET_CONTEXT`, änderbar mit `secretContext`). `encryptApiKey` und `decryptApiKey` sind entfernt. **Migration:** `reencryptApiKeys({ pool, oldSecret })` aus `@veit/api-keys/migrate` (Quelle `compact-sha256`). Ohne Migration bleiben die Keys gültig, nur nicht mehr anzeigbar.
  - Besitzer ist allgemein (Benutzer oder z. B. Organisation; `UserId` ist die Besitzer-ID). `create(ownerId, input, { createdBy })` und `ApiKeyInsert.createdBy` für Keys einer Organisation.
  - `createPgApiKeyStore(pool, { table, columns })`: Tabelle und Spalten sind konfigurierbar (`owner`, `keyHash`, `prefix`, …; `keyEnc: null` ohne Anzeige; optional `createdBy`, `hashScheme`). Ohne Optionen bleibt alles wie bisher.
  - Übergang für bestehende Hashes eines Hosts (Plenivo: sha256(token) ohne Pepper): `markLegacyHashedKeys({ pool, table, column })` legt die Spalte `hash_scheme` an und markiert alle vorhandenen Keys, nur solange die Spalte noch fehlt. Mit der Service-Option `legacyHash: legacySha256Hash` gilt ein markierter Key weiter und wird bei seiner ersten Benutzung auf sha256(`${pepper}:${key}`) umgeschrieben (`findByLegacyHash`, `upgradeHash` im Store). Ohne die Option zählen markierte Keys nicht. `ApiKeyRecord.legacyHash` und `needs_rotation` in `apiKeyJson` zeigen Keys, die noch nicht umgestellt sind; die Option fällt nach der Übergangszeit weg.
- Neu: `@veit/app-settings` (Server, mit tsc gebaut). `createAppSettings({ pool | query, table, keyColumn, valueColumn, updatedAtColumn, secretBox, secretKeys, defaults, deleteEmpty })` mit `get`, `getMany`, `set`, `setMany`, `listMasked` (Geheimnisse nur als `{ stored }`), `reveal`, `ensureGenerated(key, bytes)`. Bei Geheimnissen behält `''` beim Speichern den gespeicherten Wert, `null` löscht ihn. Tabellen- und Spaltennamen sind einstellbar (Plenivo: `setting_key`/`setting_value`, `deleteEmpty`); Hochwasserdienst und Sprachassistent passen mit den Defaults.
  - `/express`: `createAppSettingsRouter({ settings, keys, guard, validate?, onSaved? })` mit `GET /`, `PUT /` und `GET /:key/secret`.
  - `/smtp`: `smtpSettingsFromAppSettings(settings, { keys, defaultFrom, defaultPort })` liefert den Getter für `createSmtpMailer`/`createSmtpSender`; `DEFAULT_SMTP_SETTING_KEYS` (`smtp_host`, `smtp_port`, `smtp_secure`, `smtp_user`, `smtp_password`, `smtp_from`) und `PLENIVO_SMTP_SETTING_KEYS` (`smtp_pass`, `mail_from`, `smtp_url`, `smtp_tls_reject_unauthorized`).
  - Geheimnisse in `app_settings`, die bisher im Klartext liegen (Hochwasserdienst `smtp_password`, Plenivo `smtp_pass`, Sprachassistents generierte Schlüssel), stellt der Host einmal mit `reencryptRows` (`where: "key = ANY($1)"`, Quelle `plaintext`) um, bevor er sie als `secretKeys` liest.
- Neu: `@veit/react-app-settings` (eigenes Paket statt `@veit/react-account`: Admin- statt Kontoseite, Gegenstück zu `@veit/app-settings`, braucht `@veit/react-dialog`). `VeitSettingsGroups({ groups, values, onSave, onReveal, texts, errorText, title? })` mit Feldern `text`, `number`, `toggle`, `select`, `secret`; jede Gruppe als `VeitListItem` mit Zusammenfassung, Bearbeiten im `VeitOverlayEditDialog` mit Entwurf. `VeitSmtpSettingsSection` und `veitSmtpSettingsGroup(texts, { keys, extraFields, onTestMail })`, Texte `veitSettingsGroupsTexts` und `veitSmtpSettingsTexts` (de/en), `createRestAppSettingsClient`.
- Hosts brauchen ein `pnpm install` (neue Workspace-Pakete) und `@veit/secret-box` sowie `@veit/app-settings` in ihrem `build:deps`.

## Bausteine für die Host-Migration

Stand 2026-11-04. Alles ist additiv; bestehende Exporte und Props bleiben. Die Hosts stellen in einer zweiten Runde auf diese Bausteine um.

- `@veit/react-controls`:
  - Neu: `VeitAlert` (`variant` `error`/`warning`/`info`/`success`, `title`, `action`, `icon`, `plain`). Fehler und Warnungen haben `role="alert"`, der Rest `role="status"`. Ersetzt die `role="alert" … border-destructive`-Boxen; `plain` ersetzt `<p className="text-destructive">`.
  - Neu: `VeitToastProvider` und `useVeitToast()` mit `show(kind, text, { durationMs })` und `dismiss(id)`. Portal, `aria-live="polite"`, Auto-Dismiss (Fehler 9 s, sonst 5–7 s, `0` bleibt stehen), auf dem Handy unten, ab `sm` oben (`placement`). Der Schließen-Text kommt über `texts.close`. `useVeitToastOptional()` liefert außerhalb des Providers `null`. Vorbild ist `AppMessageContext` in Plenivo.
  - Neu: `VeitPage` (`title`, `description`, `actions`, `leading`, `width` `narrow`/`default`/`wide`/`full`): Seitencontainer `mx-auto w-full p-4 sm:p-6 gap-6` mit optionalem `VeitPageHeader`.
  - `VeitButton` hat `size` (`sm`, `default`, `lg`, `icon`) statt `className="btn-sm"`; `veitButtonClass(variant, size)` für Elemente, die kein Button sein können.
  - Neu: `VeitIconButton` (`label` wird `aria-label` und `title`, `icon`, `variant`, `size` `default` 44×44 px oder `sm` 36×36 px, `asChild` für Links). `VeitRoundIconButton` in `@veit/react-auth-group` rendert jetzt `VeitButton size="icon"` mit gleicher Optik.
  - `theme.css`: `.btn-icon` und `.btn-icon-sm`; neues Token `--success` (`bg-success`, `text-success`).
  - `AppShell` hat `variant="fixed"` (`fixed inset-0`), statt `variant="viewport"` mit `!fixed !inset-0 !h-auto` wie in Plenivos `MainLayout`.
  - `VeitBackButton` baut auf `VeitButton` (ghost) auf und hat optional `label` und `labelClassName`. Ohne `className` sieht er aus wie bisher.
- `@veit/react-navigation`: `VeitBackButton` rendert den `VeitBackButton` aus `@veit/react-controls` mit den Shell-Tokens; Props und Optik bleiben. **Neue Peer-Dependency** `@veit/react-controls`: Hosts mit diesem Paket brauchen ein `pnpm install` (Lockfile).
- `@veit/intl`: `formatRelativeTime(date, now, locale)` ("vor 5 Minuten", "gestern"; Einheit nach Abstand bis Jahre) und `formatDurationMs(ms, locale)` ("1 Min. 21 Sek.", "2 Std. 5 Min.", unter 1 s in ms). Als Methoden `relativeTime` und `durationMs` auch an `VeitIntlFormatting`.
- `@veit/react-field-tags` re-exportiert die Typen und Helfer aus `@veit/field-tags` (`FieldTag`, `FieldDef`, `TagPickerOption`, `NestedFieldTagMutations`, `buildTagPickerOptions`, `buildTagChildrenMap`, `sortFields`, `tagsForField`, `toggleTagFilterId`, `expandFilterTagIds`, `entityMatchesTagFilter`, `setTableColumnTagFilter`, `tagIdFromTableColumnFilter`, `tagPickerOptionsById`, `saveNestedFieldTagTree`, `tagColor`, `tagColorHexForIndex` u. a.). `@veit/react-address` re-exportiert aus `@veit/address` `PostalAddress`, `PostalAddressWire`, `AddressSuggestion`, `EMPTY_POSTAL_ADDRESS`, `postalAddressFromWire`, `postalAddressToWire`, `formatAddressLines`, `parseNominatimAddressRow`, `searchAddressSuggestions`, `normalizeCountryCode`. Web-Apps importieren die Basispakete damit nicht mehr direkt.
- `@veit/db`: `createPool` nimmt `max`, `idleTimeoutMillis`, `connectionTimeoutMillis` und unter `pool` weitere `pg`-Optionen; ohne Angabe gelten die `pg`-Defaults wie bisher. Neu: `checkDatabase(pool)` (`SELECT 1`, wirft bei Fehler).
- `@veit/react-auth`:
  - `veitFetchJson` übernimmt `init.headers` (gewinnen gegen den JSON-Content-Type) und `init.signal`.
  - `VeitApiError` hat optional `detail` und `fields` aus Fehlerkörpern `{ code, detail, fields }`; der Konstruktor nimmt sie als viertes Argument. Bestehende Aufrufe und Unterklassen bleiben gültig.
  - Mit `init.networkErrorAsApiError` wird ein Netzwerkfehler zu `VeitApiError` mit `status` 0 (`VEIT_NETWORK_ERROR_STATUS`) und Code `network` (Text in `veitAuthMessages`). Ohne die Option wirft `veitFetchJson` wie bisher den `TypeError` von `fetch`. `isVeitNetworkError(err)` erkennt beides.
- `@veit/react-api-keys` `VeitApiKeysSection`:
  - `resourceMode="single"`: genau eine Ressource pro Key über `VeitSelect`, kein Schalter „Alle“. Anlegen ist gesperrt, solange es keine Ressource gibt. Default bleibt `all-or-selection`.
  - `fixedPermissions`: Die Rechte werden nicht angezeigt und immer so gesendet; `permissions` darf dann leer sein.
  - `errorCodeText(code)`: Text des Hosts für einen Fehlercode, vor `errorText` (der Name `errorText` ist schon für die bestehende Funktion vergeben).
  - `locale`: Ohne eigenes `formatTime` formatiert die Liste „Zuletzt benutzt“ mit `Intl.DateTimeFormat(locale)` statt `toLocaleString()` ohne Locale.
  - Optionale Texte `resource`, `unassigned`, `loading`. Damit deckt die Section Sprachassistents `KeysPage` ab (ein Key pro Chatbot, festes Recht `device.talk`).
- Neue Skripte in `scripts/`, mit Flags statt fester Pfade (Hosts ersetzen ihre Kopien später durch Aufrufe):
  - `check-i18n-literals.mjs` (`--src`, `--skip-dir`, `--ignore-marker`, `--t-fn`, `--code-prop`, `--allow-literal`, `--allow-geojson`, `--hint`). Die GeoJSON-Ausnahme aus Hochwasserdienst ist jetzt `--allow-geojson`; `tf` aus Sprachassistent ist Standard.
  - `check-i18n-hardcodes.mjs` (`--src`, `--locale-dir`, `--locale`, `--forbid`, `--key-re`, `--skip-keys`); nennt fehlende Schlüssel.
  - `check-sheet-dismiss.mjs` (`--src`, `--component`, `--prop`).
  - `only-pnpm.cjs` (`--pm`), `install-git-hooks.mjs` (`--source`, `--hook`).
  - `check-audit.mjs` (`--allowlist`, `--fail-on`, `--prod`); startet `pnpm` auch unter Windows.

## API-Keys wieder anzeigen, Bearbeiten im Popup

Stand 2026-11-02.

- `@veit/api-keys`: Neue Option `secret`. Damit speichert der Dienst neue Keys zusätzlich verschlüsselt (AES-256-GCM, Spalte `key_enc`, `API_KEYS_SCHEMA_SQL` legt sie per `ALTER TABLE … ADD COLUMN IF NOT EXISTS` an). `reveal(userId, id)` und `GET /me/api-keys/:id/key` geben den Key seinem Besitzer zurück. Die Liste meldet `revealable`. Ohne `secret` bleibt alles wie bisher, und ältere Keys bleiben nicht anzeigbar.
- `@veit/react-api-keys`: `VeitApiKeysSection` listet die Keys als `VeitListItem`. Ein Klick öffnet ein `VeitOverlayEditDialog` mit Draft: Key anzeigen und kopieren, Bezeichnung, Rechte und Geltungsbereich ändern, Sperren über `deleteAction` mit Bestätigung statt `window.confirm`. Ein neuer Key erscheint in einem eigenen Popup. Neue Peer-Dependencies: `@veit/react-dialog` und `lucide-react`. Neue Texte: `revokeTitle`, `notRevealable`, `key`, `show`, `hide`, `close`; `revokeConfirm` und `newKeyHint` sind kürzer. `createRestApiKeysClient` hat `reveal`.
- `VeitDeleteButton` hat die Klasse `btn` und damit dieselbe Größe wie `VeitButton`.
- `theme.css`: `.btn-primary`, `.btn-secondary`, `.btn-destructive` und `.btn-ghost` bringen die Grundmaße von `.btn` mit. Buttons sehen gleich aus, ob `btn` dabeisteht oder nicht. Bisher hatten zum Beispiel Abbrechen und Speichern im Dialog-Footer verschiedene Größen. Utility-Klassen wie `p-0` oder `!px-0` gelten weiter.
- Dialog-Footer: Löschen ist ein quadratischer Button in `.btn`-Höhe statt 44 px; Schließen und Zurück in den Presets haben kein `min-h-[44px]` mehr.
- Neu: `VeitSecretField` in `@veit/react-controls`. Ein Passwortfeld (auf Basis von `VeitPasswordField`) für Geheimnisse, die schon gespeichert sein können: Es zeigt eine Maske, das Auge lädt das Geheimnis über `onReveal`, ein optionaler Button kopiert es, und Tippen ersetzt es. Ohne `onChange` ist das Feld schreibgeschützt. Es löst Host-Eigenbauten wie `AdminStoredSecretField` in Plenivo ab.
- `VeitPasswordField` nutzt ohne `className` die Klasse `veitInputClass`. Vorher war das Eingabefeld ohne Klasse ungestylt.
- `VeitApiKeysSection` zeigt den Key in einem `VeitSecretField`.

## Plenivo zieht den Gitlink

Stand 2026-10-29. Plenivo prüft die Framework-Quellen mit React-18-Typen und nutzt Teile, die vorher nur intern waren.

- React-18-Typen: Formular-Handler nehmen `React.SyntheticEvent<HTMLFormElement>` statt `React.SubmitEvent`. Refs, die eine Komponente beschreibt, sind `{ current: T }` statt `RefObject<T>`.
- `@veit/react-dialog-router`: Die Rückrufe (`openFromUrl`, `resolveEntity`, `shouldOpenFromUrl`, `urlIdIsAuthoritativeForeign`) sind Methoden. Hosts mit `idMode: 'number'` dürfen `(id: number) => …` übergeben.
- `@veit/react-controls`: `useVeitInlineActionLayout` und `useVeitInlineActionMenu` sind wieder exportiert. Aktionen in `VeitResponsiveInlineActionBar` lesen damit, ob sie im Menü stehen und ob Labels passen. Die Mess-Helfer bleiben intern.
- `@veit/react-dnd`: `VeitDndContext` ist wieder exportiert. `VeitSortableRegion` braucht außerhalb von `VeitNestedBoardDndShell` einen Kontext. Die Sensoren bleiben intern.
- `@veit/map`: `buildBwWmtsKvpTileUrl` und `getCadastralPreviewUrl` sind exportiert, für Hosts, die Flurkarten-Kacheln selbst zeichnen (Plenivo mit Leaflet).
- `@veit/auth-server`: `AuthService.openSession(userId, req)` öffnet eine Sitzung für einen Nutzer, den der Host selbst geprüft hat, etwa beim Link aus der Bestätigungsmail.
- `VeitOptionPickerDialog`: Die Standard-Farbe ist `var(--primary)`. Vorher stand dort `rgb(var(--color-primary))`, das passt nicht zum Tailwind-4-Theme.

## Konten und API-Keys als Module

Stand 2026-10-29.

- Neu: `@veit/auth-server` (Server-Kontologik, bisher nur in Plenivo), `@veit/api-keys` und `@veit/react-api-keys`.
- `@veit/react-auth`: `createRestAuthClient`, `VeitApiError`/`veitFetchJson`, `VerifyEmailView`, Texte `veitAuthMessages`/`veitAuthT`/`veitAuthErrorText`.
  **Brechend:** `RegisterForm` leitet ohne `?next=` nach `afterRegisterPath` (Standard `/`) statt fest nach `/organizations/list`; Plenivo übergibt den Pfad. `LoginForm` hat `afterLoginPath`.
- `@veit/react-account`: `VeitAccountSettings` (ganze Kontoseite), `createRestAccountClient`, `veitAccountTexts`.

## Module statt Baukasten

Stand 2026-10-21. Neue Bausteine und die gestrichenen Paket-Exporte liegen im selben Stand. Kein `@deprecated`-Re-Export. Hosts, die die alten Namen importieren, müssen vorher auf die Module umstellen. Plenivo behält seine Kartenfassade, bis dieses Repo den Gitlink zieht.

### `@veit/react-map`

Neu: `VeitPolyline`, `VeitPolygon`, `VeitCircle` (Radius in Metern), `VeitMarker`, `VeitPopup`. Positionen sind `{ lng, lat }` oder `[lng, lat]`. `veitLngLat`, `veitLngLatPair` und `veitLngLatFromEvent` lesen die Position. `useVeitMapPointer` hängt Klick und Hover an die Karte. `useMap` und `useMapLayer` bleiben für Layer, die kein fertiges Shape sind.

### `@veit/map`

Weg vom Paketindex, intern weiter von `VeitMap` benutzt:

- `applyGlobe`
- `bindLiveSunLight`, `lightPositionForSun`, `setFixedLight`, `subsolarPoint`, `FIXED_LIGHT`
- `applyMapTerrain`, `clearMapTerrain`, `terrainDemSourceSpec`, `terrainExaggeration`, `terrainTilesUrl`
- `ensureBuildings3dLayer`, `removeBuildings3dLayer`
- `firstAnchorLayer`, `raiseAnchorLayers`

`mapTerrainEnabled` und `world3dAttribution` bleiben exportiert. `configureMap`, `bindMapConfig` und `getMapConfig` bleiben der Einstieg für Host-Daten.

### `@veit/react-controls`

Die Überlauf-Messung bleibt in `VeitResponsiveInlineActionBar`. Weg vom Paketindex:

- `measureEndContentWidth`, `rowGapPx`, `rowFixedOccupiedWidth`, `resolveShowInlineLabels`, `resolveNeedsMenuBySpace`, `siblingOccupiedWidth`, `stableLeadingWidth`, `resetHeaderLayoutMeasureRefs`
- `HEADER_LAYOUT_SAFETY_PX`, `HEADER_LABEL_HYSTERESIS_PX`
- `VeitInlineActionLayoutProvider`, `useVeitInlineActionLayout`
- `VeitInlineActionMenuProvider`, `useVeitInlineActionMenu`, `VeitInlineActionSurface`

`VeitInlineActionMenuOnly`, `VeitInlineActionInlineOnly` und `useMediaQuery` bleiben.

### `@veit/react-dnd`

Neu: `veitKanbanNestedBoardCollision` (`list-*` / `card-*`). Andere Prefix-Sätze bleiben im Host. `createVeitNestedBoardCollisionDetection` und `VeitNestedBoardCollisionConfig` bleiben.

Weg vom Paketindex. Kontext und Sensoren stecken in `VeitNestedBoardDndShell` und den Sortable-Listen:

- `VeitDndContext`, `useVeitDndSensors`
- Re-Exports aus `@dnd-kit/core` und `@dnd-kit/sortable` (`closestCenter`, `closestCorners`, `defaultDropAnimationSideEffects`, `DragOverlay`, `pointerWithin`, Drag-Event-Typen, `arrayMove`, die Sorting-Strategies)

### `@veit/react-address`

`VeitAddressFields` hat deutsche Default-Labels. `labels` ist `Partial` und überschreibt nur die gesetzten Schlüssel.

### `@veit/react-dialog`

Weg vom Paketindex. Die Dateien bleiben intern, die Presets und `VeitImagePicker` nutzen sie weiter:

- `acquireOverlayLayer`, `releaseOverlayLayer`, `useVeitOverlayLayer`, `useVeitOverlayLayerZIndex`
- `EntityDialogDismissBridge`

`@veit/react-dialog-router` exportiert `EntityDialogDismissBridge` weiter. Der Alias `EntityDialogDismissRef` ist weg. `useFormDirty` und `useDebouncedValue` bleiben.

## Pin

Stand 2026-10-21. Gemeinsamer Tip ist `origin/development`. ScanGut hat keine Karte. Plenivo und Hochwasser ziehen den Gitlink nach, ohne `deploy` zu pushen.

Flurkarte-Tests aus Plenivo (`mapCadastralSources`, `mapCadastralStateLookup`, `mapCadastralZoom`) sind in `@veit/map` vorhanden. GPX, GeoJSON-Import, Geodäsie und Kartensuche bleiben in Plenivo, die Funktionen liegen nicht im Paket.

## Host-Werkzeuge

`scripts/no-custom-css.mjs` prüft einen Host-`src`-Pfad (Argument oder `--src`). `--allow-css` darf nur Variablen und `@font-face` enthalten. `@veit/react-controls` exportiert `AppShell`.

## MapLibre 6

Peer und Abhängigkeit sind `maplibre-gl` ^6.4.1 (schließt Advisory 1193680). Es gibt keinen Default-Export mehr (`import * as maplibregl from "maplibre-gl"`). Paint-Ausdrücke kommen als `ExpressionSpecification` aus dem Paket.

## `@veit/map`, `@veit/react-map`

Neu. Gemeinsame Karte für Hochwasserdienst und Plenivo, siehe `packages/map/README.md`.

Hintergründe werden über `basemap` gesteuert (IDs `osm`, `satellite`, `topo`, `official`, `cadastral`). Die Flurkarten-Quellen kommen aus `@veit/map`. ScanGut hat keine Karte. Hochwasserdienst und Plenivo nutzen den MapLibre-Stand.

`configureMap` gilt für Karten, die danach entstehen. Jede Karte hält ihre eigene Kopie. `config` an `<VeitMap>` überschreibt sie für diese Karte. Custom-Layer überleben einen Style-Wechsel nicht und werden nicht mitkopiert. `useMapLayer` setzt Host-Ebenen nach jedem Style-Load neu. `devHandle` wird beim Unmount von `window` gelöscht. Die 3D-Welt kippt die Kamera nur einmal. three.js liegt hinter `@veit/map/world3d` und wird vom Host per `import()` geladen.

## Theme

`@veit/react-controls/theme.css` setzt die shadcn-Variablen und die Klassen `.btn`, `.input`, `.card`. Der Host lädt davor Tailwind (`@import "tailwindcss"`) und setzt `@source` auf App und Framework. Danach importiert er `theme.css`.

Vorher: Hosts haben `.btn-primary` und `.input` selbst definiert.
Nachher: Theme importieren und die Variablen überschreiben. Eigene Kopien der Klassen entfernen, sonst gewinnen sie je nach Reihenfolge.

## Entfernte Aliase

Weg: `DialogDetailField`, `DialogFormField`, `DialogDetailSection`, `DialogDetailSectionTitle`, `DialogToolbarButton`, `DialogInsetScroll`, `DialogSoftPanel`, `DialogDashedCta`, `DialogStickyActions`, `DeleteIconButtonLabel`, `dialogDetailFormStackClass`, `dialogDetailInputClass`, `dialogDetailTextareaClass`, `dialogDetailSelectClass`, `inputCompactClass`, `dialogDetailPickerTriggerClass`, `dialogDetailLabelClass`, `DELETE_ICON_BUTTON_CLASS`.

Stattdessen die `Veit…`-Namen und `veit…Class` / `VEIT_DELETE_ICON_BUTTON_CLASS`.

## `VeitSelect`

Vorher: natives `<select>` mit `children` als `<option>`.
Nachher: Radix Select. Props `options: { value, label, disabled? }[]`, `value`, `onValueChange`. `value` darf nicht leer sein.

## `VeitSwitch`

Vorher: `<button role="switch">`.
Nachher: `@radix-ui/react-switch`. Dieselben Props.

## `VeitButton`, `VeitPanel`

Neu. `VeitButton` hat `variant` `primary` | `secondary` | `destructive` und `asChild` für Links. `VeitPanel` ist eine `.card`-Fläche.

## Dialog

Die zentrierte Hülle von `VeitDialog` nutzt `@radix-ui/react-dialog` (Fokus, Portal). Escape bleibt am bisherigen History-Listener, Radix schluckt das Event. Die Bottom-Dock-Darstellung bleibt ein eigenes Portal, weil sie in einen Host-Knoten andockt.

## React

Peer bleibt `>=18`. Der Typecheck im Repository nutzt React 19, damit Lucide und Radix dieselbe `@types/react`-Linie sehen. Hosts mit React 18 müssen ihre Typen nicht umstellen, solange sie das Framework nicht selbst mit React-18-Typen gegen Lucide prüfen.

## Icons

`VeitBackButton` zeigt ohne eigenes `icon` ein Lucide-`ArrowLeft` statt des Textpfeils.

## `VeitPageHeader`

Vorher: BEM-Klassen `veit-page-header__title` und `bemPrefix`.
Nachher: Tailwind-Tokens. `bemPrefix` gibt es nicht mehr. Optik kommt aus dem Theme.

## Neu

Der Standard von `:root` ist dunkel. `[data-theme="light"]` setzt dieselben Namen auf die helle Fläche. Produktfarben (`band`, `catchment`, `series`, `depth-ramp`, `temp-ramp`) und `animate-ticker` liegen im Theme. `VeitButton` hat `ghost`. `VeitRange` zeichnet den Füllstand.

`.map-surface` färbt MapLibre-Controls und Popups über die Token. `VeitPanel` darf `ul` und `li` sein. `VeitStatusBadge` in `sm` nutzt `text-xs`.

`@source` zeigt auf das Framework-Paket, sonst fehlen dessen Utilities (`w-12`, `top-1/2`, `h-5`) in der Host-CSS. Wahlflächen nutzen `rounded-lg` wie `.btn` und `.input`, Kacheln `rounded-xl` wie `.card`. Segment-Wahl hängt an `.btn`, sonst fehlt der Radius. `.btn-primary`, `.btn-secondary` und `.btn-destructive` tragen `rounded-lg` auch ohne `.btn`. `.input` setzt `appearance: none`, damit `type="search"` keine Browser-Lupe zeichnet. `VeitList` setzt `list-none`. Leere Zustände stapeln mit `flex`. `settings-subsection` und `settings-page-group` haben Token-Klassen. `--color-on-primary` zeigt auf `--primary-foreground`.

`VeitAppHeader` stapelt unter `sm` Marke, Navigation und Werkzeuge. Ab `sm` liegen sie in einer Zeile. Die Werkzeugleiste bricht um. `density="compact"` hält die Leiste auch schmal in einer Zeile.

`@veit/address` und `@veit/field-tags` liefern Typen aus `src/index.ts`. Der Typecheck braucht dafür keinen vorherigen `dist`-Build. Der Laufzeit-Import bleibt `dist/index.js`.
