# Startseite (Landingpage)

Bausteine für die öffentliche Startseite einer App aus `@veit/react-controls`: Hero mit Foto, Abschnitte mit
Funktionskarten, Schritte, Fotogeschichten und ein Abschluss mit Knöpfen. Zuerst genutzt von Plenivo und Mapvesa (dort
lagen sie doppelt als `components/landing/*` bzw. `LandingBlocks.tsx`).

Alle Texte kommen über Props (die App übersetzt), eingebaute Texte gibt es nicht. Farben nur aus den Tokens
(`primary`, `warning`, `card`, `border`, `muted-foreground`), Titel in `font-display`. Abstände, Fotoformat (3:2,
gerundet, Schatten) und das Raster legt das Framework fest. Jeder Abschnitt sitzt in `VeitPage width="wide"`; das
Raster ist `VeitGrid item="companion"` (Text und Foto) bzw. `item="card"` (Karten), kompakt alles untereinander ohne
waagrechtes Scrollen. Symbole (`icon`) sind Elemente wie `<Layers />` aus lucide-react; Größe (20 px) und Farbe setzt
das Framework.

## `VeitLandingHero`

```
[Rubrik]
Titel Akzent                       [Foto]
Beschreibung
• Stichpunkte
[Knöpfe]
[footer]
```

| Prop | |
|---|---|
| `eyebrow` | kleine Zeile über dem Titel |
| `title`, `titleAccent` | Titel (`h1`, `VeitPageHeader size="display"`); `titleAccent` folgt mit Leerzeichen in der Markenfarbe |
| `description` | Text unter dem Titel |
| `points` | `{ icon, text }[]`, Hauptargumente |
| `actions` | Knöpfe, nebeneinander mit Umbruch |
| `footer` | unter den Knöpfen, z. B. Logos von Referenzkunden |
| `photo` | `{ src, alt }`, lädt sofort (`loading="eager"`) |

Hinter dem Inhalt liegt ein ruhender Farbschein (Primär- und Warnfarbe, 10 %), seitlich abgeschnitten.

## `VeitLandingSection`

Grundlage der anderen Abschnitte und frei für eigenen Inhalt (z. B. Preise): `id` (Anker für Menü-Links, hält Abstand
zur Kopfzeile), `kicker`, `title` (`h2`, Text; benennt auch die Liste darunter), `lead`, `photo` neben dem Kopf,
`photoPosition` (`end` rechts, Standard; `start` links, ab Stufe mittel), `children`.

```tsx
<VeitLandingSection id="pricing" title={t('pricing')}>
  <PlanCards />
</VeitLandingSection>
```

## `VeitLandingFeatureSection` und `VeitLandingSteps`

Abschnitt mit Kopf und Karten (`VeitPanelCard`, Symbol auf getönter Fläche, Text ungekürzt). Props wie
`VeitLandingSection` (ohne `children`) plus `features: { icon, title, text }[]`. `VeitLandingSteps` nimmt `steps`
statt `features`, ohne Foto, als geordnete Liste (`ol`) mit runden Symbolen.

```tsx
<VeitLandingFeatureSection
  id="signs"
  kicker={t('signs_kicker')}
  title={t('signs_title')}
  lead={t('signs_sub')}
  photo={{ src: signPlanPhoto, alt: t('signs_photo_alt') }}
  photoPosition="start"
  features={[{ icon: <Signpost />, title: t('posts_title'), text: t('posts_desc') }]}
/>
```

## `VeitLandingPhotoStories`

Fotos aus dem echten Einsatz: Kopf wie `VeitLandingSection`, dazu `stories: { photo, title, text?, points? }[]`. Das
Foto wechselt die Seite (erste Geschichte links, `veitLandingStoryPhotoPosition`), Stichpunkte mit Haken.

## `VeitLandingCallToAction`

Abschluss als hervorgehobene Karte, mittig: `title` (`h2`), `text`, `actions`, optional `id`.

## Kleine Teile

- `VeitLandingPhoto` (`src`, `alt`, `priority`): Foto im Rahmen der Startseite, 3:2.
- `VeitLandingPoints` (`points`): Stichpunkte mit Symbol in der Markenfarbe.
- `VeitLandingIconBadge` (`icon`, `round`): getönte Fläche mit Symbol vor Karten.
- Reine Logik in `veitLandingLogic.ts` (Tests in `veitLandingLogic.test.ts`).
