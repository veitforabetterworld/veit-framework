import { useEffect, useState } from 'react';

import { useVeitChatTexts } from './VeitChat.js';
import { VEIT_CHAT_TYPING_STILL_MS, veitChatTypingPhrase } from './veitChatLogic.js';
import type { VeitChatTexts } from './veitChatTexts.js';

export type VeitChatTypingProps = {
  /** Warteansage, z. B. „Einen Moment.“; Standard „Schreibt …“. */
  phrase?: string;
  /** Zweite Ansage, wenn es länger dauert („Ich bin noch dran.“); erscheint nach fester Zeit. */
  stillPhrase?: string;
  locale?: string;
  texts?: Partial<VeitChatTexts>;
  className?: string;
};

const DOT_DELAYS_MS = [0, 160, 320] as const;

/**
 * Tipp-Indikator am Ende des Verlaufs: drei pulsierende Punkte und eine Ansage. Nach `VEIT_CHAT_TYPING_STILL_MS`
 * wechselt die Ansage auf `stillPhrase`. Wird per `role="status"` angesagt; ohne Bewegung bei reduzierter Bewegung.
 */
export function VeitChatTyping({ phrase, stillPhrase, locale, texts, className = '' }: VeitChatTypingProps) {
  const { texts: t } = useVeitChatTexts(locale, texts);
  const [still, setStill] = useState(false);
  useEffect(() => {
    if (!stillPhrase) return;
    const timer = setTimeout(() => setStill(true), VEIT_CHAT_TYPING_STILL_MS);
    return () => clearTimeout(timer);
  }, [stillPhrase]);
  const text = veitChatTypingPhrase(still ? VEIT_CHAT_TYPING_STILL_MS : 0, phrase, stillPhrase, t);

  return (
    <div
      role="status"
      className={`mt-4 flex min-h-8 items-center gap-2 text-sm text-muted-foreground first:mt-0 ${className}`.trim()}
    >
      <span className="inline-flex items-center gap-1" aria-hidden>
        {DOT_DELAYS_MS.map((delay) => (
          <span
            key={delay}
            className="size-1.5 rounded-full bg-primary animate-chat-dot motion-reduce:animate-none"
            style={{ animationDelay: `${delay}ms` }}
          />
        ))}
      </span>
      <span>{text}</span>
    </div>
  );
}
