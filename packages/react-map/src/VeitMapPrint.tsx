import {
  buildMapPdf,
  printRegionBounds,
  savePdf,
  veitMapPrintTextsFor,
  type VeitMapPdfContext,
  type VeitMapPrintTexts,
  type VeitPrintLegendRow,
} from '@veit/map/print';
import { ChoiceButton, ChoiceButtonGroup, VeitDialogDetailField, VeitInput, VeitSwitch, veitDialogFormStackClass } from '@veit/react-controls';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { useCallback, useId, useMemo, useRef, useState } from 'react';

import { useMap, useVeitMapOptional } from './MapContext.js';
import { useVeitMapInteractionTick } from './useVeitMapInteractionTick.js';
import { VeitMaskPolygon } from './VeitMaskPolygon.js';
import {
  VEIT_MAP_PRINT_FIELD_MAX,
  VEIT_MAP_PRINT_PAPERS,
  veitBboxRing,
  veitMapPrintAspect,
  veitMapPrintFormTextsFor,
  veitMapPrintHasOrientation,
  veitMapPrintTitle,
  type VeitMapPrintFormTexts,
  type VeitMapPrintSettings,
} from './veitMapPrintFormLogic.js';

export type UseVeitMapPrintOptions = {
  /** Karte; Standard: die umgebende `<VeitMap>`. */
  map?: MapLibreMap | null;
  /** Legendenzeilen, auch abhängig vom gedruckten Ausschnitt (nur sichtbare Einträge). */
  legend?: readonly VeitPrintLegendRow[] | ((bounds: [number, number, number, number]) => readonly VeitPrintLegendRow[]);
  /** Quellenangabe der Karte. */
  attribution?: string;
  /** Titel, wenn das Feld leer ist (z. B. Name der Karte), auch Dateiname. */
  fallbackTitle: string;
  /** Texte im PDF (`@veit/map/print`); Standard nach `locale`. */
  pdfTexts?: Partial<VeitMapPrintTexts>;
  locale?: string;
  /** PDF-Metadatum `creator` ohne Urheber (App-Name). */
  creator?: string;
  /** Anhänge des Hosts (z. B. Verkehrszeichen-Liste) oder Zeichnungen auf Seite 1. */
  extraPages?: (ctx: VeitMapPdfContext) => void | Promise<void>;
};

export type VeitMapPrintState = {
  busy: boolean;
  failed: boolean;
  /** Baut das PDF und lädt es herunter; `false` bei Fehler. */
  print: (settings: VeitMapPrintSettings) => Promise<boolean>;
};

/** PDF-Druck der Karte mit `buildMapPdf` (`@veit/map/print`); Anhänge über `extraPages`. */
export function useVeitMapPrint(options: UseVeitMapPrintOptions): VeitMapPrintState {
  const ctx = useVeitMapOptional();
  const latest = useRef(options);
  latest.current = options;
  const mapRef = useRef(options.map ?? ctx?.map ?? null);
  mapRef.current = options.map ?? ctx?.map ?? null;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const print = useCallback(async (settings: VeitMapPrintSettings) => {
    const map = mapRef.current;
    const o = latest.current;
    if (!map) return false;
    setBusy(true);
    setFailed(false);
    try {
      const title = veitMapPrintTitle(settings, o.fallbackTitle);
      const doc = await buildMapPdf({
        map,
        format: settings.paper,
        orientation: settings.orientation,
        info: { title, description: settings.description, organization: settings.organization, author: settings.author },
        legend: settings.legend ? o.legend : undefined,
        attribution: o.attribution,
        texts: veitMapPrintTextsFor(o.locale, o.pdfTexts),
        creator: o.creator,
        extraPages: o.extraPages,
      });
      savePdf(doc, title);
      return true;
    } catch {
      setFailed(true);
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  return { busy, failed, print };
}

export type VeitMapPrintFormProps = {
  value: VeitMapPrintSettings;
  onChange: (next: VeitMapPrintSettings) => void;
  disabled?: boolean;
  /** Legendenschalter zeigen (nur wenn der Host Legendenzeilen hat). Standard `true`. */
  legend?: boolean;
  /** Fehlertext unter den Feldern (z. B. `failed` aus `useVeitMapPrint`). */
  failed?: boolean;
  locale?: string;
  texts?: Partial<VeitMapPrintFormTexts>;
};

/**
 * Felder des Kartendrucks: Format, Ausrichtung, Titel, Beschreibung, Organisation, Urheber, Legende. Der Host legt es
 * in seinen Dialog (z. B. `VeitOverlayActionDialog` mit `print(value)` als Aktion) und hängt Fachliches an.
 */
export function VeitMapPrintForm({ value, onChange, disabled, legend = true, failed, locale, texts }: VeitMapPrintFormProps) {
  const t = veitMapPrintFormTextsFor(locale, texts);
  const id = useId();
  const set = <K extends keyof VeitMapPrintSettings>(key: K, v: VeitMapPrintSettings[K]) => onChange({ ...value, [key]: v });
  const paperLabel = { a4: t.paperA4, a3: t.paperA3, current_view: t.paperCurrentView } as const;
  const text = (key: 'title' | 'description' | 'organization' | 'author', autoComplete?: string) => (
    <VeitDialogDetailField label={t[key]} htmlFor={`${id}-${key}`}>
      <VeitInput
        id={`${id}-${key}`}
        type="text"
        value={value[key]}
        maxLength={VEIT_MAP_PRINT_FIELD_MAX}
        autoComplete={autoComplete ?? 'off'}
        disabled={disabled}
        onChange={(e) => set(key, e.target.value)}
      />
    </VeitDialogDetailField>
  );
  return (
    <div className={`${veitDialogFormStackClass} text-sm`}>
      <VeitDialogDetailField label={t.paper} hint={value.paper === 'current_view' ? t.paperCurrentViewHint : undefined}>
        <ChoiceButtonGroup ariaLabel={t.paper}>
          {VEIT_MAP_PRINT_PAPERS.map((paper) => (
            <ChoiceButton key={paper} active={value.paper === paper} aria-pressed={value.paper === paper} disabled={disabled} onClick={() => set('paper', paper)}>
              {paperLabel[paper]}
            </ChoiceButton>
          ))}
        </ChoiceButtonGroup>
      </VeitDialogDetailField>
      {veitMapPrintHasOrientation(value.paper) ? (
        <VeitDialogDetailField label={t.orientation}>
          <ChoiceButtonGroup ariaLabel={t.orientation}>
            {(['landscape', 'portrait'] as const).map((o) => (
              <ChoiceButton key={o} active={value.orientation === o} aria-pressed={value.orientation === o} disabled={disabled} onClick={() => set('orientation', o)}>
                {t[o]}
              </ChoiceButton>
            ))}
          </ChoiceButtonGroup>
        </VeitDialogDetailField>
      ) : null}
      {text('title')}
      {text('description')}
      {text('organization', 'organization')}
      {text('author', 'name')}
      {legend ? (
        <div className="flex items-center justify-between gap-3">
          <label id={`${id}-legend`} htmlFor={`${id}-legend-switch`}>
            {t.legend}
          </label>
          <VeitSwitch
            id={`${id}-legend-switch`}
            aria-labelledby={`${id}-legend`}
            checked={value.legend}
            disabled={disabled}
            onCheckedChange={(v) => set('legend', v)}
          />
        </div>
      ) : null}
      {failed ? (
        <p role="alert" className="text-destructive">
          {t.error}
        </p>
      ) : null}
    </div>
  );
}

export type VeitMapPrintRegionProps = Pick<VeitMapPrintSettings, 'paper' | 'orientation'> & {
  /** Abdunklung außerhalb; Standard 0,35. */
  fillOpacity?: number;
};

/**
 * Vorschau des Druckausschnitts auf der Karte: alles außerhalb der gedruckten Fläche abgedunkelt (wie
 * `buildMapPdf` zuschneidet). Nur in `<VeitMap>`, z. B. solange der Druckdialog offen ist.
 */
export function VeitMapPrintRegion({ paper, orientation, fillOpacity = 0.35 }: VeitMapPrintRegionProps) {
  const map = useMap();
  const tick = useVeitMapInteractionTick(map);
  const hole = useMemo(() => {
    void tick;
    const viewport = map.getContainer().parentElement?.getBoundingClientRect() ?? null;
    const aspect = veitMapPrintAspect({ paper, orientation }, viewport);
    return veitBboxRing(printRegionBounds(map, aspect));
  }, [map, paper, orientation, tick]);
  return <VeitMaskPolygon hole={hole} paint={{ color: '#000000', fillColor: '#000000', fillOpacity, weight: 1, opacity: 0.6 }} />;
}
