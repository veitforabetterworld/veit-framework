import { Image } from 'expo-image';
import type { ImageStyle } from 'react-native';
import type { VeitImageProps } from './VeitImage.types.js';

export function VeitImage({ source, alt, fit = 'cover', style, onSize, onError }: VeitImageProps) {
  return <Image source={source as never} alt={alt} accessibilityLabel={alt || undefined} contentFit={fit} style={style as ImageStyle} onLoad={onSize && (({ source: file }) => onSize(file))} onError={onError} />;
}

export async function clearVeitImages(): Promise<void> {
  await Promise.all([Image.clearDiskCache(), Image.clearMemoryCache()]);
}
