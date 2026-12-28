import { useEffect, useRef } from 'react';
import { Animated, ScrollView, View } from 'react-native';
import { SPACE, TARGET, withAlpha } from '../core/theme.js';
import { VeitIcon, type VeitIconType } from '../core/VeitIcon.js';
import { VeitText } from '../core/VeitText.js';
import { useVeitTheme } from '../core/VeitUiProvider.js';
import { VeitPressable } from './VeitPressable.js';

export type VeitOption<T> = { value: T; label: string; icon?: VeitIconType; disabled?: boolean };

/** Eins aus wenigen: Knöpfe nebeneinander, die umbrechen. Für lange Listen `VeitSelect`. */
export function VeitChoice<T extends string | number>({ label, value, options, onChange }: { label: string; value: T | null; options: readonly VeitOption<T>[]; onChange: (value: T) => void }) {
  const { colors } = useVeitTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE[2] }}>
      {options.map((option) => {
        const on = option.value === value;
        const color = on ? colors.primary : colors.foreground;
        return (
          <VeitPressable
            key={option.value}
            role="radio"
            checked={on}
            disabled={option.disabled}
            onPress={() => onChange(option.value)}
            style={{ minHeight: TARGET, paddingHorizontal: SPACE[3], flexDirection: 'row', gap: SPACE[2], alignItems: 'center', borderWidth: 1, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? withAlpha(colors.primary, 0.1) : colors.card }}
          >
            {option.icon ? <VeitIcon icon={option.icon} size={18} color={color} /> : null}
            <VeitText variant="label" color={color}>
              {option.label}
            </VeitText>
          </VeitPressable>
        );
      })}
    </View>
  );
}

/** Reiter; zu viele lassen sich seitlich schieben. */
export function VeitTabs<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: readonly VeitOption<T>[]; onChange: (value: T) => void }) {
  const { colors } = useVeitTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, borderBottomWidth: 1, borderColor: colors.border }} contentContainerStyle={{ flexGrow: 1 }}>
      <View accessibilityRole="tablist" accessibilityLabel={label} style={{ flexDirection: 'row' }}>
        {options.map((option) => {
          const on = option.value === value;
          const color = on ? colors.primary : colors.mutedForeground;
          return (
            <VeitPressable
              key={option.value}
              role="tab"
              selected={on}
              disabled={option.disabled}
              onPress={() => onChange(option.value)}
              style={{ minHeight: TARGET, paddingHorizontal: SPACE[4], flexDirection: 'row', gap: SPACE[2], alignItems: 'center', borderRadius: 0, borderBottomWidth: 2, borderColor: on ? colors.primary : 'transparent' }}
            >
              {option.icon ? <VeitIcon icon={option.icon} size={18} color={color} /> : null}
              <VeitText variant="label" color={color}>
                {option.label}
              </VeitText>
            </VeitPressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

/** Schalter mit Beschriftung; die ganze Zeile ist antippbar. */
export function VeitSwitch({ label, description, value, onChange, disabled }: { label: string; description?: string; value: boolean; onChange: (value: boolean) => void; disabled?: boolean }) {
  const { colors } = useVeitTheme();
  const position = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(position, { toValue: value ? 1 : 0, duration: 140, useNativeDriver: false }).start();
  }, [position, value]);
  return (
    <VeitPressable role="switch" label={label} checked={value} disabled={disabled} onPress={() => onChange(!value)} style={{ minHeight: TARGET, flexDirection: 'row', alignItems: 'center', gap: SPACE[3] }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <VeitText variant="label">{label}</VeitText>
        {description ? (
          <VeitText variant="small" tone="muted">
            {description}
          </VeitText>
        ) : null}
      </View>
      <Animated.View style={{ width: 48, height: 28, padding: 3, borderRadius: 14, backgroundColor: position.interpolate({ inputRange: [0, 1], outputRange: [withAlpha(colors.foreground, 0.22), withAlpha(colors.primary, 1)] }) }}>
        <Animated.View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: value ? colors.primaryForeground : colors.card, transform: [{ translateX: position.interpolate({ inputRange: [0, 1], outputRange: [0, 20] }) }] }} />
      </Animated.View>
    </VeitPressable>
  );
}
