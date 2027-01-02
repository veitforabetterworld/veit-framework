import { SPACE, useVeitMeasure, useVeitTheme, VeitText } from '@veit/ui';
import { useState } from 'react';
import { Platform, View, type GestureResponderEvent, type ViewStyle } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text } from 'react-native-svg';
import { linePath, niceTicks, pickIndices } from './scale.js';

export type VeitChartSeries = {
  label: string;
  values: readonly number[];
  color?: string;
  dashed?: boolean;
};

const HEIGHT = 240;
const PAD = { top: 10, right: 14, bottom: 26 };

/**
 * Werte über die Zeit, als Linien oder Balken (`bars`, nur die erste Reihe). Berühren oder Überfahren zeigt die Werte einer
 * Stelle oben, sonst stehen dort die letzten.
 */
export function VeitTimeChart({ label, points, series, format, formatAxis = format, bars = false, step = false }: {
  /** Was zu sehen ist, für Screenreader. */
  label: string;
  /** Je Stelle: kurz für die Achse, lang für die Ablesung. */
  points: readonly { short: string; long: string }[];
  series: readonly VeitChartSeries[];
  format: (value: number) => string;
  formatAxis?: (value: number) => string;
  bars?: boolean;
  /** Der Wert gilt bis zur nächsten Stelle (Kontostand). */
  step?: boolean;
}) {
  const { colors, fontFamily } = useVeitTheme();
  const [box, onLayout] = useVeitMeasure();
  const [at, setAt] = useState<number | null>(null);
  const shown = Math.min(at ?? points.length - 1, points.length - 1);
  const width = box?.width ?? 0;
  const all = series.flatMap(({ values }) => values);
  const ticks = niceTicks(Math.min(0, ...all), Math.max(0, ...all), 5);
  const [low, high] = [ticks[0]!, ticks.at(-1)!];
  const labels = ticks.map(formatAxis);
  const left = Math.min(90, 14 + 7 * Math.max(...labels.map((text) => text.length)));
  const inner = { width: Math.max(1, width - left - PAD.right), height: HEIGHT - PAD.top - PAD.bottom };
  const slot = inner.width / Math.max(1, points.length);
  const x = (index: number) => left + (bars ? (index + 0.5) * slot : points.length < 2 ? inner.width / 2 : (index / (points.length - 1)) * inner.width);
  const y = (value: number) => PAD.top + inner.height - ((value - low) / (high - low)) * inner.height;
  const color = (index: number) => series[index]!.color ?? [colors.primary, colors.success, colors.warning, colors.mutedForeground][index % 4]!;
  const read = (px: number) => setAt(Math.max(0, Math.min(points.length - 1, bars ? Math.floor((px - left) / slot) : Math.round(((px - left) / inner.width) * (points.length - 1)))));
  const touch = (event: GestureResponderEvent) => read(event.nativeEvent.locationX);
  const hover =
    Platform.OS === 'web'
      ? { onPointerMove: (event: { nativeEvent: PointerEvent; currentTarget: unknown }) => read(event.nativeEvent.clientX - (event.currentTarget as HTMLElement).getBoundingClientRect().left), onPointerLeave: () => setAt(null) }
      : { onStartShouldSetResponder: () => true, onMoveShouldSetResponder: () => true, onResponderGrant: touch, onResponderMove: touch, onResponderRelease: () => setAt(null), onResponderTerminate: () => setAt(null) };
  if (points.length === 0) return null;
  const font = { fontSize: 11, fontFamily, fill: colors.mutedForeground };
  return (
    <View style={{ gap: SPACE[2], alignSelf: 'stretch' }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: SPACE[4], rowGap: 2 }}>
        <VeitText variant="small" tone="muted">
          {points[shown]!.long}
        </VeitText>
        {series.map((entry, index) => (
          <View key={entry.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 14, height: 0, borderTopWidth: 3, borderStyle: entry.dashed ? 'dotted' : 'solid', borderColor: color(index) }} />
            {series.length > 1 ? (
              <VeitText variant="small" tone="muted">
                {entry.label}
              </VeitText>
            ) : null}
            <VeitText variant="label" style={{ fontVariant: ['tabular-nums'] }}>
              {format(entry.values[shown] ?? 0)}
            </VeitText>
          </View>
        ))}
      </View>
      <View onLayout={onLayout} {...(hover as object)} style={[{ height: HEIGHT }, Platform.OS === 'web' ? ({ touchAction: 'pan-y' } as unknown as ViewStyle) : null]}>
        {width > 0 ? (
          <Svg width={width} height={HEIGHT} accessibilityRole="image" accessibilityLabel={label} pointerEvents="none">
            {ticks.map((tick, index) => (
              <G key={tick}>
                <Line x1={left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} stroke={tick === 0 ? colors.mutedForeground : colors.border} strokeOpacity={tick === 0 ? 0.6 : 1} />
                <Text {...font} x={left - 8} y={y(tick) + 4} textAnchor="end">
                  {labels[index]}
                </Text>
              </G>
            ))}
            {pickIndices(points.length, Math.max(2, Math.min(7, Math.floor(inner.width / 80)))).map((index, n, list) => (
              <Text key={index} {...font} x={x(index)} y={HEIGHT - 8} textAnchor={bars ? 'middle' : n === 0 ? 'start' : n === list.length - 1 ? 'end' : 'middle'}>
                {points[index]!.short}
              </Text>
            ))}
            {bars
              ? series[0]!.values.map((value, index) => <Rect key={index} x={x(index) - slot * 0.36} width={Math.max(1, slot * 0.72)} y={Math.min(y(0), y(value))} height={Math.abs(y(value) - y(0))} rx={Math.min(3, slot * 0.2)} fill={color(0)} fillOpacity={at === null || at === index ? 1 : 0.4} />)
              : series.map((entry, index) => <Path key={entry.label} d={linePath(entry.values, x, y, step)} fill="none" stroke={color(index)} strokeWidth={2} strokeLinejoin="round" strokeDasharray={entry.dashed ? '6 4' : undefined} />)}
            {at !== null && !bars ? (
              <>
                <Line x1={x(shown)} x2={x(shown)} y1={PAD.top} y2={HEIGHT - PAD.bottom} stroke={colors.mutedForeground} strokeDasharray="3 3" />
                {series.map((entry, index) => (
                  <Circle key={entry.label} cx={x(shown)} cy={y(entry.values[shown] ?? 0)} r={4} fill={color(index)} stroke={colors.card} strokeWidth={2} />
                ))}
              </>
            ) : null}
          </Svg>
        ) : null}
      </View>
    </View>
  );
}
