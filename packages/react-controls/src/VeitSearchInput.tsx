import { Search, X } from 'lucide-react';
import { useRef, type KeyboardEvent, type Ref } from 'react';

import { veitFilterBarTextsFor, veitSearchInputClass, type VeitFilterBarTexts } from './veitFilterBarLayout.js';

export type VeitSearchInputTexts = Pick<VeitFilterBarTexts, 'search' | 'clearSearch'>;

export type VeitSearchInputProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** Standard: `placeholder`, sonst `texts.search`. */
  ariaLabel?: string;
  /** Nach dem Leeren (Knopf oder Escape); `onChange('')` kommt immer vorher. */
  onClear?: () => void;
  autoFocus?: boolean;
  /** `md` (Standard, 44 px wie `VeitSelect`) für Seiten und Leisten, `sm` in dichten Zeilen. Auf Touch immer 44 px. */
  size?: 'sm' | 'md';
  id?: string;
  name?: string;
  inputRef?: Ref<HTMLInputElement>;
  locale?: string;
  texts?: Partial<VeitSearchInputTexts>;
  className?: string;
};

const SIZE: Record<NonNullable<VeitSearchInputProps['size']>, string> = {
  sm: 'min-h-8',
  md: 'min-h-11',
};

/**
 * Suchfeld mit Lupe und Leeren-Knopf (Komponentenplan Nr. 11). Der Knopf erscheint nur mit Inhalt; Escape leert
 * ebenfalls. Auf Touch 44 px hoch und 16 px Schrift (kein Zoom auf iOS). Ohne den Browser-eigenen Leeren-Knopf
 * (`role="searchbox"` statt `type="search"`), damit es auf allen Plattformen gleich aussieht.
 */
export function VeitSearchInput({
  value,
  onChange,
  placeholder,
  ariaLabel,
  onClear,
  autoFocus,
  size = 'md',
  id,
  name,
  inputRef,
  locale,
  texts: textsProp,
  className = '',
}: VeitSearchInputProps) {
  const t = { ...veitFilterBarTextsFor(locale), ...textsProp };
  const ownRef = useRef<HTMLInputElement | null>(null);

  const setRef = (el: HTMLInputElement | null) => {
    ownRef.current = el;
    if (typeof inputRef === 'function') inputRef(el);
    else if (inputRef) (inputRef as { current: HTMLInputElement | null }).current = el;
  };

  const clear = () => {
    onChange('');
    onClear?.();
    ownRef.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape' && value !== '') {
      event.preventDefault();
      event.stopPropagation();
      clear();
    }
  };

  return (
    <div className={`relative min-w-0 ${className}`.trim()}>
      <Search
        className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <input
        ref={setRef}
        id={id}
        name={name}
        type="text"
        role="searchbox"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        spellCheck={false}
        autoFocus={autoFocus}
        aria-label={ariaLabel ?? placeholder ?? t.search}
        placeholder={placeholder ?? t.search}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        className={`${veitSearchInputClass(true)} ${SIZE[size]} pr-9 pointer-coarse:min-h-11 pointer-coarse:pr-11 pointer-coarse:text-base`}
      />
      {value !== '' ? (
        <button
          type="button"
          className="absolute top-1/2 right-0.5 flex size-8 -translate-y-1/2 touch-manipulation items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:size-11"
          aria-label={t.clearSearch}
          onClick={clear}
        >
          <X className="size-4" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}
