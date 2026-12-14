import { CircleAlert, CircleCheck, Lock } from 'lucide-react';
import { Children, Fragment, isValidElement, type ReactNode, type RefObject } from 'react';

import { useVeitFit } from './useVeitFit.js';
import { useVeitKnownStage } from './useVeitKnownStage.js';
import { veitEmptyStateSmall } from './veitCompact.js';
import { VeitMeasureHost } from './VeitMeasureHost.js';
import { veitFitLevels } from './veitFit.js';
import { useVeitInFrame } from './veitFrame.js';

/** Bedeutung des Leerzustands: leer, geschafft, Fehler, kein Zugriff. */
export type VeitEmptyStateTone = 'neutral' | 'success' | 'error' | 'locked';

/**
 * `plain`: frei auf der Seite; `framed`: mit gestricheltem Rahmen (im `VeitPanel` ohne, eine Rahmenebene);
 * `embedded`: knapp in einer Liste oder einem Panel (ersetzt scanGut `EmptyHint`).
 */
export type VeitEmptyStateVariant = 'plain' | 'framed' | 'embedded';

export type VeitEmptyStateProps = {
  title: ReactNode;
  description?: ReactNode;
  tone?: VeitEmptyStateTone;
  /** Eigenes Icon; ohne Angabe bringen `success`, `error` und `locked` ihr Standard-Icon mit. */
  icon?: ReactNode;
  /** Bild oder Illustration statt Icon (z. B. eine Lampe auf der Bühne). */
  media?: ReactNode;
  /** Aktionen (Knöpfe, Links): nebeneinander, wenn sie passen, sonst gestapelt in voller Breite. */
  actions?: ReactNode;
  /** @deprecated `actions` nehmen. Eine Aktion; steht vor `actions`. */
  action?: ReactNode;
  variant?: VeitEmptyStateVariant;
  /** @deprecated `variant="embedded"` nehmen. */
  embedded?: boolean;
  size?: 'sm' | 'md';
  className?: string;
  /** BEM root prefix for host CSS (default `veit-empty`). */
  bemPrefix?: string;
};

const TONE_ICON: Record<VeitEmptyStateTone, ReactNode> = {
  neutral: null,
  success: <CircleCheck />,
  error: <CircleAlert />,
  locked: <Lock />,
};

const TONE_CLASS: Record<VeitEmptyStateTone, string> = {
  neutral: 'bg-muted text-muted-foreground',
  success: 'bg-success/15 text-success',
  error: 'bg-destructive/15 text-destructive',
  locked: 'bg-muted text-foreground',
};

const PARTS = ['actions'] as const;
// Stufe 0: Aktionen nebeneinander; sonst 1: gestapelt in voller Breite.
const resolveActions = veitFitLevels<(typeof PARTS)[number]>(({ parts }) => [[parts.actions]], 1);

/** Aktionen als Liste (Fragmente aufgelöst), damit jede gestapelt die volle Breite bekommt. */
function actionList(action: ReactNode, actions: ReactNode): ReactNode[] {
  const flat = (node: ReactNode): ReactNode[] =>
    Children.toArray(node).flatMap((child) =>
      isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment ? flat(child.props.children) : [child],
    );
  return [...flat(action), ...flat(actions)];
}

/**
 * Leer-, Erfolgs-, Fehler- oder Kein-Zugriff-Zustand, mittig: Icon oder Bild, Titel, Text, Aktionen. Die Aktionen
 * stehen nebeneinander, solange sie in die Breite passen (Passt-Messung), sonst untereinander in voller Breite. Auf
 * kompakter Stufe (bekannt aus `VeitPage`, `VeitToolShell`, `VeitWorkspace`) immer in der kleinen Form.
 * Hosts dürfen `bemPrefix` setzen (z. B. `sg-empty`), um vorhandene Selektoren zu behalten.
 */
export function VeitEmptyState({
  title,
  description,
  tone = 'neutral',
  icon,
  media,
  actions,
  action,
  variant: variantProp,
  embedded,
  size = 'md',
  className = '',
  bemPrefix = 'veit-empty',
}: VeitEmptyStateProps) {
  const variant: VeitEmptyStateVariant = variantProp ?? (embedded ? 'embedded' : 'plain');
  const inFrame = useVeitInFrame();
  const framed = variant === 'framed' && !inFrame;
  // Auf bekannter kompakter Stufe (Hauptspalte einer Seite, Werkzeugrahmen) wie `size="sm"`.
  const small = veitEmptyStateSmall({ size, embedded: variant === 'embedded', stage: useVeitKnownStage() });
  const list = actionList(action, actions);
  const { level, rootRef, measure } = useVeitFit({ parts: PARTS, resolve: resolveActions, initial: 0 });
  const stacked = level === 1;
  const shownIcon = icon ?? TONE_ICON[tone];

  const pad = variant === 'embedded' ? 'px-3 py-4' : small ? 'px-4 py-6' : 'px-4 py-10';
  const frame = framed ? 'rounded-lg border border-dashed border-border' : '';
  return (
    <div
      ref={rootRef as RefObject<HTMLDivElement>}
      className={`${bemPrefix} ${bemPrefix}--${tone} ${bemPrefix}--${variant}${embedded ? ` ${bemPrefix}--embedded` : ''} flex flex-col items-center text-center ${small ? 'gap-1.5' : 'gap-2'} ${pad} ${frame} ${className}`.trim()}
      role={tone === 'error' ? 'alert' : 'status'}
    >
      {media ? (
        <div className={`${bemPrefix}__media mb-2 flex max-w-full justify-center`}>{media}</div>
      ) : shownIcon ? (
        <div
          className={`${bemPrefix}__icon mb-1 flex items-center justify-center rounded-full ${small ? 'size-10 *:size-5' : 'size-12 *:size-6'} ${TONE_CLASS[tone]}`}
          aria-hidden
        >
          {shownIcon}
        </div>
      ) : null}
      <p className={`${bemPrefix}__title m-0 font-medium text-foreground ${small ? 'text-sm' : 'text-base'}`}>{title}</p>
      {description ? (
        <p className={`${bemPrefix}__text m-0 max-w-prose text-sm text-muted-foreground`}>{description}</p>
      ) : null}
      {list.length > 0 ? (
        <>
          <VeitMeasureHost>
            <div ref={measure('actions')} className="flex w-max flex-row gap-2">
              {list}
            </div>
          </VeitMeasureHost>
          <div
            className={`${bemPrefix}__action ${bemPrefix}__actions mt-2 flex gap-2 ${
              stacked ? 'w-full flex-col items-stretch *:w-full' : 'flex-row flex-wrap items-center justify-center'
            }`}
          >
            {list}
          </div>
        </>
      ) : null}
    </div>
  );
}
