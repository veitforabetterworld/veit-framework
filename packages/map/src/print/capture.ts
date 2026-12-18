/**
 * Kartenaufnahme im Browser: wartet auf fertige Kacheln, ersetzt die WebGL-Canvas kurz durch ein Bild und
 * rastert den Kartencontainer samt HTML-Markern mit html2canvas (optionale Peer-Abhängigkeit, dynamisch geladen).
 * Quelle: Plenivo `lib/mapPdfExport.ts` (`captureHostMapCanvas`).
 */
import type { Map as MapLibreMap } from 'maplibre-gl';
import { captureScaleForPage, cropRectForPageAspect, printRegionFractions } from './layout.js';
import { PRINT_COLORS } from './draw.js';
import { inlineLegacyColors } from './legacyColors.js';

/** Wartet auf `idle` (höchstens `timeoutMs`). */
export function waitForMapIdle(map: MapLibreMap, timeoutMs = 4000): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (!done) {
        done = true;
        resolve();
      }
    };
    const waitIdle = () => {
      map.once('idle', finish);
      map.triggerRepaint();
    };
    if (map.loaded()) waitIdle();
    else map.once('load', waitIdle);
    setTimeout(finish, timeoutMs);
  });
}

async function waitForImages(root: HTMLElement): Promise<void> {
  await Promise.all(
    [...root.querySelectorAll('img')].map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete) return resolve();
          img.addEventListener('load', () => resolve(), { once: true });
          img.addEventListener('error', () => resolve(), { once: true });
        }),
    ),
  );
}

/** WebGL-Canvas durch ein Bild ersetzen (html2canvas liest WebGL nicht); gibt die Rücknahme zurück. */
function swapCanvasForSnapshot(map: MapLibreMap): (() => void) | null {
  const canvas = map.getCanvas();
  let dataUrl: string;
  try {
    dataUrl = canvas.toDataURL('image/png');
  } catch {
    return null;
  }
  const container = canvas.parentElement;
  if (!container) return null;
  const cs = window.getComputedStyle(canvas);
  const img = document.createElement('img');
  img.alt = '';
  img.className = canvas.className;
  img.width = canvas.width;
  img.height = canvas.height;
  Object.assign(img.style, {
    position: cs.position === 'static' ? 'absolute' : cs.position,
    left: cs.left,
    top: cs.top,
    right: cs.right,
    bottom: cs.bottom,
    width: cs.width,
    height: cs.height,
    transform: cs.transform,
    transformOrigin: cs.transformOrigin,
    pointerEvents: 'none',
    display: 'block',
    maxWidth: 'none',
    maxHeight: 'none',
  });
  img.src = dataUrl;
  const previous = canvas.style.display;
  canvas.style.display = 'none';
  container.insertBefore(img, canvas);
  return () => {
    img.remove();
    canvas.style.display = previous;
  };
}

type Html2Canvas = (el: HTMLElement, options: Record<string, unknown>) => Promise<HTMLCanvasElement>;

export type CaptureMapOptions = {
  pageWidthMm: number;
  pageHeightMm: number;
  /** Druckauflösung (Standard 300). */
  ppi?: number;
};

/**
 * Rastert die Karte für eine Seite: Auflösung nach Seitenmaß und PPI, nicht nach Bildschirm. Die Bedienelemente von
 * MapLibre fehlen im Bild (die Quellenangabe steht im PDF als Text).
 */
export async function captureMapCanvas(map: MapLibreMap, opts: CaptureMapOptions): Promise<HTMLCanvasElement> {
  const el = map.getContainer();
  await waitForMapIdle(map);
  const restore = swapCanvasForSnapshot(map);
  try {
    await waitForImages(el);
    await new Promise((r) => setTimeout(r, 100));
    const scale = captureScaleForPage(
      { width: el.clientWidth, height: el.clientHeight },
      { widthMm: opts.pageWidthMm, heightMm: opts.pageHeightMm },
      { ppi: opts.ppi, devicePixelRatio: window.devicePixelRatio },
    );
    // html2canvas ist CommonJS: je nach Bundler liegt die Funktion auf `default` oder `default.default`.
    const mod = (await import('html2canvas')) as unknown as { default: Html2Canvas | { default: Html2Canvas } };
    const html2canvas = typeof mod.default === 'function' ? mod.default : mod.default.default;
    return await html2canvas(el, {
      useCORS: true,
      allowTaint: false,
      scale,
      logging: false,
      backgroundColor: PRINT_COLORS.mapWater,
      ignoreElements: (node: Element) => node.classList.contains('maplibregl-control-container'),
      // HTML-Marker mit Tailwind-4-Farben (oklch, color-mix) liest html2canvas sonst nicht.
      onclone: (_doc: Document, clone: HTMLElement) => inlineLegacyColors(clone),
    });
  } finally {
    restore?.();
  }
}

/** Zentrierter Ausschnitt der Aufnahme im Seitenverhältnis. */
export function cropCanvasToPageAspect(canvas: HTMLCanvasElement, pageAspect: number): HTMLCanvasElement {
  if (canvas.width <= 0 || canvas.height <= 0) return canvas;
  const { sx, sy, sw, sh } = cropRectForPageAspect(canvas.width, canvas.height, pageAspect);
  const out = document.createElement('canvas');
  out.width = Math.max(1, sw);
  out.height = Math.max(1, sh);
  const ctx = out.getContext('2d');
  if (!ctx) return canvas;
  ctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, out.width, out.height);
  return out;
}

/** Geografischer Rahmen `[west, south, east, north]` des Kartenteils, der auf die Seite kommt. */
export function printRegionBounds(
  map: Pick<MapLibreMap, 'getContainer' | 'unproject'>,
  pageAspect: number,
  captureSize?: { width: number; height: number },
): [number, number, number, number] {
  const el = map.getContainer();
  const w = el.clientWidth;
  const h = el.clientHeight;
  const [fx0, fy0, fx1, fy1] = printRegionFractions(captureSize?.width ?? w, captureSize?.height ?? h, pageAspect);
  const corners = [
    map.unproject([fx0 * w, fy0 * h]),
    map.unproject([fx1 * w, fy0 * h]),
    map.unproject([fx1 * w, fy1 * h]),
    map.unproject([fx0 * w, fy1 * h]),
  ];
  const lngs = corners.map((c) => c.lng);
  const lats = corners.map((c) => c.lat);
  return [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)];
}
