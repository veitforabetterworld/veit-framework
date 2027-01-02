import { Check } from 'lucide-react-native';
import { View } from 'react-native';
import { SPACE } from '../core/theme.js';
import { VeitIcon } from '../core/VeitIcon.js';
import { useVeitStage } from '../core/VeitStage.js';
import { VeitText } from '../core/VeitText.js';
import { useVeitTheme } from '../core/VeitUiProvider.js';
import { VeitPressable } from './VeitPressable.js';

/** Wo man in einem Ablauf steht; im Popup als `subheader`. Auf dem Handy trägt nur der aktuelle Schritt seinen Namen. Antippen führt zu früheren zurück. */
export function VeitSteps<T extends string>({ label, steps, value, onChange }: { label: string; steps: readonly { value: T; label: string }[]; value: T; onChange?: (value: T) => void }) {
  const { colors } = useVeitTheme();
  const names = useVeitStage() === 'wide';
  const current = steps.findIndex((step) => step.value === value);
  return (
    <View role="list" aria-label={label} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE[2] }}>
      {steps.map((step, index) => {
        const done = index < current;
        const here = index === current;
        return (
          <View key={step.value} role="listitem" aria-current={here ? 'step' : undefined} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE[2], flexGrow: index > 0 ? 1 : 0, flexShrink: here ? 1 : 0 }}>
            {index > 0 ? <View style={{ flexGrow: 1, minWidth: SPACE[2], height: 2, borderRadius: 1, backgroundColor: done || here ? colors.primary : colors.border }} /> : null}
            <VeitPressable label={step.label} disabled={!done || !onChange} onPress={() => onChange?.(step.value)} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE[2], opacity: 1, flexShrink: 1 }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: done || here ? colors.primary : colors.muted }}>
                {done ? (
                  <VeitIcon icon={Check} size={14} color={colors.primaryForeground} />
                ) : (
                  <VeitText variant="small" color={here ? colors.primaryForeground : colors.mutedForeground} style={{ fontWeight: '700' }}>
                    {index + 1}
                  </VeitText>
                )}
              </View>
              {names || here ? (
                <VeitText variant="small" tone={here ? 'default' : 'muted'} lines={1} style={{ fontWeight: here ? '600' : '400', flexShrink: 1 }}>
                  {step.label}
                </VeitText>
              ) : null}
            </VeitPressable>
          </View>
        );
      })}
    </View>
  );
}
