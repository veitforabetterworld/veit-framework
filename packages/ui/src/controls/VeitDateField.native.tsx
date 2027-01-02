import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { CalendarClock, CalendarDays, Clock, X } from 'lucide-react-native';
import { SPACE, TARGET } from '../core/theme.js';
import { VeitIcon, type VeitIconType } from '../core/VeitIcon.js';
import { VeitText } from '../core/VeitText.js';
import { useVeitTexts, useVeitTheme, useVeitUiLocale } from '../core/VeitUiProvider.js';
import { dayOf, localDay, localTime, timeOf } from '../logic/dateInput.js';
import { VeitIconButton } from './VeitButton.js';
import type { VeitDateFieldProps, VeitDateTimeFieldProps } from './VeitDateField.types.js';
import { VeitFieldBox, VeitFormRow } from './VeitField.js';
import { VeitPressable } from './VeitPressable.js';

const ask = (mode: 'date' | 'time', value: Date, min?: Date | null, max?: Date | null) =>
  new Promise<Date | null>((resolve) =>
    DateTimePickerAndroid.open({ mode, value, minimumDate: min ?? undefined, maximumDate: max ?? undefined, onChange: (event, date) => resolve(event.type === 'set' && date ? date : null) }),
  );

function PickerRow({ label, labelHidden, hint, error, disabled, shown, icon, onPick, onClear }: Pick<VeitDateFieldProps, 'label' | 'labelHidden' | 'hint' | 'error' | 'disabled'> & { shown: string; icon: VeitIconType; onPick: () => Promise<void>; onClear?: () => void }) {
  const texts = useVeitTexts();
  const { colors } = useVeitTheme();
  return (
    <VeitFormRow label={labelHidden ? undefined : label} hint={hint} error={error}>
      <VeitFieldBox error={!!error} disabled={disabled}>
        <VeitPressable label={`${label}: ${shown}`} disabled={disabled} onPress={() => void onPick()} style={{ flex: 1, minHeight: TARGET, flexDirection: 'row', alignItems: 'center', gap: SPACE[2], paddingHorizontal: SPACE[3] }}>
          <VeitText style={{ flex: 1, fontSize: 16 }}>{shown}</VeitText>
          <VeitIcon icon={icon} size={18} color={colors.mutedForeground} />
        </VeitPressable>
        {onClear && shown && !disabled ? <VeitIconButton icon={X} label={texts.clear} onPress={onClear} /> : null}
      </VeitFieldBox>
    </VeitFormRow>
  );
}

/** Ein Tag ohne Uhrzeit. */
export function VeitDateField({ value, onChange, clearable, min, max, ...field }: VeitDateFieldProps) {
  const locale = useVeitUiLocale();
  const day = dayOf(value);
  return (
    <PickerRow
      {...field}
      icon={CalendarDays}
      shown={day?.toLocaleDateString(locale, { dateStyle: 'medium' }) ?? ''}
      onPick={async () => {
        const next = await ask('date', day ?? new Date(), dayOf(min ?? ''), dayOf(max ?? ''));
        if (next) onChange(localDay(next));
      }}
      onClear={clearable ? () => onChange('') : undefined}
    />
  );
}

/** Eine Uhrzeit ohne Tag. */
export function VeitTimeField({ value, onChange, clearable, min: _min, max: _max, ...field }: VeitDateFieldProps) {
  const locale = useVeitUiLocale();
  const time = timeOf(value);
  return (
    <PickerRow
      {...field}
      icon={Clock}
      shown={time?.toLocaleTimeString(locale, { timeStyle: 'short' }) ?? ''}
      onPick={async () => {
        const next = await ask('time', time ?? new Date());
        if (next) onChange(localTime(next));
      }}
      onClear={clearable ? () => onChange('') : undefined}
    />
  );
}

/** Datum mit Uhrzeit in Ortszeit: die Auswahl des Browsers bzw. von Android. */
export function VeitDateTimeField({ value, onChange, min, max, ...field }: VeitDateTimeFieldProps) {
  const locale = useVeitUiLocale();
  return (
    <PickerRow
      {...field}
      icon={CalendarClock}
      shown={value.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}
      onPick={async () => {
        const day = await ask('date', value, min, max);
        const time = day && (await ask('time', day));
        if (time) onChange(new Date(day.getFullYear(), day.getMonth(), day.getDate(), time.getHours(), time.getMinutes()));
      }}
    />
  );
}
