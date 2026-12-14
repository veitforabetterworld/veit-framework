import { useRef, useState } from 'react';
import { House, Lock, Users } from 'lucide-react';
import type { VeitGroup } from '@veit/groups/tree';
import { useVeitWidthAtLeast, VeitButton, VeitStatusBadge, VeitTabBar } from '@veit/react-controls';

import { VeitGroupPicker } from './VeitGroupPicker.js';
import {
  VEIT_SHARE_PRIVATE,
  veitShareTargetIsPrivate,
  veitShareTargetWithGroups,
  veitShareTargetWithHome,
  type VeitShareTargetValue,
} from './veitGroupsLogic.js';
import { veitGroupsFormat, veitGroupsTextsFor, type VeitGroupsTexts } from './veitGroupsTexts.js';

/**
 * Ab dieser Breite (px) steht „Als Heimatgruppe“ als Text am Knopf, darunter nur das Icon (mit Tooltip). Das Badge
 * „Heimatgruppe“ behält immer seinen Text, damit es sich vom Knopf unterscheidet.
 */
export const VEIT_SHARE_TARGET_LABELS_PX = 420;

/** Gruppe mit der Angabe, ob ich dort (effektiv) Admin bin; nur dann darf sie Heimatgruppe werden. */
export type VeitShareTargetGroup = VeitGroup & { effectiveAdmin?: boolean };

export type VeitShareTargetProps = {
  value: VeitShareTargetValue;
  onChange: (value: VeitShareTargetValue) => void;
  /** Meine Gruppen. Ohne `effectiveAdmin: false` darf jede Gruppe Heimatgruppe sein. */
  groups: readonly VeitShareTargetGroup[];
  /** Gruppen-Seite im Konto, z. B. `https://account.plenivo.de/gruppen`. */
  manageUrl: string;
  /** Überschrift; Standard `texts.shareWith`. */
  label?: string;
  disabled?: boolean;
  locale?: string;
  texts?: Partial<VeitGroupsTexts>;
  className?: string;
};

type Mode = 'private' | 'groups';

/**
 * „Teilen mit“: Privat oder Gruppen. Bei Gruppen wählt man aus den eigenen Gruppen (`VeitGroupPicker`); eine gewählte
 * Gruppe ist Heimatgruppe (Abo, Verwaltung durch ihre Admins), die erste wählbare wird es automatisch, umstellen per
 * Knopf an der Zeile. Darunter der Hinweis, dass Gruppen im Konto verwaltet werden (Link). Ist noch keine Gruppe
 * gewählt, bleibt der Wert privat und ein Hinweis bittet um eine Wahl. Gemessen am eigenen Platz.
 */
export function VeitShareTarget({
  value,
  onChange,
  groups,
  manageUrl,
  label,
  disabled = false,
  locale,
  texts: overrides,
  className = '',
}: VeitShareTargetProps) {
  const texts = veitGroupsTextsFor(locale, overrides);
  const { ref, atLeast: wide } = useVeitWidthAtLeast<HTMLFieldSetElement>(VEIT_SHARE_TARGET_LABELS_PX);
  const isPrivate = veitShareTargetIsPrivate(value);
  const [chosenMode, setChosenMode] = useState<Mode>(isPrivate ? 'private' : 'groups');
  // Mit Gruppen ist der Modus immer „Gruppen“; ohne zählt die letzte Wahl (Gruppen gewählt, noch keine angehakt).
  const mode: Mode = isPrivate ? chosenMode : 'groups';
  // Letzte Gruppenwahl, damit Privat → Gruppen sie wiederherstellt.
  const lastGroups = useRef<VeitShareTargetValue>(value);
  if (!isPrivate) lastGroups.current = value;

  const byId = new Map(groups.map((g) => [g.id, g]));
  const canBeHome = (id: string) => byId.get(id)?.effectiveAdmin !== false;
  const homeGroup = value.homeGroupId == null ? null : byId.get(value.homeGroupId);

  const setMode = (next: Mode) => {
    setChosenMode(next);
    if (next === 'private') onChange(VEIT_SHARE_PRIVATE);
    else {
      const known = lastGroups.current.groupIds.filter((id) => byId.has(id));
      onChange(veitShareTargetWithGroups(lastGroups.current, known, canBeHome));
    }
  };

  const aside = (group: VeitShareTargetGroup, selected: boolean) => {
    if (!selected) return null;
    if (group.id === value.homeGroupId) {
      return (
        <VeitStatusBadge variant="primary" size="md" icon={<House className="size-3.5" aria-hidden />}>
          {texts.home}
        </VeitStatusBadge>
      );
    }
    if (!canBeHome(group.id)) return null;
    return (
      <VeitButton
        type="button"
        variant="ghost"
        size="sm"
        disabled={disabled}
        title={wide ? undefined : texts.makeHome}
        aria-label={veitGroupsFormat(texts.makeHomeFor, { name: group.name })}
        onClick={() => onChange(veitShareTargetWithHome(value, group.id, canBeHome))}
      >
        <House className="size-4" aria-hidden />
        {wide ? texts.makeHome : null}
      </VeitButton>
    );
  };

  return (
    <fieldset ref={ref} className={`flex min-w-0 flex-col gap-3 ${className}`.trim()} disabled={disabled}>
      <legend className="mb-2 text-sm font-medium text-foreground">{label ?? texts.shareWith}</legend>
      <VeitTabBar<Mode>
        variant="segmented"
        semantics="choice"
        fullWidth
        ariaLabel={label ?? texts.shareWith}
        value={mode}
        onChange={setMode}
        locale={locale}
        items={[
          { id: 'private', label: texts.private, icon: <Lock className="size-4" aria-hidden />, disabled },
          { id: 'groups', label: texts.groups, icon: <Users className="size-4" aria-hidden />, disabled },
        ]}
      />
      {mode === 'private' ? (
        <p className="text-sm text-muted-foreground">{texts.privateHint}</p>
      ) : (
        <>
          <VeitGroupPicker
            groups={groups}
            value={value.groupIds}
            onChange={(ids) => onChange(veitShareTargetWithGroups(value, ids, canBeHome))}
            aside={aside}
            disabled={disabled}
            locale={locale}
            texts={overrides}
          />
          <p className="text-sm text-muted-foreground" role="status">
            {value.groupIds.length === 0 ? texts.chooseGroup : homeGroup == null ? texts.homeRequired : texts.homeHint}
          </p>
        </>
      )}
      <p className="text-xs text-muted-foreground">
        {texts.manageHint}{' '}
        <a href={manageUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline-offset-2 hover:underline">
          {texts.manageLink}
        </a>
      </p>
    </fieldset>
  );
}
