import { createContext, useCallback, useContext, useMemo, useRef, type ReactNode } from 'react';

import { veitChatTextsFor, type VeitChatTexts } from './veitChatTexts.js';

type VeitChatContextValue = {
  locale: string | undefined;
  texts: VeitChatTexts;
  /** Verlauf meldet hier, wie er ans Ende springt. */
  registerFollow: (follow: (() => void) | null) => void;
  /** Ans Ende springen (z. B. nach dem Senden). */
  follow: () => void;
};

const VeitChatContext = createContext<VeitChatContextValue | null>(null);

/** Sprache und Texte der Teile: eigene Props vor `VeitChat`, sonst Standard (de). */
export function useVeitChatTexts(locale?: string, texts?: Partial<VeitChatTexts>): { locale: string | undefined; texts: VeitChatTexts } {
  const context = useContext(VeitChatContext);
  const resolvedLocale = locale ?? context?.locale;
  const base = locale != null || !context ? veitChatTextsFor(resolvedLocale) : context.texts;
  return { locale: resolvedLocale, texts: texts ? { ...base, ...texts } : base };
}

/** Ans Ende des Verlaufs im selben `VeitChat` springen; außerhalb eines `VeitChat` tut es nichts. */
export function useVeitChatFollow(): () => void {
  return useContext(VeitChatContext)?.follow ?? noop;
}

/** Für `VeitChatTranscript`: Sprung-Funktion beim umgebenden `VeitChat` anmelden. */
export function useVeitChatRegisterFollow(): ((follow: (() => void) | null) => void) | null {
  return useContext(VeitChatContext)?.registerFollow ?? null;
}

function noop() {}

export type VeitChatProps = {
  /** Meist `VeitChatTranscript` und darunter `VeitChatComposer`. */
  children: ReactNode;
  /** Sprache für Texte, Zahlen und Zeiten aller Teile; Standard `de`. */
  locale?: string;
  /** Eigene Texte für alle Teile (einzelne Schlüssel genügen). */
  texts?: Partial<VeitChatTexts>;
  ariaLabel?: string;
  className?: string;
};

/**
 * Rahmen eines Chats: füllt die Höhe des Elternteils, der Verlauf scrollt, die Eingabe steht unten. Verbindet die Teile:
 * Senden im `VeitChatComposer` springt im `VeitChatTranscript` ans Ende. Misst seinen Container (`@container`) für
 * die Innenabstände; keine eigene Rahmenlinie (steht meist in einem `VeitPanel` oder füllt die Seite).
 */
export function VeitChat({ children, locale, texts, ariaLabel, className = '' }: VeitChatProps) {
  const followRef = useRef<(() => void) | null>(null);
  const registerFollow = useCallback((follow: (() => void) | null) => {
    followRef.current = follow;
  }, []);
  const follow = useCallback(() => followRef.current?.(), []);
  const value = useMemo<VeitChatContextValue>(() => {
    const base = veitChatTextsFor(locale);
    return { locale, texts: texts ? { ...base, ...texts } : base, registerFollow, follow };
  }, [locale, texts, registerFollow, follow]);
  return (
    <VeitChatContext.Provider value={value}>
      <section aria-label={ariaLabel} className={`@container flex h-full min-h-0 min-w-0 flex-col ${className}`.trim()}>
        {children}
      </section>
    </VeitChatContext.Provider>
  );
}
