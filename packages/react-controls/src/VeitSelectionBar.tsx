import type { ReactNode } from 'react';
import { X } from 'lucide-react';

import { VeitButton } from './VeitButton.js';
import { VeitIconButton } from './VeitIconButton.js';
import { veitSelectionCountLabel, veitSelectionTextsFor, type VeitSelectionTexts } from './veitSelectionTexts.js';

export type VeitSelectionBarProps = {
  /** Anzahl gewählter Einträge. */
  count: number;
  /** Auswahl beenden (X links). */
  onClear: () => void;
  /** „Alle“ wählen; fehlt oder sind schon alle gewählt, entfällt der Knopf. */
  onSelectAll?: () => void;
  allSelected?: boolean;
  /** Aktionen für die Auswahl (z. B. `VeitButton size="sm"`), rechts; brechen bei Platzmangel in eine eigene Zeile. */
  actions?: ReactNode;
  locale?: string;
  texts?: Partial<VeitSelectionTexts>;
};

/**
 * Leiste einer laufenden Mehrfachauswahl über einer Liste: Beenden, „3 ausgewählt“ (`aria-live`), „Alle“ und die
 * Aktionen. Steht an der Stelle der Filterleiste, solange etwas gewählt ist, und klebt oben am Scroll-Container.
 * Maße fest (44 px hoch).
 */
export function VeitSelectionBar({ count, onClear, onSelectAll, allSelected = false, actions, locale, texts: overrides }: VeitSelectionBarProps) {
  const texts = veitSelectionTextsFor(locale, overrides);
  return (
    <div className="veit-selection-bar sticky top-0 z-10 rounded-lg bg-card">
      <div className="flex flex-wrap items-center gap-2 rounded-lg bg-primary/10 px-1 py-1">
        <VeitIconButton label={texts.clearSelection} icon={<X className="size-4" aria-hidden />} variant="ghost" onClick={onClear} />
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground" aria-live="polite">
          {veitSelectionCountLabel(texts, count)}
        </span>
        {onSelectAll && !allSelected ? (
          <VeitButton type="button" variant="ghost" size="sm" onClick={onSelectAll}>
            {texts.selectAll}
          </VeitButton>
        ) : null}
        {actions ? (
          <div role="group" aria-label={texts.actions} className="flex flex-wrap items-center gap-2">
            {actions}
          </div>
        ) : null}
      </div>
    </div>
  );
}
