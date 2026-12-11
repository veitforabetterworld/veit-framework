import { VeitAlert } from './VeitAlert.js';
import { VeitButton } from './VeitButton.js';
import { VeitSpinner } from './VeitSpinner.js';
import { useVeitInfiniteScroll, type UseVeitInfiniteScrollOptions } from './useVeitInfiniteScroll.js';
import { veitLoadMoreTextsFor, type VeitLoadMoreTexts } from './veitInfiniteScroll.js';

export type VeitLoadMoreProps = Omit<UseVeitInfiniteScrollOptions, 'failed'> & {
  /** Fehler des letzten Nachladens (Text); zeigt eine Meldung mit „Erneut versuchen“ und hält das Nachladen an. */
  error?: string | null;
  /** Hinweis, wenn alles geladen ist; weglassen, wenn die Liste nur eine Seite hatte. */
  endLabel?: string;
  locale?: string;
  texts?: Partial<VeitLoadMoreTexts>;
};

/**
 * Ende einer endlos scrollenden Liste: unsichtbarer Sentinel, Ladeanzeige beim Nachladen, Fehler mit „Erneut
 * versuchen“ und ein dezenter Hinweis am Ende. Ohne IntersectionObserver erscheint stattdessen „Mehr laden“.
 */
export function VeitLoadMore({ error = null, endLabel, locale, texts, ...options }: VeitLoadMoreProps) {
  const t = { ...veitLoadMoreTextsFor(locale), ...texts };
  const { sentinelRef, supported } = useVeitInfiniteScroll({ ...options, failed: error !== null });
  const { hasMore, busy, onMore } = options;

  return (
    <div className="flex flex-col items-center gap-3">
      <div ref={sentinelRef} className="h-px w-full" aria-hidden />
      {busy && <VeitSpinner label={t.loading} />}
      {error !== null && !busy && (
        <VeitAlert
          className="w-full"
          action={
            <VeitButton variant="secondary" size="sm" onClick={onMore}>
              {t.retry}
            </VeitButton>
          }
        >
          {error}
        </VeitAlert>
      )}
      {!supported && hasMore && !busy && error === null && (
        <VeitButton variant="secondary" onClick={onMore}>
          {t.loadMore}
        </VeitButton>
      )}
      {!hasMore && endLabel && <p className="m-0 text-sm text-muted-foreground">{endLabel}</p>}
    </div>
  );
}
