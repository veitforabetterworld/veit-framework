import { Copy } from 'lucide-react-native';
import { Platform, ScrollView, View } from 'react-native';
import { copyVeitText } from '../core/clipboard';
import { SPACE } from '../core/theme.js';
import { VeitText } from '../core/VeitText.js';
import { useVeitTexts, useVeitTheme } from '../core/VeitUiProvider.js';
import { useVeitToast } from '../popup/VeitToast.js';
import { VeitIconButton } from './VeitButton.js';

/** Mehrzeiliger Code zum Kopieren. Eine Zeile, z. B. ein Link: `VeitCopyField`. */
export function VeitCode({ label, code }: { label: string; code: string }) {
  const { colors, radius } = useVeitTheme();
  const texts = useVeitTexts();
  const toast = useVeitToast();
  const copy = async () => toast((await copyVeitText(code)) ? { message: texts.copied, tone: 'success' } : { message: texts.copyFailed, tone: 'error' });
  return (
    <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: radius, backgroundColor: colors.muted, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: SPACE[3] }}>
        <VeitText variant="small" tone="muted" style={{ flex: 1 }}>
          {label}
        </VeitText>
        <VeitIconButton icon={Copy} label={`${texts.copy}: ${label}`} onPress={() => void copy()} />
      </View>
      <ScrollView horizontal contentContainerStyle={{ paddingHorizontal: SPACE[3], paddingBottom: SPACE[3] }}>
        <VeitText variant="small" selectable style={{ fontFamily: Platform.OS === 'web' ? 'ui-monospace, monospace' : 'monospace' }}>
          {code}
        </VeitText>
      </ScrollView>
    </View>
  );
}
