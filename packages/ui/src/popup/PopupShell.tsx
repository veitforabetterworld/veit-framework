import { ArrowLeft, X } from 'lucide-react-native';
import { createContext, useCallback, useContext, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { VeitIconButton } from '../controls/VeitButton.js';
import { SPACE } from '../core/theme.js';
import { VeitScroll } from '../core/VeitScroll.js';
import { useVeitBack } from '../core/useVeitBack';
import { VeitText } from '../core/VeitText.js';
import { useVeitTexts, useVeitTheme } from '../core/VeitUiProvider.js';
import { resolveVeitContainerStage } from '../logic/veitContainerStage.js';

/** Stelle auf dem Schirm, neben der ein Menü aufgeht (`measureInWindow`). */
export type VeitAnchor = { x: number; y: number; width: number; height: number };

type PopupControl = {
  /** Schließen wie X: fragt bei ungespeicherten Änderungen nach. */
  dismiss: () => void;
  /** Schließen nach getaner Arbeit, ohne Nachfrage. */
  finish: () => void;
  setDirty: (dirty: boolean) => void;
};
const PopupContext = createContext<PopupControl | null>(null);

/** Das umgebende Popup, z. B. für einen eigenen Knopf, der es schließt. */
export function useVeitPopup(): PopupControl {
  const control = useContext(PopupContext);
  if (!control) throw new Error('Nur innerhalb eines Popups benutzbar');
  return control;
}

/** Meldet ungespeicherte Änderungen aus dem Inhalt: Schließen und Zurück fragen dann nach. */
export function useVeitPopupDirty(dirty: boolean): void {
  const { setDirty } = useVeitPopup();
  useLayoutEffect(() => {
    setDirty(dirty);
    return () => setDirty(false);
  }, [dirty, setDirty]);
}

export type PopupShellProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  /** Ein Schritt zurück im Popup statt Schließen. */
  onBack?: () => void;
  /** Etwas läuft: bleibt offen. */
  busy?: boolean;
  size?: 'sm' | 'lg';
  anchor?: VeitAnchor | null;
  /** Bleibt unter dem Titel stehen. */
  subheader?: ReactNode;
  footer?: ReactNode;
  /** Der Inhalt scrollt selbst (Liste). */
  ownScroll?: boolean;
  children: ReactNode;
  /** Rückfrage bei ungespeicherten Änderungen; kommt von `VeitPopup`. */
  askUnsaved?: (ask: { open: boolean; keep: () => void; discard: () => void }) => ReactNode;
};

const MENU_WIDTH = 280;

/**
 * Hülle aller Popups: auf dem Handy ein Blatt von unten (Wischen schließt), sonst mittig, mit `anchor` daneben als Menü.
 * Zurück-Taste, Zurück im Browser, Escape, X und Hintergrund schließen immer auf demselben Weg.
 */
export function PopupShell({ open, onClose, title, description, onBack, busy = false, size = 'sm', anchor, subheader, footer, ownScroll, children, askUnsaved }: PopupShellProps) {
  const { colors, radius, scheme } = useVeitTheme();
  const texts = useVeitTexts();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const titleId = useId();
  const [asking, setAsking] = useState(false);
  const dirty = useRef(false);
  const sheet = resolveVeitContainerStage(window.width) === 'compact';
  const menu = !sheet && anchor != null;

  const finish = useCallback(() => {
    dirty.current = false;
    setAsking(false);
    onClose();
  }, [onClose]);
  /** `false`: bleibt offen. */
  const request = (): boolean => {
    if (busy) return false;
    if (dirty.current && askUnsaved) {
      setAsking(true);
      return false;
    }
    finish();
    return true;
  };
  const latest = useRef(request);
  latest.current = request;
  const back = () => {
    if (busy) return false;
    if (!onBack) return request();
    onBack();
    return false;
  };
  useVeitBack(open, back);
  const control = useMemo<PopupControl>(() => ({ dismiss: () => void latest.current(), finish, setDirty: (next) => (dirty.current = next) }), [finish]);

  const drag = useRef(new Animated.Value(0)).current;
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, move) => sheet && move.dy > 6 && move.dy > Math.abs(move.dx),
        onPanResponderMove: (_, move) => drag.setValue(Math.max(0, move.dy)),
        onPanResponderRelease: (_, move) => {
          const closed = (move.dy > 110 || move.vy > 0.8) && latest.current();
          if (closed) drag.setValue(0);
          else Animated.spring(drag, { toValue: 0, useNativeDriver: false }).start();
        },
        onPanResponderTerminate: () => drag.setValue(0),
      }),
    [drag, sheet],
  );

  const maxHeight = (window.height - insets.top) * 0.92;
  let place: ViewStyle = { justifyContent: 'center', alignItems: 'center', padding: SPACE[4] };
  let panel: ViewStyle = { width: '100%', maxWidth: size === 'lg' ? 760 : 480, maxHeight, borderRadius: radius + 8 };
  if (sheet) {
    place = { justifyContent: 'flex-end' };
    panel = { width: '100%', maxHeight, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingBottom: insets.bottom };
  } else if (menu && anchor) {
    // Unter dem Knopf, wenn dort mehr Platz ist, sonst darüber; seitlich nie aus dem Fenster.
    const below = window.height - anchor.y - anchor.height;
    const down = below >= 320 || below >= anchor.y;
    place = {};
    panel = {
      position: 'absolute',
      width: MENU_WIDTH,
      left: Math.max(SPACE[2], Math.min(window.width - MENU_WIDTH - SPACE[2], anchor.x + anchor.width - MENU_WIDTH < SPACE[2] ? anchor.x : anchor.x + anchor.width - MENU_WIDTH)),
      ...(down ? { top: anchor.y + anchor.height + 4, maxHeight: below - SPACE[4] } : { bottom: window.height - anchor.y + 4, maxHeight: anchor.y - SPACE[4] }),
      borderRadius: radius + 4,
    };
  }
  const pad = { paddingHorizontal: SPACE[4], paddingVertical: SPACE[3] } as const;

  return (
    <Modal visible={open} transparent animationType={sheet ? 'slide' : 'fade'} onRequestClose={() => (Platform.OS === 'web' ? void request() : void back())} statusBarTranslucent navigationBarTranslucent>
      <PopupContext.Provider value={control}>
        <KeyboardAvoidingView behavior="padding" enabled={Platform.OS !== 'web'} style={[{ flex: 1 }, place]}>
          <Pressable
            // Der Hintergrund ist kein eigener Halt für Tastatur und Screenreader, dafür gibt es das X.
            accessible={false}
            tabIndex={-1}
            aria-hidden
            onPress={() => void request()}
            style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: menu ? 'transparent' : 'rgba(0, 0, 0, 0.5)', ...(Platform.OS === 'web' ? { cursor: 'auto' } : null) }}
          />
          <Animated.View
            role="group"
            aria-labelledby={titleId}
            style={[
              { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', boxShadow: `0 12px 40px rgba(0, 0, 0, ${scheme === 'dark' ? 0.5 : 0.2})` },
              panel,
              { transform: [{ translateY: drag }] },
            ]}
          >
            <View {...(sheet ? pan.panHandlers : null)}>
              {sheet ? <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, marginTop: SPACE[2], backgroundColor: colors.border }} /> : null}
              {menu ? (
                <VeitText id={titleId} style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}>
                  {title}
                </VeitText>
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE[2], paddingLeft: onBack ? SPACE[2] : SPACE[4], paddingRight: SPACE[2], paddingVertical: SPACE[2] }}>
                  {onBack ? <VeitIconButton icon={ArrowLeft} label={texts.back} onPress={onBack} disabled={busy} /> : null}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <VeitText variant="title" id={titleId} lines={2}>
                      {title}
                    </VeitText>
                    {description ? (
                      <VeitText variant="small" tone="muted">
                        {description}
                      </VeitText>
                    ) : null}
                  </View>
                  <VeitIconButton icon={X} label={texts.close} onPress={() => void request()} disabled={busy} />
                </View>
              )}
            </View>
            {subheader ? <View style={{ paddingHorizontal: SPACE[4], paddingBottom: SPACE[2], gap: SPACE[2] }}>{subheader}</View> : null}
            {ownScroll ? (
              <View style={{ flexShrink: 1 }}>{children}</View>
            ) : (
              <VeitScroll style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={menu ? { paddingVertical: SPACE[1] } : { ...pad, paddingTop: SPACE[1], gap: SPACE[4] }}>
                {children}
              </VeitScroll>
            )}
            {footer ? <View style={{ ...pad, borderTopWidth: 1, borderColor: colors.border, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: SPACE[2] }}>{footer}</View> : null}
          </Animated.View>
        </KeyboardAvoidingView>
        {askUnsaved?.({ open: asking, keep: () => setAsking(false), discard: finish })}
      </PopupContext.Provider>
    </Modal>
  );
}
