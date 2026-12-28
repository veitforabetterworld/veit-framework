import { useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Platform, Pressable, type AccessibilityRole, type GestureResponderEvent, type StyleProp, type View, type ViewStyle } from 'react-native';
import { useVeitTheme } from '../core/VeitUiProvider.js';

export type VeitPressableProps = {
  onPress?: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  role?: AccessibilityRole;
  /** Name für Screenreader und auf Webseiten der Tooltip. */
  label?: string;
  /** Umschalter: gedrückt, gewählt bzw. aufgeklappt. */
  pressed?: boolean;
  selected?: boolean;
  checked?: boolean;
  expanded?: boolean;
  busy?: boolean;
  /** Webseite: echter Link, lässt sich in einem neuen Tab öffnen. Der Klick geht trotzdem an `onPress`. */
  href?: string;
  hitSlop?: number;
  ref?: Ref<ComponentRef<typeof View>>;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

type WebProps = { href?: string; title?: string };

/** Grundlage aller Knöpfe: Rückmeldung beim Drücken und Überfahren, sichtbarer Tastaturfokus, Zustände für Screenreader. */
export function VeitPressable({ onPress, onLongPress, disabled, role = 'button', label, pressed, selected, checked, expanded, busy, href, hitSlop, ref, style, children }: VeitPressableProps) {
  const { colors, radius } = useVeitTheme();
  const [hover, setHover] = useState(false);
  const link = Platform.OS === 'web' && href && !disabled ? href : undefined;
  const web: WebProps = Platform.OS === 'web' ? { title: label, ...(link ? { href: link } : null) } : {};
  const press = (event: GestureResponderEvent) => {
    if (link) {
      // Mit Strg, Umschalt oder Cmd öffnet der Browser den Link selbst.
      const { metaKey, ctrlKey, shiftKey } = event as unknown as MouseEvent;
      if (metaKey || ctrlKey || shiftKey) return;
      event.preventDefault();
    }
    onPress?.();
  };
  return (
    <Pressable
      ref={ref}
      {...(web as object)}
      accessibilityRole={href ? 'link' : role}
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled ?? false, selected, checked, expanded, busy }}
      aria-pressed={pressed}
      disabled={disabled}
      hitSlop={hitSlop}
      onPress={onPress && press}
      onLongPress={onLongPress}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      style={(state) => [
        { borderRadius: radius, opacity: disabled ? 0.45 : state.pressed ? 0.7 : hover ? 0.88 : 1 },
        Platform.OS === 'web' ? ({ outlineColor: colors.primary, outlineOffset: 2 } as ViewStyle) : null,
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}
