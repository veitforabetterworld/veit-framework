import type { ReactNode } from 'react';

import { VeitGrid } from './VeitGrid.js';
import { VeitLandingPhoto, VeitLandingPoints, type VeitLandingPhotoSource, type VeitLandingPoint } from './VeitLandingSection.js';
import { VeitPage } from './VeitPage.js';
import { VeitPageHeader } from './VeitPageHeader.js';

export type VeitLandingHeroProps = {
  /** Kleine Zeile über dem Titel (Vertrauenszeile, Rubrik). */
  eyebrow?: ReactNode;
  /** Titel (`h1`, groß in der Schrift der Marke). */
  title: ReactNode;
  /** Zweiter Teil des Titels in der Markenfarbe, mit Leerzeichen angehängt. */
  titleAccent?: ReactNode;
  /** Kurzer Text unter dem Titel. */
  description?: ReactNode;
  /** Hauptargumente als Stichpunkte mit Symbol. */
  points?: readonly VeitLandingPoint[];
  /** Knöpfe (Registrieren, Anmelden …), nebeneinander mit Umbruch. */
  actions?: ReactNode;
  /** Unter den Knöpfen, z. B. Logos von Referenzkunden. */
  footer?: ReactNode;
  /** Foto neben dem Text (kompakt darunter); lädt sofort. */
  photo: VeitLandingPhotoSource;
};

/**
 * Hero der Startseite: Rubrik, großer Titel, Text, Stichpunkte, Knöpfe und ein Foto, hinter dem Inhalt ein ruhender
 * Farbschein (kein Parallax, nur seitlich abgeschnitten, läuft nach unten weich in den nächsten Abschnitt aus).
 */
export function VeitLandingHero({ eyebrow, title, titleAccent, description, points, actions, footer, photo }: VeitLandingHeroProps) {
  return (
    <div className="veit-landing-hero relative isolate overflow-x-clip">
      <div aria-hidden className="pointer-events-none absolute -top-24 right-0 -z-10 size-96 rounded-full bg-primary/10 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -left-24 top-1/2 -z-10 size-72 rounded-full bg-warning/10 blur-3xl" />
      <VeitPage width="wide">
        <VeitGrid item="companion">
          <div className="flex min-w-0 flex-col justify-center gap-6">
            <VeitPageHeader
              size="display"
              eyebrow={eyebrow}
              title={
                titleAccent ? (
                  <>
                    {title} <span className="text-primary">{titleAccent}</span>
                  </>
                ) : (
                  title
                )
              }
            />
            {/* Eigene Zeile statt `description` des Seitenkopfs: der kürzt am Handy auf zwei Zeilen, die Einleitung soll ganz stehen. */}
            {description != null && description !== false ? <p className="text-base text-muted-foreground">{description}</p> : null}
            {points?.length ? <VeitLandingPoints points={points} /> : null}
            {actions ? <div className="flex flex-wrap gap-3">{actions}</div> : null}
            {footer}
          </div>
          <VeitLandingPhoto src={photo.src} alt={photo.alt} priority />
        </VeitGrid>
      </VeitPage>
    </div>
  );
}
