import { Image } from 'react-native';
import type { VeitImageProps } from './VeitImage.types.js';

/** Bild. Was einmal geladen ist, bleibt auch ohne Internet da: in der App von selbst, im Browser über den Service Worker (`keep`). */
export function VeitImage({ source, alt, fit = 'cover', style, onSize, onError }: VeitImageProps) {
  return <Image source={source} alt={alt} accessibilityLabel={alt || undefined} resizeMode={fit} style={style} onLoad={onSize && (({ nativeEvent: { source: file } }) => file && onSize(file))} onError={onError} />;
}

/** Vergisst geladene Bilder, z. B. nach dem Abmelden; im Browser macht das `clearVeitKeptFiles`. */
export const clearVeitImages = async (): Promise<void> => undefined;
