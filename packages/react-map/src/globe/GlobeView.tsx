import type { VeitMapCamera, VeitMapInset, VeitMapPress, VeitMapView } from '@veit/map';
import type { WebMapScene } from '@veit/map/web';
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { GLOBE_HTML } from './page.generated.js';
import { toGlobeScript, type FromGlobe } from './protocol.js';

export type GlobeHandle = { setCamera: (camera: VeitMapCamera) => void };

/** Herkunft der Seite für Kartendienste; geladen wird von dort nichts. */
const ORIGIN = 'https://localhost/';

/** Der Globus über der flachen Karte: blendet beim Herauszoomen ein und beim Hineinzoomen wieder aus. */
export function GlobeView({ ref, active, dark, scene, camera, inset, onView, onPress, onLongPress, onFailed }: {
  ref: Ref<GlobeHandle>;
  /** Zeigen, sobald er fertig geladen ist. */
  active: boolean;
  dark: boolean;
  scene: WebMapScene;
  camera: VeitMapCamera;
  inset: VeitMapInset;
  onView: (view: VeitMapView, settled: boolean) => void;
  onPress?: (press: VeitMapPress) => void;
  onLongPress?: (press: VeitMapPress) => void;
  /** Kein WebGL oder abgestürzt: die flache Karte bleibt. */
  onFailed: () => void;
}) {
  const web = useRef<WebView<object>>(null);
  const [loaded, setLoaded] = useState(false);
  const [ready, setReady] = useState(false);
  const [opacity] = useState(() => new Animated.Value(0));
  const source = useMemo(() => ({ html: GLOBE_HTML, baseUrl: ORIGIN }), []);
  const start = useRef(camera);
  const shown = active && ready;
  const { style, content } = scene;

  useImperativeHandle(ref, () => ({
    setCamera: (next) => {
      start.current = next;
      web.current?.injectJavaScript(toGlobeScript({ type: 'camera', camera: next }));
    },
  }), []);
  useEffect(() => {
    if (loaded) web.current?.injectJavaScript(toGlobeScript({ type: 'scene', scene, inset }));
  }, [loaded, style, content, inset]);
  useEffect(() => Animated.timing(opacity, { toValue: shown ? 1 : 0, duration: 250, useNativeDriver: true }).start(), [shown, opacity]);

  const receive = ({ nativeEvent }: WebViewMessageEvent) => {
    const message = JSON.parse(nativeEvent.data) as FromGlobe;
    if (message.type === 'loaded') {
      web.current?.injectJavaScript(toGlobeScript({ type: 'camera', camera: start.current }));
      setLoaded(true);
    } else if (message.type === 'ready') setReady(true);
    else if (message.type === 'failed') {
      console.warn('[globe]', message.message);
      onFailed();
    } else if (!shown) return;
    else if (message.type === 'view') onView(message.view, message.settled);
    else (message.type === 'press' ? onPress : onLongPress)?.(message.press);
  };

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity }]} pointerEvents={shown ? 'auto' : 'none'} importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}>
      <WebView<object>
        ref={web}
        source={source}
        originWhitelist={['*']}
        onMessage={receive}
        onRenderProcessGone={onFailed}
        onError={onFailed}
        setSupportMultipleWindows={false}
        overScrollMode="never"
        scrollEnabled={false}
        style={{ backgroundColor: dark ? '#05070c' : '#0b2a4a' }}
      />
    </Animated.View>
  );
}
