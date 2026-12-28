/** Text in die Zwischenablage; `false`, wenn der Browser es nicht erlaubt. */
export async function copyVeitText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Ob das Gerät einen Teilen-Dialog hat. */
export const canShareVeitText = (): boolean => typeof navigator !== 'undefined' && typeof navigator.share === 'function';

/** Teilen-Dialog des Geräts. */
export async function shareVeitText({ title, text }: { title: string; text: string }): Promise<void> {
  await navigator.share(/^https?:\/\/\S+$/.test(text) ? { title, url: text } : { title, text }).catch(() => undefined);
}
