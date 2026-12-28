/** Globus-Seite (WebView, keine Datei der App): dieselbe Browserkarte wie auf der Webseite. `scripts/build-globe.mjs` packt sie. */
import { createWebMap, type WebMap } from '@veit/map/web';
import { setWorkerUrl } from 'maplibre-gl';
import type { FromGlobe, ToGlobe } from './protocol.js';

declare const GLOBE_WORKER: string;
const host = window as Window & { ReactNativeWebView?: { postMessage(data: string): void }; veitGlobe?: (message: ToGlobe) => void };
const send = (message: FromGlobe) => host.ReactNativeWebView?.postMessage(JSON.stringify(message));

setWorkerUrl(URL.createObjectURL(new Blob([GLOBE_WORKER], { type: 'text/javascript' })));

let globe: WebMap | null = null;
let camera: Extract<ToGlobe, { type: 'camera' }>['camera'] = { center: [10.45, 51.16], zoom: 5, bearing: 0, pitch: 0 };
/** Sprünge, die von der App kommen, nicht als Bewegung zurückmelden. */
let fromApp = false;

host.veitGlobe = (message) => {
  try {
    if (message.type === 'camera') {
      camera = message.camera;
      fromApp = true;
      globe?.move({ ...camera, animate: false });
      fromApp = false;
    } else if (globe) {
      globe.show(message.scene);
      globe.setInset(message.inset);
    } else {
      globe = createWebMap(document.getElementById('map')!, message.scene, camera, message.inset, () => ({
        onReady: (map) => map.once('idle', () => send({ type: 'ready' })),
        onView: (view, settled) => fromApp || send({ type: 'view', view, settled }),
        onPress: (press) => send({ type: 'press', press }),
        onLongPress: (press) => send({ type: 'longPress', press }),
      }));
    }
  } catch (error) {
    fromApp = false;
    send({ type: 'failed', message: String(error) });
  }
};
send({ type: 'loaded' });
