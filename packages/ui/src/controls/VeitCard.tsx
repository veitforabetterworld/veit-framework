import type { ReactNode } from 'react';
import { View } from 'react-native';
import { SPACE, withAlpha } from '../core/theme.js';
import { VeitIcon, type VeitIconType } from '../core/VeitIcon.js';
import { VeitText } from '../core/VeitText.js';
import { useVeitTheme } from '../core/VeitUiProvider.js';
import { VeitPressable } from './VeitPressable.js';

/** Karte im Raster (`VeitGrid`): oben ein Bild (`media`, füllt 16:9), darunter Titel und Angaben. Die ganze Karte ist die Trefferfläche. */
export function VeitCard({ title, meta, media, badge, href, onPress }: { title: string; meta?: ReactNode; media?: ReactNode; badge?: ReactNode; href?: string; onPress: () => void }) {
  const { colors, radius } = useVeitTheme();
  return (
    <VeitPressable label={title} href={href} onPress={onPress} style={{ flexGrow: 1, borderRadius: radius + 4, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, overflow: 'hidden' }}>
      {media === undefined ? null : (
        <View style={{ aspectRatio: 16 / 9, backgroundColor: colors.muted, alignItems: 'center', justifyContent: 'center' }}>
          {media}
          {badge ? <View style={{ position: 'absolute', top: SPACE[2], left: SPACE[2], borderRadius: 999, backgroundColor: colors.card }}>{badge}</View> : null}
        </View>
      )}
      <View style={{ padding: SPACE[3], gap: SPACE[1] }}>
        <VeitText variant="title" lines={2}>
          {title}
        </VeitText>
        {meta}
      </View>
    </VeitPressable>
  );
}

/** Letzte Karte im Raster: legt etwas Neues an. */
export function VeitAddCard({ title, icon, onPress }: { title: string; icon: VeitIconType; onPress: () => void }) {
  const { colors, radius } = useVeitTheme();
  return (
    <VeitPressable onPress={onPress} style={{ flexGrow: 1, minHeight: 120, alignItems: 'center', justifyContent: 'center', gap: SPACE[2], borderRadius: radius + 4, borderWidth: 1, borderStyle: 'dashed', borderColor: withAlpha(colors.primary, 0.5) }}>
      <VeitIcon icon={icon} size={28} color={colors.primary} />
      <VeitText variant="label" tone="primary">
        {title}
      </VeitText>
    </VeitPressable>
  );
}
