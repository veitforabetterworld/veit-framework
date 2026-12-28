import type { ImageSourcePropType } from 'react-native';

/** Bilddatei aus einem Import: Vite liefert ihre Adresse, Metro eine Nummer. `Image` nimmt beides nur so. */
export const veitAsset = (file: string | number): ImageSourcePropType => (typeof file === 'string' ? { uri: file } : file);
