import type { VeitPlaceSearch } from '@veit/map/search';
import { VeitInput, VeitSpinner, VeitStageButton } from '@veit/react-controls';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

import { useVeitMapOptional } from './MapContext.js';
import { useVeitMapSearch, useVeitSearchNavigate } from './useVeitMapSearch.js';
import { CloseIcon, SearchIcon } from './VeitMapIcons.js';
import { VEIT_DRAW_COLOR, VEIT_DRAW_FILL } from './veitMapDrawLogic.js';
import {
  VEIT_MAP_SEARCH_MIN_QUERY,
  veitMapSearchTextsFor,
  veitSearchActiveIndex,
  veitSearchEnterHit,
  veitSearchNeedsOsmAttribution,
  veitSearchSections,
  type VeitMapSearchHit,
  type VeitMapSearchTexts,
} from './veitMapSearchLogic.js';
import { VeitPixelDot } from './VeitPixelDot.js';
import { VeitCircle } from './VeitShapes.js';

export type VeitMapSearchProps<T = unknown> = {
  /** Ortssuche (`createPlaceSearch` mit eigenem Anbieter); Standard OpenStreetMap, `null` = nur `local`. */
  search?: VeitPlaceSearch<T> | null;
  /** Eigene Objekte des Hosts (Kartenelemente, Pegel …), z. B. mit `veitLocalSearch`. Stehen vor den Orten. */
  local?: (query: string) => readonly VeitMapSearchHit<T>[];
  /**
   * Nach der Auswahl. Mit `target` bewegt die Komponente die Karte vorher selbst (`frame` in `<VeitMap>`), der
   * Host öffnet z. B. das Element.
   */
  onSelect?: (hit: VeitMapSearchHit<T>) => void;
  /**
   * `floating` (Standard): Glas-Knopf auf der Karte, der sich zum Feld öffnet (Plenivo). `field`: immer offenes Feld,
   * z. B. in der Kopfzeile (hochwasserdienst).
   */
  variant?: 'floating' | 'field';
  /** Eigener Inhalt einer Zeile (Abzeichen, Untertitel); Standard: Name und Untertitel. */
  renderHit?: (hit: VeitMapSearchHit<T>) => ReactNode;
  /** Überschriften eigener Gruppen (`hit.group`); `local` und `place` haben Standardtexte. */
  groupLabels?: Record<string, string>;
  /** Karte außerhalb von `<VeitMap>` (Kopfzeile); in Overlays von `<VeitMap>` nicht nötig. */
  map?: MapLibreMap | null;
  /** Den aktiven Treffer als Punkt auf der Karte zeigen (nur in `<VeitMap>`). Standard `true`. */
  preview?: boolean;
  locale?: string;
  texts?: Partial<VeitMapSearchTexts>;
  className?: string;
};

/**
 * Kartensuche: Combobox über `@veit/map/search` (Standard OSM) plus eigene Objekte des Hosts, gruppierte Treffer,
 * Pfeiltasten/Enter/Escape, Vorschau des aktiven Treffers und Sprung der Karte zum Treffer. Quelle: Plenivo
 * `MapFloatingSearch.tsx`/`useMapFloatingSearch.ts`, verallgemeinert mit hochwasserdienst `MapSearch.tsx`.
 */
export function VeitMapSearch<T = unknown>({
  search,
  local,
  onSelect,
  variant = 'floating',
  renderHit,
  groupLabels,
  map,
  preview = true,
  locale,
  texts: textsProp,
  className = '',
}: VeitMapSearchProps<T>) {
  const t = veitMapSearchTextsFor(locale, textsProp);
  const lang = (locale ?? 'de').split('-')[0];
  const ctx = useVeitMapOptional();
  const navigate = useVeitSearchNavigate(map);
  const { query, setQuery, hits, loading, failed, reset } = useVeitMapSearch<T>({ search, local, lang, unnamed: t.unnamed, map });
  const [expanded, setExpanded] = useState(variant === 'field');
  const [listOpen, setListOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const optionId = (index: number) => `${listId}-o${index}`;

  const close = useCallback(() => {
    setListOpen(false);
    setActive(-1);
    if (variant === 'floating') {
      setExpanded(false);
      reset();
    }
  }, [variant, reset]);

  const open = () => {
    setExpanded(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  useEffect(() => {
    if (!expanded) return;
    const onPointer = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) close();
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [expanded, close]);

  const hitsKey = useMemo(() => hits.map((h) => h.id).join('|'), [hits]);
  useEffect(() => {
    setActive(hits.length > 0 ? 0 : -1);
  }, [hitsKey, hits.length]);

  const select = (hit: VeitMapSearchHit<T> | null) => {
    if (!hit) return;
    if (hit.target) navigate(hit.target);
    onSelect?.(hit);
    if (variant === 'field') {
      setQuery(hit.label);
      setListOpen(false);
      setActive(-1);
    } else close();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (variant === 'field' && listOpen) setListOpen(false);
      else close();
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      select(veitSearchEnterHit(hits, active));
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setListOpen(true);
      setActive((i) => veitSearchActiveIndex(i, hits.length, event.key));
    }
  };

  const showList = expanded && listOpen && query.trim().length >= VEIT_MAP_SEARCH_MIN_QUERY;
  const activeHit = showList ? (hits[active] ?? null) : null;
  const sections = veitSearchSections(hits);
  const groupLabel = (group: string) =>
    groupLabels?.[group] ?? (group === 'local' ? t.groupLocal : group === 'place' ? t.groupPlace : group);
  const showHeadings = sections.length > 1;

  return (
    <div ref={wrapRef} className={`relative flex flex-col items-start ${className}`.trim()}>
      {!expanded ? (
        <VeitStageButton label={t.open} icon={<SearchIcon />} aria-expanded={false} onClick={open} />
      ) : (
        <div
          className={`flex w-full min-w-0 items-center gap-1 ${
            variant === 'floating'
              ? 'w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-glass-border bg-glass p-1 text-glass-foreground shadow-glass backdrop-blur-glass'
              : ''
          }`}
        >
          <div className="relative min-w-0 flex-1">
            <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground">
              <SearchIcon />
            </span>
            <VeitInput
              ref={inputRef}
              type="text"
              role="combobox"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              spellCheck={false}
              value={query}
              placeholder={t.placeholder}
              aria-label={t.placeholder}
              aria-expanded={showList}
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={showList && active >= 0 ? optionId(active) : undefined}
              aria-busy={loading}
              className="pl-9 pr-9 pointer-coarse:text-base"
              onChange={(e) => {
                setQuery(e.target.value);
                setListOpen(true);
              }}
              onFocus={() => setListOpen(true)}
              onKeyDown={onKeyDown}
            />
            {loading ? (
              <span className="absolute top-1/2 right-2.5 -translate-y-1/2">
                <VeitSpinner size="sm" />
              </span>
            ) : null}
          </div>
          {variant === 'floating' ? (
            <button
              type="button"
              className="flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:size-11"
              aria-label={t.close}
              onClick={close}
            >
              <CloseIcon />
            </button>
          ) : null}
        </div>
      )}

      {showList ? (
        <div className="absolute top-full z-20 mt-1 max-h-72 w-full min-w-[min(22rem,calc(100vw-2rem))] overflow-y-auto rounded-lg border border-border bg-card py-1 text-foreground shadow-lg">
          <ul id={listId} role="listbox" aria-label={t.placeholder}>
            {sections.map((section) => (
              <li key={section.group} role="presentation">
                {showHeadings ? (
                  <div role="presentation" className="px-3 pt-2 pb-1 text-xs font-medium text-muted-foreground">
                    {groupLabel(section.group)}
                  </div>
                ) : null}
                <ul role="group" aria-label={groupLabel(section.group)}>
                  {section.items.map(({ hit, index }) => (
                    <li
                      key={hit.id}
                      id={optionId(index)}
                      role="option"
                      aria-selected={index === active}
                      className={`mx-1 cursor-pointer rounded-md px-2 py-2 text-sm ${index === active ? 'bg-muted' : 'hover:bg-muted'}`}
                      onPointerEnter={() => setActive(index)}
                      onPointerDown={(e) => e.preventDefault()}
                      onClick={() => select(hit)}
                    >
                      {renderHit ? (
                        renderHit(hit)
                      ) : (
                        <>
                          <div className="truncate font-medium">{hit.label}</div>
                          <div className="truncate text-xs text-muted-foreground">
                            {hit.subtitle || (hit.group === 'place' ? t.placeSource : '')}
                          </div>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          {loading && hits.length === 0 ? (
            <div className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground">
              <VeitSpinner size="sm" />
              {t.loading}
            </div>
          ) : null}
          {!loading && !failed && hits.length === 0 ? <div className="px-3 py-2 text-sm text-muted-foreground">{t.noResults}</div> : null}
          {failed ? (
            <div role="alert" className="px-3 py-2 text-sm text-destructive">
              {t.error}
            </div>
          ) : null}
          {veitSearchNeedsOsmAttribution(hits) ? <div className="px-3 py-1.5 text-xs text-muted-foreground">{t.attribution}</div> : null}
        </div>
      ) : null}

      {preview && ctx && activeHit?.target?.type === 'point' ? (
        <VeitPixelDot
          position={[activeHit.target.lng, activeHit.target.lat]}
          radius={7}
          color={VEIT_DRAW_COLOR}
          fillColor={VEIT_DRAW_FILL}
          title={activeHit.label}
        />
      ) : null}
    </div>
  );
}

export type VeitMapSearchPreviewItem = { id: string; lng: number; lat: number; label?: string };

export type VeitMapSearchPreviewProps = {
  /** Treffer (z. B. POIs aus `searchPoisAround`), als Punkte gezeigt. */
  results: readonly VeitMapSearchPreviewItem[];
  /** Umkreis der Suche um `center` zeigen (Kategoriesuche). */
  center?: readonly [lng: number, lat: number] | null;
  radiusKm?: number;
  /** Tooltip am Mittelpunkt. */
  centerLabel?: string;
  /** Klick auf einen Treffer (z. B. übernehmen). */
  onPick?: (item: VeitMapSearchPreviewItem) => void;
  /** Karte auf die Treffer einpassen, wenn sie sich ändern. Standard `true`. */
  fit?: boolean;
  color?: string;
};

/** Mindestradius des gezeigten Umkreises (m). */
const PREVIEW_MIN_RADIUS_M = 100;
/** Beim Einpassen nicht näher als diese Zoomstufe. */
const PREVIEW_MAX_ZOOM = 15;

/**
 * Trefferliste auf der Karte: Punkte, optional Suchumkreis mit Mittelpunkt, Einpassen der Karte. Nur in
 * `<VeitMap>`. Quelle: Plenivo `MapSearchPreview.tsx`.
 */
export function VeitMapSearchPreview({
  results,
  center,
  radiusKm,
  centerLabel,
  onPick,
  fit = true,
  color = VEIT_DRAW_COLOR,
}: VeitMapSearchPreviewProps) {
  const ctx = useVeitMapOptional();
  const frame = ctx?.frame;
  const key = results.map((r) => `${r.id}:${r.lng}:${r.lat}`).join('|');
  useEffect(() => {
    if (!fit || !frame || results.length === 0) return;
    frame(
      results.map((r) => [r.lng, r.lat] as [number, number]),
      { maxZoom: PREVIEW_MAX_ZOOM },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` deckt die Treffer ab
  }, [fit, frame, key]);
  if (!ctx) return null;
  return (
    <>
      {center && radiusKm != null ? (
        <>
          <VeitCircle
            center={center}
            radiusMeters={Math.max(PREVIEW_MIN_RADIUS_M, radiusKm * 1000)}
            paint={{ color, weight: 2, opacity: 0.55, fillOpacity: 0.06, dashArray: [3, 3] }}
          />
          <VeitPixelDot position={center} radius={6} color={color} fillColor={VEIT_DRAW_FILL} weight={3} title={centerLabel} />
        </>
      ) : null}
      {results.map((r) => (
        <VeitPixelDot
          key={r.id}
          position={[r.lng, r.lat]}
          radius={7}
          color={color}
          fillColor={VEIT_DRAW_FILL}
          title={r.label}
          onClick={onPick ? () => onPick(r) : undefined}
        />
      ))}
    </>
  );
}
