import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { VeitFiles, VeitPickedFile } from './files.types.js';

/** Hermes kennt `Blob.arrayBuffer()` nicht. */
const bytesOf = (blob: Blob): Promise<Uint8Array> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(Uint8Array.from(atob(String(reader.result).split(',')[1] ?? ''), (char) => char.charCodeAt(0)));
    reader.readAsDataURL(blob);
  });

export const veitFiles: VeitFiles = {
  pick: async () => {
    const picked = await File.pickFileAsync();
    return picked.canceled ? null : (picked.result as unknown as VeitPickedFile);
  },
  save: async (content, fileName, mimeType) => {
    const file = new File(Paths.cache, fileName);
    if (file.exists) file.delete();
    file.write(typeof content === 'string' ? content : await bytesOf(content));
    await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: fileName });
  },
};
