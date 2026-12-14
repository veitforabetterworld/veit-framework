import type { ReactNode } from 'react';

export type VeitActionGridItem = {
  id: string;
  icon: ReactNode;
  label: string;
  /** Knopf … */
  onClick?: () => void;
  /** … oder Link (`tel:`, `mailto:`, URL). */
  href?: string;
  /** Hervorgehoben (Hauptaktion), höchstens eine. */
  primary?: boolean;
  disabled?: boolean;
};

export type VeitActionGridProps = {
  items: readonly VeitActionGridItem[];
  ariaLabel: string;
  className?: string;
};

const TILE =
  'flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-lg border px-1 py-2 text-center text-xs font-medium no-underline transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

/**
 * Schnellaktionen eines Details (Anrufen, E-Mail, Vorlage senden, Mehr): gleich breite Kacheln mit Icon über dem
 * Wort, in einer Zeile (bis vier). Fehlt das Ziel (`href`/`onClick`) oder ist `disabled`, ist die Kachel gesperrt.
 */
export function VeitActionGrid({ items, ariaLabel, className = '' }: VeitActionGridProps) {
  return (
    <div role="group" aria-label={ariaLabel} className={`grid auto-cols-fr grid-flow-col gap-2 ${className}`.trim()}>
      {items.map((item) => {
        const look = item.primary
          ? 'border-primary bg-primary text-primary-foreground hover:bg-primary/90'
          : 'border-border bg-card text-foreground hover:bg-muted';
        const inactive = item.disabled || (item.href == null && item.onClick == null);
        const body = (
          <>
            <span className="flex size-5 items-center justify-center" aria-hidden>
              {item.icon}
            </span>
            <span className="w-full break-words leading-tight">{item.label}</span>
          </>
        );
        if (item.href != null && !inactive) {
          return (
            <a key={item.id} href={item.href} className={`${TILE} ${look}`}>
              {body}
            </a>
          );
        }
        return (
          <button
            key={item.id}
            type="button"
            disabled={inactive}
            onClick={item.onClick}
            className={`${TILE} ${look} disabled:cursor-not-allowed disabled:opacity-50`}
          >
            {body}
          </button>
        );
      })}
    </div>
  );
}
