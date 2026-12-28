import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SPACE } from '../core/theme.js';
import { useVeitStage, VeitStage } from '../core/VeitStage.js';
import { useVeitTheme } from '../core/VeitUiProvider.js';

const WIDTHS = { form: 640, content: 960, wide: 1280 } as const;

/** Scrollende Seite unter der Kopfzeile. `width` begrenzt den Inhalt auf großen Fenstern. */
export function VeitPage({ header, width = 'content', refreshing, onRefresh, children }: { header?: ReactNode; width?: keyof typeof WIDTHS; refreshing?: boolean; onRefresh?: () => void; children: ReactNode }) {
  const { colors } = useVeitTheme();
  return (
    <VeitStage style={{ flex: 1, backgroundColor: colors.background }}>
      {header}
      <KeyboardAvoidingView behavior="padding" enabled={Platform.OS !== 'web'} style={{ flex: 1 }}>
        <ScrollView
          role="main"
          keyboardShouldPersistTaps="handled"
          refreshControl={onRefresh ? <RefreshControl refreshing={refreshing ?? false} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} /> : undefined}
          contentContainerStyle={{ flexGrow: 1 }}
        >
          <PageBody maxWidth={WIDTHS[width]}>{children}</PageBody>
        </ScrollView>
      </KeyboardAvoidingView>
    </VeitStage>
  );
}

function PageBody({ maxWidth, children }: { maxWidth: number; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const gutter = useVeitStage() === 'compact' ? SPACE[4] : SPACE[6];
  return <View style={{ width: '100%', maxWidth, alignSelf: 'center', gap: SPACE[4], paddingTop: gutter, paddingBottom: gutter + insets.bottom, paddingLeft: gutter + insets.left, paddingRight: gutter + insets.right }}>{children}</View>;
}

/** Karten im Raster: so viele Spalten, wie mit `min` Pixeln Breite passen. */
export function VeitGrid({ min = 260, children }: { min?: number; children: readonly ReactNode[] }) {
  // Leere Platzhalter halten die letzte Zeile in Spaltenbreite.
  const fill = Array.from({ length: 5 }, (_, index) => <View key={`fill-${index}`} style={{ flexGrow: 1, flexBasis: min, marginBottom: -SPACE[4] }} />);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE[4] }}>
      {children.map((child, index) => (
        <View key={index} style={{ flexGrow: 1, flexBasis: min, minWidth: 0 }}>
          {child}
        </View>
      ))}
      {fill}
    </View>
  );
}
