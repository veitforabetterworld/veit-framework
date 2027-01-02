import { Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { VeitButton, VeitIconButton } from '../controls/VeitButton.js';
import { useVeitTexts } from '../core/VeitUiProvider.js';
import { VeitConfirm, type VeitPopupRemove } from './VeitPopup.js';

/** Löschen neben einem Eintrag, auf Wunsch mit Rückfrage. Im Popup selbst gibt es dafür `remove`. */
export function VeitRemoveButton({ label, onRemove, disabled, confirm, withText = false }: VeitPopupRemove & { /** Mit Beschriftung statt nur dem Papierkorb. */ withText?: boolean }) {
  const texts = useVeitTexts();
  const [asking, setAsking] = useState(false);
  const name = label ?? texts.delete;
  const press = () => (confirm ? setAsking(true) : void onRemove());
  return (
    <>
      {withText ? <VeitButton variant="ghost" icon={Trash2} title={name} disabled={disabled} onPress={press} /> : <VeitIconButton icon={Trash2} label={name} disabled={disabled} onPress={press} />}
      {confirm ? <VeitConfirm open={asking} onClose={() => setAsking(false)} title={confirm.title} message={confirm.message} confirmLabel={confirm.confirmLabel ?? name} destructive onConfirm={onRemove} /> : null}
    </>
  );
}
