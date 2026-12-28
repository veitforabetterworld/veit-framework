import type { VeitPlaceSearch } from '@veit/map/search';
import { SPACE, useVeitBack, useVeitStage, useVeitTheme, useVeitUiLocale, VeitIconButton, VeitPressable, VeitScroll, VeitSearchField, VeitText } from '@veit/ui';
import { Search, X } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import type { VeitMapController } from './controller.js';
import { VEIT_MAP_SEARCH_DEBOUNCE_MS, VEIT_MAP_SEARCH_MIN_QUERY, veitMergeSearchHits, veitPlaceSearchHit, veitSearchActiveIndex, veitSearchDisplayOrder, veitSearchEnterHit, veitSearchNeedsOsmAttribution, veitSearchSections, type VeitMapSearchHit } from './searchLogic.js';
import { mapTexts } from './texts.js';

export type VeitMapSearchProps<T = unknown> = {
  map: VeitMapController;
  /** Ortssuche der App, z. B. aus Offlinekarten oder über den eigenen Server. */
  search?: VeitPlaceSearch<T>;
  /** Eigene Objekte, z. B. mit `veitLocalSearch`; sie stehen vor den Orten. */
  local?: (query: string) => readonly VeitMapSearchHit<T>[];
  /** Nach der Auswahl; zum Ziel des Treffers bewegt sich die Karte selbst. */
  onSelect?: (hit: VeitMapSearchHit<T>) => void;
};

const POINT_ZOOM = 18;

/** Suche über der Karte, z. B. in `topStart` von `VeitWorkspace`: auf dem Handy ein Knopf, sonst ein offenes Feld. */
export function VeitMapSearch<T = unknown>({ map, search, local, onSelect }: VeitMapSearchProps<T>) {
  const { colors, radius } = useVeitTheme();
  const locale = useVeitUiLocale();
  const texts = mapTexts(locale);
  const compact = useVeitStage() === 'compact';
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const { places, loading, failed } = usePlaces(map, search, query, locale, texts.unnamed);
  const wanted = query.trim().length >= VEIT_MAP_SEARCH_MIN_QUERY;
  const hits = useMemo(() => veitSearchDisplayOrder(veitMergeSearchHits(wanted && local ? local(query) : [], places)), [wanted, local, query, places]);
  const current = Math.min(active, hits.length - 1);
  const sections = veitSearchSections(hits);

  const close = () => {
    setOpen(false);
    setQuery('');
    setActive(0);
  };
  useVeitBack(open && (compact || query !== ''), close);
  const select = (hit: VeitMapSearchHit<T> | null) => {
    if (!hit) return;
    close();
    const { target } = hit;
    if (target?.type === 'point') map.move({ center: [target.lng, target.lat], zoom: POINT_ZOOM });
    else if (target) map.frame([target.west, target.south, target.east, target.north]);
    onSelect?.(hit);
  };
  const onKey = (key: string) => {
    if (key === 'ArrowDown' || key === 'ArrowUp') setActive(veitSearchActiveIndex(current, hits.length, key));
    else if (key === 'Escape') close();
  };

  const shadow = { boxShadow: '0 4px 16px rgba(0, 0, 0, 0.18)', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, borderRadius: radius + 6 };
  if (compact && !open) {
    return (
      <View style={{ alignSelf: 'flex-start', padding: SPACE[1], ...shadow }}>
        <VeitIconButton icon={Search} label={texts.search} onPress={() => setOpen(true)} />
      </View>
    );
  }
  return (
    <View style={{ width: '100%', maxWidth: 400, gap: SPACE[2] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', padding: SPACE[1], ...shadow }}>
        <View style={{ flex: 1 }}>
          <VeitSearchField
            label={texts.search}
            value={query}
            autoFocus={compact}
            onFocus={() => setOpen(true)}
            onChangeText={(value) => {
              setQuery(value);
              setActive(0);
            }}
            onKeyPress={({ nativeEvent }) => onKey(nativeEvent.key)}
            onSubmitEditing={() => select(veitSearchEnterHit(hits, current))}
          />
        </View>
        {compact ? <VeitIconButton icon={X} label={texts.closeSearch} onPress={close} /> : null}
      </View>
      {open && wanted ? (
        <View style={{ maxHeight: 360, overflow: 'hidden', ...shadow }}>
          <VeitScroll>
            {sections.map(({ group, items }) => (
              <View key={group} role="group" aria-label={group === 'local' ? texts.onMap : texts.places}>
                {sections.length > 1 ? (
                  <VeitText variant="small" tone="muted" style={{ paddingHorizontal: SPACE[3], paddingTop: SPACE[2] }}>
                    {group === 'local' ? texts.onMap : texts.places}
                  </VeitText>
                ) : null}
                {items.map(({ hit, index }) => (
                  <VeitPressable key={hit.id} selected={index === current} onPress={() => select(hit)} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: SPACE[3], paddingVertical: 6, backgroundColor: index === current ? colors.muted : undefined }}>
                    <VeitText variant="label" lines={1}>
                      {hit.label}
                    </VeitText>
                    {hit.subtitle ? (
                      <VeitText variant="small" tone="muted" lines={1}>
                        {hit.subtitle}
                      </VeitText>
                    ) : null}
                  </VeitPressable>
                ))}
              </View>
            ))}
            {loading ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE[2], padding: SPACE[3] }}>
                <ActivityIndicator size="small" color={colors.primary} />
                <VeitText tone="muted">{texts.searching}</VeitText>
              </View>
            ) : failed ? (
              <VeitText tone="destructive" style={{ padding: SPACE[3] }}>
                {texts.searchFailed}
              </VeitText>
            ) : hits.length === 0 ? (
              <VeitText tone="muted" style={{ padding: SPACE[3] }}>
                {texts.noResults}
              </VeitText>
            ) : null}
            {veitSearchNeedsOsmAttribution(hits) ? (
              <VeitText variant="small" tone="muted" style={{ paddingHorizontal: SPACE[3], paddingVertical: SPACE[2] }}>
                {texts.osm}
              </VeitText>
            ) : null}
          </VeitScroll>
        </View>
      ) : null}
    </View>
  );
}

/** Ortssuche mit Wartezeit nach dem Tippen; Orte in der Nähe des Ausschnitts zuerst. */
function usePlaces<T>(map: VeitMapController, search: VeitPlaceSearch<T> | undefined, query: string, locale: string, unnamed: string) {
  const [state, setState] = useState<{ places: VeitMapSearchHit<T>[]; loading: boolean; failed: boolean }>({ places: [], loading: false, failed: false });
  const run = useRef(search);
  run.current = search;
  useEffect(() => {
    const text = query.trim();
    if (text.length < VEIT_MAP_SEARCH_MIN_QUERY || !run.current) return setState({ places: [], loading: false, failed: false });
    const abort = new AbortController();
    setState(({ places }) => ({ places, loading: true, failed: false }));
    const timer = setTimeout(() => {
      const view = map.view();
      const [west, south, east, north] = view?.bounds ?? [];
      const context = {
        signal: abort.signal,
        lang: locale.split('-')[0],
        near: view ? { lng: view.center[0], lat: view.center[1] } : null,
        bounds: view ? { west: west!, south: south!, east: east!, north: north! } : null,
      };
      run.current!(text, context).then(
        (results) => !abort.signal.aborted && setState({ places: results.map((result) => veitPlaceSearchHit(result, unnamed)), loading: false, failed: false }),
        () => !abort.signal.aborted && setState({ places: [], loading: false, failed: true }),
      );
    }, VEIT_MAP_SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [map, query, locale, unnamed]);
  return state;
}
