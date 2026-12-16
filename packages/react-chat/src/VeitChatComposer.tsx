import { VeitIconButton } from '@veit/react-controls';
import { SendHorizontal } from 'lucide-react';
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';

import { useVeitChatFollow, useVeitChatTexts } from './VeitChat.js';
import { veitChatCanSend, veitChatComposerHeight, veitChatComposerKeyAction } from './veitChatLogic.js';
import type { VeitChatTexts } from './veitChatTexts.js';

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export type VeitChatComposerProps = {
  /**
   * Senden: bekommt den Text (ohne Leerraum am Rand). Danach wird das Feld geleert und der Verlauf springt ans Ende;
   * gibt die Funktion `false` zurück (auch als Promise), bleibt der Text stehen.
   */
  onSend: (text: string) => void | boolean | Promise<void | boolean>;
  /** Gesteuert: Text und Änderung; ohne `value` verwaltet das Feld den Text selbst. */
  value?: string;
  onValueChange?: (value: string) => void;
  /** Vor dem Feld (z. B. Anhängen). */
  leading?: ReactNode;
  /** Zwischen Feld und Senden (z. B. Mikrofon, während der Aufnahme mit Zeitzähler). */
  trailing?: ReactNode;
  /** Platzhalter; Standard aus den Texten. */
  placeholder?: string;
  /** Antwort läuft: Schreiben geht, Senden nicht. */
  busy?: boolean;
  /** Ganz gesperrt (z. B. ohne Rechte). */
  disabled?: boolean;
  /**
   * Es hängt etwas an (Bild, Datei, Sprachnachricht, z. B. in `leading` gewählt): Senden geht dann auch ohne Text,
   * `onSend` bekommt `''`.
   */
  hasAttachment?: boolean;
  ariaLabel?: string;
  locale?: string;
  texts?: Partial<VeitChatTexts>;
  className?: string;
};

/**
 * Eingabe unter dem Verlauf: mehrzeiliges Feld, das bis 5 Zeilen mitwächst (danach scrollt es), Enter sendet,
 * Umschalt+Enter bricht um. Slots `leading`/`trailing` für eigene Knöpfe, Senden ist fest eingebaut (primär). Klebt
 * unten und hält Abstand zum Home-Balken (`safe-area`). Der Ref zeigt auf das Textfeld.
 */
export const VeitChatComposer = forwardRef<HTMLTextAreaElement, VeitChatComposerProps>(function VeitChatComposer(
  {
    onSend,
    value,
    onValueChange,
    leading,
    trailing,
    placeholder,
    busy = false,
    disabled = false,
    hasAttachment = false,
    ariaLabel,
    locale,
    texts,
    className = '',
  },
  ref,
) {
  const { texts: t } = useVeitChatTexts(locale, texts);
  const follow = useVeitChatFollow();
  const [ownValue, setOwnValue] = useState('');
  const [sending, setSending] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(ref, () => field.current as HTMLTextAreaElement);

  const text = value ?? ownValue;
  const setText = useCallback(
    (next: string) => {
      if (value === undefined) setOwnValue(next);
      onValueChange?.(next);
    },
    [value, onValueChange],
  );

  const resize = useCallback(() => {
    const element = field.current;
    if (!element || typeof getComputedStyle !== 'function') return;
    const style = getComputedStyle(element);
    const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.5 || 24;
    const paddingBlock = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
    const borderBlock = (parseFloat(style.borderTopWidth) || 0) + (parseFloat(style.borderBottomWidth) || 0);
    element.style.height = 'auto';
    const next = veitChatComposerHeight({ scrollHeight: element.scrollHeight, lineHeight, paddingBlock, borderBlock });
    element.style.height = `${next.height}px`;
    element.style.overflowY = next.overflow ? 'auto' : 'hidden';
  }, []);

  useIsomorphicLayoutEffect(resize, [text, resize]);

  useEffect(() => {
    const element = field.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    let width = element.clientWidth;
    const observer = new ResizeObserver(() => {
      if (element.clientWidth === width) return;
      width = element.clientWidth;
      resize();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [resize]);

  const canSend = veitChatCanSend(text, disabled || busy || sending, hasAttachment);

  const send = async () => {
    if (!canSend) return;
    const trimmed = text.trim();
    setSending(true);
    try {
      const result = await onSend(trimmed);
      if (result === false) return;
      setText('');
      follow();
    } finally {
      setSending(false);
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void send();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    const action = veitChatComposerKeyAction({
      key: event.key,
      shiftKey: event.shiftKey,
      altKey: event.altKey,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      isComposing: event.nativeEvent.isComposing,
    });
    if (action !== 'send') return;
    event.preventDefault();
    void send();
  };

  return (
    <div className={`sticky bottom-0 z-10 shrink-0 px-3 pt-1 pb-chat-composer @stage-medium:px-6 ${className}`.trim()}>
      <form
        onSubmit={onSubmit}
        className="flex items-end gap-1.5 rounded-2xl border border-border bg-card p-1.5 transition-shadow focus-within:ring-2 focus-within:ring-ring motion-reduce:transition-none"
      >
        {leading ? <div className="flex shrink-0 items-center gap-1">{leading}</div> : null}
        <textarea
          ref={field}
          rows={1}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
          disabled={disabled}
          placeholder={placeholder ?? t.composerPlaceholder}
          aria-label={ariaLabel ?? t.composerLabel}
          enterKeyHint="send"
          className="min-w-0 flex-1 resize-none border-0 bg-transparent px-2 py-2.5 text-sm leading-6 text-foreground outline-none placeholder:text-muted-foreground disabled:opacity-50 pointer-coarse:text-base"
        />
        {trailing ? <div className="flex shrink-0 items-center gap-1">{trailing}</div> : null}
        <VeitIconButton type="submit" variant="primary" label={t.send} icon={<SendHorizontal className="size-5" aria-hidden />} disabled={!canSend} />
      </form>
    </div>
  );
});
