import { ActivityIndicator, View, type StyleProp, type ViewStyle } from 'react-native';
import { SPACE, TARGET, withAlpha, type VeitColors } from '../core/theme.js';
import { VeitIcon, type VeitIconType } from '../core/VeitIcon.js';
import { VeitText } from '../core/VeitText.js';
import { useVeitTheme } from '../core/VeitUiProvider.js';
import { VeitPressable, type VeitPressableProps } from './VeitPressable.js';

export type VeitButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive';

export function veitButtonColors(colors: VeitColors, variant: VeitButtonVariant, pressed = false): { background: string; text: string } {
  if (variant === 'primary') return { background: colors.primary, text: colors.primaryForeground };
  if (variant === 'destructive') return { background: colors.destructive, text: colors.destructiveForeground };
  if (pressed) return { background: withAlpha(colors.primary, 0.14), text: colors.primary };
  return { background: variant === 'secondary' ? colors.muted : 'transparent', text: colors.foreground };
}

export type VeitButtonProps = Pick<VeitPressableProps, 'onPress' | 'disabled' | 'pressed' | 'href' | 'expanded' | 'ref' | 'label'> & {
  title: string;
  variant?: VeitButtonVariant;
  icon?: VeitIconType;
  /** Läuft gerade: gesperrt, mit Ladeanzeige. */
  busy?: boolean;
  /** Volle Breite statt so breit wie der Inhalt. */
  wide?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function VeitButton({ title, variant = 'primary', icon, busy = false, wide = false, disabled, pressed, style, ...press }: VeitButtonProps) {
  const { colors } = useVeitTheme();
  const { background, text } = veitButtonColors(colors, variant, pressed);
  return (
    <VeitPressable
      {...press}
      pressed={pressed}
      busy={busy}
      disabled={disabled || busy}
      style={[{ minHeight: TARGET, paddingHorizontal: SPACE[4], paddingVertical: SPACE[2], alignSelf: wide ? 'stretch' : 'flex-start', backgroundColor: background }, { justifyContent: 'center' }, style]}
    >
      <View style={{ flexDirection: 'row', gap: SPACE[2], alignItems: 'center', justifyContent: 'center' }}>
        {busy ? <ActivityIndicator size="small" color={text} /> : icon ? <VeitIcon icon={icon} size={18} color={text} /> : null}
        <VeitText variant="label" color={text} center style={{ flexShrink: 1 }}>
          {title}
        </VeitText>
      </View>
    </VeitPressable>
  );
}

export type VeitIconButtonProps = Pick<VeitPressableProps, 'onPress' | 'disabled' | 'pressed' | 'href' | 'expanded' | 'ref'> & {
  /** Was der Knopf tut; Tooltip und Name für Screenreader. */
  label: string;
  icon: VeitIconType;
  variant?: VeitButtonVariant;
  busy?: boolean;
  /** Zahl oder Punkt oben rechts, z. B. offene Änderungen. */
  badge?: number | true;
  style?: StyleProp<ViewStyle>;
};

/** Quadratischer Knopf nur mit Symbol. */
export function VeitIconButton({ label, icon, variant = 'ghost', busy = false, badge, disabled, pressed, style, ...press }: VeitIconButtonProps) {
  const { colors } = useVeitTheme();
  const { background, text } = veitButtonColors(colors, variant, pressed);
  return (
    <VeitPressable
      {...press}
      label={typeof badge === 'number' && badge > 0 ? `${label} (${badge})` : label}
      pressed={pressed}
      busy={busy}
      disabled={disabled || busy}
      style={[{ width: TARGET, height: TARGET, alignItems: 'center', justifyContent: 'center', backgroundColor: background }, style]}
    >
      {busy ? <ActivityIndicator size="small" color={text} /> : <VeitIcon icon={icon} color={text} />}
      {badge ? (
        <View style={{ position: 'absolute', top: 6, right: 6, minWidth: badge === true ? 8 : 16, height: badge === true ? 8 : 16, borderRadius: 8, paddingHorizontal: badge === true ? 0 : 4, backgroundColor: colors.primary, justifyContent: 'center' }}>
          {badge === true ? null : (
            <VeitText color={colors.primaryForeground} center style={{ fontSize: 10, lineHeight: 14, fontWeight: '700' }}>
              {badge > 99 ? '99+' : badge}
            </VeitText>
          )}
        </View>
      ) : null}
    </VeitPressable>
  );
}
