import type { ReactNode } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';
import { useVeitTheme } from './VeitUiProvider.js';

const VARIANTS = {
  display: { fontSize: 30, lineHeight: 36, fontWeight: '700' },
  heading: { fontSize: 22, lineHeight: 28, fontWeight: '700' },
  title: { fontSize: 17, lineHeight: 24, fontWeight: '600' },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' },
  label: { fontSize: 15, lineHeight: 20, fontWeight: '600' },
  small: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
} as const satisfies Record<string, TextStyle>;

export type VeitTextTone = 'default' | 'muted' | 'primary' | 'destructive' | 'success' | 'warning';
export type VeitTextProps = {
  variant?: keyof typeof VARIANTS;
  tone?: VeitTextTone;
  /** Feste Farbe statt `tone`, z. B. auf einem farbigen Knopf. */
  color?: string;
  /** Höchstens so viele Zeilen, danach „…“. */
  lines?: number;
  center?: boolean;
  /** Lässt sich markieren und kopieren. */
  selectable?: boolean;
  id?: string;
  style?: StyleProp<TextStyle>;
  children?: ReactNode;
};

export function VeitText({ variant = 'body', tone = 'default', color, lines, center, selectable, id, style, children }: VeitTextProps) {
  const { colors, fontFamily } = useVeitTheme();
  const toneColor = tone === 'default' ? colors.foreground : tone === 'muted' ? colors.mutedForeground : colors[tone];
  return (
    <Text
      nativeID={id}
      role={variant === 'display' || variant === 'heading' ? 'heading' : undefined}
      numberOfLines={lines}
      selectable={selectable}
      style={[VARIANTS[variant], { color: color ?? toneColor, fontFamily }, center ? { textAlign: 'center' } : null, style]}
    >
      {children}
    </Text>
  );
}
