import { Ellipsis } from 'lucide-react-native';
import { Fragment } from 'react';
import { View, type ViewStyle } from 'react-native';
import { VeitIconButton } from '../controls/VeitButton.js';
import { SPACE, TARGET } from '../core/theme.js';
import type { VeitIconType } from '../core/VeitIcon.js';
import { useVeitMeasure } from '../core/VeitStage.js';
import { useVeitTexts, useVeitTheme } from '../core/VeitUiProvider.js';
import { resolveVeitToolbarOverflow, type VeitToolbarAxisSizes } from '../logic/veitToolbarLayout.js';
import { useVeitMenuAnchor, VeitMenu, type VeitMenuItem } from '../popup/VeitMenu.js';

export type VeitTool = {
  id: string;
  label: string;
  icon: VeitIconType;
  onPress: () => void;
  /** Umschalter: an oder aus. */
  pressed?: boolean;
  disabled?: boolean;
  busy?: boolean;
  badge?: number | true;
  /** Wird der Platz knapp, wandern die unwichtigsten zuerst in „Mehr“. */
  priority?: number;
  /** Zwischen verschiedenen Gruppen steht ein Trenner. */
  group?: string;
};

const GAP = 2;
const SIZES: VeitToolbarAxisSizes = { tool: TARGET, more: TARGET, separator: 9 };

export const veitToolsWidth = (count: number): number => count * TARGET + Math.max(0, count - 1) * GAP;

const asMenuItem = ({ id, label, icon, onPress, pressed, disabled }: VeitTool): VeitMenuItem => ({ key: id, label, icon, onPress, selected: pressed, disabled });

/** Werkzeuge in einer Reihe; was in `available` Pixel nicht passt, steht im Menü „Mehr“. */
export function VeitToolRow({ tools, available, vertical = false }: { tools: readonly VeitTool[]; available: number; vertical?: boolean }) {
  const { colors } = useVeitTheme();
  const texts = useVeitTexts();
  const menu = useVeitMenuAnchor();
  const visible = resolveVeitToolbarOverflow(tools, SIZES, GAP, available);
  const shown = visible ? visible.map((index) => tools[index]!) : tools;
  const hidden = visible ? tools.filter((_, index) => !visible.includes(index)) : [];
  return (
    <View style={{ flexDirection: vertical ? 'column' : 'row', alignItems: 'center', gap: GAP }}>
      {shown.map(({ id, group, priority: _, ...tool }, index) => (
        <Fragment key={id}>
          {index > 0 && (group ?? '') !== (shown[index - 1]!.group ?? '') ? <View style={{ backgroundColor: colors.border, ...(vertical ? { width: 24, height: 1, marginVertical: 4 } : { width: 1, height: 24, marginHorizontal: 4 }) }} /> : null}
          <VeitIconButton {...tool} />
        </Fragment>
      ))}
      {hidden.length > 0 ? (
        <>
          <VeitIconButton ref={menu.ref} icon={Ellipsis} label={texts.more} expanded={menu.open} onPress={menu.show} badge={hidden.some((tool) => tool.badge) || undefined} />
          <VeitMenu open={menu.open} anchor={menu.anchor} onClose={menu.hide} title={texts.more} items={hidden.map(asMenuItem)} />
        </>
      ) : null}
    </View>
  );
}

/** Schwebende Werkzeugleiste über einer Karte oder Bühne; nimmt höchstens den Platz ihres Rahmens ein. */
export function VeitToolbar({ label, tools, vertical = false, style }: { label: string; tools: readonly VeitTool[]; vertical?: boolean; style?: ViewStyle }) {
  const { colors, radius } = useVeitTheme();
  const [box, onLayout] = useVeitMeasure();
  if (tools.length === 0) return null;
  const chrome = 2 * SPACE[1] + 2;
  return (
    <View pointerEvents="box-none" onLayout={onLayout} style={[vertical ? { flexShrink: 1, alignSelf: 'stretch', height: '100%', alignItems: 'flex-end' } : { alignSelf: 'stretch', alignItems: 'center' }, style]}>
      {box ? (
        <View accessibilityRole="toolbar" accessibilityLabel={label} style={{ padding: SPACE[1], borderRadius: radius + 6, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, boxShadow: '0 4px 16px rgba(0, 0, 0, 0.18)' }}>
          <VeitToolRow tools={tools} vertical={vertical} available={(vertical ? box.height : box.width) - chrome} />
        </View>
      ) : null}
    </View>
  );
}
