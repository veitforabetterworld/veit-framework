import { X } from 'lucide-react-native';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { VeitButton, VeitIconButton } from '../controls/VeitButton.js';
import type { VeitAlertTone } from '../controls/VeitContent.js';
import { SPACE } from '../core/theme.js';
import { VeitText } from '../core/VeitText.js';
import { useVeitTexts, useVeitTheme } from '../core/VeitUiProvider.js';

export type VeitToast = { message: string; tone?: VeitAlertTone; action?: { label: string; onPress: () => void } };
type Shown = VeitToast & { id: number };

const ToastContext = createContext<((toast: VeitToast) => void) | null>(null);

/** Kurze Rückmeldung unten: `toast({ message, tone: 'error' })`. Höchstens drei, die älteste weicht. */
export function useVeitToast(): (toast: VeitToast) => void {
  const show = useContext(ToastContext);
  if (!show) throw new Error('VeitUiProvider fehlt');
  return show;
}

export function VeitToastHost({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const next = useRef(0);
  const [toasts, setToasts] = useState<readonly Shown[]>([]);
  const show = useCallback((toast: VeitToast) => {
    next.current += 1;
    const id = next.current;
    // Dieselbe Meldung nochmal: nicht stapeln, nur die Zeit neu starten.
    setToasts((before) => [...before.filter((other) => other.message !== toast.message).slice(-2), { ...toast, id }]);
  }, []);
  const hide = useCallback((id: number) => setToasts((before) => before.filter((toast) => toast.id !== id)), []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + SPACE[4], alignItems: 'center', gap: SPACE[2], paddingHorizontal: SPACE[4] }}>
        {toasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} onHide={hide} />
        ))}
      </View>
    </ToastContext.Provider>
  );
}

function ToastCard({ toast: { id, message, tone = 'info', action }, onHide }: { toast: Shown; onHide: (id: number) => void }) {
  const { colors, radius } = useVeitTheme();
  const texts = useVeitTexts();
  useEffect(() => {
    // Fehler und Meldungen mit Knopf bleiben länger stehen.
    const timer = setTimeout(() => onHide(id), tone === 'error' || action ? 8000 : 4000);
    return () => clearTimeout(timer);
  }, [id, tone, action, onHide]);
  const accent = tone === 'error' ? colors.destructive : colors[tone];
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion={tone === 'error' ? 'assertive' : 'polite'}
      style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE[2], maxWidth: 480, width: '100%', paddingLeft: SPACE[4], borderRadius: radius, borderWidth: 1, borderColor: colors.border, borderLeftWidth: 4, borderLeftColor: accent, backgroundColor: colors.card, boxShadow: '0 6px 20px rgba(0, 0, 0, 0.25)' }}
    >
      <VeitText style={{ flex: 1, paddingVertical: SPACE[3] }}>{message}</VeitText>
      {action ? (
        <VeitButton
          variant="ghost"
          title={action.label}
          onPress={() => {
            onHide(id);
            action.onPress();
          }}
        />
      ) : null}
      <VeitIconButton icon={X} label={texts.close} onPress={() => onHide(id)} />
    </View>
  );
}
