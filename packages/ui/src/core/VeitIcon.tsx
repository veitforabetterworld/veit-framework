import type { LucideIcon } from 'lucide-react-native';
import { useVeitTheme } from './VeitUiProvider.js';

/** Symbole kommen immer aus lucide-react-native und werden als Komponente übergeben: `icon={Layers}`. */
export type VeitIconType = LucideIcon;

export function VeitIcon({ icon: Icon, size = 20, color }: { icon: VeitIconType; size?: number; color?: string }) {
  const { colors } = useVeitTheme();
  return <Icon size={size} color={color ?? colors.foreground} strokeWidth={2} />;
}
