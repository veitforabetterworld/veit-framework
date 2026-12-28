import { Monitor, Moon, Sun } from 'lucide-react-native';
import { nextVeitSchemeChoice } from '../core/scheme.js';
import { useVeitSchemeChoice, useVeitTexts } from '../core/VeitUiProvider.js';
import type { VeitTool } from './VeitToolbar.js';

const ICONS = { system: Monitor, light: Sun, dark: Moon };

/** Hell/dunkel für `actions` der Kopfzeile: schaltet System → Hell → Dunkel durch. */
export function useVeitSchemeTool(): VeitTool {
  const [choice, choose] = useVeitSchemeChoice();
  const texts = useVeitTexts();
  return { id: 'veit-scheme', icon: ICONS[choice], label: `${texts.appearance}: ${texts[choice]}`, onPress: () => choose(nextVeitSchemeChoice(choice)), priority: -1 };
}
