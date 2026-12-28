import { createContext, useContext, useRef, type ComponentRef, type ReactNode } from 'react';
import { ScrollView, type ScrollViewProps } from 'react-native';

type ScrollControl = {
  /** Sichtbarer Bereich im Fenster. */
  measure: (done: (top: number, bottom: number) => void) => void;
  /** Scrollt um `dy` und liefert, wie weit es wirklich ging. */
  by: (dy: number) => number;
};

const ScrollContext = createContext<ScrollControl | null>(null);

/** Der umgebende Scrollbereich, damit Gezogenes am Rand weiterscrollt. */
export const useVeitScroll = () => useContext(ScrollContext);

/** Senkrechter Scrollbereich aller Seiten, Leisten und Popups. */
export function VeitScroll({ children, ...props }: Omit<ScrollViewProps, 'onScroll' | 'onLayout' | 'onContentSizeChange'> & { children: ReactNode }) {
  const view = useRef<ComponentRef<typeof ScrollView>>(null);
  const size = useRef({ offset: 0, height: 0, content: 0 });
  const control = useRef<ScrollControl>({
    measure: (done) => (view.current as unknown as { measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void } | null)?.measureInWindow?.((_x, y, _w, height) => done(y, y + height)),
    by: (dy) => {
      const { offset, height, content } = size.current;
      const next = Math.max(0, Math.min(content - height, offset + dy));
      if (next === offset) return 0;
      size.current.offset = next;
      view.current?.scrollTo({ y: next, animated: false });
      return next - offset;
    },
  }).current;
  return (
    <ScrollView
      ref={view}
      keyboardShouldPersistTaps="handled"
      scrollEventThrottle={16}
      {...props}
      onScroll={({ nativeEvent }) => (size.current.offset = nativeEvent.contentOffset.y)}
      onLayout={({ nativeEvent }) => (size.current.height = nativeEvent.layout.height)}
      onContentSizeChange={(_, content) => (size.current.content = content)}
    >
      <ScrollContext.Provider value={control}>{children}</ScrollContext.Provider>
    </ScrollView>
  );
}
