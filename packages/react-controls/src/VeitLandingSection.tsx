import { useId, type ReactNode } from 'react';

import { VeitGrid } from './VeitGrid.js';
import { veitLandingTextOrderClass, type VeitLandingPhotoPosition } from './veitLandingLogic.js';
import { VeitPage } from './VeitPage.js';

/** Foto der Startseite: Quelle und Alternativtext (Pflicht, die Fotos tragen Inhalt). */
export type VeitLandingPhotoSource = { src: string; alt: string };

export type VeitLandingPhotoProps = VeitLandingPhotoSource & {
  /** Sofort laden (Foto im Hero, über dem Falz); sonst `loading="lazy"`. */
  priority?: boolean;
};

/** Echtes Foto im Rahmen der Startseite (Hero und Abschnitte); Seitenverhältnis 3:2. */
export function VeitLandingPhoto({ src, alt, priority = false }: VeitLandingPhotoProps) {
  return (
    <img
      src={src}
      alt={alt}
      width={1024}
      height={682}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      className="veit-landing-photo h-auto w-full rounded-2xl border border-border object-cover shadow-lg"
    />
  );
}

/** Stichpunkt mit Symbol (Hero, Fotogeschichten). */
export type VeitLandingPoint = {
  /** Symbol, z. B. `<Layers />` aus lucide-react; Größe und Farbe setzt das Framework. */
  icon: ReactNode;
  text: ReactNode;
};

/** Stichpunkte mit Symbol in der Markenfarbe. */
export function VeitLandingPoints({ points }: { points: readonly VeitLandingPoint[] }) {
  return (
    <ul className="veit-landing-points m-0 flex list-none flex-col gap-3 p-0">
      {points.map((point, index) => (
        <li key={index} className="flex items-start gap-3">
          <span className="mt-0.5 flex shrink-0 text-primary *:size-5" aria-hidden>
            {point.icon}
          </span>
          <span>{point.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** Fläche mit Symbol in der Markenfarbe vor Karten: eckig für Funktionen, rund für Schritte. */
export function VeitLandingIconBadge({ icon, round = false }: { icon: ReactNode; round?: boolean }) {
  return (
    <span
      className={`flex size-10 items-center justify-center bg-primary/10 text-primary *:size-5 ${round ? 'rounded-full' : 'rounded-lg'}`}
      aria-hidden
    >
      {icon}
    </span>
  );
}

export type VeitLandingSectionProps = {
  /** Anker für Menü-Links (`#finanzen`); der Abschnitt hält beim Springen Abstand zur Kopfzeile. */
  id?: string;
  /** Kleine Rubrik über dem Titel. */
  kicker?: ReactNode;
  /** Titel (`h2`); benennt auch die Liste darunter. */
  title: string;
  /** Ein, zwei Sätze unter dem Titel. */
  lead?: ReactNode;
  /** Foto neben dem Kopf; ohne Foto steht der Kopf allein über dem Inhalt. */
  photo?: VeitLandingPhotoSource;
  /** Seite des Fotos ab Stufe mittel (`end` = rechts, Standard). */
  photoPosition?: VeitLandingPhotoPosition;
  children?: ReactNode;
};

/**
 * Abschnitt der Startseite: Rubrik, Titel, Unterzeile, optional ein Foto daneben, darunter beliebiger Inhalt (Karten,
 * Preise …). Grundlage von `VeitLandingFeatureSection`, `VeitLandingSteps` und `VeitLandingPhotoStories`.
 */
export function VeitLandingSection({ id, kicker, title, lead, photo, photoPosition = 'end', children }: VeitLandingSectionProps) {
  const headingId = useId();
  const heading = (
    <div className={`flex flex-col justify-center ${photo ? veitLandingTextOrderClass(photoPosition) : ''}`}>
      {kicker ? <p className="m-0 mb-1 text-sm font-semibold uppercase tracking-wide text-primary">{kicker}</p> : null}
      <h2 id={headingId} className="m-0 font-display text-2xl font-semibold">
        {title}
      </h2>
      {lead ? <p className="m-0 mt-1 text-muted-foreground">{lead}</p> : null}
    </div>
  );
  return (
    <section id={id} className="veit-landing-section scroll-mt-20" aria-labelledby={headingId}>
      <VeitPage width="wide">
        <div className={children ? (photo ? 'mb-8' : 'mb-6') : undefined}>
          {photo ? (
            <VeitGrid item="companion">
              {heading}
              <VeitLandingPhoto src={photo.src} alt={photo.alt} />
            </VeitGrid>
          ) : (
            heading
          )}
        </div>
        {children}
      </VeitPage>
    </section>
  );
}
