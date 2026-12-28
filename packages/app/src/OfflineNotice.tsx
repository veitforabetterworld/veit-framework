import { useVeitAuth } from '@veit/react-auth';
import { SPACE, useVeitTheme, useVeitUiLocale, VeitIcon, VeitText } from '@veit/ui';
import { CloudOff } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { appTexts } from './texts.js';

/** Schmale Zeile unter allen Seiten, solange der Server nicht erreichbar ist. */
export function OfflineNotice({ children }: { children: ReactNode }) {
  const { offline } = useVeitAuth();
  const { colors } = useVeitTheme();
  const locale = useVeitUiLocale();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.muted }}>
      {/* Den unteren Rand hält dann die Zeile ein, nicht mehr die Seite. */}
      <SafeAreaInsetsContext.Provider value={offline ? { ...insets, bottom: 0 } : insets}>
        <View style={{ flex: 1 }}>{children}</View>
      </SafeAreaInsetsContext.Provider>
      {offline ? (
        <View role="status" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE[2], paddingTop: SPACE[1], paddingHorizontal: SPACE[3], paddingBottom: SPACE[1] + insets.bottom }}>
          <VeitIcon icon={CloudOff} size={16} />
          <VeitText variant="small" style={{ flexShrink: 1 }}>
            {appTexts(locale).offline}
          </VeitText>
        </View>
      ) : null}
    </View>
  );
}
