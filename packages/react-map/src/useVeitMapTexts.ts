import { useVeitUiLocale } from '@veit/ui';
import { mapTexts } from './texts.js';

/** Texte der Kartenbausteine, damit Apps sie nicht noch einmal haben, z. B. „Mein Standort“. */
export const useVeitMapTexts = () => mapTexts(useVeitUiLocale());
