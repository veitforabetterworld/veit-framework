import { SPACE, useVeitTheme, useVeitUiLocale, VeitAlert, VeitButton, VeitIcon, VeitPopup, VeitText, withAlpha, type VeitIconType } from '@veit/ui';
import { CirclePlus, Share, SquarePlus } from 'lucide-react-native';
import { useState, useSyncExternalStore } from 'react';
import { View } from 'react-native';
import { installStore, installVeitApp } from './installState.js';
import { pushTexts } from './texts.js';

/** Für einen Menüeintrag: `null`, wenn es nichts zu installieren gibt (auch immer in der App). `VeitInstallGuide` muss stehen. */
export function useVeitInstall(): { label: string; install: () => void } | null {
  const { state } = useSyncExternalStore(installStore.subscribe, installStore.get, installStore.get);
  const label = pushTexts(useVeitUiLocale()).install;
  return state === 'prompt' || state === 'ios' ? { label, install: () => void installVeitApp() } : null;
}

const STEPS: readonly { icon: VeitIconType; text: 'stepShare' | 'stepAdd' | 'stepConfirm' }[] = [
  { icon: Share, text: 'stepShare' },
  { icon: SquarePlus, text: 'stepAdd' },
  { icon: CirclePlus, text: 'stepConfirm' },
];

/** Anleitung für iPhone und iPad, wo eine Seite die Installation nicht selbst anbieten kann. Einmal in die App stellen. */
export function VeitInstallGuide() {
  const { guideOpen } = useSyncExternalStore(installStore.subscribe, installStore.get, installStore.get);
  const { colors, radius } = useVeitTheme();
  const texts = pushTexts(useVeitUiLocale());
  return (
    <VeitPopup open={guideOpen} onClose={installStore.closeGuide} title={texts.install}>
      {STEPS.map(({ icon, text }, index) => (
        <View key={text} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE[4] }}>
          <View style={{ width: 48, height: 48, borderRadius: radius + 4, alignItems: 'center', justifyContent: 'center', backgroundColor: withAlpha(colors.info, 0.12) }}>
            <VeitIcon icon={icon} size={24} color={colors.info} />
          </View>
          <VeitText style={{ flex: 1 }}>{`${index + 1}. ${texts[text]}`}</VeitText>
        </View>
      ))}
    </VeitPopup>
  );
}

const DISMISSED = 'veit.install.dismissed';

/** Bietet die Installation an, bis die App installiert oder der Hinweis weggetippt ist. */
export function VeitInstallHint() {
  const install = useVeitInstall();
  const texts = pushTexts(useVeitUiLocale());
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISSED) !== null);
  if (!install || dismissed) return null;
  return (
    <VeitAlert
      tone="info"
      title={texts.installTitle}
      action={
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE[2] }}>
          <VeitButton title={install.label} onPress={install.install} />
          <VeitButton
            variant="ghost"
            title={texts.dismiss}
            onPress={() => {
              setDismissed(true);
              localStorage.setItem(DISMISSED, '1');
            }}
          />
        </View>
      }
    >
      {texts.installHint}
    </VeitAlert>
  );
}
