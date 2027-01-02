import { Children, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SPACE } from '../core/theme.js';
import { VeitScroll } from '../core/VeitScroll.js';
import { useVeitStage, VeitStage } from '../core/VeitStage.js';
import { useVeitTheme } from '../core/VeitUiProvider.js';

const WIDTHS = { form: 640, content: 960, wide: 1280 } as const;

/**
 * Scrollende Seite unter der Kopfzeile. `width` begrenzt den Inhalt auf großen Fenstern. `subheader` (Reiter, Filter) bleibt
 * beim Scrollen stehen. Mit `fill` scrollt nicht die Seite, sondern der Inhalt selbst und füllt alles aus (Tafel, Kalender,
 * `VeitSplitView`).
 */
export function VeitPage({ header, subheader, fill, width = 'content', refreshing, onRefresh, children }: { header?: ReactNode; subheader?: ReactNode; fill?: boolean; width?: keyof typeof WIDTHS; refreshing?: boolean; onRefresh?: () => void; children: ReactNode }) {
  const { colors } = useVeitTheme();
  return (
    <VeitStage style={{ flex: 1, backgroundColor: colors.background }}>
      {header}
      {subheader ? <Subheader>{subheader}</Subheader> : null}
      <KeyboardAvoidingView behavior="padding" enabled={Platform.OS !== 'web'} style={{ flex: 1, minHeight: 0 }}>
        {fill ? (
          <View role="main" style={{ flex: 1, minHeight: 0 }}>
            {children}
          </View>
        ) : (
          <VeitScroll
            role="main"
            refreshControl={onRefresh ? <RefreshControl refreshing={refreshing ?? false} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} /> : undefined}
            contentContainerStyle={{ flexGrow: 1 }}
          >
            <PageBody maxWidth={WIDTHS[width]}>{children}</PageBody>
          </VeitScroll>
        )}
      </KeyboardAvoidingView>
    </VeitStage>
  );
}

function Subheader({ children }: { children: ReactNode }) {
  const { colors } = useVeitTheme();
  const insets = useSafeAreaInsets();
  const gutter = useVeitStage() === 'compact' ? SPACE[3] : SPACE[6];
  return <View style={{ gap: SPACE[2], paddingVertical: SPACE[2], paddingLeft: gutter + insets.left, paddingRight: gutter + insets.right, backgroundColor: colors.card, borderBottomWidth: 1, borderColor: colors.border }}>{children}</View>;
}

function PageBody({ maxWidth, children }: { maxWidth: number; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const gutter = useVeitStage() === 'compact' ? SPACE[4] : SPACE[6];
  return <View style={{ width: '100%', maxWidth, alignSelf: 'center', gap: SPACE[4], paddingTop: gutter, paddingBottom: gutter + insets.bottom, paddingLeft: gutter + insets.left, paddingRight: gutter + insets.right }}>{children}</View>;
}

const FILL = [0, 1, 2, 3, 4];

/** Karten im Raster: so viele Spalten, wie mit `min` Pixeln Breite passen. */
export function VeitGrid({ min = 260, children }: { min?: number; children: ReactNode }) {
  // Abstände als Innenabstand: Die leeren Platzhalter halten die letzte Zeile in Spaltenbreite und brauchen selbst keine Höhe.
  const cell = { flexGrow: 1, flexBasis: min + SPACE[4], minWidth: 0, paddingHorizontal: SPACE[2] } as const;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -SPACE[2] }}>
      {Children.toArray(children).map((child, index) => (
        <View key={index} style={{ ...cell, paddingVertical: SPACE[2] }}>
          {child}
        </View>
      ))}
      {FILL.map((index) => (
        <View key={`fill-${index}`} style={cell} />
      ))}
    </View>
  );
}
