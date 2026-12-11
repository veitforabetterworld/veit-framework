import { Slot } from '@radix-ui/react-slot';
import { forwardRef, useEffect, useState, type ButtonHTMLAttributes, type MouseEvent } from 'react';
import { formatVeitCooldown } from './veitFormLogic.js';
import { veitFormTextsFor } from './veitFormTexts.js';

export type VeitButtonVariant = 'primary' | 'secondary' | 'destructive' | 'ghost';

/** `icon` is a square 44 px button for a single icon; `sm` replaces `className="btn-sm"`. */
export type VeitButtonSize = 'sm' | 'default' | 'lg' | 'icon';

export type VeitButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: VeitButtonVariant;
  size?: VeitButtonSize;
  /** Rendert das Kind (z. B. einen Link) mit den Button-Klassen. */
  asChild?: boolean;
  /**
   * Wartezeit in Sekunden (z. B. „Code erneut senden“). Läuft ab dem Einblenden und nach jedem Klick erneut; solange
   * ist der Knopf gesperrt und zeigt die Restzeit. Eine Änderung des Werts startet sie neu, `0` beendet sie.
   */
  cooldownSeconds?: number;
  /** Beschriftung während der Wartezeit; Standard: Inhalt + „(0:42)“ (nur bei Text als Inhalt). */
  cooldownLabel?: (remainingSeconds: number) => string;
  /** Umschalter: `aria-pressed` und gedrückt-Optik. */
  pressed?: boolean;
  /** Sprache der Standard-Beschriftung während der Wartezeit. */
  locale?: string;
};

/** Pressed look for toggles; via `aria-pressed`, so it also applies with `asChild`. */
const PRESSED = 'aria-pressed:border-primary/40 aria-pressed:bg-primary/10 aria-pressed:text-primary';

const VARIANT: Record<VeitButtonVariant, string> = {
  primary: 'btn btn-primary aria-pressed:ring-2 aria-pressed:ring-ring/40',
  secondary: `btn btn-secondary ${PRESSED}`,
  destructive: 'btn btn-destructive',
  ghost: `btn btn-ghost ${PRESSED}`,
};

const SIZE: Record<VeitButtonSize, string> = {
  sm: 'btn-sm',
  default: '',
  lg: 'btn-lg',
  icon: 'btn-icon',
};

/** The classes of a VeitButton, for elements that can not be one (e.g. a label around a file input). */
export function veitButtonClass(variant: VeitButtonVariant = 'primary', size: VeitButtonSize = 'default'): string {
  return `${VARIANT[variant]} ${SIZE[size]}`.trim();
}

/** Countdown in whole seconds; restarts when `seconds` changes or `restart()` is called. */
function useCooldown(seconds: number | undefined): { remaining: number; restart: () => void } {
  const [endsAt, setEndsAt] = useState<number | null>(() => (seconds && seconds > 0 ? Date.now() + seconds * 1000 : null));
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setEndsAt(seconds && seconds > 0 ? Date.now() + seconds * 1000 : null);
    setNow(Date.now());
  }, [seconds]);

  useEffect(() => {
    if (endsAt == null) return;
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= endsAt) {
        window.clearInterval(id);
        setEndsAt(null);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [endsAt]);

  const remaining = endsAt == null ? 0 : Math.max(0, Math.ceil((endsAt - now) / 1000));
  return {
    remaining,
    restart: () => {
      if (seconds && seconds > 0) {
        setEndsAt(Date.now() + seconds * 1000);
        setNow(Date.now());
      }
    },
  };
}

export const VeitButton = forwardRef<HTMLButtonElement, VeitButtonProps>(function VeitButton(
  {
    variant = 'primary',
    size = 'default',
    className = '',
    type = 'button',
    asChild = false,
    cooldownSeconds,
    cooldownLabel,
    pressed,
    locale,
    disabled,
    onClick,
    children,
    ...rest
  },
  ref,
) {
  const Comp = asChild ? Slot : 'button';
  const { remaining, restart } = useCooldown(cooldownSeconds);
  const cooling = remaining > 0;
  let content = children;
  if (cooling && !asChild) {
    if (cooldownLabel) content = cooldownLabel(remaining);
    else if (typeof children === 'string')
      content = veitFormTextsFor(locale).cooldown.label(children, formatVeitCooldown(remaining));
  }
  return (
    <Comp
      ref={ref}
      type={asChild ? undefined : type}
      className={`${veitButtonClass(variant, size)} ${cooling ? 'tabular-nums' : ''} ${className}`.trim()}
      aria-pressed={pressed}
      disabled={disabled || cooling}
      onClick={(event: MouseEvent<HTMLButtonElement>) => {
        onClick?.(event);
        if (!event.defaultPrevented) restart();
      }}
      {...rest}
    >
      {content}
    </Comp>
  );
});
