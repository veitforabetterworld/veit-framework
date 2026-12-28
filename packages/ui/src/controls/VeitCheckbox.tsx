import { Check } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { SPACE, TARGET } from '../core/theme.js';
import { VeitIcon } from '../core/VeitIcon.js';
import { VeitText } from '../core/VeitText.js';
import { useVeitTheme } from '../core/VeitUiProvider.js';
import { VeitPressable } from './VeitPressable.js';

/** Zeile mit Häkchen für eine Mehrfachauswahl; `trailing` steht daneben und wird nicht mit angetippt. */
export function VeitCheckbox({ label, description, value, onChange, disabled, depth = 0, trailing }: { label: string; description?: string; value: boolean; onChange: (value: boolean) => void; disabled?: boolean; depth?: number; trailing?: ReactNode }) {
  const { colors } = useVeitTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE[2], paddingLeft: depth * SPACE[4] }}>
      <VeitPressable role="checkbox" checked={value} disabled={disabled} label={label} onPress={() => onChange(!value)} style={{ flex: 1, minWidth: 0, minHeight: TARGET, flexDirection: 'row', alignItems: 'center', gap: SPACE[3] }}>
        <View style={{ width: 22, height: 22, borderRadius: 5, borderWidth: 2, alignItems: 'center', justifyContent: 'center', borderColor: value ? colors.primary : colors.mutedForeground, backgroundColor: value ? colors.primary : undefined }}>
          {value ? <VeitIcon icon={Check} size={16} color={colors.primaryForeground} /> : null}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <VeitText>{label}</VeitText>
          {description ? <VeitText variant="small" tone="muted">{description}</VeitText> : null}
        </View>
      </VeitPressable>
      {trailing}
    </View>
  );
}
