import type { ReactNode } from 'react';
import { View } from 'react-native';
import { SPACE } from '../core/theme.js';
import { useVeitScroll } from '../core/VeitScroll.js';
import { DragItem, DragZones, DropArea, DropMark, useDragScroll, useDropIndex } from './VeitDragZones.js';

const ZONE = 'grid';
const FILL = [0, 1, 2, 3, 4];

/**
 * Raster zum Umsortieren (Kacheln, Fotos): mit der Maus ziehen, mit dem Finger erst kurz halten, mit Alt und Pfeiltasten.
 * `min` wie bei `VeitGrid`; `wide` füllt eine ganze Zeile.
 */
export function VeitSortableGrid<T>({ items, min = 260, renderItem, onSort, disabled }: { items: readonly { key: string; label: string; item: T; wide?: boolean }[]; min?: number; renderItem: (item: T) => ReactNode; onSort: (items: T[]) => void; disabled?: boolean }) {
  const keys = items.map(({ key }) => key);
  return (
    <DragZones
      grid
      disabled={disabled}
      zones={[{ id: ZONE, keys }]}
      onDrop={(key, { index }) => {
        const rest = items.filter((entry) => entry.key !== key);
        const moved = items.find((entry) => entry.key === key)!;
        onSort([...rest.slice(0, index), moved, ...rest.slice(index)].map(({ item }) => item));
      }}
      renderGhost={(key) => {
        const entry = items.find((other) => other.key === key);
        return entry ? renderItem(entry.item) : null;
      }}
    >
      <Cells items={items} keys={keys} min={min} renderItem={renderItem} />
    </DragZones>
  );
}

function Cells<T>({ items, keys, min, renderItem }: { items: readonly { key: string; label: string; item: T; wide?: boolean }[]; keys: readonly string[]; min: number; renderItem: (item: T) => ReactNode }) {
  const scroll = useVeitScroll();
  useDragScroll({
    rect: () => new Promise((resolve) => (scroll ? scroll.measure((top, bottom) => resolve({ x: -Infinity, y: top, width: Infinity, height: bottom - top })) : resolve(null))),
    by: (_, dy) => void scroll?.by(dy),
  });
  const mark = useDropIndex(ZONE, keys);
  const cell = { flexGrow: 1, flexBasis: min + SPACE[4], minWidth: 0, paddingHorizontal: SPACE[2] } as const;
  return (
    <DropArea id={ZONE} style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -SPACE[2] }}>
      {items.map(({ key, label, item, wide }, index) => (
        <View key={key} style={[cell, wide ? { flexBasis: '100%' } : null, { paddingVertical: SPACE[2] }]}>
          {mark === index || (mark === items.length && index === items.length - 1) ? <DropMark /> : null}
          <DragItem id={key} label={label} style={{ flexGrow: 1 }}>
            {renderItem(item)}
          </DragItem>
        </View>
      ))}
      {FILL.map((index) => (
        <View key={`fill-${index}`} style={cell} />
      ))}
    </DropArea>
  );
}
