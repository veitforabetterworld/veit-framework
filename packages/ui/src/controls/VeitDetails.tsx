import type { ReactNode } from 'react';
import { View } from 'react-native';
import { SPACE } from '../core/theme.js';
import { useVeitStage } from '../core/VeitStage.js';
import { VeitText } from '../core/VeitText.js';
import { useVeitTheme } from '../core/VeitUiProvider.js';

/** Angaben zum Lesen: links die Bezeichnung, rechts der Wert, auf dem Handy darunter. Leere Werte fallen weg. */
export function VeitDetails({ items }: { items: readonly { label: string; value: ReactNode }[] }) {
  const { colors } = useVeitTheme();
  const row = useVeitStage() !== 'compact';
  const shown = items.filter(({ value }) => value != null && value !== '' && value !== false);
  return (
    <View>
      {shown.map(({ label, value }, index) => (
        <View key={label} style={{ flexDirection: row ? 'row' : 'column', gap: row ? SPACE[4] : 2, paddingVertical: SPACE[2], borderTopWidth: index > 0 ? 1 : 0, borderColor: colors.border }}>
          <View style={row ? { width: 180, paddingTop: 2 } : null}>
            <VeitText variant="small" tone="muted">
              {label}
            </VeitText>
          </View>
          <View style={row ? { flex: 1, minWidth: 0 } : null}>{typeof value === 'string' || typeof value === 'number' ? <VeitText selectable>{value}</VeitText> : value}</View>
        </View>
      ))}
    </View>
  );
}
