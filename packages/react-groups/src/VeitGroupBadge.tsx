import { Fragment, type ReactNode, type RefObject } from 'react';
import { House, Users } from 'lucide-react';
import { useVeitFit, VeitMeasureHost, VeitStatusBadge, veitFitLevels } from '@veit/react-controls';

import { veitGroupPathLevels, type VeitGroupPathSegment } from './veitGroupsLogic.js';
import { veitGroupsTextsFor, type VeitGroupsTexts } from './veitGroupsTexts.js';

export type VeitGroupBadgeProps = {
  /** Name der Gruppe. */
  name: string;
  /** Namen der Vorfahren, oberste Gruppe zuerst (ohne die Gruppe selbst), z. B. aus `veitGroupPath`. */
  path?: readonly string[];
  /** Heimatgruppe eines Eintrags: Haus-Icon statt Personen-Icon, vorgelesen als „Heimatgruppe“. */
  home?: boolean;
  locale?: string;
  texts?: Partial<VeitGroupsTexts>;
  className?: string;
};

const PARTS = ['l0', 'l1', 'l2', 'l3'] as const;
type Part = (typeof PARTS)[number];

function Label({ segments, omitted }: { segments: readonly VeitGroupPathSegment[]; omitted: string }) {
  return (
    <>
      {segments.map((segment, i) => (
        <Fragment key={i}>
          {i > 0 ? (
            <span aria-hidden className="shrink-0 text-muted-foreground">
              ›
            </span>
          ) : null}
          {segment == null ? (
            <span className="shrink-0" title={omitted}>
              …
            </span>
          ) : (
            <span className={i === segments.length - 1 ? 'min-w-0 truncate' : 'shrink-0'}>{segment}</span>
          )}
        </Fragment>
      ))}
    </>
  );
}

function Pill({ children, home, homeLabel }: { children: ReactNode; home: boolean; homeLabel: string }) {
  const icon = home ? <House className="size-3.5 shrink-0" aria-hidden /> : <Users className="size-3.5 shrink-0" aria-hidden />;
  return (
    <VeitStatusBadge variant={home ? 'primary' : 'neutral'} size="md" icon={icon} className="min-w-0 max-w-full">
      {home ? <span className="sr-only">{homeLabel}: </span> : null}
      <span className="flex min-w-0 items-center gap-1">{children}</span>
    </VeitStatusBadge>
  );
}

/**
 * Gruppe als Badge (Personen-Icon und Name). Mit `path` zeigt es den Pfad, so lang er in den Platz passt, und kürzt
 * dann stufenweise (`Verein › … › Kasse`, zuletzt nur `Kasse`, notfalls mit Auslassung); gemessen am Platz, nicht am
 * Viewport. Der volle Pfad steht immer im Tooltip und wird vorgelesen. Mit `path` füllt der Baustein die Breite seines
 * Platzes (die Pille selbst bleibt so breit wie ihr Text).
 */
export function VeitGroupBadge({ name, path, home = false, locale, texts: overrides, className = '' }: VeitGroupBadgeProps) {
  const texts = veitGroupsTextsFor(locale, overrides);
  const names = [...(path ?? []), name];
  const levels = veitGroupPathLevels(names);
  const full = names.join(' › ');
  const measured = levels.length > 1;
  const { level, rootRef, measure } = useVeitFit<Part, number>({
    parts: PARTS,
    resolve: veitFitLevels((m) => levels.map((_, i) => [m.parts[PARTS[i]!]])),
    initial: levels.length - 1,
    deps: [full, home],
  });
  const shown = levels[Math.min(level, levels.length - 1)] ?? [name];

  if (!measured) {
    return (
      <span className={`inline-flex min-w-0 max-w-full ${className}`.trim()} title={full}>
        <Pill home={home} homeLabel={texts.home}>
          <span className="min-w-0 truncate">{name}</span>
        </Pill>
      </span>
    );
  }
  return (
    <span ref={rootRef as RefObject<HTMLSpanElement>} className={`flex w-full min-w-0 ${className}`.trim()} title={full}>
      <span className="sr-only">{full}</span>
      <span aria-hidden className="flex min-w-0 max-w-full">
        <Pill home={home} homeLabel={texts.home}>
          <Label segments={shown} omitted={texts.pathOmitted} />
        </Pill>
      </span>
      <VeitMeasureHost>
        {levels.map((segments, i) => (
          <span key={i} ref={measure(PARTS[i]!)} className="flex w-max">
            <Pill home={home} homeLabel={texts.home}>
              <Label segments={segments} omitted={texts.pathOmitted} />
            </Pill>
          </span>
        ))}
      </VeitMeasureHost>
    </span>
  );
}
