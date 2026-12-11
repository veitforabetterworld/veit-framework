import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Check, Minus } from 'lucide-react';

export type VeitCheckboxProps = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** Sichtbare Beschriftung; darf Links enthalten (z. B. Datenschutz). Ohne `label` ist `ariaLabel` Pflicht. */
  label?: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  /** Teilweise gewählt (z. B. „alle“ in einer Tabelle); `checked` bleibt dabei `false`. */
  indeterminate?: boolean;
  /** Für Formulare mit nativer Prüfung (Einwilligung). */
  required?: boolean;
  name?: string;
  id?: string;
  ariaLabel?: string;
  className?: string;
};

/**
 * Kontrollkästchen mit echtem `<input type="checkbox">` (Formular, Tastatur, Screenreader). Die ganze Zeile ist
 * anklickbar; auf Touch mindestens 44 px hoch.
 */
export function VeitCheckbox({
  checked,
  onCheckedChange,
  label,
  description,
  disabled = false,
  indeterminate = false,
  required,
  name,
  id,
  ariaLabel,
  className = '',
}: VeitCheckboxProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const descriptionId = description != null ? `${inputId}-description` : undefined;
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);

  const on = checked || indeterminate;
  const box = (
    <span className="relative flex size-5 shrink-0">
      <input
        ref={ref}
        id={inputId}
        type="checkbox"
        name={name}
        checked={checked}
        required={required}
        disabled={disabled}
        aria-label={label == null ? ariaLabel : undefined}
        aria-describedby={descriptionId}
        onChange={(event) => onCheckedChange(event.target.checked)}
        className="peer absolute inset-0 m-0 cursor-pointer opacity-0 disabled:cursor-not-allowed"
      />
      <span
        aria-hidden
        className={`pointer-events-none flex size-5 items-center justify-center rounded-md border-2 transition peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background ${
          on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background'
        } ${disabled ? 'opacity-50' : ''}`.trim()}
      >
        {indeterminate ? <Minus className="size-3.5" strokeWidth={3} /> : checked ? <Check className="size-3.5" strokeWidth={3} /> : null}
      </span>
    </span>
  );

  if (label == null) {
    return <span className={`inline-flex ${className}`.trim()}>{box}</span>;
  }
  return (
    <div className={`flex min-h-11 items-start gap-2.5 py-1 ${className}`.trim()}>
      <span className="flex h-6 items-center">{box}</span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <label
          htmlFor={inputId}
          className={`text-sm text-foreground ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
        >
          {label}
        </label>
        {description != null ? (
          <span id={descriptionId} className="text-xs text-muted-foreground">
            {description}
          </span>
        ) : null}
      </span>
    </div>
  );
}
