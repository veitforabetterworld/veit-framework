import { useState } from 'react';
import { View } from 'react-native';
import { SPACE, TARGET } from '../core/theme.js';
import { VeitText } from '../core/VeitText.js';
import { useVeitTexts, useVeitTheme } from '../core/VeitUiProvider.js';
import { useVeitPopup } from '../popup/PopupShell.js';
import { VeitPopup } from '../popup/VeitPopup.js';
import { VeitField, VeitFormRow } from './VeitField.js';
import { VeitPressable } from './VeitPressable.js';

const PALETTE = ['#e11d48', '#dc2626', '#f97316', '#eab308', '#84cc16', '#22c55e', '#14b8a6', '#0ea5e9', '#3b82f6', '#6366f1', '#a855f7', '#ec4899', '#78350f', '#475569', '#000000', '#ffffff'];
const HEX = /^#[0-9a-f]{6}$/i;

/** Farbpunkt vor einem Namen. */
export function VeitColorDot({ color, size = 14 }: { color: string; size?: number }) {
  const { colors } = useVeitTheme();
  return <View aria-hidden style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1, borderColor: colors.border, backgroundColor: color }} />;
}

/** Farbe wählen: aus der Palette oder als `#rrggbb`. */
export function VeitColorField({ label, value, onChange, disabled }: { label: string; value: string; onChange: (hex: string) => void; disabled?: boolean }) {
  const { colors } = useVeitTheme();
  const [open, setOpen] = useState(false);
  return (
    <VeitFormRow label={label}>
      <VeitPressable label={`${label}: ${value}`} expanded={open} disabled={disabled} onPress={() => setOpen(true)} style={{ minHeight: TARGET, paddingHorizontal: SPACE[3], flexDirection: 'row', alignItems: 'center', gap: SPACE[3], borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}>
        <VeitColorDot color={value} size={24} />
        <VeitText style={{ fontSize: 16 }}>{value}</VeitText>
      </VeitPressable>
      <VeitPopup open={open} onClose={() => setOpen(false)} title={label}>
        <Choices value={value} onChange={onChange} />
      </VeitPopup>
    </VeitFormRow>
  );
}

function Choices({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const { colors } = useVeitTheme();
  const { hexColor } = useVeitTexts();
  const { finish } = useVeitPopup();
  const [text, setText] = useState(value);
  const choose = (hex: string) => {
    onChange(hex);
    finish();
  };
  return (
    <>
      <View role="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE[2] }}>
        {PALETTE.map((hex) => {
          const chosen = hex === value.toLowerCase();
          return (
            <VeitPressable key={hex} role="radio" checked={chosen} label={hex} onPress={() => choose(hex)} style={{ width: TARGET, height: TARGET, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: chosen ? colors.primary : 'transparent' }}>
              <VeitColorDot color={hex} size={30} />
            </VeitPressable>
          );
        })}
      </View>
      <VeitField
        label={hexColor}
        value={text}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={7}
        placeholder="#rrggbb"
        onChangeText={(next) => {
          setText(next);
          if (HEX.test(next)) onChange(next.toLowerCase());
        }}
        onSubmitEditing={() => HEX.test(text) && finish()}
      />
    </>
  );
}
