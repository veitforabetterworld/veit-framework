import { CircleCheck } from 'lucide-react';
import type { ReactNode } from 'react';

import { VeitGrid } from './VeitGrid.js';
import { veitLandingStoryPhotoPosition, veitLandingTextOrderClass } from './veitLandingLogic.js';
import { VeitLandingPhoto, VeitLandingPoints, VeitLandingSection, type VeitLandingPhotoSource, type VeitLandingSectionProps } from './VeitLandingSection.js';

/** Eine Fotogeschichte: Foto aus dem echten Einsatz, Titel, Text und Stichpunkte mit Haken. */
export type VeitLandingStory = {
  photo: VeitLandingPhotoSource;
  title: string;
  text?: ReactNode;
  points?: readonly ReactNode[];
};

export type VeitLandingPhotoStoriesProps = Omit<VeitLandingSectionProps, 'children' | 'photo' | 'photoPosition'> & {
  stories: readonly VeitLandingStory[];
};

/** Fotos aus dem Alltag, abwechselnd links und rechts vom Text (kompakt untereinander). */
export function VeitLandingPhotoStories({ stories, ...section }: VeitLandingPhotoStoriesProps) {
  return (
    <VeitLandingSection {...section}>
      <div className="flex flex-col gap-12">
        {stories.map((story, index) => (
          <VeitGrid key={story.title} item="companion">
            <div className={`flex flex-col justify-center gap-4 ${veitLandingTextOrderClass(veitLandingStoryPhotoPosition(index))}`}>
              <h3 className="m-0 font-display text-xl font-semibold">{story.title}</h3>
              {story.text ? <p className="m-0 text-muted-foreground">{story.text}</p> : null}
              {story.points?.length ? (
                <VeitLandingPoints points={story.points.map((text) => ({ icon: <CircleCheck />, text }))} />
              ) : null}
            </div>
            <VeitLandingPhoto src={story.photo.src} alt={story.photo.alt} />
          </VeitGrid>
        ))}
      </div>
    </VeitLandingSection>
  );
}
