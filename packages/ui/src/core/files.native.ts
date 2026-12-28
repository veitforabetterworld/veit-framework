import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { VeitFiles, VeitPickedFile } from './files.types.js';

export const veitFiles: VeitFiles = {
  pick: async () => {
    const picked = await File.pickFileAsync();
    return picked.canceled ? null : (picked.result as unknown as VeitPickedFile);
  },
  save: async (text, fileName, mimeType) => {
    const file = new File(Paths.cache, fileName);
    if (file.exists) file.delete();
    file.write(text);
    await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: fileName });
  },
};
