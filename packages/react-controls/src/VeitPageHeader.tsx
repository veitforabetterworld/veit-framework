import { ChevronLeft } from 'lucide-react';
import { useRef, type MouseEvent, type ReactNode } from 'react';

import { useVeitContainerStage, useVeitContainerStageContext } from './useVeitContainerStage.js';
import { VeitHead } from './VeitHead.js';
import { resolveVeitBreadcrumbs, type VeitBreadcrumb } from './veitHeadLayout.js';
import type { VeitMenuNavigate } from './VeitMenuBar.js';
import { veitPageTextsFor, type VeitPageTexts } from './veitPageTexts.js';

export type VeitPageHeaderSize = 'default' | 'display';

export type VeitPageHeaderProps = {
  title: ReactNode;
  /** Text unter dem Titel. */
  description?: ReactNode;
  /** @deprecated Alias für `description` (eine Version lang). */
  subtitle?: ReactNode;
  /** Vor dem Titel, z. B. ein Zurück-Knopf oder Icon. */
  leading?: ReactNode;
  /** Knöpfe rechts neben dem Titel; passen sie nicht daneben, stehen sie darunter. */
  actions?: ReactNode;
  /** @deprecated Alias für `actions` (eine Version lang). */
  trailing?: ReactNode;
  /** Kleine Zeile über dem Titel (Rubrik), in Großbuchstaben. */
  eyebrow?: ReactNode;
  /** Übergeordnete Seiten, von oben nach unten; die aktuelle Seite ist der Titel. */
  breadcrumbs?: readonly VeitBreadcrumb[];
  /** `display`: großer Titel (Hero) in der Schrift der Marke, 30/42/54 px nach Containerstufe. */
  size?: VeitPageHeaderSize;
  /** Neben dem Titel, z. B. ein `VeitStatusBadge`. */
  badge?: ReactNode;
  /** Zahl neben dem Titel (`VeitCountBadge`). */
  count?: number;
  /** Navigation der Brotkrumen ohne Seitenwechsel, z. B. `useVeitNavigate()` aus `@veit/react-navigation`. */
  onNavigate?: VeitMenuNavigate;
  /** Sprache der eingebauten Texte (`de`, `en`, `de-DE` …). */
  locale?: string;
  texts?: Partial<VeitPageTexts>;
  className?: string;
};

function isPlainClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

function CrumbLink({ crumb, onNavigate, children }: { crumb: VeitBreadcrumb; onNavigate?: VeitMenuNavigate; children: ReactNode }) {
  return (
    <a
      href={crumb.to}
      onClick={(event) => {
        if (onNavigate && isPlainClick(event)) {
          event.preventDefault();
          onNavigate(crumb.to);
        }
      }}
      className="inline-flex min-w-0 items-center gap-1 rounded-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring pointer-coarse:min-h-11"
    >
      {children}
    </a>
  );
}

/**
 * Seitenkopf: Brotkrumen, Rubrik, Titel (`h1`) mit Icon, Zähler und Badge, Beschreibung und Aktionen. Aktionen stehen
 * rechts, wenn sie neben die Titelzeile passen, sonst darunter (Passt-Messung). Brotkrumen und die `display`-Größe
 * folgen der Containerstufe (`VeitContainerStageProvider` von `VeitPage`, sonst eigene Messung).
 */
export function VeitPageHeader({
  title,
  description,
  subtitle,
  leading,
  actions,
  trailing,
  eyebrow,
  breadcrumbs,
  size = 'default',
  badge,
  count,
  onNavigate,
  locale,
  texts,
  className = '',
}: VeitPageHeaderProps) {
  const t = { ...veitPageTextsFor(locale), ...texts };
  const ref = useRef<HTMLElement>(null);
  const inherited = useVeitContainerStageContext();
  const measured = useVeitContainerStage(inherited == null ? ref : null);
  const stage = inherited ?? measured;
  const crumbs = resolveVeitBreadcrumbs(breadcrumbs, stage);

  return (
    <header ref={ref} className={`flex min-w-0 flex-col gap-2 ${className}`.trim()}>
      {crumbs.mode === 'parent' ? (
        <nav aria-label={t.breadcrumbs} className="flex min-w-0 text-sm">
          <CrumbLink crumb={crumbs.parent} onNavigate={onNavigate}>
            <ChevronLeft className="size-4 shrink-0" aria-hidden />
            <span className="truncate">{crumbs.parent.label}</span>
          </CrumbLink>
        </nav>
      ) : null}
      {crumbs.mode === 'chain' ? (
        <nav aria-label={t.breadcrumbs} className="min-w-0 text-sm">
          <ol className="m-0 flex min-w-0 list-none flex-wrap items-center gap-x-1.5 gap-y-1 p-0 text-muted-foreground">
            {crumbs.items.map((crumb) => (
              <li key={crumb.to} className="flex min-w-0 items-center gap-1.5">
                <CrumbLink crumb={crumb} onNavigate={onNavigate}>
                  <span className="truncate">{crumb.label}</span>
                </CrumbLink>
                <span aria-hidden>/</span>
              </li>
            ))}
            {typeof title === 'string' ? (
              <li aria-current="page" className="min-w-0 truncate text-foreground">
                {title}
              </li>
            ) : null}
          </ol>
        </nav>
      ) : null}
      <div className="min-w-0">
        {eyebrow != null ? (
          <div className="mb-2 text-xs font-semibold tracking-wide text-primary uppercase">{eyebrow}</div>
        ) : null}
        <VeitHead
          level={1}
          size={size === 'display' ? { kind: 'display', stage } : { kind: 'page' }}
          title={title}
          description={description ?? subtitle}
          leading={leading}
          badge={badge}
          count={count}
          actions={actions ?? trailing}
        />
      </div>
    </header>
  );
}
