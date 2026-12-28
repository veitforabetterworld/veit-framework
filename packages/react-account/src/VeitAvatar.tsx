import { useVeitTheme, VeitText, withAlpha } from '@veit/ui';
import { useState } from 'react';
import { Image, View } from 'react-native';
import { initials } from './initials.js';

/** Profilbild, sonst die Anfangsbuchstaben. Schmuck: der Name steht daneben. */
export function VeitAvatar({ name, uri, size = 40 }: { name: string; uri?: string | null; size?: number }) {
  const { colors } = useVeitTheme();
  const [broken, setBroken] = useState<string | null>(null);
  const round = { width: size, height: size, borderRadius: size / 2 };
  if (uri && uri !== broken) return <Image source={{ uri }} style={round} onError={() => setBroken(uri)} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" alt="" />;
  return (
    <View aria-hidden style={[round, { alignItems: 'center', justifyContent: 'center', backgroundColor: withAlpha(colors.primary, 0.14) }]}>
      <VeitText color={colors.primary} style={{ fontSize: size * 0.4, lineHeight: size * 0.5, fontWeight: '600' }}>
        {initials(name)}
      </VeitText>
    </View>
  );
}
