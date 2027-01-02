import { Check } from 'lucide-react-native';
import { View } from 'react-native';
import { VeitIcon } from '../core/VeitIcon.js';
import { useVeitTheme } from '../core/VeitUiProvider.js';

/** Das Kästchen selbst; antippen lässt sich die Zeile darum (`VeitCheckbox`, `VeitListItem checked`). */
export function VeitCheckMark({ checked }: { checked: boolean }) {
  const { colors } = useVeitTheme();
  return (
    <View style={{ width: 22, height: 22, borderRadius: 5, borderWidth: 2, alignItems: 'center', justifyContent: 'center', borderColor: checked ? colors.primary : colors.mutedForeground, backgroundColor: checked ? colors.primary : undefined }}>
      {checked ? <VeitIcon icon={Check} size={16} color={colors.primaryForeground} /> : null}
    </View>
  );
}
