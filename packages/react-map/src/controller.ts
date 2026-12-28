import type { VeitMapFrame, VeitMapLngLat, VeitMapMove, VeitMapView } from '@veit/map';

/** Was eine Karte können muss, im Browser und in der App. */
export type MapSurfaceHandle = {
  move(to: VeitMapMove): void;
  frame(bounds: VeitMapView['bounds'], options?: VeitMapFrame): void;
};

type Listener = () => void;

/**
 * Verbindet eine `VeitMap` mit allem, was neben ihr liegt (Knöpfe, Suche, Fenster). Vor dem Laden der Karte gerufene
 * Bewegungen werden nachgeholt.
 */
export class VeitMapController {
  private surface: MapSurfaceHandle | null = null;
  private waiting: ((surface: MapSurfaceHandle) => void) | null = null;
  private live = new Set<Listener>();
  private settled = new Set<Listener>();
  private now: VeitMapView | null = null;
  private last: VeitMapView | null = null;

  /** Ausschnitt gerade jetzt, auch während einer Bewegung; vor dem Laden `null`. */
  view = (): VeitMapView | null => this.now;
  /** Ausschnitt nach der letzten Bewegung. */
  restingView = (): VeitMapView | null => this.last;

  move(to: VeitMapMove): void {
    this.run((surface) => surface.move(to));
  }
  zoomBy(steps: number): void {
    if (this.now) this.move({ zoom: Math.round((this.now.zoom + steps) * 2) / 2 });
  }
  /** Zeigt Punkte oder einen Rahmen `[west, south, east, north]` im freien Teil der Karte. */
  frame(target: readonly VeitMapLngLat[] | VeitMapView['bounds'], options?: VeitMapFrame): void {
    const bounds = boundsOf(target);
    if (bounds) this.run((surface) => surface.frame(bounds, options));
  }

  onMoving = (listener: Listener) => subscribe(this.live, listener);
  onRest = (listener: Listener) => subscribe(this.settled, listener);

  /** Nur für `VeitMap`. */
  attach(surface: MapSurfaceHandle | null): void {
    this.surface = surface;
    if (!surface) return;
    const run = this.waiting;
    this.waiting = null;
    run?.(surface);
  }
  /** Nur für `VeitMap`. */
  report(view: VeitMapView, settled: boolean): void {
    this.now = view;
    for (const listener of this.live) listener();
    if (!settled) return;
    this.last = view;
    for (const listener of this.settled) listener();
  }

  private run(action: (surface: MapSurfaceHandle) => void): void {
    if (this.surface) action(this.surface);
    else this.waiting = action;
  }
}

function subscribe(listeners: Set<Listener>, listener: Listener): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function boundsOf(target: readonly VeitMapLngLat[] | VeitMapView['bounds']): VeitMapView['bounds'] | null {
  if (typeof target[0] === 'number') return target as VeitMapView['bounds'];
  const points = (target as readonly VeitMapLngLat[]).filter(([lng, lat]) => Number.isFinite(lng) && Number.isFinite(lat));
  if (!points.length) return null;
  const [lngs, lats] = [points.map(([lng]) => lng), points.map(([, lat]) => lat)];
  return [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)];
}
