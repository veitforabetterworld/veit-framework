import type { ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';
import { SPACE, withAlpha } from '../core/theme.js';
import { VeitText, type VeitTextTone } from '../core/VeitText.js';
import { useVeitTheme } from '../core/VeitUiProvider.js';
import { VeitPressable } from './VeitPressable.js';

/** Kennzahl, im `VeitGrid`; mit `onPress` ein Filter (`pressed`) oder ein Weg zu den Einzelheiten. */
export function VeitStat({ label, value, hint, tone, pressed, onPress, children }: { label: string; value: string; hint?: string; tone?: VeitTextTone; pressed?: boolean; onPress?: () => void; children?: ReactNode }) {
  const { colors, radius } = useVeitTheme();
  const box: ViewStyle = { flexGrow: 1, padding: SPACE[3], gap: 2, borderRadius: radius + 4, borderWidth: 1, borderColor: pressed ? colors.primary : colors.border, backgroundColor: pressed ? withAlpha(colors.primary, 0.1) : colors.card };
  const content = (
    <>
      <VeitText variant="small" tone="muted">
        {label}
      </VeitText>
      <VeitText variant="heading" tone={tone} style={{ fontVariant: ['tabular-nums'] }}>
        {value}
      </VeitText>
      {hint ? (
        <VeitText variant="small" tone="muted">
          {hint}
        </VeitText>
      ) : null}
      {children}
    </>
  );
  return onPress ? (
    <VeitPressable pressed={pressed} onPress={onPress} style={box}>
      {content}
    </VeitPressable>
  ) : (
    <View style={box}>{content}</View>
  );
}
