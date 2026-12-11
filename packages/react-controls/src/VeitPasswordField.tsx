import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type InputHTMLAttributes,
  type Ref,
} from 'react';
import { Check, Circle, Eye, EyeOff } from 'lucide-react';
import { veitInputClass } from './VeitFormPrimitives.js';
import {
  veitPasswordRulesMet,
  veitPasswordStrengthFor,
  type VeitPasswordPolicy,
  type VeitPasswordStrength,
} from './veitFormLogic.js';
import { veitFormTextsFor, type VeitPasswordStrengthTexts } from './veitFormTexts.js';

export type VeitPasswordFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  /** Zugänglicher Name im verborgenen Zustand */
  showPasswordLabel: string;
  /** Zugänglicher Name im sichtbaren Zustand */
  hidePasswordLabel: string;
  /** Steuert Sichtbarkeit von außen (optional). */
  visible?: boolean;
  /** Callback bei Sichtbarkeitswechsel (optional). */
  onVisibleChange?: (visible: boolean) => void;
  /** Zusätzliche Klassen für den äußeren Flex-Wrapper */
  wrapperClassName?: string;
  /** Zusätzliche Klassen für den Umschalt-Button */
  toggleButtonClassName?: string;
  /**
   * Stärke und Regeln von außen (z. B. mit Server-Prüfung). Hat Vorrang vor `policy`. Solange eine Regel nicht erfüllt
   * ist, meldet das Feld sich als ungültig (`setCustomValidity`), ein Formular lässt sich also nicht absenden.
   */
  strength?: VeitPasswordStrength;
  /**
   * Regeln aus der Passwort-Richtlinie (`{ minLength: PASSWORD_MIN_LENGTH }` aus `@veit/react-auth`); das Feld rechnet
   * Stärke und Regeln selbst. Für neue Passwörter, nicht für die Anmeldung.
   */
  policy?: VeitPasswordPolicy;
  locale?: string;
  texts?: Partial<VeitPasswordStrengthTexts>;
};

export const veitPasswordToggleButtonClass =
  'inline-flex shrink-0 items-center justify-center self-stretch rounded-md border border-input bg-background px-2.5 text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50';

const SEGMENT_TONE: Record<1 | 2 | 3 | 4, string> = {
  1: 'bg-destructive',
  2: 'bg-warning',
  3: 'bg-info',
  4: 'bg-success',
};

function assignRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (typeof ref === 'function') ref(value);
  else if (ref) (ref as { current: T | null }).current = value;
}

/** Vier Segmente, Stufenwort und Regelliste unter dem Feld. */
export function VeitPasswordStrengthMeter({
  strength,
  texts,
  id,
}: {
  strength: VeitPasswordStrength;
  texts: VeitPasswordStrengthTexts;
  id?: string;
}) {
  const tone = strength.score > 0 ? SEGMENT_TONE[strength.score as 1 | 2 | 3 | 4] : '';
  return (
    <div id={id} className="flex flex-col gap-1.5">
      <div className="flex gap-1" aria-hidden>
        {[1, 2, 3, 4].map((n) => (
          <span key={n} className={`h-1.5 flex-1 rounded-full ${n <= strength.score ? tone : 'bg-muted'}`} />
        ))}
      </div>
      <span className="text-xs text-muted-foreground">
        {texts.strength}: <b className="font-semibold text-foreground">{strength.label}</b>
      </span>
      {strength.rules.length > 0 ? (
        <ul className="m-0 grid list-none grid-cols-2 gap-x-3 gap-y-1 p-0 text-xs">
          {strength.rules.map((rule) => (
            <li
              key={rule.label}
              className={`flex items-start gap-1.5 ${rule.ok ? 'text-success' : 'text-muted-foreground'}`}
            >
              {rule.ok ? (
                <Check className="mt-px size-3 shrink-0" aria-hidden />
              ) : (
                <Circle className="mt-px size-3 shrink-0" aria-hidden />
              )}
              <span>
                {rule.label}
                <span className="sr-only"> ({rule.ok ? texts.ruleMet : texts.ruleOpen})</span>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export const VeitPasswordField = forwardRef<HTMLInputElement, VeitPasswordFieldProps>(
  function VeitPasswordField(
    {
      showPasswordLabel,
      hidePasswordLabel,
      visible: visibleProp,
      onVisibleChange,
      wrapperClassName = '',
      toggleButtonClassName = '',
      className = veitInputClass,
      disabled,
      strength: strengthProp,
      policy,
      locale,
      texts,
      onChange,
      ...rest
    },
    ref,
  ) {
    const [internalVisible, setInternalVisible] = useState(false);
    const isControlled = visibleProp !== undefined;
    const visible = isControlled ? visibleProp : internalVisible;
    const setVisible = (next: boolean) => {
      if (!isControlled) setInternalVisible(next);
      onVisibleChange?.(next);
    };
    const toggleLabel = visible ? hidePasswordLabel : showPasswordLabel;

    const meterId = useId();
    const inputRef = useRef<HTMLInputElement | null>(null);
    const setRefs = useCallback(
      (el: HTMLInputElement | null) => {
        inputRef.current = el;
        assignRef(ref, el);
      },
      [ref],
    );
    const [typed, setTyped] = useState(() => String(rest.value ?? rest.defaultValue ?? ''));
    const current = rest.value !== undefined ? String(rest.value) : typed;
    const t = { ...veitFormTextsFor(locale).password, ...texts };
    const strength = strengthProp ?? (policy ? veitPasswordStrengthFor(current, policy, t) : undefined);
    const firstOpenRule = strength && !veitPasswordRulesMet(strength) ? strength.rules.find((r) => !r.ok) : undefined;
    const validity = current.length > 0 && firstOpenRule ? firstOpenRule.label : '';

    useEffect(() => {
      inputRef.current?.setCustomValidity(validity);
    }, [validity]);

    const describedBy = [rest['aria-describedby'], strength ? meterId : undefined].filter(Boolean).join(' ') || undefined;

    const row = (
      <div className={`flex min-w-0 gap-2 ${wrapperClassName}`.trim()}>
        <input
          ref={setRefs}
          {...rest}
          aria-describedby={describedBy}
          aria-invalid={rest['aria-invalid'] ?? (validity ? true : undefined)}
          type={visible ? 'text' : 'password'}
          disabled={disabled}
          className={`min-w-0 flex-1 ${className}`.trim()}
          onChange={(event) => {
            setTyped(event.target.value);
            onChange?.(event);
          }}
        />
        <button
          type="button"
          className={`${veitPasswordToggleButtonClass} ${toggleButtonClassName}`.trim()}
          aria-label={toggleLabel}
          title={toggleLabel}
          aria-pressed={visible}
          disabled={disabled}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <Eye className="h-4 w-4 shrink-0" aria-hidden /> : <EyeOff className="h-4 w-4 shrink-0" aria-hidden />}
        </button>
      </div>
    );

    if (!strength) return row;
    return (
      <div className="flex min-w-0 flex-col gap-2">
        {row}
        <VeitPasswordStrengthMeter id={meterId} strength={strength} texts={t} />
      </div>
    );
  },
);
