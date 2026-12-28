import { anchoredMapStyle, attributionParts, basemapAttribution, BUILTIN_BASEMAPS, loadBasemapStyle, mapContentAttribution, mapStyleWithContent, type BasemapDefinition, type VeitMapContent, type VeitMapView } from '@veit/map';
import { fitMapAspect, printFileName, printHtml, printImageSize, printPage, printScale, type VeitPrintDocument, type VeitPrintInfo, type VeitPrintOrientation, type VeitPrintPaper } from '@veit/map/print';
import { useVeitUiLocale, VeitChoice, VeitField, VeitFormRow, VeitPopup, VeitSwitch } from '@veit/ui';
import type { StyleSpecification } from 'maplibre-gl';
import { useRef, useState, type ReactNode } from 'react';
import type { VeitMapController } from './controller.js';
import { mapOutput } from './output';
import { mapTexts } from './texts.js';

/** Was die App zum gedruckten Ausschnitt `bounds` beisteuert. */
export type VeitMapPrintParts = Partial<Pick<VeitPrintDocument, 'legend' | 'marks' | 'sheets' | 'credits'>>;

export type VeitMapPrintProps = {
  open: boolean;
  onClose: () => void;
  map: VeitMapController;
  basemap: string;
  basemaps?: readonly BasemapDefinition[];
  /** Eigener Stil wie bei `VeitMap`, dann in der hellen Fassung. */
  style?: StyleSpecification | null;
  content?: readonly VeitMapContent[];
  /** Vorbelegte Felder; `title` ist auch der Dateiname. */
  info: VeitPrintInfo;
  parts?: (bounds: VeitMapView['bounds']) => VeitMapPrintParts | Promise<VeitMapPrintParts>;
  /** Es gibt eine Legende, also auch einen Schalter dafür. */
  hasLegend?: boolean;
  /** Eigene Auswahl der App unter den Feldern, z. B. welche Ebenen gedruckt werden. */
  children?: ReactNode;
};

/** Popup zum Drucken des sichtbaren Ausschnitts, auch als PDF. Gedruckt wird immer hell, genordet und ohne Neigung. */
export function VeitMapPrint({ open, onClose, map, basemap, basemaps = BUILTIN_BASEMAPS, style, content = [], info: initial, parts, hasLegend = false, children }: VeitMapPrintProps) {
  const locale = useVeitUiLocale();
  const texts = mapTexts(locale);
  const [paper, setPaper] = useState<VeitPrintPaper>('a4');
  const [orientation, setOrientation] = useState<VeitPrintOrientation>('landscape');
  const [info, setInfo] = useState(initial);
  const [legend, setLegend] = useState(true);
  const [failed, setFailed] = useState(false);
  const wasOpen = useRef(open);
  if (wasOpen.current !== open) {
    wasOpen.current = open;
    if (open) {
      setInfo(initial);
      setFailed(false);
    }
  }

  const print = async () => {
    setFailed(false);
    try {
      const view = map.restingView();
      if (!view) throw new Error('no map');
      const chosen = basemaps.find((item) => item.id === basemap) ?? basemaps[0]!;
      const page = printPage(paper, orientation, view.bounds);
      const bounds = fitMapAspect(view.bounds, page.widthMm / page.heightMm, 'crop');
      const all = [...(style ? [] : (chosen.tilesAt?.(view) ?? [])), ...content];
      const [base, own] = await Promise.all([style ?? loadBasemapStyle(chosen, 'light'), parts?.(bounds) ?? {}]);
      const image = await mapOutput.image(mapStyleWithContent(anchoredMapStyle(base), all), bounds, printImageSize(page));
      const title = info.title.trim() || initial.title;
      const html = printHtml({
        locale,
        page,
        image,
        info: { ...info, title },
        scale: printScale(bounds, page.widthMm),
        ...own,
        legend: legend ? own.legend : [],
        credits: attributionParts([basemapAttribution(chosen, { long: true }), ...mapContentAttribution(all), ...(own.credits ?? [])]),
      });
      await mapOutput.print(html, page, printFileName(title));
    } catch (error) {
      console.warn('[map] Druck:', error);
      setFailed(true);
      throw error;
    }
  };

  const field = (key: keyof VeitPrintInfo, multiline = false) => <VeitField label={texts[key]} value={info[key] ?? ''} maxLength={multiline ? 1000 : 200} multiline={multiline} onChangeText={(value) => setInfo({ ...info, [key]: value })} />;
  return (
    <VeitPopup open={open} onClose={onClose} title={texts.printMap} error={failed ? texts.printFailed : null} save={{ label: texts.print, onSave: print }}>
      <VeitFormRow label={texts.paper}>
        <VeitChoice
          label={texts.paper}
          value={paper}
          options={[
            { value: 'a4', label: 'A4' },
            { value: 'a3', label: 'A3' },
            { value: 'view', label: texts.paperView },
          ]}
          onChange={setPaper}
        />
      </VeitFormRow>
      {paper === 'view' ? null : (
        <VeitFormRow label={texts.orientation}>
          <VeitChoice
            label={texts.orientation}
            value={orientation}
            options={[
              { value: 'landscape', label: texts.landscape },
              { value: 'portrait', label: texts.portrait },
            ]}
            onChange={setOrientation}
          />
        </VeitFormRow>
      )}
      {field('title')}
      {field('description', true)}
      {field('organization')}
      {field('author')}
      {hasLegend ? <VeitSwitch label={texts.legend} value={legend} onChange={setLegend} /> : null}
      {children}
    </VeitPopup>
  );
}
