import { Check, Copy } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { VeitButton } from './VeitButton.js';
import {
  VEIT_CODE_BLOCK_COPIED_MS,
  veitCodeBlockTextsFor,
  veitScrollEdges,
  type VeitCodeBlockTexts,
} from './veitCodeBlockLogic.js';

export type VeitCodeBlockProps = {
  /** Überschrift über dem Code (z. B. „Anfrage mit curl“); auch Name der scrollbaren Fläche. */
  label: string;
  code: string;
  /** Sprache als kleine Marke (z. B. `bash`, `json`); keine Hervorhebung. */
  language?: string;
  /** Kopieren-Knopf (Standard an, immer sichtbar). */
  copy?: boolean;
  locale?: string;
  texts?: Partial<VeitCodeBlockTexts>;
  className?: string;
};

type CopyState = 'idle' | 'copied' | 'failed';

/**
 * Code zum Lesen und Kopieren: Kopf mit Titel, Sprache und Kopieren (immer sichtbar), darunter der Code waagrecht
 * scrollbar mit Randschatten, wo noch Code verborgen ist. Zeilen werden nicht umgebrochen. Kein eigener Rahmen
 * (Grundregel 2), nur eine ruhige Fläche.
 */
export function VeitCodeBlock({ label, code, language, copy = true, locale, texts, className = '' }: VeitCodeBlockProps) {
  const t = { ...veitCodeBlockTextsFor(locale), ...texts };
  const scroller = useRef<HTMLPreElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });
  const [copyState, setCopyState] = useState<CopyState>('idle');

  const measure = useCallback(() => {
    const element = scroller.current;
    if (!element) return;
    const next = veitScrollEdges(element);
    setEdges((prev) => (prev.start === next.start && prev.end === next.end ? prev : next));
  }, []);

  useEffect(() => {
    measure();
    const element = scroller.current;
    if (!element || typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [measure, code]);

  useEffect(() => {
    if (copyState === 'idle') return;
    const timer = setTimeout(() => setCopyState('idle'), VEIT_CODE_BLOCK_COPIED_MS);
    return () => clearTimeout(timer);
  }, [copyState]);

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  };

  const copyLabel = copyState === 'copied' ? t.copied : copyState === 'failed' ? t.copyFailed : t.copy;

  return (
    <figure className={`m-0 flex min-w-0 flex-col overflow-hidden rounded-lg bg-muted ${className}`.trim()}>
      <figcaption className="flex min-h-11 items-center gap-2 py-1 pl-3 pr-1">
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{label}</span>
        {language && (
          <span className="shrink-0 font-mono text-xs uppercase text-muted-foreground">{language}</span>
        )}
        {copy && (
          <VeitButton variant="ghost" size="sm" className="shrink-0 gap-1.5" onClick={() => void onCopy()}>
            {copyState === 'copied' ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
            <span aria-live="polite">{copyLabel}</span>
          </VeitButton>
        )}
      </figcaption>
      <div className="relative min-w-0">
        <pre
          ref={scroller}
          tabIndex={0}
          role="region"
          aria-label={label}
          data-language={language}
          onScroll={measure}
          className="m-0 overflow-x-auto px-3 pb-3 font-mono text-sm leading-relaxed text-foreground outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <code>{code}</code>
        </pre>
        <span
          aria-hidden
          className={`pointer-events-none absolute inset-y-0 left-0 w-6 bg-linear-to-r from-muted to-transparent transition-opacity motion-reduce:transition-none ${edges.start ? 'opacity-100' : 'opacity-0'}`}
        />
        <span
          aria-hidden
          className={`pointer-events-none absolute inset-y-0 right-0 w-6 bg-linear-to-l from-muted to-transparent transition-opacity motion-reduce:transition-none ${edges.end ? 'opacity-100' : 'opacity-0'}`}
        />
      </div>
    </figure>
  );
}
