import { Eye, EyeOff, Search, X } from 'lucide-react-native';
import { useId, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Platform, TextInput, View, type TextInputProps, type TextStyle } from 'react-native';
import { SPACE, TARGET } from '../core/theme.js';
import { VeitIcon } from '../core/VeitIcon.js';
import { VeitText } from '../core/VeitText.js';
import { useVeitTexts, useVeitTheme } from '../core/VeitUiProvider.js';
import { VeitIconButton } from './VeitButton.js';

/** Beschriftung, Hinweis und Fehler um ein beliebiges Eingabeelement. */
export function VeitFormRow({ label, hint, error, labelId, hintId, children }: { label?: string; hint?: string; error?: string | null; labelId?: string; hintId?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 6, alignSelf: 'stretch' }}>
      {label ? (
        <VeitText variant="small" id={labelId} style={{ fontWeight: '600' }}>
          {label}
        </VeitText>
      ) : null}
      {children}
      {error || hint ? (
        <VeitText variant="small" id={hintId} tone={error ? 'destructive' : 'muted'}>
          {error || hint}
        </VeitText>
      ) : null}
    </View>
  );
}

/** Rahmen eines Eingabeelements. */
export function VeitFieldBox({ focused, error, disabled, multiline, children }: { focused?: boolean; error?: boolean; disabled?: boolean; multiline?: boolean; children: ReactNode }) {
  const { colors, radius } = useVeitTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: multiline ? 'flex-start' : 'center',
        borderWidth: 1,
        borderRadius: radius,
        borderColor: error ? colors.destructive : focused ? colors.primary : colors.border,
        backgroundColor: colors.card,
        opacity: disabled ? 0.55 : 1,
      }}
    >
      {children}
    </View>
  );
}

export type VeitFieldProps = Omit<TextInputProps, 'style' | 'editable' | 'accessibilityLabel' | 'secureTextEntry'> & {
  label: string;
  /** Beschriftung nur für Screenreader, z. B. im Suchfeld. */
  labelHidden?: boolean;
  hint?: string;
  error?: string | null;
  disabled?: boolean;
  /** Passwort: verborgen, mit Auge zum Anzeigen. */
  password?: boolean;
  /** Holt beim Tippen auf das Auge erst den Wert, z. B. ein gespeichertes Geheimnis; ein Fehler lässt es verborgen. */
  onReveal?: () => Promise<void>;
  /** Links bzw. rechts im Feld. */
  leading?: ReactNode;
  trailing?: ReactNode;
  ref?: Ref<ComponentRef<typeof TextInput>>;
};

export function VeitField({ label, labelHidden, hint, error, disabled, password, onReveal, leading, trailing, multiline, onFocus, onBlur, ref, ...input }: VeitFieldProps) {
  const { colors, fontFamily } = useVeitTheme();
  const texts = useVeitTexts();
  const hintId = useId();
  const [focused, setFocused] = useState(false);
  const [shown, setShown] = useState(false);
  const describe = error || hint ? { 'aria-describedby': hintId } : null;
  return (
    <VeitFormRow label={labelHidden ? undefined : label} hint={hint} error={error} hintId={hintId}>
      <VeitFieldBox focused={focused} error={!!error} disabled={disabled} multiline={multiline}>
        {leading ? <View style={{ paddingLeft: SPACE[3] }}>{leading}</View> : null}
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          {...(describe as object)}
          aria-invalid={error ? true : undefined}
          editable={!disabled}
          multiline={multiline}
          secureTextEntry={password && !shown}
          placeholderTextColor={colors.mutedForeground}
          {...input}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          // 16 px: darunter zoomt Safari auf dem iPhone beim Antippen in die Seite.
          style={[
            { flex: 1, minWidth: 0, minHeight: multiline ? 96 : TARGET, paddingHorizontal: SPACE[3], paddingVertical: SPACE[2], fontSize: 16, fontFamily, color: colors.foreground },
            multiline ? { textAlignVertical: 'top' } : null,
            // Den Fokus zeigt der Rahmen um das Feld.
            Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null,
          ]}
        />
        {password ? <VeitIconButton icon={shown ? EyeOff : Eye} label={shown ? texts.hidePassword : texts.showPassword} onPress={() => void (onReveal && !shown ? onReveal() : Promise.resolve()).then(() => setShown(!shown), () => undefined)} /> : null}
        {trailing}
      </VeitFieldBox>
    </VeitFormRow>
  );
}

/** Suchfeld mit Lupe und „Leeren“. */
export function VeitSearchField({ value, onChangeText, label, ...rest }: Omit<VeitFieldProps, 'label' | 'leading' | 'trailing' | 'labelHidden' | 'value' | 'onChangeText'> & { value: string; onChangeText: (value: string) => void; label?: string }) {
  const { colors } = useVeitTheme();
  const texts = useVeitTexts();
  return (
    <VeitField
      placeholder={label ?? texts.search}
      autoCorrect={false}
      returnKeyType="search"
      inputMode="search"
      {...rest}
      label={label ?? texts.search}
      labelHidden
      value={value}
      onChangeText={onChangeText}
      leading={<VeitIcon icon={Search} size={18} color={colors.mutedForeground} />}
      trailing={value ? <VeitIconButton icon={X} label={texts.clear} onPress={() => onChangeText('')} /> : null}
    />
  );
}
