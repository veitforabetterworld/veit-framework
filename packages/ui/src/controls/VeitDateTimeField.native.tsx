import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { CalendarClock } from 'lucide-react-native';
import { SPACE, TARGET } from '../core/theme.js';
import { VeitIcon } from '../core/VeitIcon.js';
import { VeitText } from '../core/VeitText.js';
import { useVeitTheme, useVeitUiLocale } from '../core/VeitUiProvider.js';
import { VeitFieldBox, VeitFormRow } from './VeitField.js';
import { VeitPressable } from './VeitPressable.js';
import type { VeitDateTimeFieldProps } from './VeitDateTimeField.types.js';

const ask = (mode: 'date' | 'time', { value, min, max }: Pick<VeitDateTimeFieldProps, 'value' | 'min' | 'max'>) =>
  new Promise<Date | null>((resolve) =>
    DateTimePickerAndroid.open({ mode, value, minimumDate: min, maximumDate: max, onChange: (event, date) => resolve(event.type === 'set' && date ? date : null) }),
  );

/** Datum mit Uhrzeit in Ortszeit: die Auswahl des Browsers bzw. von Android. */
export function VeitDateTimeField({ label, hint, error, disabled, onChange, ...range }: VeitDateTimeFieldProps) {
  const locale = useVeitUiLocale();
  const { colors } = useVeitTheme();
  const pick = async () => {
    const day = await ask('date', range);
    const time = day && (await ask('time', { value: day }));
    if (time) onChange(new Date(day.getFullYear(), day.getMonth(), day.getDate(), time.getHours(), time.getMinutes()));
  };
  const shown = range.value.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <VeitFormRow label={label} hint={hint} error={error}>
      <VeitFieldBox error={!!error} disabled={disabled}>
        <VeitPressable label={`${label}: ${shown}`} disabled={disabled} onPress={() => void pick()} style={{ flex: 1, minHeight: TARGET, flexDirection: 'row', alignItems: 'center', gap: SPACE[2], paddingHorizontal: SPACE[3] }}>
          <VeitText style={{ flex: 1 }}>{shown}</VeitText>
          <VeitIcon icon={CalendarClock} size={18} color={colors.mutedForeground} />
        </VeitPressable>
      </VeitFieldBox>
    </VeitFormRow>
  );
}
