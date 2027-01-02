import { VeitAvatar } from '@veit/react-account';
import { veitAuthErrorText } from '@veit/react-auth/core';
import { SPACE, useVeitTexts, useVeitUiLocale, VeitBadge, VeitButton, VeitEmptyState, VeitListItem, VeitPopup, VeitSearchField, VeitSpinner } from '@veit/ui';
import { useEffect, useRef, useState } from 'react';
import { FlatList, View } from 'react-native';
import type { VeitPerson } from './VeitPersonList.js';
import { veitGroupsTextsFor } from './veitGroupsTexts.js';

/** Personen suchen und auswählen. `load` sucht auf dem Server, mit leerem Text die ersten Vorschläge. */
export function VeitPersonPicker({ open, onClose, title, load, onPick, exclude = [], single, currentUserId, confirmLabel }: {
  open: boolean;
  onClose: () => void;
  title: string;
  load: (query: string) => Promise<readonly VeitPerson[]>;
  onPick: (people: VeitPerson[]) => unknown;
  /** Schon dabei, erscheinen nicht. */
  exclude?: readonly number[];
  /** Genau eine Person; die Wahl schließt. */
  single?: boolean;
  currentUserId?: number | null;
  confirmLabel?: string;
}) {
  const locale = useVeitUiLocale();
  const texts = veitGroupsTextsFor(locale);
  const { noResults } = useVeitTexts();
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<readonly VeitPerson[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<ReadonlyMap<number, VeitPerson>>(new Map());
  const source = useRef(load);
  source.current = load;
  const [shown, setShown] = useState(open);
  if (shown !== open) {
    setShown(open);
    setQuery('');
    setFound(null);
    setChosen(new Map());
  }
  useEffect(() => {
    if (!open) return;
    let stale = false;
    const timer = setTimeout(
      () =>
        void source.current(query.trim()).then(
          (people) => {
            if (stale) return;
            setFound(people);
            setError(null);
          },
          (cause: unknown) => stale || setError(veitAuthErrorText(locale, cause)),
        ),
      query ? 250 : 0,
    );
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [open, query, locale]);
  const people = (found ?? []).filter(({ id }) => !exclude.includes(id));
  const press = (person: VeitPerson) => {
    if (single) {
      onClose();
      void onPick([person]);
      return;
    }
    const next = new Map(chosen);
    if (!next.delete(person.id)) next.set(person.id, person);
    setChosen(next);
  };
  return (
    <VeitPopup
      open={open}
      onClose={onClose}
      title={title}
      error={error}
      ownScroll
      subheader={<VeitSearchField value={query} onChangeText={setQuery} label={texts.searchPerson} />}
      save={single ? undefined : { label: `${confirmLabel ?? texts.addPeople}${chosen.size > 0 ? ` (${chosen.size})` : ''}`, disabled: chosen.size === 0, onSave: () => onPick([...chosen.values()]) }}
    >
      <FlatList
        data={people}
        keyExtractor={({ id }) => String(id)}
        keyboardShouldPersistTaps="handled"
        style={{ minHeight: 200 }}
        ListEmptyComponent={found ? <VeitEmptyState title={query ? noResults : texts.nobodyLeft} /> : error ? undefined : <VeitSpinner style={{ padding: SPACE[6] }} />}
        renderItem={({ item }) => (
          <VeitListItem
            title={item.name || texts.unnamed}
            description={item.hint ?? undefined}
            leading={<VeitAvatar name={item.name || texts.unnamed} uri={item.picture_url} size={32} />}
            badge={item.id === currentUserId ? <VeitBadge>{texts.you}</VeitBadge> : null}
            checked={single ? undefined : chosen.has(item.id)}
            trailing={single ? <View /> : undefined}
            onPress={() => press(item)}
          />
        )}
      />
    </VeitPopup>
  );
}

/** Knopf, der die Auswahl öffnet. */
export function VeitAddPeople({ title, disabled, ...picker }: Omit<Parameters<typeof VeitPersonPicker>[0], 'open' | 'onClose' | 'title'> & { title?: string; disabled?: boolean }) {
  const texts = veitGroupsTextsFor(useVeitUiLocale());
  const [open, setOpen] = useState(false);
  return (
    <>
      <VeitButton variant="secondary" title={title ?? texts.addPeople} disabled={disabled} onPress={() => setOpen(true)} />
      <VeitPersonPicker {...picker} title={title ?? texts.addPeople} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
