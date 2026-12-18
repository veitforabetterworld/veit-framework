import { useId, type ReactNode } from 'react';

import { VeitPage } from './VeitPage.js';

export type VeitLandingCallToActionProps = {
  id?: string;
  /** Titel (`h2`). */
  title: ReactNode;
  text?: ReactNode;
  /** Knöpfe, mittig nebeneinander mit Umbruch. */
  actions: ReactNode;
};

/** Abschluss der Startseite: hervorgehobene Karte mit Titel, Text und Knöpfen, mittig. */
export function VeitLandingCallToAction({ id, title, text, actions }: VeitLandingCallToActionProps) {
  const headingId = useId();
  return (
    <section id={id} className="veit-landing-cta scroll-mt-20" aria-labelledby={headingId}>
      <VeitPage width="wide">
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-border bg-card p-6 text-center text-card-foreground shadow-lg @stage-medium:p-8">
          <h2 id={headingId} className="m-0 font-display text-2xl font-semibold">
            {title}
          </h2>
          {text ? <p className="m-0 max-w-prose text-muted-foreground">{text}</p> : null}
          <div className="flex flex-wrap justify-center gap-3">{actions}</div>
        </div>
      </VeitPage>
    </section>
  );
}
