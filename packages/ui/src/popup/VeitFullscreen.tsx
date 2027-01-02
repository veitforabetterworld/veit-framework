import { X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Modal, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { VeitIconButton } from '../controls/VeitButton.js';
import { SPACE } from '../core/theme.js';
import { useVeitBack } from '../core/useVeitBack';
import { VeitText } from '../core/VeitText.js';
import { useVeitTexts, useVeitTheme } from '../core/VeitUiProvider.js';

/** Füllt den ganzen Schirm zum Ansehen: Beleg, Foto, Diagramm. Zum Bearbeiten `VeitPopup`. */
export function VeitFullscreen({ open, onClose, title, actions, children }: { open: boolean; onClose: () => void; title: string; actions?: ReactNode; children: ReactNode }) {
  const { colors } = useVeitTheme();
  const texts = useVeitTexts();
  const insets = useSafeAreaInsets();
  useVeitBack(open, onClose);
  return (
    <Modal visible={open} animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View role={Platform.OS === 'web' ? 'dialog' : undefined} aria-label={title} style={{ flex: 1, paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right, backgroundColor: colors.background }}>
        <View style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: SPACE[1], paddingLeft: SPACE[4], paddingRight: SPACE[2], backgroundColor: colors.card, borderBottomWidth: 1, borderColor: colors.border }}>
          <VeitText variant="title" lines={1} style={{ flex: 1 }}>
            {title}
          </VeitText>
          {actions}
          <VeitIconButton icon={X} label={texts.close} onPress={onClose} />
        </View>
        <View style={{ flex: 1, minHeight: 0, paddingBottom: insets.bottom }}>{children}</View>
      </View>
    </Modal>
  );
}
