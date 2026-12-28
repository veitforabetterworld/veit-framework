import type { VeitMapCamera, VeitMapInset, VeitMapPress, VeitMapView } from '@veit/map';
import type { WebMapScene } from '@veit/map/web';

/** Nachrichten zwischen App und Globus-Seite (`page.ts` in einer WebView): MapLibre Native kennt keinen Globus. */
export type ToGlobe = { type: 'scene'; scene: WebMapScene; inset: VeitMapInset } | { type: 'camera'; camera: VeitMapCamera };
export type FromGlobe =
  | { type: 'loaded' }
  | { type: 'ready' }
  | { type: 'failed'; message: string }
  | { type: 'view'; view: VeitMapView; settled: boolean }
  | { type: 'press' | 'longPress'; press: VeitMapPress };

/** Beim Herauszoomen darunter der Globus; zurück erst ab `GLOBE_LEAVE_ZOOM`, damit nichts flackert. */
export const GLOBE_ENTER_ZOOM = 5.5;
export const GLOBE_LEAVE_ZOOM = 6;
/** Ab hier lädt die Seite im Hintergrund, damit der Globus beim Umschalten schon steht. */
export const GLOBE_PRELOAD_ZOOM = 7;

export const globeWanted = (zoom: number, current: boolean): boolean => zoom < (current ? GLOBE_LEAVE_ZOOM : GLOBE_ENTER_ZOOM);

/** Ausdruck für `injectJavaScript`; JSON ist gültiges JavaScript, `<` maskiert (kein `</script>`). */
export const toGlobeScript = (message: ToGlobe): string => `window.veitGlobe && window.veitGlobe(${JSON.stringify(message).replace(/</g, '\\u003c')});true;`;
