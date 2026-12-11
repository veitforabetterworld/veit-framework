import { useCallback, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { Check } from 'lucide-react';
import { useVeitSwipe } from '@veit/react-dnd';
import { useVeitFit } from './useVeitFit.js';
import { VeitMeasureHost } from './VeitMeasureHost.js';
import {
  resolveVeitStepperMode,
  veitStepperFitsBeside,
  veitStepperNeighbours,
  type VeitStepperMode,
} from './veitFormLogic.js';
import { veitFormTextsFor, type VeitStepperTexts } from './veitFormTexts.js';

export type VeitStepperStep<T extends string = string> = {
  id: T;
  label: string;
};

export type VeitStepperProps<T extends string = string> = {
  steps: readonly VeitStepperStep<T>[];
  /** Aktueller Schritt. */
  value: T;
  /** Wechsel per Klick (nur mit `clickable`). */
  onChange?: (id: T) => void;
  /** Erledigte Schritte (Häkchen). Ohne Angabe: alle Schritte vor dem aktuellen. */
  done?: (id: T) => boolean;
  /** Schritte sind Knöpfe (Lampdesigner: freie Wahl wie heute). */
  clickable?: boolean;
  ariaLabel?: string;
  locale?: string;
  texts?: Partial<VeitStepperTexts>;
  className?: string;
};

type StepState = 'done' | 'current' | 'open';

function numberClass(state: StepState): string {
  const base = `flex ${NUMBER_SIZE} items-center justify-center rounded-full border text-xs font-semibold tabular-nums`;
  if (state === 'current') return `${base} border-primary bg-primary text-primary-foreground`;
  if (state === 'done') return `${base} border-primary/40 bg-primary/10 text-primary`;
  return `${base} border-border bg-muted text-muted-foreground`;
}

const FIT_PARTS = ['beside'] as const;

/** Gemeinsame Klassen der Zahl und des Worts, damit Messkopie und sichtbare Zeile gleich breit sind. */
const NUMBER_SIZE = 'size-7 shrink-0';
const LABEL_TEXT = 'text-xs font-medium';
const CELL_PAD = 'px-1';

function barClass(state: StepState): string {
  return `h-1 w-full rounded-full ${state === 'open' ? 'bg-muted' : 'bg-primary'}`;
}

/**
 * Schrittanzeige für Assistenten und den einfachen Editor. Bis 4 Schritte Zahl und Wort je Schritt: nebeneinander,
 * wenn alle Schritte so in die Zeile passen (Passt-Messung wie `VeitHeaderBar`), sonst Wort unter der Zahl. Ab 5
 * Schritten kompakt „2 von 5 · Muster“ mit Fortschrittsbalken.
 *
 * Wischen zwischen den Schritten: siehe {@link VeitStepperSwipeArea}.
 */
export function VeitStepper<T extends string = string>({
  steps,
  value,
  onChange,
  done,
  clickable = false,
  ariaLabel,
  locale,
  texts,
  className = '',
}: VeitStepperProps<T>) {
  const t = { ...veitFormTextsFor(locale).stepper, ...texts };
  const ids = useMemo(() => steps.map((s) => s.id), [steps]);
  const { index } = veitStepperNeighbours(ids, value);
  // Passt-Messung: eine Messkopie mit allen Schritten nebeneinander, jede Spalte so breit wie die breiteste.
  const fit = useVeitFit({
    parts: FIT_PARTS,
    resolve: ({ available, parts }) => veitStepperFitsBeside(parts.beside, available),
    initial: false,
  });
  const mode: VeitStepperMode = resolveVeitStepperMode(steps.length, fit.level);
  const stateOf = (id: T, i: number): StepState => {
    if (id === value) return 'current';
    const isDone = done ? done(id) : i < index;
    return isDone ? 'done' : 'open';
  };

  if (mode === 'compact') {
    const current = steps[index];
    return (
      <nav
        ref={fit.rootRef as RefObject<HTMLElement>}
        aria-label={ariaLabel ?? t.steps}
        className={`flex min-w-0 flex-col gap-1.5 ${className}`.trim()}
      >
        <p className="m-0 min-w-0 truncate text-sm" aria-current="step">
          <span className="font-semibold tabular-nums text-foreground">{t.progress(index + 1, steps.length)}</span>
          {current ? <span className="text-muted-foreground"> · {current.label}</span> : null}
        </p>
        <ol className="m-0 flex list-none gap-1 p-0" aria-hidden>
          {steps.map((step, i) => (
            <li key={step.id} className="min-w-0 flex-1">
              <span className={`block ${barClass(stateOf(step.id, i))}`} />
            </li>
          ))}
        </ol>
      </nav>
    );
  }

  const interactive = clickable && onChange != null;
  return (
    <nav ref={fit.rootRef as RefObject<HTMLElement>} aria-label={ariaLabel ?? t.steps} className={`min-w-0 ${className}`.trim()}>
      <VeitMeasureHost>
        <ol ref={fit.measure('beside')} className="m-0 inline-grid w-max list-none auto-cols-fr grid-flow-col gap-1 p-0">
          {steps.map((step) => (
            <li key={step.id} className={`flex items-center gap-1.5 ${CELL_PAD}`}>
              <span className={NUMBER_SIZE} />
              <span className={`whitespace-nowrap ${LABEL_TEXT}`}>{step.label}</span>
            </li>
          ))}
        </ol>
      </VeitMeasureHost>
      <ol className="m-0 grid list-none auto-cols-fr grid-flow-col gap-1 p-0">
        {steps.map((step, i) => {
          const state = stateOf(step.id, i);
          const content: ReactNode = (
            <>
              <span
                className={`flex min-w-0 items-center justify-center gap-1.5 ${mode === 'below' ? 'flex-col' : 'flex-row'}`}
              >
                <span className={numberClass(state)} aria-hidden>
                  {state === 'done' ? <Check className="size-3.5" /> : i + 1}
                </span>
                <span
                  className={`min-w-0 max-w-full truncate ${LABEL_TEXT} ${
                    state === 'open' ? 'text-muted-foreground' : 'text-foreground'
                  }`}
                >
                  {step.label}
                  {state === 'done' ? <span className="sr-only"> ({t.done})</span> : null}
                </span>
              </span>
              <span className={barClass(state)} aria-hidden />
            </>
          );
          const cellClass = `flex w-full min-w-0 flex-col items-stretch gap-1.5 rounded-lg ${CELL_PAD} pt-1`;
          return (
            <li key={step.id} className="min-w-0">
              {interactive ? (
                <button
                  type="button"
                  className={`${cellClass} touch-manipulation transition hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}
                  aria-current={state === 'current' ? 'step' : undefined}
                  onClick={() => onChange(step.id)}
                >
                  {content}
                </button>
              ) : (
                <span className={cellClass} aria-current={state === 'current' ? 'step' : undefined}>
                  {content}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export type VeitStepperNav = {
  index: number;
  canPrev: boolean;
  canNext: boolean;
  prev: () => void;
  next: () => void;
};

/** Zurück/Weiter für einen Stepper (Aktionsleiste, Tastatur und das Wischen in {@link VeitStepperSwipeArea}). */
export function useVeitStepperNav<T extends string>(
  steps: readonly VeitStepperStep<T>[],
  value: T,
  onChange: (id: T) => void,
): VeitStepperNav {
  const { index, prev, next } = veitStepperNeighbours(
    steps.map((s) => s.id),
    value,
  );
  const goPrev = useCallback(() => {
    if (prev != null) onChange(prev);
  }, [prev, onChange]);
  const goNext = useCallback(() => {
    if (next != null) onChange(next);
  }, [next, onChange]);
  return { index, canPrev: prev != null, canNext: next != null, prev: goPrev, next: goNext };
}

export type VeitStepperSwipeAreaProps<T extends string = string> = {
  steps: readonly VeitStepperStep<T>[];
  value: T;
  onChange: (id: T) => void;
  children: ReactNode;
  className?: string;
};

/**
 * Inhalt der Schritte. Waagrechtes Wischen (Touch/Stift, `useVeitSwipe` aus `@veit/react-dnd`) wechselt zum vorherigen
 * bzw. nächsten Schritt; Schwellen, Gummiband am ersten/letzten Schritt und Rückfederung sind fest im Framework. Die
 * Maus nutzt die Knöpfe. Im `VeitWizardDialog` liegt die Fläche um den Body.
 */
export function VeitStepperSwipeArea<T extends string = string>({
  steps,
  value,
  onChange,
  children,
  className = '',
}: VeitStepperSwipeAreaProps<T>) {
  const ref = useRef<HTMLDivElement>(null);
  const nav = useVeitStepperNav(steps, value, onChange);
  const { bind } = useVeitSwipe({
    ref,
    onPrev: nav.prev,
    onNext: nav.next,
    canPrev: nav.canPrev,
    canNext: nav.canNext,
  });
  const { className: swipeClass, ...handlers } = bind;
  // Waagrecht abschneiden (der Inhalt folgt dem Finger), senkrecht nicht: kein eigener Scroll-Container.
  return (
    <div className={`min-w-0 overflow-x-clip ${className}`.trim()}>
      <div ref={ref} {...handlers} className={`min-w-0 ${swipeClass}`}>
        {children}
      </div>
    </div>
  );
}
