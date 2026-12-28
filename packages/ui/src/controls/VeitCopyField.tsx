import { Copy, Share2 } from 'lucide-react-native';
import { canShareVeitText, copyVeitText, shareVeitText } from '../core/clipboard';
import { useVeitTexts } from '../core/VeitUiProvider.js';
import { useVeitToast } from '../popup/VeitToast.js';
import { VeitIconButton } from './VeitButton.js';
import { VeitField, type VeitFieldProps } from './VeitField.js';

/** Nur lesbarer Text zum Kopieren (Link, Schlüssel, Code); mit `share` auch über den Teilen-Dialog des Geräts. */
export function VeitCopyField({ value, share, ...field }: Pick<VeitFieldProps, 'label' | 'hint' | 'error' | 'password' | 'multiline'> & { value: string; share?: boolean }) {
  const texts = useVeitTexts();
  const toast = useVeitToast();
  const copy = async () => toast((await copyVeitText(value)) ? { message: texts.copied, tone: 'success' } : { message: texts.copyFailed, tone: 'error' });
  return (
    <VeitField
      {...field}
      value={value}
      readOnly
      selectTextOnFocus
      trailing={
        <>
          <VeitIconButton icon={Copy} label={`${texts.copy}: ${field.label}`} onPress={() => void copy()} />
          {share && canShareVeitText() ? <VeitIconButton icon={Share2} label={`${texts.share}: ${field.label}`} onPress={() => void shareVeitText({ title: field.label, text: value })} /> : null}
        </>
      }
    />
  );
}
