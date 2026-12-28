import { useVeitDockInset, useVeitTheme, useVeitUiLocale, VeitPressable, VeitText, withAlpha } from '@veit/ui';
import { Info } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import type { VeitMapController } from './controller.js';
import { scaleBar } from './scaleBar.js';
import { mapTexts } from './texts.js';
import { useMovingMap } from './useMapController.js';

/** Maßstab unten links und Quellen unten rechts, neben dem Fenster und gleich auf allen Geräten. */
export function MapFurniture({ map, credits }: { map: VeitMapController; credits: readonly string[] }) {
  const { colors } = useVeitTheme();
  const texts = mapTexts(useVeitUiLocale());
  const inset = useVeitDockInset();
  const [open, setOpen] = useState(false);
  const bar = useMovingMap(map, (view) => {
    if (!view) return '';
    const { width, label } = scaleBar(view.zoom, view.center[1]);
    return `${width}|${label}`;
  });
  const [width, length] = bar.split('|');
  const plate = { backgroundColor: withAlpha(colors.card, 0.85) };
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: inset.left + 8, right: inset.right + 8, bottom: inset.bottom + 6, flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
      {length ? (
        <View pointerEvents="none" style={{ width: Number(width), borderWidth: 1.5, borderTopWidth: 0, borderColor: colors.foreground, ...plate }}>
          <VeitText variant="small" lines={1} style={{ fontSize: 11, lineHeight: 14, textAlign: 'center' }}>
            {length}
          </VeitText>
        </View>
      ) : null}
      <View pointerEvents="box-none" style={{ flex: 1, flexDirection: 'row', justifyContent: 'flex-end' }}>
        {credits.length > 0 ? (
          <VeitPressable label={texts.credits} expanded={open} hitSlop={10} onPress={() => setOpen(!open)} style={{ flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 24, paddingHorizontal: 5, borderRadius: 12, ...plate }}>
            {open ? (
              <VeitText variant="small" style={{ fontSize: 11, lineHeight: 15, flexShrink: 1, paddingLeft: 4 }}>
                {credits.join(' · ')}
              </VeitText>
            ) : null}
            <Info size={14} color={colors.foreground} />
          </VeitPressable>
        ) : null}
      </View>
    </View>
  );
}
