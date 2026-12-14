# Formular und Dialog

Bausteine aus Phase 4 der Designvorlagen (Komponentenplan Abschnitte 15, 29–38). Verhalten und Maße sind fest im
Framework (Grundregel 6); Props gibt es für Inhalt und Bedeutung. Texte kommen über `texts` mit de/en-Standard
(`veitFormTexts`, `veitFormTextsFor(locale)`); ohne `locale` gilt die Sprache des Dokuments (`<html lang>`).

Reine Logik liegt getestet in `packages/react-controls/src/veitFormLogic.ts` und in `packages/react-dialog/src`
(`anchoredPosition.ts`, `confirmText.ts`).

Gemessen wird mit dem Fundament ([fundament.md](fundament.md)): der Stepper per Passt-Messung (`useVeitFit`), feste
Einzelgrenzen (`VeitNumberField` 420 px, `VeitDisclosureGroup` 900 px) mit `useVeitWidthAtLeast` am eigenen Container,
mit derselben Hysterese wie die Containerstufen (8 px abwärts, `veitWidthAtLeast`). Die Anmeldeseiten stehen in
[anmeldung.md](anmeldung.md).

## VeitStepper (`@veit/react-controls`)

```tsx
<VeitStepper
  steps={[{ id: 'form', label: t('stepForm') }, { id: 'pattern', label: t('stepPattern') }, …]}
  value={step}
  onChange={setStep}
  clickable
  done={(id) => completed.has(id)}
/>
```

| Prop | |
|---|---|
| `steps` | `{ id, label }[]` |
| `value` | aktueller Schritt (`aria-current="step"`) |
| `onChange`, `clickable` | Schritte als Knöpfe (freie Wahl) |
| `done` | erledigte Schritte (Häkchen); ohne Angabe alle vor dem aktuellen |
| `ariaLabel`, `locale`, `texts` | Standard-Label „Schritte“, Zähler „2 von 5“, Zusatz „erledigt“ |

Verhalten je Breite (gemessen an der Schrittanzeige selbst, Passt-Messung wie `VeitHeaderBar`):

| Fall | Darstellung |
|---|---|
| bis 4 Schritte, alle passen mit Zahl und Wort in eine Zeile | Zahl und Wort **nebeneinander**, Balken darunter |
| bis 4 Schritte, zu schmal | Wort **unter** der Zahl (gekürzt mit „…“, wenn nötig) |
| ab 5 Schritten (`VEIT_STEPPER_COMPACT_FROM`) | **kompakt** „2 von 5 · Muster“ mit Fortschrittsbalken |

Gemessen wird eine unsichtbare Kopie aller Schritte nebeneinander, jede Spalte so breit wie die breiteste (die Spalten
sind gleich breit). `veitStepperFitsBeside(need, available)` entscheidet, `resolveVeitStepperMode(count, fitsBeside)`
wählt die Darstellung (beide rein und getestet). Bis zur ersten Messung (SSR) Wort unter der Zahl.

**Wischen:** Den Schrittinhalt in `VeitStepperSwipeArea` legen. Waagrechtes Wischen mit Finger oder Stift
(`useVeitSwipe` aus `@veit/react-dnd`, siehe [gesten.md](gesten.md)) geht zum vorherigen bzw. nächsten Schritt; am
ersten und letzten Schritt federt der Inhalt nur zurück (Gummiband). Senkrechtes Scrollen hat Vorrang, auf Feldern und
Reglern beginnt kein Wischen. Die Fläche schneidet waagrecht ab (`overflow-x: clip`), ohne eigenen Scroll-Container.
Die Maus nutzt die Knöpfe. `useVeitStepperNav(steps, value, onChange)` liefert `prev`/`next`/`canPrev`/`canNext` für
Zurück/Weiter in der Aktionsleiste.

```tsx
<VeitStepperSwipeArea steps={steps} value={step} onChange={setStep}>
  <StepEditor step={step} … />
</VeitStepperSwipeArea>
```

### Im Assistenten (`VeitWizardDialog`, `@veit/react-dialog`)

`stepper` zeigt die Schrittanzeige fest unter dem Titel (scrollt nicht mit). Weil `@veit/react-dialog` nicht von
`@veit/react-controls` abhängt, wird der Stepper als Element übergeben:

```tsx
<VeitWizardDialog binding={binding} title={t('newTool')} closeLabel={t('cancel')}
  stepper={<VeitStepper steps={steps} value={step} />}
  onBack={…} backLabel={t('back')} trailing={<VeitButton onClick={next}>{t('next')}</VeitButton>}>
  <VeitStepperSwipeArea steps={steps} value={step} onChange={setStep}>{body}</VeitStepperSwipeArea>
</VeitWizardDialog>
```

Allgemein haben alle Dialoge `subheader` (fester Bereich unter dem Titel).

## VeitNumberField (`@veit/react-controls`)

```tsx
<VeitNumberField label={t('height')} hint={t('heightHint')} unit="cm" value={h} onChange={(v) => setH(v)}
  min={5} max={40} step={0.5} hardMin={1} hardMax={80} digits={1} />
<VeitNumberField variant="simple" label={t('wave')} value={w} onChange={setW} min={0} max={1} step={0.05}
  valueText={(v) => t(v > 0.5 ? 'strong' : 'light')} />
```

| Prop | |
|---|---|
| `min`/`max`/`step` | Bereich des Reglers |
| `hardMin`/`hardMax` | Grenzen des Zahlenfelds (Standard wie Regler) |
| `unit`, `digits` (2), `integer` | Anzeige; `integer` rundet |
| `variant` | `field` (Zahl + Einheit + Regler), `simple` (nur Regler, Wert in Worten rechts) |
| `layout` | `stacked`, `inline` (Label · Regler · Zahl), `auto` (Standard: `inline` ab 420 px, sonst `stacked`) |
| `hint` | Hinweis unter dem Feld (`aria-describedby`) |
| `onChange(value, { source, coalesceKey })` | `source` `range`/`input`; `coalesceKey` wird durchgereicht (Rückgängig-Verlauf) |
| `locale` | Dezimalkomma je Sprache |

Breite bei `layout="auto"`: gemessen wird das Feld selbst (also die Breite seines Containers). Ab 420 px
(`VEIT_NUMBER_FIELD_INLINE_FROM_PX`) steht alles in einer Zeile (Label ein Drittel, Regler, Zahl mit Einheit), darunter
Label und Zahl oben, Regler darunter; abwärts mit 8 px Hysterese. Vor der ersten Messung gestapelt.
`resolveVeitNumberFieldLayout(layout, inlineFits)` ist die reine Entscheidung.

Verhalten: Eingabe mit Komma oder Punkt (`inputMode=decimal`), gültige Zahlen werden sofort übernommen und auf
`hardMin`–`hardMax` begrenzt; beim Verlassen zeigt das Feld wieder den Wert. Auf Touch ist das Zahlenfeld 44 px hoch.
Ersetzt die lokalen `NumberField`/`SimpleSlider` in Brass Sandbox und Lampdesigner.

## VeitDisclosure / VeitDisclosureGroup (`@veit/react-controls`)

```tsx
<VeitDisclosureGroup defaultOpen="size">
  <VeitDisclosure id="size" title={t('sizeWall')} subtitle="18 cm · 0,8 mm">…</VeitDisclosure>
  <VeitDisclosure id="ring-1" title={t('ring', { n: 1 })} trailing={<VeitIconButton …/>}>
    <VeitDisclosure title={t('wave')} nested>…</VeitDisclosure>
  </VeitDisclosure>
</VeitDisclosureGroup>
```

- Gruppe: `single` (Akkordeon, eine offen), `defaultOpen` (`id` oder Liste), `expandWide`. Ohne `single` dürfen
  mehrere offen sein.
- `expandWide`: Ist die Gruppe mindestens 900 px breit (`VEIT_DISCLOSURE_WIDE_FROM_PX`, gemessen an der Gruppe, 8 px
  Hysterese), stehen alle Abschnitte offen im Raster der Begleitkarten (höchstens 2 Spalten, Mindestbreite 22rem,
  `grid-cols-veit-companion-wide`, wie `VeitGrid item="companion"`). Der Kopf ist dann kein Knopf (kein Chevron,
  kein `aria-expanded`), `trailing` bleibt. Darunter wieder Akkordeon mit dem zuletzt gewählten Zustand.
- Abschnitt: `id`, `title`, `subtitle`, `icon`, `badge`, `trailing` (Schalter/Aktionen; klappt nicht auf), `nested`
  (getönte Fläche), `defaultOpen` (nur ohne Gruppe).
- Lange Titel (z. B. FAQ-Fragen auf dem Handy) brechen um, statt einzeilig gekürzt zu werden; `subtitle` bleibt
  einzeilig.
- Kopf ist ein Knopf mit `aria-expanded`/`aria-controls`, mindestens 48 px hoch; der Inhalt ist eine `region` und
  bleibt zugeklappt im DOM (Formularzustand bleibt erhalten).
- Verschachtelte Abschnitte gehören nicht zur äußeren Gruppe: Sie haben ihren eigenen Zustand (`defaultOpen`), ein
  Akkordeon klappt beim Öffnen eines inneren Abschnitts also nicht den äußeren zu. Eine innere Gruppe ist eine eigene
  `VeitDisclosureGroup`.

## WizardChoiceTile (`@veit/react-controls`)

Neu: `icon`, `layout="start|stack-center"`, `pressed` (`aria-pressed`, gewählt-Optik). `selected` bleibt für reine
Optik. Mindesthöhe über das Token `--min-height-choice-tile` (`min-h-choice-tile`, 4,5 rem) in `theme.css`. Mehrere
Kacheln stehen in `VeitGrid item="choice"` (Phase 1), schmale Symbol-Kacheln (Symbol + Wort, `stack-center`) in
`VeitGrid item="choice-icon"` (4 Spalten auch im 336-px-Inspector).

```tsx
<WizardChoiceTile layout="stack-center" icon={<VaseIcon />} pressed={shape === 'vase'} onClick={() => setShape('vase')}>
  {t('shapeVase')}
</WizardChoiceTile>
```

## VeitCheckbox (`@veit/react-controls`)

```tsx
<VeitCheckbox checked={consent} onCheckedChange={setConsent} required
  label={<>{t('consentPrefix')} <a href="/datenschutz">{t('privacy')}</a></>} description={t('consentHint')} />
```

Echtes `<input type="checkbox">` (Formularprüfung mit `required`, Tastatur, Screenreader), `indeterminate`
(z. B. „alle“ in `VeitDataTable selectable`), `description` per `aria-describedby`. Ohne `label` ist `ariaLabel`
Pflicht. Zeile mindestens 44 px hoch.

## VeitCodeInput (`@veit/react-controls`)

```tsx
<VeitCodeInput label={t('mfaCode')} value={code} onChange={setCode} onComplete={submit} groupAfter={3} autoFocus />
```

Ein echtes `<input autocomplete="one-time-code">` liegt über den Kästchen: Einfügen („123 456“, „123-456“),
SMS-/Mail-Auto-Fill und Screenreader funktionieren wie bei einem normalen Feld. `length` ist Inhalt (so lang, wie der
Dienst den Code ausgibt; Standard 6). `charset`: `numeric` (Standard, nur Ziffern, Zifferntastatur) oder
`alphanumeric` (Ziffern und Buchstaben A–Z, großgeschrieben, Texttastatur mit Großbuchstaben; z. B. Kopplungs- oder
Gutscheincodes: `<VeitCodeInput length={8} groupAfter={4} charset="alphanumeric" … />`). Reine Logik:
`sanitizeVeitCode(raw, length, charset)`. Die Kästchen teilen sich die Breite (höchstens 48 px), brechen nie um; `groupAfter` setzt Trennstriche.
`invalid` färbt die Kästchen rot (`aria-invalid`). `onComplete` kommt, sobald alle Stellen da sind.

## VeitButton: `cooldownSeconds`, `pressed` (`@veit/react-controls`)

```tsx
<VeitButton variant="ghost" cooldownSeconds={60} onClick={resend}>{t('resend')}</VeitButton>
<VeitButton variant="secondary" pressed={growl} onClick={() => setGrowl(!growl)}>{t('growl')}</VeitButton>
```

- `cooldownSeconds`: Wartezeit ab dem Einblenden und nach jedem Klick (außer `preventDefault`); solange gesperrt,
  Beschriftung „Erneut senden (0:42)“ (bei Text als Inhalt; sonst `cooldownLabel(s)`). Ein neuer Wert startet neu,
  `0` beendet. Nicht mit `asChild`.
- `pressed`: `aria-pressed` und gedrückt-Optik (`secondary`/`ghost` getönt, `primary` mit Ring). Link-Knöpfe weiter
  über `asChild`.

## VeitPasswordField: Stärke und Regeln (`@veit/react-controls`)

```tsx
import { PASSWORD_MIN_LENGTH } from '@veit/react-auth';
<VeitPasswordField … policy={{ minLength: PASSWORD_MIN_LENGTH }} />
// oder mit Prüfung des Servers:
<VeitPasswordField … strength={{ score: 3, label: t('strong'), rules: [{ label: t('min10'), ok: true }, …] }} />
```

- Unter dem Feld: vier Segmente (1 rot, 2 Warnung, 3 Info, 4 Erfolg), „Passwortstärke: Stark“, Regelliste mit
  Häkchen (zweispaltig).
- `policy` rechnet selbst (`veitPasswordStrengthFor`: Länge und Zeichenarten, Regel „Mindestens 10 Zeichen“);
  `strength` von außen hat Vorrang (z. B. zxcvbn/Datenlecks vom Server).
- Absenden erst bei erfüllten Regeln: solange eine Regel offen ist, setzt das Feld `setCustomValidity` mit der ersten
  offenen Regel und `aria-invalid`; die native Formularprüfung verhindert das Absenden. Für Knöpfe außerhalb eines
  Formulars: `veitPasswordRulesMet(strength)`.
- Ohne `strength`/`policy` unverändert (Anmeldung).

## VeitConfirmDialog: `confirmText` (`@veit/react-dialog`)

```tsx
<VeitConfirmDialog open={open} onClose={close} destructive title={t('deleteAccount')} message={t('deleteWarning')}
  confirmLabel={t('delete')} cancelLabel={t('cancel')} onConfirm={deleteAccount}
  confirmText={{ label: t('typeEmail', { email }), expected: email, caseInsensitive: true }} />
```

Bestätigen ist erst aktiv, wenn die Eingabe passt (`veitConfirmTextMatches`: Rand-Leerraum zählt nicht, optional ohne
Groß/Klein). Enter im Feld bestätigt. Die Eingabe wird bei jedem Öffnen geleert.

## VeitTabbedOverlayEditDialog (`@veit/react-controls`, Grundform in `@veit/react-dialog`)

Neu: `footerProps` (`deleteAction`, `saveRequiresDirty`, `saveDisabled`, `leading`), `size` (`sm|lg`), `variant`
(`responsive|centered`), `tabs[].invalid` (roter Punkt, Screenreader „enthält Fehler“; `texts`/`locale`). Die Reiter
stehen fest unter dem Titel (`subheader`) und gehen mit Pfeiltasten, Pos1/Ende.

**Gemessene Reiter:** Hosts importieren den Dialog aus `@veit/react-controls`. Dort setzt er die `VeitTabBar` ein
(eine Zeile, Überlauf in „Mehr“, auf kompaktem Container als Sheet; Reiter mit `invalid` mit rotem Punkt als
`badge`). Gleiche Props wie in `@veit/react-dialog`. Die Grundform in `@veit/react-dialog` hat nur eine waagrecht
scrollende Zeile und einen Slot `renderTabs(slot)` (`tabs`, `activeTab`, `onTabChange`, `ariaLabel`, `panelId`,
`locale`, `texts`; Reiter-Ids `veitTabbedEditDialogTabId(panelId, id)`), den react-controls füllt: react-dialog kann
`VeitTabBar` nicht importieren, weil react-controls von react-dialog abhängt. Der Slot ist kein Einstellknopf für
Hosts (Grundregel 6).

```tsx
<VeitTabbedOverlayEditDialog binding={binding} title={t('editBot')} … tabs={[
  { id: 'general', label: t('general'), invalid: !name },
  { id: 'voice', label: t('voice') },
]} activeTab={tab} onTabChange={setTab}
  footerProps={{ deleteAction: { ariaLabel: t('delete'), onDelete, confirm } }}>
  …
</VeitTabbedOverlayEditDialog>
```

## VeitOptionPickerDialog: `anchor`, `description`, Eintrag mit Beschreibung (`@veit/react-dialog`)

```tsx
<VeitOptionPickerDialog … anchor={{ x: event.clientX, y: event.clientY }} description={t('insertHere')} />
<VeitOptionPickerDialog … anchor={buttonElement} />
```

Mit `anchor` erscheint die Auswahl als Popover an der Klickstelle bzw. unter dem Element (oben, wenn unten kein Platz
ist; immer ganz im Fenster, `resolveVeitAnchoredPosition`), mit durchsichtigem Hintergrund und ohne Fußzeile; Escape,
Klick daneben oder das X schließen. Verlauf (Zurück schließt) und Fokusfalle wie bei jedem `VeitDialog`, der dafür
`anchor` bekommen hat.

| Breite des Fensters (Container des Dialogs) | Darstellung mit `anchor` |
|---|---|
| ab 700 px (mittel, breit) | Popover an der Stelle, ohne Fußzeile |
| unter 700 px (kompakt) | Sheet von unten mit Fußzeile „Schließen“ und Wischen zum Schließen, wie ohne `anchor` |

Der Dialog liegt in `document.body`; gemessen wird deshalb die Breite des Fensters (`ResizeObserver` am
Wurzelelement), mit 8 px Hysterese wie die Containerstufen (`veitAnchoredAsSheet`, `VEIT_ANCHORED_SHEET_BELOW_PX`).
Die Grenze ist eine eigene Konstante, weil `@veit/react-dialog` nicht von `@veit/react-controls` abhängt; ein Test in
`@veit/react-controls` prüft, dass sie gleich `VEIT_CONTAINER_STAGE_MEDIUM_PX` ist. Die Sheet-Form selbst folgt der
Grenze von `VeitDialog variant="responsive"` (640 px); zwischen 640 und 700 px erscheint die Auswahl deshalb
zentriert statt als Sheet.

### Eintrag mit Beschreibung

```tsx
<VeitOptionPickerDialog<CaptureKind>
  title={t('captureReceipt')}
  items={[
    { value: 'photo', label: t('takePhoto'), description: t('takePhotoHint'), icon: <Camera className="size-4" /> },
    { value: 'file', label: t('uploadFile'), description: t('uploadFileHint'), icon: <Upload className="size-4" /> },
  ]}
  value={null}
  onSelect={pick}
  …
/>
```

`description` je Eintrag steht als zweite, gedämpfte Zeile unter der Beschriftung (einzeilig, gekürzt). So wird die
Auswahl zum Aktions-Sheet („Beleg erfassen“: Foto, Datei, Ausgangsrechnung …), ohne eigenes Sheet im Host.

