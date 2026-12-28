import { Minus, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { SPACE } from '../core/theme.js';
import { VeitText } from '../core/VeitText.js';
import { useVeitUiLocale } from '../core/VeitUiProvider.js';
import { numberFromInput, numberToInput, steppedNumber } from '../logic/numberInput.js';
import { VeitIconButton } from './VeitButton.js';
import { VeitField, type VeitFieldProps } from './VeitField.js';

export type VeitNumberFieldProps = Pick<VeitFieldProps, 'label' | 'labelHidden' | 'hint' | 'error' | 'disabled'> & {
  value: number;
  /** Nur mit gültigen Werten; beim Verlassen steht wieder der letzte davon da. */
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  /** Zeigt Knöpfe für weniger und mehr. */
  step?: number;
  /** Hinter der Zahl, z. B. `m`. */
  unit?: string;
};

/** Zahlenfeld mit Komma oder Punkt, je nach Sprache. */
export function VeitNumberField({ value, onChange, min = -Infinity, max = Infinity, step, unit, ...field }: VeitNumberFieldProps) {
  const locale = useVeitUiLocale();
  const [typed, setTyped] = useState<string | null>(null);
  const change = (direction: 1 | -1) => {
    setTyped(null);
    onChange(steppedNumber(value, step!, direction, min, max));
  };
  return (
    <VeitField
      {...field}
      value={typed ?? numberToInput(value, locale)}
      inputMode={min < 0 ? undefined : 'decimal'}
      keyboardType={min < 0 ? 'numbers-and-punctuation' : 'decimal-pad'}
      selectTextOnFocus
      onChangeText={(text) => {
        setTyped(text);
        const next = numberFromInput(text, min, max);
        if (next !== null && next !== value) onChange(next);
      }}
      onBlur={() => setTyped(null)}
      trailing={
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {unit ? (
            <VeitText tone="muted" style={{ paddingRight: step ? SPACE[1] : SPACE[3] }}>
              {unit}
            </VeitText>
          ) : null}
          {step && !field.disabled ? (
            <>
              <VeitIconButton icon={Minus} label={`${field.label} −`} onPress={() => change(-1)} disabled={value <= min} />
              <VeitIconButton icon={Plus} label={`${field.label} +`} onPress={() => change(1)} disabled={value >= max} />
            </>
          ) : null}
        </View>
      }
    />
  );
}
