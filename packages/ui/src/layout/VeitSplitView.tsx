import { ArrowLeft } from 'lucide-react-native';
import { createContext, useContext, type ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { VeitIconButton } from '../controls/VeitButton.js';
import { SPACE } from '../core/theme.js';
import { useVeitBack } from '../core/useVeitBack';
import { VeitScroll } from '../core/VeitScroll.js';
import { useVeitStage, VeitStage } from '../core/VeitStage.js';
import { VeitText } from '../core/VeitText.js';
import { useVeitTexts, useVeitTheme } from '../core/VeitUiProvider.js';

const AloneContext = createContext(false);
/** In der Liste: das Gewählte steht daneben und gehört hervorgehoben. */
export const useVeitSplit = (): boolean => !useContext(AloneContext);

export type VeitSplitDetail = {
  title: string;
  actions?: ReactNode;
  /** Scrollt selbst (Chat). */
  fill?: boolean;
  children: ReactNode;
};

/**
 * Liste und Einzelheiten nebeneinander, in `VeitPage fill`. Auf dem Handy steht das Gewählte allein, Zurück führt zur
 * Liste. `bar` (Filterleiste) gehört zur Liste.
 */
export function VeitSplitView({ label, bar, list, detail, onBack, empty }: { label: string; bar?: ReactNode; list: ReactNode; detail?: VeitSplitDetail | null; onBack: () => void; empty?: ReactNode }) {
  const { colors } = useVeitTheme();
  const insets = useSafeAreaInsets();
  const stage = useVeitStage();
  const alone = stage === 'compact';
  const gutter = alone ? SPACE[3] : SPACE[4];
  useVeitBack(alone && detail != null, () => {
    onBack();
    return true;
  });
  const end = { paddingBottom: gutter + insets.bottom };
  return (
    <AloneContext.Provider value={alone}>
      <View style={{ flex: 1, minHeight: 0, flexDirection: 'row' }}>
        {/* Bleibt stehen, damit die Liste ihre Stelle behält. */}
        <VeitStage style={{ display: alone && detail ? 'none' : 'flex', width: alone ? '100%' : stage === 'wide' ? 400 : 320, borderRightWidth: alone ? 0 : 1, borderColor: colors.border }}>
          {bar ? <View style={{ padding: SPACE[2], paddingHorizontal: gutter, backgroundColor: colors.card, borderBottomWidth: 1, borderColor: colors.border }}>{bar}</View> : null}
          <VeitScroll role="navigation" aria-label={label} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, gap: SPACE[3], padding: gutter, ...end }}>
            {list}
          </VeitScroll>
        </VeitStage>
        {detail ? (
          <VeitStage style={{ flex: 1, minWidth: 0 }}>
            <DetailHeader title={detail.title} actions={detail.actions} onBack={alone ? onBack : undefined} />
            {detail.fill ? (
              <View style={{ flex: 1, minHeight: 0 }}>{detail.children}</View>
            ) : (
              <VeitScroll style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, width: '100%', maxWidth: 860, alignSelf: 'center', gap: SPACE[4], padding: gutter, ...end }}>
                {detail.children}
              </VeitScroll>
            )}
          </VeitStage>
        ) : alone ? null : (
          <View style={{ flex: 1, justifyContent: 'center' }}>{empty}</View>
        )}
      </View>
    </AloneContext.Provider>
  );
}

function DetailHeader({ title, actions, onBack }: { title: string; actions?: ReactNode; onBack?: () => void }) {
  const { colors } = useVeitTheme();
  const texts = useVeitTexts();
  return (
    <View style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: SPACE[1], paddingLeft: onBack ? SPACE[1] : SPACE[4], paddingRight: SPACE[2], backgroundColor: colors.card, borderBottomWidth: 1, borderColor: colors.border }}>
      {onBack ? <VeitIconButton icon={ArrowLeft} label={texts.back} onPress={onBack} /> : null}
      <VeitText variant="title" lines={1} style={{ flex: 1 }}>
        {title}
      </VeitText>
      {actions}
    </View>
  );
}
