import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { useEffect, useRef, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';

import { useVeitFit } from './useVeitFit.js';
import { VeitButton } from './VeitButton.js';
import { VeitIconButton } from './VeitIconButton.js';
import { VeitMeasureHost } from './VeitMeasureHost.js';
import { veitFitLevels } from './veitFit.js';
import {
  clampVeitScrubberIndex,
  veitScrubberHoldMs,
  veitScrubberIndexAt,
  veitScrubberKey,
  veitScrubberLiveIndex,
  veitScrubberNextIndex,
  veitScrubberPercent,
  veitTimeScrubberTextsFor,
  type VeitTimeFrame,
  type VeitTimeScrubberTexts,
} from './veitTimeScrubberLogic.js';

export type VeitTimeScrubberFormat = (time: VeitTimeFrame['time'], options: { compact: boolean }) => string;

export type VeitTimeScrubberProps = {
  frames: readonly VeitTimeFrame[];
  index: number;
  onIndexChange: (index: number) => void;
  /** Abspielen läuft (der Regler schaltet selbst weiter, Takt fest). Ohne `onPlayingChange` kein Abspiel-Knopf. */
  playing?: boolean;
  onPlayingChange?: (playing: boolean) => void;
  /** Ansicht folgt der Gegenwart (Knopf „Live“ gedrückt). */
  live?: boolean;
  /** Zurück zur Gegenwart; ohne Rückruf kein Live-Knopf. */
  onLive?: () => void;
  /**
   * Zeit als Text, `compact` ohne Datum (z. B. „Mi 14:35“ statt „Mi 10.12. · 14:35“). Der Regler nimmt die lange
   * Form, solange sie passt (Passt-Messung).
   */
  formatTime: VeitTimeScrubberFormat;
  ariaLabel?: string;
  locale?: string;
  texts?: Partial<VeitTimeScrubberTexts>;
  className?: string;
};

const PARTS = ['full', 'short'] as const;
/** 0: lange Zeit · Art, 1: kurze Zeit · Art, 2: kurze Zeit und darunter die Art (beides bleibt sichtbar). */
const resolveLabel = veitFitLevels<(typeof PARTS)[number]>(({ parts }) => [[parts.full], [parts.short]], 2);

const ROUND_BUTTON = 'pointer-coarse:size-11';

/**
 * Zeitregler für Radar- und Temperaturbilder (Komponente 42): Zurück, Abspielen, Weiter, Zeit und Art (Beobachtung
 * oder Vorhersage) immer sichtbar, „Live“; darunter die Spur mit einem Strich je Bild (Vorhersage farbig) und dem
 * Knopf. Tastatur auf der Spur: ←/→, Bild ↑/↓, Pos1/Ende, Leertaste spielt/hält an. Glas-Optik als Overlay auf Karte
 * oder Bühne (`VeitStage` unten Mitte, bis 35 rem breit; kompakt volle Breite über dem Sheet-Peek).
 */
export function VeitTimeScrubber({
  frames,
  index,
  onIndexChange,
  playing = false,
  onPlayingChange,
  live,
  onLive,
  formatTime,
  ariaLabel,
  locale,
  texts,
  className = '',
}: VeitTimeScrubberProps) {
  const t = { ...veitTimeScrubberTextsFor(locale), ...texts };
  const count = frames.length;
  const current = clampVeitScrubberIndex(index, count);
  const frame = frames[current];
  const liveIndex = veitScrubberLiveIndex(frames);
  const dragging = useRef<number | null>(null);
  const { level, rootRef, measure } = useVeitFit({ parts: PARTS, resolve: resolveLabel, initial: 0 });
  const compactLabel = level !== 0;
  const stacked = level === 2;

  const latest = useRef({ onIndexChange, current, count });
  latest.current = { onIndexChange, current, count };

  // Abspielen: nach fester Haltezeit weiter, am Ende länger halten und von vorn.
  useEffect(() => {
    if (!playing || count < 2) return;
    const timer = setTimeout(() => {
      const { onIndexChange: change, current: now, count: n } = latest.current;
      change(veitScrubberNextIndex(now, n));
    }, veitScrubberHoldMs(current, count));
    return () => clearTimeout(timer);
  }, [playing, current, count]);

  const kindLabel = (f: VeitTimeFrame | undefined) => (f?.kind === 'forecast' ? t.forecast : t.observed);
  const labelFor = (f: VeitTimeFrame | undefined, compact: boolean) =>
    f ? `${formatTime(f.time, { compact })} · ${kindLabel(f)}` : '';

  const select = (next: number) => {
    if (playing) onPlayingChange?.(false);
    const clamped = clampVeitScrubberIndex(next, count);
    if (clamped !== current) onIndexChange(clamped);
  };

  const indexFromPointer = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return veitScrubberIndexAt(event.clientX - box.left, box.width, count);
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (count === 0 || (event.pointerType === 'mouse' && event.button !== 0)) return;
    dragging.current = event.pointerId;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Zeiger schon weg.
    }
    event.currentTarget.focus();
    select(indexFromPointer(event));
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (dragging.current !== event.pointerId) return;
    select(indexFromPointer(event));
  };

  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    if (dragging.current === event.pointerId) dragging.current = null;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const action = veitScrubberKey(event.key, current, count);
    if (!action) return;
    event.preventDefault();
    if (action.type === 'toggle') onPlayingChange?.(!playing);
    else select(action.index);
  };

  const first = frames[0];
  const last = frames[count - 1];
  const hasForecast = frames.some((f) => f.kind === 'forecast');
  const showNow = hasForecast && liveIndex >= 0 && liveIndex < count - 1;

  return (
    <div
      role="group"
      aria-label={ariaLabel ?? t.timeline}
      className={`flex w-full max-w-time-scrubber min-w-0 flex-col gap-1.5 rounded-2xl border border-glass-border bg-glass px-2.5 py-2 text-glass-foreground shadow-glass backdrop-blur-glass ${className}`.trim()}
    >
      <div className="flex min-w-0 items-center gap-2">
        <div className="flex shrink-0 items-center gap-0.5">
          <VeitIconButton
            variant="ghost"
            size="sm"
            className={ROUND_BUTTON}
            label={t.previous}
            icon={<ChevronLeft className="size-4" aria-hidden />}
            disabled={current <= 0}
            onClick={() => select(current - 1)}
          />
          {onPlayingChange ? (
            <VeitIconButton
              variant="primary"
              size="sm"
              className={ROUND_BUTTON}
              label={playing ? t.pause : t.play}
              icon={playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
              disabled={count < 2}
              onClick={() => onPlayingChange(!playing)}
            />
          ) : null}
          <VeitIconButton
            variant="ghost"
            size="sm"
            className={ROUND_BUTTON}
            label={t.next}
            icon={<ChevronRight className="size-4" aria-hidden />}
            disabled={current >= count - 1}
            onClick={() => select(current + 1)}
          />
        </div>
        <div ref={rootRef as RefObject<HTMLDivElement | null>} className="min-w-0 flex-1">
          <VeitMeasureHost>
            <span ref={measure('full')} className="w-max whitespace-nowrap text-sm font-semibold">
              {labelFor(frame, false)}
            </span>
            <span ref={measure('short')} className="w-max whitespace-nowrap text-sm font-semibold">
              {labelFor(frame, true)}
            </span>
          </VeitMeasureHost>
          <p
            className={`m-0 flex min-w-0 text-sm font-semibold tabular-nums ${stacked ? 'flex-col leading-tight' : ''}`.trim()}
            aria-live={playing ? 'off' : 'polite'}
          >
            {frame ? (
              <>
                <span className="min-w-0 truncate">{formatTime(frame.time, { compact: compactLabel })}</span>
                {stacked ? (
                  <span className="truncate text-xs font-normal text-glass-muted-foreground">{kindLabel(frame)}</span>
                ) : (
                  <span className="shrink-0 whitespace-pre"> · {kindLabel(frame)}</span>
                )}
              </>
            ) : null}
          </p>
        </div>
        {onLive ? (
          <VeitButton
            variant="secondary"
            size="sm"
            className="shrink-0 pointer-coarse:min-h-11"
            pressed={Boolean(live)}
            onClick={onLive}
          >
            {t.live}
          </VeitButton>
        ) : null}
      </div>
      <div
        role="slider"
        tabIndex={count > 0 ? 0 : -1}
        aria-label={t.timeline}
        aria-valuemin={0}
        aria-valuemax={Math.max(0, count - 1)}
        aria-valuenow={current}
        aria-valuetext={labelFor(frame, false)}
        aria-disabled={count === 0 || undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onKeyDown={onKeyDown}
        className="relative mx-1 cursor-pointer touch-none rounded-md py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:py-3.5"
      >
        <div className="flex h-4 items-end gap-0.5" aria-hidden>
          {frames.map((f, i) => (
            <span
              key={i}
              className={`block h-2 min-w-0 flex-1 rounded-sm ${
                f.kind === 'forecast' ? 'bg-series-forecast/70' : 'bg-glass-muted-foreground/50'
              }`}
            />
          ))}
        </div>
        {count > 0 ? (
          <span
            aria-hidden
            className="pointer-events-none absolute top-1.5 h-5 w-1 -translate-x-1/2 rounded-sm bg-primary ring-4 ring-primary/30 pointer-coarse:top-3"
            style={{ left: `${veitScrubberPercent(current, count)}%` }}
          />
        ) : null}
      </div>
      <div className="flex min-w-0 justify-between gap-2 px-1 text-xs tabular-nums text-glass-muted-foreground" aria-hidden>
        <span className="min-w-0 truncate">{first ? formatTime(first.time, { compact: true }) : null}</span>
        {showNow ? <span className="shrink-0">{t.now}</span> : null}
        <span className="min-w-0 truncate text-right">
          {last ? formatTime(last.time, { compact: true }) : null}
          {last?.kind === 'forecast' ? ` · ${t.forecast}` : null}
        </span>
      </div>
    </div>
  );
}
