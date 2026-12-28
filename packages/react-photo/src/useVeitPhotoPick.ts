import { useVeitToast, useVeitUiLocale } from '@veit/ui';
import { useCallback } from 'react';
import { photoPicker } from './pick';
import type { VeitPhotoSource, VeitPickedPhoto } from './pick.types.js';
import { photoTexts } from './texts.js';

/** Fotoauswahl hinter einem eigenen Knopf: Kamera, wo es eine gibt, sonst Dateien. `null`: abgebrochen oder gesperrt. */
export function useVeitPhotoPick(): (source?: VeitPhotoSource) => Promise<VeitPickedPhoto | null> {
  const toast = useVeitToast();
  const texts = photoTexts(useVeitUiLocale());
  return useCallback(
    async (source) => {
      const photo = await photoPicker.pick(source ?? photoPicker.sources()[0]!);
      if (photo !== 'denied') return photo;
      toast({ message: texts.denied, tone: 'error' });
      return null;
    },
    [toast, texts],
  );
}
