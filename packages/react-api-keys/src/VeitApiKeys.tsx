import { formatLocalizedDateTime } from '@veit/intl';
import { veitAuthErrorText, VeitApiError } from '@veit/react-auth/core';
import { SPACE, useVeitTexts, useVeitUiLocale, VeitAlert, VeitBadge, VeitButton, VeitCheckbox, VeitChoice, VeitCopyField, VeitEmptyState, VeitField, VeitFormRow, VeitList, VeitListItem, VeitLoading, VeitPanel, VeitPopup, VeitSelect, VeitText } from '@veit/ui';
import { KeyRound, Plus } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import type { VeitApiKey, VeitApiKeyInput, VeitApiKeysClient } from './client.js';
import { draftInput, draftOf, draftValid, toggled, type VeitApiKeyScope } from './draft.js';
import { apiKeysTexts } from './texts.js';

type Props = VeitApiKeyScope & {
  client: VeitApiKeysClient;
  /** Name der Einträge aus `resources`, z. B. „Stationen“. */
  resourceNoun: string;
  /** Eigener Text zu einem Fehlercode der App. */
  errorCodeText?: (code: string) => string | undefined;
};

/** API-Schlüssel des Kontos: Liste, anlegen, ansehen und kopieren, Rechte ändern, sperren. */
export function VeitApiKeysPanel(props: Props) {
  const { client, resources, fixedPermissions, permissions, single, resourceNoun, errorCodeText } = props;
  const locale = useVeitUiLocale();
  const texts = apiKeysTexts(locale);
  const { retry } = useVeitTexts();
  const [keys, setKeys] = useState<readonly VeitApiKey[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ key: VeitApiKey | null; round: number }>({ key: null, round: 0 });
  const [open, setOpen] = useState(false);
  const created = useRef('');
  const [showCreated, setShowCreated] = useState(false);
  const errorText = (cause: unknown) => (cause instanceof VeitApiError && cause.code ? errorCodeText?.(cause.code) : undefined) ?? veitAuthErrorText(locale, cause);
  const load = useCallback(async () => {
    try {
      setKeys(await client.list());
      setError(null);
    } catch (cause) {
      setError(veitAuthErrorText(locale, cause));
    }
  }, [client, locale]);
  useEffect(() => void load(), [load]);

  const edit = (key: VeitApiKey | null) => {
    setEditing((before) => ({ key, round: before.round + 1 }));
    setOpen(true);
  };
  const names = (ids: readonly string[], from: readonly { id: string; label: string }[]) => ids.map((id) => from.find((entry) => entry.id === id)?.label ?? id).join(', ') || '—';
  const describe = (key: VeitApiKey) =>
    [
      `${key.prefix}…`,
      fixedPermissions ? null : names(key.permissions, permissions),
      `${single ? resourceNoun : texts.scope}: ${!single && key.all_resources ? texts.all : key.resources.length > 3 ? texts.count.replace('{n}', String(key.resources.length)) : names(key.resources, resources)}`,
      `${texts.lastUsed}: ${key.last_used_at ? formatLocalizedDateTime(locale, key.last_used_at) : texts.never}`,
    ]
      .filter(Boolean)
      .join(' · ');
  const blocked = single === true && resources.length === 0;
  return (
    <VeitPanel title={texts.title} description={texts.description}>
      {error ? <VeitAlert action={<VeitButton variant="secondary" title={retry} onPress={() => void load()} />}>{error}</VeitAlert> : null}
      {keys === null ? (error ? null : <VeitLoading />) : keys.length === 0 ? <VeitEmptyState icon={KeyRound} title={texts.empty} /> : (
        <View style={{ marginHorizontal: -SPACE[3] }}>
          <VeitList plain>
            {keys.map((key) => (
              <VeitListItem key={key.id} icon={KeyRound} title={key.label} description={describe(key)} badge={key.revoked_at ? <VeitBadge>{texts.revoked}</VeitBadge> : null} onPress={key.revoked_at ? undefined : () => edit(key)} />
            ))}
          </VeitList>
        </View>
      )}
      {blocked ? <VeitText tone="muted">{`${resourceNoun}: ${texts.noResources}`}</VeitText> : null}
      <VeitButton icon={Plus} title={texts.create} disabled={keys === null || blocked} onPress={() => edit(null)} />
      <KeyPopup
        key={editing.round}
        {...props}
        apiKey={editing.key}
        open={open}
        errorText={errorText}
        onClose={() => {
          setOpen(false);
          // Erst wenn das Anlegen zu ist, erscheint der neue Schlüssel.
          if (created.current) setShowCreated(true);
        }}
        onChanged={(key) => {
          if (key) created.current = key;
          void load();
        }}
      />
      <VeitPopup
        open={showCreated}
        onClose={() => {
          setShowCreated(false);
          created.current = '';
        }}
        title={texts.newKey}
      >
        <VeitCopyField label={texts.key} value={created.current} hint={texts.newKeyHint} />
      </VeitPopup>
    </VeitPanel>
  );
}

function KeyPopup({ apiKey, open, onClose, onChanged, errorText, client, resourceNoun, ...scope }: Props & { apiKey: VeitApiKey | null; open: boolean; onClose: () => void; onChanged: (created: string | null) => void; errorText: (cause: unknown) => string }) {
  const texts = apiKeysTexts(useVeitUiLocale());
  const [initial] = useState(() => draftOf(scope, apiKey));
  const [draft, setDraft] = useState<VeitApiKeyInput>(initial);
  const [error, setError] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const patch = (part: Partial<VeitApiKeyInput>) => setDraft((before) => ({ ...before, ...part }));
  // Ein Fehler bleibt im Popup stehen und hält es offen.
  const run = async (action: () => Promise<string | null>) => {
    setError(null);
    try {
      onChanged(await action());
    } catch (cause) {
      setError(errorText(cause));
      throw cause;
    }
  };
  const save = () =>
    run(async () => {
      if (!apiKey) return (await client.create(draftInput(draft))).key;
      await client.update(apiKey.id, draftInput(draft));
      return null;
    });
  const reveal = () => client.reveal(apiKey!.id).then(setSecret, (cause: unknown) => setError(errorText(cause)));
  return (
    <VeitPopup
      open={open}
      onClose={onClose}
      title={apiKey?.label ?? texts.create}
      error={error}
      dirty={apiKey ? JSON.stringify(draft) !== JSON.stringify(initial) : draft.label !== '' ? true : undefined}
      save={{ label: apiKey ? undefined : texts.create, disabled: !draftValid(scope, draft), onSave: save }}
      remove={
        apiKey
          ? {
              label: texts.revoke,
              confirm: { title: texts.revokeTitle, message: texts.revokeMessage },
              onRemove: () => run(async () => {
                await client.revoke(apiKey.id);
                return null;
              }),
            }
          : undefined
      }
    >
      {apiKey ? (
        secret ? (
          <VeitCopyField label={texts.key} value={secret} />
        ) : (
          <VeitFormRow label={texts.key} hint={apiKey.revealable ? undefined : texts.notRevealable}>
            <VeitText>{`${apiKey.prefix}…`}</VeitText>
            {apiKey.revealable ? <VeitButton variant="secondary" title={texts.show} onPress={() => void reveal()} /> : null}
          </VeitFormRow>
        )
      ) : null}
      <VeitField label={texts.label} value={draft.label} maxLength={120} onChangeText={(label) => patch({ label })} />
      {scope.fixedPermissions ? null : (
        <VeitFormRow label={texts.permissions}>
          {scope.permissions.map(({ id, label, description }) => (
            <VeitCheckbox key={id} label={label} description={description} value={draft.permissions.includes(id)} onChange={(on) => patch({ permissions: toggled(draft.permissions, id, on) })} />
          ))}
        </VeitFormRow>
      )}
      {scope.single ? (
        <VeitSelect label={resourceNoun} value={draft.resources[0] ?? null} items={scope.resources.map(({ id, label }) => ({ value: id, label }))} onChange={(id) => patch({ resources: [id] })} />
      ) : (
        <VeitFormRow label={`${texts.scope} (${resourceNoun})`} hint={draft.all_resources ? undefined : texts.someHint}>
          <VeitChoice label={texts.scope} value={draft.all_resources ? 'all' : 'some'} options={[{ value: 'all', label: texts.all }, { value: 'some', label: texts.some }]} onChange={(value) => patch({ all_resources: value === 'all' })} />
          {draft.all_resources ? null : scope.resources.length === 0 ? <VeitText tone="muted">{texts.noResources}</VeitText> : scope.resources.map(({ id, label }) => (
            <VeitCheckbox key={id} label={label} value={draft.resources.includes(id)} onChange={(on) => patch({ resources: toggled(draft.resources, id, on) })} />
          ))}
        </VeitFormRow>
      )}
    </VeitPopup>
  );
}
