/** Seite des Fotos neben dem Text: `end` rechts (Standard), `start` links; kompakt steht es immer unter dem Text. */
export type VeitLandingPhotoPosition = 'start' | 'end';

/**
 * Fotogeschichten wechseln die Seite: die erste mit dem Foto links, die zweite rechts usw. (ruhiger Zickzack statt
 * einer Fotospalte).
 */
export function veitLandingStoryPhotoPosition(index: number): VeitLandingPhotoPosition {
  return index % 2 === 0 ? 'start' : 'end';
}

/** Klasse am Textblock einer Begleitzeile: bei Foto links rückt der Text ab Stufe mittel nach rechts. */
export function veitLandingTextOrderClass(position: VeitLandingPhotoPosition): string {
  return position === 'start' ? '@stage-medium:order-2' : '';
}
