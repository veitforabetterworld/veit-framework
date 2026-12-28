import { useId, useState } from 'react';
import { SPACE, TARGET } from '../core/theme.js';
import { useVeitTheme } from '../core/VeitUiProvider.js';
import { VeitFieldBox, VeitFormRow } from './VeitField.js';
import type { VeitDateTimeFieldProps } from './VeitDateTimeField.types.js';

/** Ortszeit, wie das Eingabeelement sie schreibt. */
const written = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

/** Datum mit Uhrzeit in Ortszeit: die Auswahl des Browsers bzw. von Android. */
export function VeitDateTimeField({ label, hint, error, disabled, value, onChange, min, max }: VeitDateTimeFieldProps) {
  const { colors, scheme, fontFamily } = useVeitTheme();
  const hintId = useId();
  const [focused, setFocused] = useState(false);
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <VeitFormRow label={label} hint={hint} error={error} hintId={hintId}>
      <VeitFieldBox focused={focused} error={!!error} disabled={disabled}>
        <input
          type="datetime-local"
          aria-label={label}
          aria-describedby={error || hint ? hintId : undefined}
          aria-invalid={error ? true : undefined}
          disabled={disabled}
          value={typed ?? written(value)}
          min={min && written(min)}
          max={max && written(max)}
          onChange={(event) => {
            const text = event.target.value;
            // Halb getippte Werte sind leer; ohne sie zu merken, spränge die Eingabe zurück.
            setTyped(text);
            const next = new Date(text);
            if (text && !Number.isNaN(next.getTime())) onChange(next);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            setTyped(null);
          }}
          style={{ flex: 1, minWidth: 0, minHeight: TARGET, boxSizing: 'border-box', padding: `${SPACE[2]}px ${SPACE[3]}px`, border: 0, outline: 'none', background: 'transparent', color: colors.foreground, colorScheme: scheme, fontSize: 16, fontFamily }}
        />
      </VeitFieldBox>
    </VeitFormRow>
  );
}
