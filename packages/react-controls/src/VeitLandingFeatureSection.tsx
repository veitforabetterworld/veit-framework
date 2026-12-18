import type { ReactNode } from 'react';

import { VeitGrid } from './VeitGrid.js';
import { VeitLandingIconBadge, VeitLandingSection, type VeitLandingSectionProps } from './VeitLandingSection.js';
import { VeitPanelCard } from './VeitPanelCard.js';

/** Funktion bzw. Schritt als Karte: Symbol, Titel, Text. */
export type VeitLandingFeature = {
  /** Symbol, z. B. `<Landmark />` aus lucide-react; Größe und Farbe setzt das Framework. */
  icon: ReactNode;
  title: string;
  text: ReactNode;
};

export type VeitLandingFeatureSectionProps = Omit<VeitLandingSectionProps, 'children'> & {
  features: readonly VeitLandingFeature[];
};

function FeatureCards({ items, title, ordered }: { items: readonly VeitLandingFeature[]; title: string; ordered: boolean }) {
  return (
    <VeitGrid item="card" as={ordered ? 'ol' : 'ul'} ariaLabel={title}>
      {items.map((item) => (
        <VeitPanelCard key={item.title} title={item.title} leading={<VeitLandingIconBadge icon={item.icon} round={ordered} />}>
          {/* Als Inhalt statt `description`: die Beschreibung der Karte endet nach zwei Zeilen. */}
          <p className="m-0 text-sm text-muted-foreground">{item.text}</p>
        </VeitPanelCard>
      ))}
    </VeitGrid>
  );
}

/** Abschnitt mit Kopf (optional Foto daneben) und einem Raster aus Funktionskarten. */
export function VeitLandingFeatureSection({ features, ...section }: VeitLandingFeatureSectionProps) {
  return (
    <VeitLandingSection {...section}>
      <FeatureCards items={features} title={section.title} ordered={false} />
    </VeitLandingSection>
  );
}

export type VeitLandingStepsProps = Omit<VeitLandingSectionProps, 'children' | 'photo' | 'photoPosition'> & {
  steps: readonly VeitLandingFeature[];
};

/** Nummerierte Schritte („In wenigen Minuten startklar“) als geordnete Kartenliste mit runden Symbolen. */
export function VeitLandingSteps({ steps, ...section }: VeitLandingStepsProps) {
  return (
    <VeitLandingSection {...section}>
      <FeatureCards items={steps} title={section.title} ordered />
    </VeitLandingSection>
  );
}
