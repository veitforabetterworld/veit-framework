import { SPACE, useVeitTheme, useVeitUiLocale, VeitButton, VeitIconButton, VeitStage } from '@veit/ui';
import { ArrowDown, SendHorizontal } from 'lucide-react-native';
import { Children, createContext, isValidElement, useContext, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { chatTexts } from './texts.js';

/** So nah am Ende (px) gilt der Verlauf noch als „unten“ und folgt neuem Inhalt. */
const STICK = 48;

type Follow = { current: () => void };
const FollowContext = createContext<Follow>({ current: () => undefined });

/** Rahmen eines Chats: füllt die Höhe, der Verlauf scrollt, die Eingabe bleibt über der Tastatur. */
export function VeitChat({ children }: { children: ReactNode }) {
  const follow = useRef(() => undefined as void);
  return (
    <FollowContext.Provider value={follow}>
      <VeitStage style={{ flex: 1, minHeight: 0 }}>
        <KeyboardAvoidingView behavior="padding" enabled={Platform.OS !== 'web'} style={{ flex: 1, minHeight: 0 }}>
          {children}
        </KeyboardAvoidingView>
      </VeitStage>
    </FollowContext.Provider>
  );
}

/**
 * Verlauf, älteste Nachricht zuerst; jedes Kind braucht einen `key`. Wer unten ist, sieht Neues und einlaufenden Text
 * sofort. Wer hochgescrollt hat, bleibt stehen und bekommt „Neue Nachrichten“. `empty` steht mittig, solange nichts da ist.
 */
export function VeitChatTranscript({ children, empty }: { children?: ReactNode; empty?: ReactNode }) {
  const texts = chatTexts(useVeitUiLocale());
  const follow = useContext(FollowContext);
  const view = useRef<ComponentRef<typeof ScrollView>>(null);
  const stuck = useRef(true);
  const [seen, setSeen] = useState<string | null>(null);
  const items = Children.toArray(children);
  const last = items.at(-1);
  const newest = isValidElement(last) ? last.key : null;
  const newestRef = useRef(newest);
  newestRef.current = newest;
  const first = isValidElement(items[0]) ? items[0].key : null;
  const box = useRef({ first, height: 0, offset: 0 });
  // Ältere Nachrichten kommen oben dazu, ohne dass der Text springt; in der App erledigt das `maintainVisibleContentPosition`.
  const onContentSizeChange = (_width: number, height: number) => {
    const before = box.current;
    box.current = { ...before, first, height };
    if (stuck.current) view.current?.scrollToEnd({ animated: false });
    else if (Platform.OS === 'web' && first !== before.first) view.current?.scrollTo({ y: before.offset + height - before.height, animated: false });
  };
  const toEnd = (animated: boolean) => {
    stuck.current = true;
    setSeen(null);
    view.current?.scrollToEnd({ animated });
  };
  follow.current = () => toEnd(true);
  return (
    <View style={{ flex: 1, minHeight: 0 }}>
      <ScrollView
        ref={view}
        role="log"
        aria-label={texts.transcript}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        scrollEventThrottle={16}
        maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
        onContentSizeChange={onContentSizeChange}
        onLayout={() => stuck.current && view.current?.scrollToEnd({ animated: false })}
        onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
          box.current.offset = contentOffset.y;
          const atEnd = contentSize.height - contentOffset.y - layoutMeasurement.height <= STICK;
          if (atEnd === stuck.current) return;
          stuck.current = atEnd;
          setSeen(atEnd ? null : newestRef.current);
        }}
        style={Platform.OS === 'web' ? ({ overflowAnchor: 'none' } as unknown as ViewStyle) : undefined}
        contentContainerStyle={{ flexGrow: 1, justifyContent: items.length === 0 ? 'center' : 'flex-end', padding: SPACE[4] }}
      >
        {items.length === 0 ? empty : items}
      </ScrollView>
      {seen !== null && seen !== newest ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: SPACE[3], alignItems: 'center' }}>
          <View>
            <VeitButton icon={ArrowDown} title={texts.newMessages} onPress={() => toEnd(true)} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

type ComposerProps = {
  value: string;
  onChangeText: (text: string) => void;
  /** Bekommt den Text ohne Leerraum am Rand; danach leert sich das Feld. Bei `false` bleibt er stehen. */
  onSend: (text: string) => void | boolean | Promise<void | boolean>;
  placeholder?: string;
  /** Eine Antwort läuft: Schreiben geht, Senden nicht. */
  busy?: boolean;
  disabled?: boolean;
  /** Es hängt etwas an: Senden geht auch ohne Text. */
  attached?: boolean;
  /** Knöpfe vor dem Feld bzw. vor „Senden“, z. B. Anhang und Mikrofon. */
  leading?: ReactNode;
  trailing?: ReactNode;
};

/** Eingabe unter dem Verlauf, wächst bis fünf Zeilen. Im Browser sendet Enter, Umschalt+Enter bricht um. */
export function VeitChatComposer({ value, onChangeText, onSend, placeholder, busy, disabled, attached, leading, trailing }: ComposerProps) {
  const texts = chatTexts(useVeitUiLocale());
  const { colors, radius, fontFamily } = useVeitTheme();
  const insets = useSafeAreaInsets();
  const follow = useContext(FollowContext);
  const [sending, setSending] = useState(false);
  const [focused, setFocused] = useState(false);
  const ready = !disabled && !busy && !sending && (attached === true || value.trim() !== '');
  const send = async () => {
    if (!ready) return;
    setSending(true);
    try {
      if ((await onSend(value.trim())) === false) return;
      onChangeText('');
      follow.current();
    } finally {
      setSending(false);
    }
  };
  return (
    <View style={{ paddingHorizontal: SPACE[3], paddingTop: SPACE[1], paddingBottom: SPACE[3] + insets.bottom }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: SPACE[1], padding: SPACE[1], borderWidth: 1, borderRadius: radius + 8, borderColor: focused ? colors.primary : colors.border, backgroundColor: colors.card }}>
        {leading}
        <TextInput
          value={value}
          onChangeText={onChangeText}
          multiline
          rows={1}
          editable={!disabled}
          placeholder={placeholder ?? texts.composerPlaceholder}
          placeholderTextColor={colors.mutedForeground}
          accessibilityLabel={placeholder ?? texts.composerPlaceholder}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyPress={(event) => {
            const { key, shiftKey, isComposing } = event.nativeEvent as { key: string; shiftKey?: boolean; isComposing?: boolean };
            if (Platform.OS !== 'web' || key !== 'Enter' || shiftKey || isComposing) return;
            event.preventDefault();
            void send();
          }}
          style={[
            { flex: 1, minWidth: 0, minHeight: 44, maxHeight: 132, paddingHorizontal: SPACE[2], paddingVertical: 11, fontSize: 16, lineHeight: 22, fontFamily, color: colors.foreground, outlineWidth: 0 },
            Platform.OS === 'web' ? ({ fieldSizing: 'content', resize: 'none' } as unknown as TextStyle) : null,
          ]}
        />
        {trailing}
        <VeitIconButton icon={SendHorizontal} label={texts.send} disabled={!ready} onPress={() => void send()} />
      </View>
    </View>
  );
}
