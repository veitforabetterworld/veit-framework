import { useVeitMediaQuery } from '@veit/react-controls';
import { ArrowDown } from 'lucide-react';
import { Children, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

import { useVeitChatRegisterFollow, useVeitChatTexts } from './VeitChat.js';
import { VEIT_CHAT_STICK_INITIAL, veitChatStick, type VeitChatStickEvent } from './veitChatLogic.js';
import type { VeitChatTexts } from './veitChatTexts.js';

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export type VeitChatTranscriptProps = {
  /** Nachrichten, Werkzeugaufrufe, Tipp-Indikator in zeitlicher Reihenfolge (älteste zuerst). */
  children?: ReactNode;
  /** Steht mittig, solange es keine Kinder gibt (meist `VeitChatEmpty`). */
  empty?: ReactNode;
  /** Name des Verlaufs; Standard aus den Texten („Verlauf“). */
  ariaLabel?: string;
  locale?: string;
  texts?: Partial<VeitChatTexts>;
  className?: string;
};

/**
 * Scrollender Verlauf, der am Ende klebt: Wer unten ist, sieht neue Nachrichten und einlaufenden Text sofort. Wer
 * hochgescrollt hat, bleibt stehen; dann erscheint unten „Neue Nachrichten ↓“ und springt ans Ende. Kurze Verläufe
 * stehen unten (nah an der Eingabe). Toleranz fest (`VEIT_CHAT_STICK_TOLERANCE_PX`). `role="log"`.
 */
export function VeitChatTranscript({ children, empty, ariaLabel, locale, texts, className = '' }: VeitChatTranscriptProps) {
  const { texts: t } = useVeitChatTexts(locale, texts);
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const state = useRef(VEIT_CHAT_STICK_INITIAL);
  const [unseen, setUnseen] = useState(false);
  const reducedMotion = useVeitMediaQuery('(prefers-reduced-motion: reduce)');
  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;
  const registerFollow = useVeitChatRegisterFollow();

  const dispatch = useCallback((event: VeitChatStickEvent, smooth = false) => {
    const result = veitChatStick(state.current, event);
    state.current = result.state;
    setUnseen(result.state.unseen);
    const element = scroller.current;
    if (result.scrollToEnd && element) {
      const top = element.scrollHeight;
      if (smooth && !reducedMotionRef.current && typeof element.scrollTo === 'function') {
        element.scrollTo({ top, behavior: 'smooth' });
      } else {
        element.scrollTop = top;
      }
    }
  }, []);

  const follow = useCallback(() => dispatch({ type: 'follow' }, true), [dispatch]);

  useEffect(() => {
    if (!registerFollow) return;
    registerFollow(follow);
    return () => registerFollow(null);
  }, [registerFollow, follow]);

  // Erste Darstellung: am Ende beginnen.
  useIsomorphicLayoutEffect(() => {
    const element = scroller.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, []);

  // Inhalt wächst (neue Nachricht, einlaufender Text) oder die Fläche schrumpft (Tastatur): folgen oder melden.
  useIsomorphicLayoutEffect(() => {
    const element = scroller.current;
    const inner = content.current;
    if (!element || !inner || typeof ResizeObserver === 'undefined') return;
    let lastContent = inner.offsetHeight;
    let lastClient = element.clientHeight;
    let lastChild = inner.lastElementChild;
    let lastChildHeight = lastChild instanceof HTMLElement ? lastChild.offsetHeight : 0;
    const observer = new ResizeObserver(() => {
      const nextContent = inner.offsetHeight;
      const nextClient = element.clientHeight;
      const child = inner.lastElementChild;
      const childHeight = child instanceof HTMLElement ? child.offsetHeight : 0;
      // Neu am Ende: ein anderes letztes Kind oder das letzte ist gewachsen (Text läuft ein).
      const atEnd = child !== lastChild || childHeight > lastChildHeight;
      const grew = nextContent > lastContent || nextClient < lastClient;
      lastContent = nextContent;
      lastClient = nextClient;
      lastChild = child;
      lastChildHeight = childHeight;
      if (grew) dispatch({ type: 'grow', atEnd });
    });
    observer.observe(inner);
    observer.observe(element);
    return () => observer.disconnect();
  }, [dispatch]);

  const onScroll = () => {
    const element = scroller.current;
    if (!element) return;
    dispatch({
      type: 'scroll',
      metrics: { scrollTop: element.scrollTop, scrollHeight: element.scrollHeight, clientHeight: element.clientHeight },
    });
  };
  const onIntent = () => dispatch({ type: 'intent' });

  const isEmpty = Children.count(children) === 0;

  return (
    <div className={`relative flex min-h-0 flex-1 flex-col ${className}`.trim()}>
      <div
        ref={scroller}
        role="log"
        aria-label={ariaLabel ?? t.transcript}
        tabIndex={0}
        onScroll={onScroll}
        onWheel={onIntent}
        onTouchStart={onIntent}
        onKeyDown={onIntent}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <div ref={content} className="flex min-h-full flex-col justify-end px-4 py-4 @stage-medium:px-6">
          {isEmpty && empty ? <div className="flex flex-1 flex-col items-center justify-center">{empty}</div> : children}
        </div>
      </div>
      {unseen ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
          <button
            type="button"
            onClick={follow}
            className="pointer-events-auto inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-sm font-medium text-foreground shadow-lg outline-none transition hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11 motion-reduce:transition-none"
          >
            {t.newMessages}
            <ArrowDown className="size-4" aria-hidden />
          </button>
        </div>
      ) : null}
    </div>
  );
}
