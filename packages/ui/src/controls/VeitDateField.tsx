import { X } from 'lucide-react-native';
import { useId, useState } from 'react';
import { SPACE, TARGET } from '../core/theme.js';
import { useVeitTexts, useVeitTheme } from '../core/VeitUiProvider.js';
import { localDay, localTime } from '../logic/dateInput.js';
import { VeitIconButton } from './VeitButton.js';
import type { VeitDateFieldProps, VeitDateTimeFieldProps } from './VeitDateField.types.js';
import { VeitFieldBox, VeitFormRow } from './VeitField.js';

function PickerField({ type, label, labelHidden, hint, error, disabled, value, onChange, clearable, min, max }: VeitDateFieldProps & { type: 'date' | 'time' | 'datetime-local' }) {
  const { colors, scheme, fontFamily } = useVeitTheme();
  const texts = useVeitTexts();
  const hintId = useId();
  const [focused, setFocused] = useState(false);
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <VeitFormRow label={labelHidden ? undefined : label} hint={hint} error={error} hintId={hintId}>
      <VeitFieldBox focused={focused} error={!!error} disabled={disabled}>
        <input
          type={type}
          aria-label={label}
          aria-describedby={error || hint ? hintId : undefined}
          aria-invalid={error ? true : undefined}
          disabled={disabled}
          value={typed ?? value}
          min={min}
          max={max}
          onChange={({ target }) => {
            // Halb getippte Werte sind leer; ohne sie zu merken, spränge die Eingabe zurück.
            setTyped(target.value);
            if (target.value) onChange(target.value);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            if (typed === '' && clearable) onChange('');
            setTyped(null);
          }}
          style={{ flex: 1, minWidth: 0, minHeight: TARGET, boxSizing: 'border-box', padding: `${SPACE[2]}px ${SPACE[3]}px`, border: 0, outline: 'none', background: 'transparent', color: colors.foreground, colorScheme: scheme, fontSize: 16, fontFamily }}
        />
        {clearable && value && !disabled ? <VeitIconButton icon={X} label={texts.clear} onPress={() => onChange('')} /> : null}
      </VeitFieldBox>
    </VeitFormRow>
  );
}

/** Ein Tag ohne Uhrzeit. */
export const VeitDateField = (props: VeitDateFieldProps) => <PickerField {...props} type="date" />;
/** Eine Uhrzeit ohne Tag. */
export const VeitTimeField = (props: VeitDateFieldProps) => <PickerField {...props} type="time" />;

/** Ortszeit, wie das Eingabeelement sie schreibt. */
const written = (date: Date) => `${localDay(date)}T${localTime(date)}`;

/** Datum mit Uhrzeit in Ortszeit: die Auswahl des Browsers bzw. von Android. */
export const VeitDateTimeField = ({ value, onChange, min, max, ...field }: VeitDateTimeFieldProps) => (
  <PickerField
    {...field}
    type="datetime-local"
    value={written(value)}
    min={min && written(min)}
    max={max && written(max)}
    onChange={(text) => {
      const next = new Date(text);
      if (!Number.isNaN(next.getTime())) onChange(next);
    }}
  />
);
