import { SPACE, useVeitTexts, useVeitTheme, useVeitUiLocale, VeitButton, VeitIconButton, VeitText } from '@veit/ui';
import { Undo2, X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { mapTexts } from './texts.js';
import type { VeitMapDraw } from './useVeitMapDraw.js';

/** Hinweis und Knöpfe zur laufenden Zeichnung, z. B. über den Werkzeugen in `bottom` von `VeitWorkspace`. */
export function VeitMapDrawBar({ draw, hint, children }: { draw: VeitMapDraw; hint?: string; children?: ReactNode }) {
  const { colors, radius } = useVeitTheme();
  const { cancel } = useVeitTexts();
  const texts = mapTexts(useVeitUiLocale());
  if (!draw.active) return null;
  return (
    <View role="status" style={{ alignSelf: 'center', maxWidth: 480, padding: SPACE[2], gap: SPACE[2], borderRadius: radius + 6, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, boxShadow: '0 4px 16px rgba(0, 0, 0, 0.18)' }}>
      {children}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE[1] }}>
        <VeitText variant="small" tone="muted" style={{ flexShrink: 1, flexGrow: 1, paddingHorizontal: SPACE[2] }}>
          {hint}
        </VeitText>
        {draw.vertices.length > 0 ? <VeitIconButton icon={Undo2} label={texts.undoPoint} onPress={draw.undo} /> : null}
        <VeitIconButton icon={X} label={cancel} onPress={draw.cancel} />
        {draw.canFinish ? <VeitButton title={texts.finish} onPress={draw.finish} /> : null}
      </View>
    </View>
  );
}
