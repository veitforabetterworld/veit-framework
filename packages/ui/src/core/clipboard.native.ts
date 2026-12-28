import { setStringAsync } from 'expo-clipboard';
import { Share } from 'react-native';

export const copyVeitText = (text: string): Promise<boolean> => setStringAsync(text).catch(() => false);

export const canShareVeitText = (): boolean => true;

export async function shareVeitText({ title, text }: { title: string; text: string }): Promise<void> {
  await Share.share({ title, message: text }).catch(() => undefined);
}
