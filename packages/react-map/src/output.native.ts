import { StaticMapImageManager } from '@maplibre/maplibre-react-native';
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import type { MapOutput } from './output.types.js';

/** MapLibre meldet Fehler beim Zeichnen nur im Log, das Versprechen bleibt dann offen. */
const TIMEOUT_MS = 60_000;

const place = (fileName: string): File => {
  const file = new File(Paths.cache, fileName);
  if (file.exists) file.delete();
  return file;
};

export const mapOutput: MapOutput = {
  image: async (mapStyle, bounds, size) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS)));
    const image = await Promise.race([StaticMapImageManager.createImage({ mapStyle, bounds, ...size, output: 'base64', logo: false }), late]).finally(() => clearTimeout(timer));
    return image.startsWith('data:') ? image : `data:image/png;base64,${image}`;
  },
  print: async (html, { widthMm, heightMm }, fileName) => {
    const points = (mm: number) => Math.round((mm * 72) / 25.4);
    const { uri } = await Print.printToFileAsync({ html, width: points(widthMm), height: points(heightMm) });
    const file = place(fileName);
    new File(uri).move(file);
    await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: fileName });
  },
  save: async (text, fileName, mimeType) => {
    const file = place(fileName);
    file.write(text);
    await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: fileName });
  },
  pick: async () => {
    const picked = await File.pickFileAsync();
    return picked.canceled ? null : (picked.result as unknown as Blob & { name: string });
  },
};
