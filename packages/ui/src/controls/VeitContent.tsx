import { ChevronDown, ChevronRight, ChevronUp, CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react-native';
import { Children, Fragment, useState, type ReactNode } from 'react';
import { ActivityIndicator, View, type StyleProp, type ViewStyle } from 'react-native';
import { SPACE, TARGET, withAlpha } from '../core/theme.js';
import { VeitIcon, type VeitIconType } from '../core/VeitIcon.js';
import { VeitText } from '../core/VeitText.js';
import { useBrandLoading, useVeitTexts, useVeitTheme } from '../core/VeitUiProvider.js';
import { VeitCheckMark } from './VeitCheckMark.js';
import { VeitPressable } from './VeitPressable.js';

/** Fläche mit Rand, auf Wunsch mit Überschrift und Aktion rechts daneben, bei wenig Platz darunter. */
export function VeitPanel({ title, description, action, children, style }: { title?: string; description?: string; action?: ReactNode; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors, radius } = useVeitTheme();
  return (
    <View style={[{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: radius + 4, padding: SPACE[4], gap: SPACE[4] }, style]}>
      {title ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: SPACE[3] }}>
          <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 160 }}>
            <VeitText variant="title">{title}</VeitText>
            {description ? (
              <VeitText variant="small" tone="muted">
                {description}
              </VeitText>
            ) : null}
          </View>
          {action}
        </View>
      ) : null}
      {children}
    </View>
  );
}

const TONES = {
  error: { color: 'destructive', icon: CircleAlert },
  warning: { color: 'warning', icon: TriangleAlert },
  info: { color: 'info', icon: Info },
  success: { color: 'success', icon: CircleCheck },
} as const;
export type VeitAlertTone = keyof typeof TONES;

/** Hinweis im Inhalt. Kurze Rückmeldungen nach einer Aktion kommen über `useVeitToast`. */
export function VeitAlert({ tone = 'error', title, children, action }: { tone?: VeitAlertTone; title?: string; children?: ReactNode; action?: ReactNode }) {
  const { colors, radius } = useVeitTheme();
  const { color: key, icon } = TONES[tone];
  const color = colors[key];
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion={tone === 'error' || tone === 'warning' ? 'assertive' : 'polite'}
      style={{ flexDirection: 'row', gap: SPACE[3], padding: SPACE[3], borderRadius: radius, borderWidth: 1, borderColor: withAlpha(color, 0.35), backgroundColor: withAlpha(color, 0.1) }}
    >
      <VeitIcon icon={icon} color={color} />
      <View style={{ flex: 1, minWidth: 0, gap: SPACE[1] }}>
        {title ? <VeitText variant="label">{title}</VeitText> : null}
        {typeof children === 'string' ? <VeitText>{children}</VeitText> : children}
        {action ? <View style={{ marginTop: SPACE[2] }}>{action}</View> : null}
      </View>
    </View>
  );
}

/** Leer, geschafft oder Fehler, mittig mit Symbol und Aktion. */
export function VeitEmptyState({ icon, tone, title, description, action }: { icon?: VeitIconType; tone?: VeitAlertTone; title: string; description?: string; action?: ReactNode }) {
  const { colors } = useVeitTheme();
  const color = tone ? colors[TONES[tone].color] : colors.mutedForeground;
  const shown = icon ?? (tone ? TONES[tone].icon : undefined);
  return (
    <View accessibilityRole={tone === 'error' ? 'alert' : undefined} style={{ alignItems: 'center', gap: SPACE[2], paddingVertical: SPACE[8], paddingHorizontal: SPACE[4] }}>
      {shown ? (
        <View style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: withAlpha(color, 0.14), marginBottom: SPACE[1] }}>
          <VeitIcon icon={shown} size={24} color={color} />
        </View>
      ) : null}
      <VeitText variant="title" center>
        {title}
      </VeitText>
      {description ? (
        <VeitText tone="muted" center style={{ maxWidth: 420 }}>
          {description}
        </VeitText>
      ) : null}
      {action ? <View style={{ marginTop: SPACE[2], alignItems: 'center' }}>{action}</View> : null}
    </View>
  );
}

/** Ladeanzeige, auf Wunsch mit der Animation der App (`loading` an `VeitUiProvider`). */
export function VeitLoading({ label }: { label?: string }) {
  const { colors } = useVeitTheme();
  const texts = useVeitTexts();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label ?? texts.loading} style={{ alignItems: 'center', justifyContent: 'center', gap: SPACE[3], padding: SPACE[6] }}>
      {useBrandLoading() ?? <ActivityIndicator size="large" color={colors.primary} />}
      <VeitText tone="muted">{label ?? texts.loading}</VeitText>
    </View>
  );
}

/** Kleine Ladeanzeige im Inhalt, z. B. in einem Popup, das noch lädt. Für ganze Seiten `VeitLoading`. */
export function VeitSpinner({ label, style }: { label?: string; style?: StyleProp<ViewStyle> }) {
  const { colors } = useVeitTheme();
  const texts = useVeitTexts();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label ?? texts.loading} style={[{ alignItems: 'center', padding: SPACE[2] }, style]}>
      <ActivityIndicator size="small" color={colors.primary} />
    </View>
  );
}

/** Fortschritt von 0 bis 1. */
export function VeitProgress({ value, label, tone }: { value: number; label: string; tone?: VeitAlertTone }) {
  const { colors } = useVeitTheme();
  const percent = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: percent }} style={{ height: 6, borderRadius: 3, backgroundColor: colors.muted, overflow: 'hidden' }}>
      <View style={{ width: `${percent}%`, height: 6, borderRadius: 3, backgroundColor: tone ? colors[TONES[tone].color] : colors.primary }} />
    </View>
  );
}

export function VeitBadge({ children, tone }: { children: string; tone?: VeitAlertTone | 'primary' }) {
  const { colors } = useVeitTheme();
  const color = !tone ? colors.mutedForeground : tone === 'primary' ? colors.primary : colors[TONES[tone].color];
  return (
    <View style={{ alignSelf: 'center', paddingHorizontal: SPACE[2], paddingVertical: 2, borderRadius: 999, backgroundColor: withAlpha(color, 0.14) }}>
      <VeitText variant="small" color={color} style={{ fontWeight: '600' }}>
        {children}
      </VeitText>
    </View>
  );
}

export type VeitListItemProps = {
  title: string;
  description?: string;
  /** Symbol oder eigenes Bild links. */
  icon?: VeitIconType;
  leading?: ReactNode;
  badge?: ReactNode;
  /** Rechts; Zeilen mit `onPress` zeigen sonst einen Pfeil. */
  trailing?: ReactNode;
  selected?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  href?: string;
  /** Mehrfachauswahl: die Zeile wird zum Kästchen, `onPress` schaltet um. */
  checked?: boolean;
  /** Unter der Zeile, z. B. Knöpfe zu ihr. */
  children?: ReactNode;
};

export function VeitListItem({ title, description, icon, leading, badge, trailing, selected, destructive, disabled, onPress, onLongPress, href, checked, children }: VeitListItemProps) {
  const { colors } = useVeitTheme();
  const color = destructive ? colors.destructive : selected ? colors.primary : colors.foreground;
  const content = (
    <>
      {checked === undefined ? null : <VeitCheckMark checked={checked} />}
      {leading ?? (icon ? <VeitIcon icon={icon} color={color} /> : null)}
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', gap: SPACE[2], alignItems: 'center' }}>
          <VeitText variant="label" color={color} lines={2} style={{ flexShrink: 1 }}>
            {title}
          </VeitText>
          {badge}
        </View>
        {description ? (
          <VeitText variant="small" tone="muted" lines={3}>
            {description}
          </VeitText>
        ) : null}
      </View>
    </>
  );
  const row: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: SPACE[3], minHeight: 52, paddingVertical: SPACE[2] };
  // Knöpfe rechts stehen neben der antippbaren Fläche, nicht darin.
  const line = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE[2], paddingHorizontal: SPACE[3], backgroundColor: selected ? withAlpha(colors.primary, 0.1) : undefined }}>
      {onPress ? (
        <VeitPressable onPress={onPress} onLongPress={onLongPress} disabled={disabled} selected={selected} href={href} role={checked === undefined ? undefined : 'checkbox'} checked={checked} style={[row, { flex: 1, minWidth: 0 }]}>
          {content}
          {trailing !== undefined || destructive || checked !== undefined ? null : <VeitIcon icon={ChevronRight} size={18} color={colors.mutedForeground} />}
        </VeitPressable>
      ) : (
        <View style={[row, { flex: 1, minWidth: 0 }]}>{content}</View>
      )}
      {trailing}
    </View>
  );
  if (!children) return line;
  return (
    <View>
      {line}
      <View style={{ gap: SPACE[2], paddingHorizontal: SPACE[3], paddingBottom: SPACE[3] }}>{children}</View>
    </View>
  );
}

/** Zeilen mit Trennlinien in einem Rahmen, auf Wunsch mit Überschrift; `plain` ohne Rahmen (im Popup, in der Seitenleiste). */
export function VeitList({ title, aside, children, plain }: { title?: string; aside?: string; children: ReactNode; plain?: boolean }) {
  const { colors, radius } = useVeitTheme();
  const rows = Children.toArray(children);
  const list = (
    <View role="list" aria-label={title} style={plain ? null : { borderWidth: 1, borderColor: colors.border, borderRadius: radius + 4, backgroundColor: colors.card, overflow: 'hidden' }}>
      {rows.map((row, index) => (
        <Fragment key={index}>
          {index > 0 ? <View style={{ height: 1, backgroundColor: colors.border }} /> : null}
          <View role="listitem">{row}</View>
        </Fragment>
      ))}
    </View>
  );
  if (!title) return list;
  return (
    <View style={{ gap: SPACE[1] }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE[2], paddingHorizontal: SPACE[3] }}>
        <VeitText variant="small" tone="muted" style={{ flex: 1, fontWeight: '600' }}>
          {title}
        </VeitText>
        {aside ? (
          <VeitText variant="small" tone="muted" style={{ fontVariant: ['tabular-nums'] }}>
            {aside}
          </VeitText>
        ) : null}
      </View>
      {list}
    </View>
  );
}

/** Aufklappbarer Abschnitt. */
export function VeitDisclosure({ title, description, open: initial = false, children }: { title: string; description?: string; open?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(initial);
  return (
    <View style={{ gap: SPACE[2] }}>
      <VeitPressable expanded={open} onPress={() => setOpen(!open)} style={{ minHeight: TARGET, flexDirection: 'row', alignItems: 'center', gap: SPACE[2] }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <VeitText variant="label">{title}</VeitText>
          {description ? (
            <VeitText variant="small" tone="muted" lines={open ? undefined : 1}>
              {description}
            </VeitText>
          ) : null}
        </View>
        <VeitIcon icon={open ? ChevronUp : ChevronDown} size={18} />
      </VeitPressable>
      {open ? children : null}
    </View>
  );
}
