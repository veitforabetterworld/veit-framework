import type { PhotoPicker, VeitPickedPhoto } from './pick.types.js';

/** Längste Kante: genug für Vollbild, klein genug für Mobilfunk. */
const MAX_EDGE = 1600;

/** Verkleinert und dreht nach den Kameradaten; Aufnahmeort und andere Angaben fallen dabei weg. */
async function shrink(file: File): Promise<VeitPickedPhoto> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  // PNG kann durchsichtig sein, das ginge als JPEG verloren.
  const png = file.type === 'image/png';
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, png ? 'image/png' : 'image/jpeg', 0.85));
  if (!blob) throw new Error('canvas');
  return { blob, name: `${file.name.replace(/\.[^.]*$/, '') || 'photo'}.${png ? 'png' : 'jpg'}` };
}

export const photoPicker: PhotoPicker = {
  sources: () => (window.matchMedia('(pointer: coarse)').matches ? ['camera', 'library'] : ['library']),
  pick: (source) =>
    new Promise((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      if (source === 'camera') input.capture = 'environment';
      input.addEventListener('cancel', () => resolve(null));
      input.addEventListener('change', () => {
        const file = input.files?.[0];
        if (!file) return resolve(null);
        // Formate, die der Browser nicht lesen kann (z. B. HEIC), nimmt der Server im Original.
        shrink(file).catch(() => ({ blob: file, name: file.name })).then(resolve, reject);
      });
      input.click();
    }),
};
