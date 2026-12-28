import { ArrowLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { VeitIconButton } from '../controls/VeitButton.js';
import { SPACE } from '../core/theme.js';
import { useVeitMeasure } from '../core/VeitStage.js';
import { VeitText } from '../core/VeitText.js';
import { useVeitTexts, useVeitTheme } from '../core/VeitUiProvider.js';
import { VeitToolRow, type VeitTool } from './VeitToolbar.js';

/** So viel Platz behält der Titel, bevor Aktionen in „Mehr“ wandern. */
const TITLE_MIN = 120;

/** Kopfzeile jeder Seite: Zurück oder Marke, Titel, Aktionen. Was nicht passt, steht in „Mehr“. */
export function VeitHeader({ title, subtitle, onBack, brand, actions = [], trailing }: { title: string; subtitle?: string; onBack?: () => void; brand?: ReactNode; actions?: readonly VeitTool[]; trailing?: ReactNode }) {
  const { colors } = useVeitTheme();
  const texts = useVeitTexts();
  const insets = useSafeAreaInsets();
  const [box, onLayout] = useVeitMeasure();
  return (
    <View role="banner" style={{ paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right, backgroundColor: colors.card, borderBottomWidth: 1, borderColor: colors.border }}>
      <View onLayout={onLayout} style={{ height: 56, flexDirection: 'row', alignItems: 'center', gap: SPACE[2], paddingHorizontal: SPACE[2] }}>
        {onBack ? <VeitIconButton icon={ArrowLeft} label={texts.back} onPress={onBack} /> : null}
        {brand}
        <View style={{ flex: 1, minWidth: 0, paddingLeft: onBack || brand ? 0 : SPACE[2] }}>
          <VeitText variant="title" lines={1} style={{ lineHeight: 22 }}>
            {title}
          </VeitText>
          {subtitle ? (
            <VeitText variant="small" tone="muted" lines={1}>
              {subtitle}
            </VeitText>
          ) : null}
        </View>
        {box && actions.length > 0 ? <VeitToolRow tools={actions} available={box.width - TITLE_MIN - (onBack || brand ? 60 : 16)} /> : null}
        {trailing ? <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'center' }}>{trailing}</View> : null}
      </View>
    </View>
  );
}
