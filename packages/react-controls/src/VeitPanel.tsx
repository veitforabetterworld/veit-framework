import { useId, type ReactNode } from 'react';

import { VeitHead } from './VeitHead.js';
import { useVeitSectionBack, VeitSectionBackProvider } from './VeitSectionBack.js';
import { VeitFrameProvider } from './veitFrame.js';

export type VeitPanelTone = 'default' | 'info' | 'danger';

/** Rand und Fläche je Ton. `danger`: Gefahrenzone, Rand und Icon in `--destructive`, Fläche leicht getönt. */
const TONE_CARD: Record<VeitPanelTone, string> = {
  default: 'card',
  info: 'card border-primary/30 bg-tone-info-surface',
  danger: 'card border-destructive/45 bg-tone-danger-surface',
};

const TONE_LEADING: Record<VeitPanelTone, string> = {
  default: 'text-primary',
  info: 'text-primary',
  danger: 'text-destructive',
};

export type VeitPanelProps = {
  children?: ReactNode;
  /** Mit Titel bekommt das Panel einen Kopf; ohne bleibt es eine reine Fläche (`.card`). */
  title?: ReactNode;
  description?: ReactNode;
  /** Icon vor dem Titel (in der Farbe des Tons). */
  leading?: ReactNode;
  /** Zahl neben dem Titel (`VeitCountBadge`), z. B. Anzahl der Einträge. */
  count?: number;
  /** Neben dem Titel, z. B. ein `VeitStatusBadge`. */
  badge?: ReactNode;
  /** Knöpfe rechts neben dem Titel; passen sie nicht daneben, stehen sie darunter. */
  actions?: ReactNode;
  /** Ebene der Überschrift (Standard 2). */
  headingLevel?: 2 | 3 | 4;
  id?: string;
  /** Benennt das Panel; Standard ist die eigene Überschrift. */
  'aria-labelledby'?: string;
  tone?: VeitPanelTone;
  /** `none`: Inhalt bündig am Rand (Tabellen, Listen); der Kopf behält seinen Abstand. */
  padding?: 'default' | 'none';
  className?: string;
  as?: 'section' | 'div' | 'aside' | 'ul' | 'li';
};

/**
 * Fläche für einen Abschnitt, optional mit Kopf (Komponentenplan 3): Icon, Titel, Zähler, Badge, Beschreibung und
 * Aktionen, die rechts neben dem Titel stehen, wenn sie passen, sonst darunter (gemessen, keine Breakpoints). Was im
 * Panel steht (Tabelle, Liste, Leerzustand), zeichnet keinen eigenen Rahmen.
 */
export function VeitPanel({
  children,
  title,
  description,
  leading,
  count,
  badge,
  actions,
  headingLevel = 2,
  id,
  'aria-labelledby': labelledBy,
  tone = 'default',
  padding = 'default',
  className = '',
  as: Tag = 'section',
}: VeitPanelProps) {
  const autoId = useId();
  const hasTitle = title != null && title !== false && title !== '';
  const headingId = hasTitle ? (id ? `${id}-title` : `${autoId}-title`) : undefined;
  const flush = padding === 'none';
  // Erster Panel eines Abschnitts in `VeitSectionLayout` (hub, kompakt): „Zurück zur Übersicht“ vor dem Titel.
  const sectionBack = useVeitSectionBack(hasTitle);
  const shownLeading =
    sectionBack != null && leading != null ? (
      <span className="inline-flex items-center gap-2">
        {sectionBack}
        {leading}
      </span>
    ) : (
      (sectionBack ?? leading)
    );

  return (
    <Tag
      id={id}
      aria-labelledby={labelledBy ?? headingId}
      className={`${TONE_CARD[tone]} ${flush ? 'p-0' : ''} ${className}`.replace(/\s+/g, ' ').trim()}
    >
      {hasTitle ? (
        <VeitHead
          level={headingLevel}
          size={{ kind: 'panel' }}
          headingId={headingId}
          title={title}
          description={description}
          leading={shownLeading}
          count={count}
          badge={badge}
          actions={actions}
          leadingClassName={TONE_LEADING[tone]}
          className={flush ? 'p-4 pb-3' : 'mb-3'}
        />
      ) : null}
      {/* Eine Rahmenebene: Tabelle, Liste und Leerzustand im Panel zeichnen keinen eigenen Rahmen. */}
      <VeitSectionBackProvider value={null}>
        <VeitFrameProvider>{children}</VeitFrameProvider>
      </VeitSectionBackProvider>
    </Tag>
  );
}
