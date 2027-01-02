import type { ReactNode } from 'react';
import { View } from 'react-native';
import { VeitText } from '../core/VeitText.js';
import { SPACE } from '../core/theme.js';

/** Inhalt mit Beschriftung wie bei einem Feld: mehrere Eingaben, eine Liste oder Knöpfe zu einem Thema. */
export function VeitGroup({ label, hint, error, action, children }: { label: string; hint?: string; error?: string | null; action?: ReactNode; children?: ReactNode }) {
  return (
    <View role="group" aria-label={label} style={{ gap: SPACE[2], minWidth: 0 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: SPACE[2] }}>
        <VeitText variant="label">{label}</VeitText>
        {action}
      </View>
      {hint ? (
        <VeitText variant="small" tone="muted">
          {hint}
        </VeitText>
      ) : null}
      {children}
      {error ? (
        <VeitText variant="small" tone="destructive">
          {error}
        </VeitText>
      ) : null}
    </View>
  );
}
