import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import type { PhotoPicker } from './pick.types.js';

const OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8, exif: false };

export const photoPicker: PhotoPicker = {
  sources: () => ['camera', 'library'],
  pick: async (source) => {
    // Die Auswahl aus der Galerie ist die von Android und braucht keine Erlaubnis.
    if (source === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return 'denied';
    const result = await (source === 'camera' ? ImagePicker.launchCameraAsync(OPTIONS) : ImagePicker.launchImageLibraryAsync(OPTIONS));
    const asset = result.canceled ? null : result.assets[0];
    if (!asset) return null;
    // `File` ist hier der Blob: die alte Form `{ uri, name, type }` kennt der fetch von Expo nicht.
    return { blob: new File(asset.uri) as unknown as Blob, name: asset.fileName ?? `photo-${Date.now()}.jpg` };
  },
};
