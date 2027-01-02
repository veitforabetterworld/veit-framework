import { VeitAvatar } from '@veit/react-account';
import { useVeitUiLocale, VeitBadge, VeitConfirm, VeitIconButton, VeitList, VeitListItem, VeitText } from '@veit/ui';
import { X } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { veitGroupsTextsFor } from './veitGroupsTexts.js';

export type VeitPerson = { id: number; name: string | null; /** Zweite Zeile, z. B. die E-Mail-Adresse. */ hint?: string | null; picture_url?: string | null };

/** Personen untereinander. `onRemove` nimmt jemanden nach Rückfrage heraus. */
export function VeitPersonList({ people, currentUserId, onPress, onRemove, trailing, empty, disabled, plain }: { people: readonly VeitPerson[]; currentUserId?: number | null; onPress?: (person: VeitPerson) => void; onRemove?: (person: VeitPerson) => unknown; trailing?: (person: VeitPerson) => ReactNode; empty?: string; disabled?: boolean; plain?: boolean }) {
  const texts = veitGroupsTextsFor(useVeitUiLocale());
  const [asked, setAsked] = useState<VeitPerson | null>(null);
  const [asking, setAsking] = useState(false);
  const nameOf = (person: VeitPerson) => person.name || texts.unnamed;
  if (people.length === 0) return empty ? <VeitText tone="muted">{empty}</VeitText> : null;
  return (
    <>
      <VeitList plain={plain}>
        {people.map((person) => (
          <VeitListItem
            key={person.id}
            title={nameOf(person)}
            description={person.hint ?? undefined}
            leading={<VeitAvatar name={nameOf(person)} uri={person.picture_url} size={32} />}
            badge={person.id === currentUserId ? <VeitBadge>{texts.you}</VeitBadge> : null}
            onPress={onPress && (() => onPress(person))}
            trailing={
              onRemove || trailing ? (
                <>
                  {trailing?.(person)}
                  {onRemove ? (
                    <VeitIconButton
                      icon={X}
                      label={texts.remove.replace('{name}', nameOf(person))}
                      disabled={disabled}
                      onPress={() => {
                        setAsked(person);
                        setAsking(true);
                      }}
                    />
                  ) : null}
                </>
              ) : undefined
            }
          />
        ))}
      </VeitList>
      {onRemove ? <VeitConfirm open={asking} onClose={() => setAsking(false)} title={texts.removeTitle} message={texts.removeMessage.replace('{name}', asked ? nameOf(asked) : '')} confirmLabel={texts.removeLabel} destructive onConfirm={() => asked && onRemove(asked)} /> : null}
    </>
  );
}
