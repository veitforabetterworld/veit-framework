import { veitPersonInitials } from './personDisplay.js';

/** `sm` 32 px, `md` 40 px (Listen), `lg` 56 px (Kopf eines Details). */
export type VeitAvatarSize = 'sm' | 'md' | 'lg';

const SIZE: Record<VeitAvatarSize, string> = {
  sm: 'size-8 text-xs',
  md: 'size-10 text-sm',
  lg: 'size-14 text-lg',
};

export type VeitAvatarProps = {
  /** Name der Person; daraus entstehen die Initialen (`veitPersonInitials`). */
  name: string;
  size?: VeitAvatarSize;
  className?: string;
};

/**
 * Runder Initialen-Avatar ohne Bild und ohne Klick (rein schmückend, `aria-hidden`; der Name steht daneben).
 * Für Personen mit Bild und Vorschau: `VeitPersonAvatarThumb`.
 */
export function VeitAvatar({ name, size = 'md', className = '' }: VeitAvatarProps) {
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-full bg-primary/12 font-headline font-semibold leading-none text-primary ${SIZE[size]} ${className}`.trim()}
    >
      {veitPersonInitials(name)}
    </span>
  );
}
