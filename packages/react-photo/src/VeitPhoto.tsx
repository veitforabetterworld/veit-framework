import { veitAuthErrorText, veitImageSource } from '@veit/react-auth/core';
import { SPACE, useVeitMenuAnchor, useVeitTheme, useVeitUiLocale, VeitButton, VeitIcon, VeitMenu, VeitPopup, VeitPressable, VeitText, withAlpha, type VeitIconType } from '@veit/ui';
import { Camera, ImagePlus, Images } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Image, View } from 'react-native';
import { photoPicker } from './pick';
import type { VeitPhotoSource, VeitPickedPhoto } from './pick.types.js';
import { photoTexts } from './texts.js';

const SOURCE_ICONS: Record<VeitPhotoSource, VeitIconType> = { camera: Camera, library: Images };

/**
 * Foto als Vorschaubild, antippen öffnet es groß. Mit `onPick` lässt es sich aufnehmen, ersetzen und mit `onRemove`
 * löschen; `onPick` lädt hoch, solange dreht sich das Rad, ein Fehler steht darunter.
 */
export function VeitPhoto({ uri, label, size = 80, emptyIcon = ImagePlus, onPick, onRemove }: { uri: string | null; label?: string; size?: number; emptyIcon?: VeitIconType; onPick?: (photo: VeitPickedPhoto) => Promise<unknown>; onRemove?: () => unknown }) {
  const { colors, radius } = useVeitTheme();
  const locale = useVeitUiLocale();
  const texts = photoTexts(locale);
  const menu = useVeitMenuAnchor();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ratio, setRatio] = useState(4 / 3);
  const name = label ?? texts.photo;

  const pick = async (source: VeitPhotoSource) => {
    setError(null);
    try {
      const photo = await photoPicker.pick(source);
      if (photo === 'denied') setError(texts.denied);
      if (!photo || photo === 'denied') return;
      setBusy(true);
      await onPick?.(photo);
    } catch (cause) {
      setError(veitAuthErrorText(locale, cause));
    } finally {
      setBusy(false);
    }
  };
  const choose = () => {
    const sources = photoPicker.sources();
    if (sources.length > 1) menu.show();
    else void pick(sources[0]!);
  };

  if (!uri && !onPick) return null;
  const box = { width: size, height: size, borderRadius: radius, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' } as const;
  return (
    <View style={{ gap: SPACE[1], alignItems: 'flex-start' }}>
      <VeitPressable
        ref={menu.ref}
        label={uri ? `${name}: ${texts.show}` : texts.add}
        busy={busy}
        disabled={busy}
        onPress={() => (uri ? setOpen(true) : choose())}
        style={[box, uri ? { backgroundColor: colors.muted } : { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border, backgroundColor: withAlpha(colors.primary, 0.08) }]}
      >
        {uri ? <Image source={veitImageSource(uri)} alt="" style={{ width: size, height: size }} resizeMode="cover" /> : busy ? null : <VeitIcon icon={emptyIcon} size={Math.min(28, size * 0.4)} color={colors.primary} />}
        {busy ? (
          <View style={[box, { position: 'absolute', backgroundColor: withAlpha(colors.background, 0.6) }]}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : null}
      </VeitPressable>
      {error ? <VeitText variant="small" tone="destructive">{error}</VeitText> : null}
      <VeitMenu open={menu.open} anchor={menu.anchor} onClose={menu.hide} title={texts.add} items={photoPicker.sources().map((source) => ({ key: source, label: texts[source], icon: SOURCE_ICONS[source], onPress: () => void pick(source) }))} />
      <VeitPopup
        open={open && uri !== null}
        onClose={() => setOpen(false)}
        title={name}
        size="lg"
        remove={onRemove ? { confirm: { title: texts.removeTitle }, onRemove } : undefined}
        actions={
          onPick ? (
            <VeitButton
              title={texts.replace}
              onPress={() => {
                setOpen(false);
                choose();
              }}
            />
          ) : undefined
        }
      >
        {uri ? (
          <Image
            source={veitImageSource(uri)}
            alt={name}
            resizeMode="contain"
            onLoad={({ nativeEvent: { source } }) => source && source.height > 0 && setRatio(source.width / source.height)}
            style={{ width: '100%', aspectRatio: ratio, borderRadius: radius }}
          />
        ) : null}
      </VeitPopup>
    </View>
  );
}
