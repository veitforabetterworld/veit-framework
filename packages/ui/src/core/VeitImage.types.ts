import type { ImageSourcePropType, StyleProp, ImageStyle } from 'react-native';

export type VeitImageProps = {
  /** Von `veitAsset` (Datei der App) oder `veitImageSource` aus `@veit/react-auth` (Datei der API). */
  source: ImageSourcePropType;
  /** Was zu sehen ist; leer bei reinem Schmuck. */
  alt: string;
  fit?: 'cover' | 'contain';
  style?: StyleProp<ImageStyle>;
  /** Maße der Datei, sobald sie da ist. */
  onSize?: (size: { width: number; height: number }) => void;
  onError?: () => void;
};
