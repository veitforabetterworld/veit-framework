import { SPACE, useVeitTheme, useVeitUiLocale, VeitText } from '@veit/ui';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { chatTexts } from './texts.js';

/** Nach so vielen ms wechselt die Ansage auf `stillPhrase`. */
const STILL_MS = 8000;

/** Am Ende des Verlaufs, solange eine Antwort entsteht. */
export function VeitChatTyping({ phrase, stillPhrase }: { phrase?: string; stillPhrase?: string }) {
  const { colors } = useVeitTheme();
  const { typing } = chatTexts(useVeitUiLocale());
  const [still, setStill] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setStill(true), STILL_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View role="status" style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE[2], minHeight: 32, marginTop: SPACE[4] }}>
      <ActivityIndicator size="small" color={colors.primary} />
      <VeitText variant="small" tone="muted">
        {(still && stillPhrase) || phrase || typing}
      </VeitText>
    </View>
  );
}
