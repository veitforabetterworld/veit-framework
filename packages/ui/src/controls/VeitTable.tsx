import { ArrowDown, ArrowUp, ListFilter } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { SPACE, TARGET, withAlpha } from '../core/theme.js';
import { VeitIcon } from '../core/VeitIcon.js';
import { useVeitMeasure } from '../core/VeitStage.js';
import { VeitText } from '../core/VeitText.js';
import { useVeitTexts, useVeitTheme, useVeitUiLocale } from '../core/VeitUiProvider.js';
import { sortRows, type SortValue, type VeitTableSort } from '../logic/tableSort.js';
import { VeitButton, VeitIconButton } from './VeitButton.js';
import { VeitList, VeitListItem } from './VeitContent.js';
import { VeitCheckMark } from './VeitCheckMark.js';
import { VeitPressable } from './VeitPressable.js';

export type VeitTableColumn<T> = {
  key: string;
  title: string;
  /** Kurzer Text wird in einer Zeile gezeigt. Leer lassen, was es nicht gibt. */
  cell: (row: T) => ReactNode;
  /** Macht die Spalte sortierbar. */
  sort?: (row: T) => SortValue;
  align?: 'end';
  /** Mindestbreite, Standard 120. */
  width?: number;
  /** Öffnet den Filter der Spalte; `filtered` hebt ihn hervor. */
  onFilter?: () => void;
  filtered?: boolean;
};

const PAGE = 100;

/**
 * Tabelle, auf schmalen Flächen eine Liste: die erste Spalte ist dort der Titel, die übrigen stehen darunter. Zu viele
 * Spalten lassen sich seitlich schieben. Zeigt 100 Zeilen, danach „Mehr anzeigen“.
 */
export function VeitTable<T>({ label, columns, rows, rowKey, onRowPress, selected, onToggle, footer }: {
  label: string;
  columns: readonly VeitTableColumn<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string | number;
  onRowPress?: (row: T) => void;
  /** Mehrfachauswahl: Kästchen vor jeder Zeile. */
  selected?: ReadonlySet<string | number>;
  onToggle?: (row: T) => void;
  /** Summenzeile: je Spalte ein Text. */
  footer?: Readonly<Record<string, string>>;
}) {
  const { colors, radius } = useVeitTheme();
  const texts = useVeitTexts();
  const locale = useVeitUiLocale();
  const [box, onLayout] = useVeitMeasure();
  const [sort, setSort] = useState<VeitTableSort | null>(null);
  const [shown, setShown] = useState(PAGE);
  const by = sort && columns.find((column) => column.key === sort.column)?.sort;
  const sorted = by ? sortRows(rows, by, sort.descending, locale) : rows;
  const page = sorted.slice(0, shown);
  const press = (row: T) => (selected && onToggle ? () => onToggle(row) : onRowPress ? () => onRowPress(row) : undefined);
  const compact = box !== null && box.width < 560;
  const sortable = columns.filter((column) => column.sort);
  const more = sorted.length > shown ? <VeitButton variant="secondary" title={`${texts.showMore} (${sorted.length - shown})`} onPress={() => setShown(shown + PAGE)} style={{ alignSelf: 'center' }} /> : null;
  const toggleSort = (key: string) => setSort((before) => (before?.column !== key ? { column: key, descending: false } : before.descending ? null : { column: key, descending: true }));

  let table: ReactNode = null;
  if (compact) {
    const [first, ...rest] = columns;
    table = (
      <>
        {sortable.length > 1 || columns.some((column) => column.onFilter) ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: SPACE[1] }}>
            {columns.filter((column) => column.sort || column.onFilter).map((column) => (
              <HeaderCell key={column.key} column={column} sort={sort} onSort={toggleSort} />
            ))}
          </ScrollView>
        ) : null}
        <VeitList>
          {page.map((row) => {
            const title = first!.cell(row);
            return (
              <VeitListItem key={rowKey(row)} title={typeof title === 'string' ? title : ''} leading={typeof title === 'string' ? undefined : title} checked={selected?.has(rowKey(row))} onPress={press(row)}>
                <View style={{ gap: 2 }}>
                  {rest.map((column) => {
                    const value = column.cell(row);
                    return value == null || value === '' ? null : (
                      <View key={column.key} style={{ flexDirection: 'row', gap: SPACE[2], alignItems: 'center' }}>
                        <VeitText variant="small" tone="muted" style={{ width: 110 }} lines={1}>
                          {column.title}
                        </VeitText>
                        <View style={{ flex: 1, minWidth: 0 }}>{typeof value === 'string' || typeof value === 'number' ? <VeitText variant="small">{value}</VeitText> : value}</View>
                      </View>
                    );
                  })}
                </View>
              </VeitListItem>
            );
          })}
        </VeitList>
        {footer ? <FooterList columns={columns} footer={footer} /> : null}
      </>
    );
  } else if (box) {
    const cell = (column: VeitTableColumn<T>) => ({ flexGrow: column.width ?? 120, flexBasis: column.width ?? 120, flexShrink: 0, paddingHorizontal: SPACE[3], alignItems: column.align === 'end' ? 'flex-end' : 'flex-start', justifyContent: 'center' }) as const;
    const width = Math.max(box.width - 2, columns.reduce((sum, column) => sum + (column.width ?? 120), selected ? 46 : 0));
    table = (
      <ScrollView horizontal style={{ borderWidth: 1, borderColor: colors.border, borderRadius: radius + 4, backgroundColor: colors.card }}>
        <View role="table" aria-label={label} style={{ width }}>
          <View role="row" style={{ flexDirection: 'row', minHeight: TARGET, backgroundColor: colors.muted }}>
            {selected ? <View role="columnheader" style={{ width: 46 }} /> : null}
            {columns.map((column) => (
              <View key={column.key} role="columnheader" aria-sort={sort?.column === column.key ? (sort.descending ? 'descending' : 'ascending') : undefined} style={[cell(column), { paddingHorizontal: column.sort || column.onFilter ? 0 : SPACE[3] }]}>
                <HeaderCell column={column} sort={sort} onSort={toggleSort} />
              </View>
            ))}
          </View>
          {page.map((row) => {
            const on = selected?.has(rowKey(row)) ?? false;
            const line = (
              <>
                {selected ? (
                  <View style={{ width: 46, alignItems: 'center', justifyContent: 'center' }}>
                    <VeitCheckMark checked={on} />
                  </View>
                ) : null}
                {columns.map((column) => {
                  const value = column.cell(row);
                  return (
                    <View key={column.key} role="cell" style={cell(column)}>
                      {typeof value === 'string' || typeof value === 'number' ? (
                        <VeitText lines={2} style={column.align === 'end' ? { fontVariant: ['tabular-nums'] } : null}>
                          {value}
                        </VeitText>
                      ) : (
                        value
                      )}
                    </View>
                  );
                })}
              </>
            );
            const style = { flexDirection: 'row', minHeight: TARGET, paddingVertical: SPACE[1], borderRadius: 0, borderTopWidth: 1, borderColor: colors.border, backgroundColor: on ? withAlpha(colors.primary, 0.1) : undefined } as const;
            const onPress = press(row);
            return onPress ? (
              <VeitPressable key={rowKey(row)} role="none" selected={on} onPress={onPress} style={style}>
                {line}
              </VeitPressable>
            ) : (
              <View key={rowKey(row)} role="row" style={style}>
                {line}
              </View>
            );
          })}
          {footer ? (
            <View role="row" style={{ flexDirection: 'row', minHeight: TARGET, borderTopWidth: 2, borderColor: colors.border }}>
              {selected ? <View style={{ width: 46 }} /> : null}
              {columns.map((column) => (
                <View key={column.key} role="cell" style={cell(column)}>
                  <VeitText variant="label" style={{ fontVariant: ['tabular-nums'] }}>
                    {footer[column.key] ?? ''}
                  </VeitText>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </ScrollView>
    );
  }
  return (
    <View onLayout={onLayout} style={{ alignSelf: 'stretch', gap: SPACE[2], minHeight: TARGET }}>
      {table}
      {more}
    </View>
  );
}

function HeaderCell<T>({ column, sort, onSort }: { column: VeitTableColumn<T>; sort: VeitTableSort | null; onSort: (key: string) => void }) {
  const { colors } = useVeitTheme();
  const texts = useVeitTexts();
  const on = sort?.column === column.key;
  const title = (
    <VeitText variant="small" tone={on ? 'primary' : 'muted'} lines={2} style={{ fontWeight: '600', flexShrink: 1 }}>
      {column.title}
    </VeitText>
  );
  if (!column.sort && !column.onFilter) return title;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', maxWidth: '100%' }}>
      {column.sort ? (
        <VeitPressable label={`${texts.sort}: ${column.title}${on ? `, ${sort.descending ? texts.descending : texts.ascending}` : ''}`} onPress={() => onSort(column.key)} style={{ minHeight: TARGET, flexDirection: 'row', alignItems: 'center', gap: SPACE[1], paddingHorizontal: SPACE[3], flexShrink: 1 }}>
          {title}
          {on ? <VeitIcon icon={sort.descending ? ArrowDown : ArrowUp} size={14} color={colors.primary} /> : null}
        </VeitPressable>
      ) : (
        <View style={{ paddingLeft: SPACE[3], flexShrink: 1 }}>{title}</View>
      )}
      {column.onFilter ? <VeitIconButton icon={ListFilter} label={`${texts.filter}: ${column.title}`} pressed={column.filtered} onPress={column.onFilter} /> : null}
    </View>
  );
}

function FooterList<T>({ columns, footer }: { columns: readonly VeitTableColumn<T>[]; footer: Readonly<Record<string, string>> }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE[3], paddingHorizontal: SPACE[3] }}>
      {columns.filter((column) => footer[column.key]).map((column) => (
        <VeitText key={column.key} variant="label">{`${column.title}: ${footer[column.key]}`}</VeitText>
      ))}
    </View>
  );
}
