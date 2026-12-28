import type { VeitGroup } from '@veit/groups/tree';
import { SPACE, useVeitUiLocale, VeitBadge, VeitButton, VeitChoice, VeitFormRow, VeitIconButton, VeitText } from '@veit/ui';
import { House, Lock, Users } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import { VeitGroupPicker } from './VeitGroupPicker.js';
import { VEIT_SHARE_PRIVATE, veitShareTargetIsPrivate, veitShareTargetWithGroups, veitShareTargetWithHome, type VeitShareTargetValue } from './veitGroupsLogic.js';
import { veitGroupsTextsFor } from './veitGroupsTexts.js';

/** `effectiveAdmin: false`: ich bin dort kein Admin, die Gruppe kann nicht Heimatgruppe werden. */
export type VeitShareTargetGroup = VeitGroup & { effectiveAdmin?: boolean };

/**
 * „Teilen mit“: privat oder Gruppen. Eine der gewählten Gruppen ist Heimatgruppe (Abo, Verwaltung durch ihre Admins);
 * die erste mögliche wird es von selbst. Ohne gewählte Gruppe bleibt der Wert privat. `manageUrl`: Gruppen im Konto.
 */
export function VeitShareTarget({ value, onChange, groups, manageUrl, disabled }: { value: VeitShareTargetValue; onChange: (value: VeitShareTargetValue) => void; groups: readonly VeitShareTargetGroup[]; manageUrl: string; disabled?: boolean }) {
  const texts = veitGroupsTextsFor(useVeitUiLocale());
  const isPrivate = veitShareTargetIsPrivate(value);
  const [wantsGroups, setWantsGroups] = useState(!isPrivate);
  const withGroups = !isPrivate || wantsGroups;
  // Privat und zurück stellt die letzte Wahl wieder her.
  const last = useRef(value);
  if (!isPrivate) last.current = value;
  const known = (id: string) => groups.find((group) => group.id === id);
  const canBeHome = (id: string) => known(id)?.effectiveAdmin !== false;
  const choose = (mode: 'private' | 'groups') => {
    setWantsGroups(mode === 'groups');
    onChange(mode === 'private' ? VEIT_SHARE_PRIVATE : veitShareTargetWithGroups(last.current, last.current.groupIds.filter(known), canBeHome));
  };
  return (
    <View style={{ gap: SPACE[3] }}>
      <VeitFormRow label={texts.shareWith}>
        <VeitChoice label={texts.shareWith} value={withGroups ? 'groups' : 'private'} onChange={choose} options={[{ value: 'private', label: texts.private, icon: Lock, disabled }, { value: 'groups', label: texts.groups, icon: Users, disabled }]} />
      </VeitFormRow>
      {withGroups ? (
        <VeitGroupPicker
          groups={groups}
          value={value.groupIds}
          disabled={disabled}
          onChange={(ids) => onChange(veitShareTargetWithGroups(value, ids, canBeHome))}
          trailing={(group, selected) =>
            !selected ? null : group.id === value.homeGroupId ? (
              <VeitBadge tone="primary">{texts.home}</VeitBadge>
            ) : canBeHome(group.id) ? (
              <VeitIconButton icon={House} label={texts.makeHome.replace('{name}', group.name)} disabled={disabled} onPress={() => onChange(veitShareTargetWithHome(value, group.id, canBeHome))} />
            ) : null
          }
        />
      ) : null}
      <VeitText variant="small" tone="muted">
        {!withGroups ? texts.privateHint : isPrivate ? texts.chooseGroup : value.homeGroupId ? texts.homeHint : texts.homeRequired}
      </VeitText>
      <VeitButton variant="ghost" title={texts.manage} href={manageUrl} onPress={() => void Linking.openURL(manageUrl)} />
    </View>
  );
}
