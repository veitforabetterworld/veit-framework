import { SPACE, useVeitMeasure, useVeitTheme, VeitText } from '@veit/ui';
import { sankey, sankeyLinkHorizontal } from 'd3-sankey';
import { useMemo, useState } from 'react';
import { Platform, View } from 'react-native';
import Svg, { G, Path, Rect, Text } from 'react-native-svg';

export type VeitSankeyNode = { id: string; label: string; color: string; /** Beschriftung links (Herkunft), rechts (Ziel) oder darüber. */ side: 'left' | 'right' | 'top' };
export type VeitSankeyLink = { source: string; target: string; value: number; color: string; label: string };

const shorten = (text: string, width: number) => {
  const max = Math.floor(width / 6.2);
  return text.length > max ? `${text.slice(0, Math.max(1, max - 1))}…` : text;
};

/** Woher etwas kommt und wohin es geht, die Breite zeigt die Menge. Antippen oder Überfahren nennt den Betrag. */
export function VeitSankey({ label, nodes, links, format }: { label: string; nodes: readonly VeitSankeyNode[]; links: readonly VeitSankeyLink[]; format: (value: number) => string }) {
  const { colors, fontFamily } = useVeitTheme();
  const [box, onLayout] = useVeitMeasure();
  const [chosen, setChosen] = useState<{ nodes: ReadonlySet<string>; link?: number; text: string } | null>(null);
  const width = Math.floor(box?.width ?? 0);
  const side = Math.max(56, Math.min(150, width * 0.24));
  const height = Math.max(300, 24 + Math.max(...(['left', 'right'] as const).map((at) => nodes.filter((node) => node.side === at).length)) * 34);
  const layout = useMemo(() => {
    if (width === 0 || links.length === 0) return null;
    const graph = sankey<VeitSankeyNode, Omit<VeitSankeyLink, 'source' | 'target'>>()
      .nodeId((node) => node.id)
      .nodeWidth(18)
      .nodePadding(10)
      .extent([[side, 24], [width - side, height - 8]])({ nodes: nodes.map((node) => ({ ...node })), links: links.map((link) => ({ ...link })) });
    return { ...graph, path: sankeyLinkHorizontal<VeitSankeyNode, Omit<VeitSankeyLink, 'source' | 'target'>>() };
  }, [nodes, links, width, height, side]);
  const idOf = (end: unknown) => (end as VeitSankeyNode).id;
  const events = (choice: NonNullable<typeof chosen>) => (Platform.OS === 'web' ? { onPointerEnter: () => setChosen(choice), onClick: () => setChosen(choice) } : { onPress: () => setChosen(choice) });
  return (
    <View onLayout={onLayout} style={{ alignSelf: 'stretch', gap: SPACE[1] }} {...(Platform.OS === 'web' ? { onPointerLeave: () => setChosen(null) } : {})}>
      <VeitText variant="label" lines={2} style={{ minHeight: 40, fontVariant: ['tabular-nums'] }}>
        {chosen?.text ?? ''}
      </VeitText>
      {layout ? (
        <Svg width={width} height={height} accessibilityRole="image" accessibilityLabel={label}>
          {layout.links.map((link, index) => {
            const [source, target] = [idOf(link.source), idOf(link.target)];
            const on = !chosen || (chosen.link === undefined ? chosen.nodes.has(source) && chosen.nodes.has(target) : chosen.link === index);
            return <Path key={index} d={layout.path(link) ?? ''} fill="none" stroke={link.color} strokeWidth={Math.max(1, link.width ?? 0)} strokeOpacity={on ? 0.45 : 0.12} {...(events({ nodes: new Set([source, target]), link: index, text: `${link.label}: ${format(link.value)}` }) as object)} />;
          })}
          {layout.nodes.map((node) => {
            const [x0, x1, y0, y1] = [node.x0 ?? 0, node.x1 ?? 0, node.y0 ?? 0, node.y1 ?? 0];
            const near = new Set([node.id, ...layout.links.filter((link) => idOf(link.source) === node.id || idOf(link.target) === node.id).flatMap((link) => [idOf(link.source), idOf(link.target)])]);
            const top = node.side === 'top';
            return (
              <G key={node.id} opacity={!chosen || chosen.nodes.has(node.id) ? 1 : 0.35} {...(events({ nodes: near, text: `${node.label}: ${format(node.value ?? 0)}` }) as object)}>
                <Rect x={x0} y={y0} width={x1 - x0} height={Math.max(2, y1 - y0)} rx={2} fill={node.color} />
                <Text x={top ? (x0 + x1) / 2 : node.side === 'left' ? x0 - 6 : x1 + 6} y={top ? y0 - 8 : (y0 + y1) / 2 + 4} textAnchor={top ? 'middle' : node.side === 'left' ? 'end' : 'start'} fontSize={11} fontFamily={fontFamily} fill={colors.foreground}>
                  {top ? `${node.label} ${format(node.value ?? 0)}` : shorten(node.label, side - 8)}
                </Text>
              </G>
            );
          })}
        </Svg>
      ) : null}
    </View>
  );
}
