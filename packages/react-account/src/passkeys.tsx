import React, { useMemo, useRef, useState } from 'react';
import { Fingerprint, Plus, Trash2 } from 'lucide-react';
import {
  VeitAlert,
  VeitButton,
  VeitIconButton,
  VeitList,
  VeitListItem,
  VeitSettingsSection,
} from '@veit/react-controls';
import { VeitConfirmDialog, VeitPromptDialog } from '@veit/react-dialog';
import { describeUserAgent, formatLocalizedDate } from '@veit/intl';
import { veitAccountFormat, veitAccountTextsFor, type VeitAccountTexts } from './texts.js';
import type { AccountPasskey } from './types.js';

export type VeitAccountPasskeysSectionProps = {
  /** `null` while loading. */
  passkeys: readonly AccountPasskey[] | null;
  /** Loading error of the list. */
  error?: string | null;
  /**
   * Adds a passkey with this name: the host asks its server for options, calls `veitPasskeyCreation` and sends the
   * result back. Throw to keep the name dialog open (the message is shown in the section).
   */
  onAdd?: (name: string) => Promise<void>;
  /** Removes a passkey (after the confirmation). */
  onRemove?: (id: string) => Promise<void>;
  /** Name offered in the dialog; default the browser and system ("Firefox · Linux"). */
  suggestedName?: string;
  /** Text for an error thrown by `onAdd`/`onRemove`. */
  errorText?: (error: unknown) => string;
  /** Only the list, e.g. inside the security section. */
  embedded?: boolean;
  id?: string;
  title?: string;
  description?: React.ReactNode;
  locale?: string;
  texts?: Partial<VeitAccountTexts>;
};

const defaultErrorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Passkeys of the account (Komponentenplan Nr. 44, from the central account): list with "hinzugefügt am", remove
 * after a confirmation, add with a name in `VeitPromptDialog`. The WebAuthn call itself is the host's (`onAdd`), with
 * `veitPasskeyCreation` from this package.
 */
export function VeitAccountPasskeysSection({
  passkeys,
  error: loadError,
  onAdd,
  onRemove,
  suggestedName,
  errorText = defaultErrorText,
  embedded = false,
  id,
  title,
  description,
  locale = 'de',
  texts: textOverrides,
}: VeitAccountPasskeysSectionProps) {
  const t = veitAccountTextsFor(locale, textOverrides);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<AccountPasskey | null>(null);
  const pending = useRef<AccountPasskey | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameSuggestion = useMemo(
    () => suggestedName ?? (typeof navigator !== 'undefined' ? describeUserAgent(navigator.userAgent) : ''),
    [suggestedName],
  );

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(errorText(err));
      throw err;
    } finally {
      setBusy(false);
    }
  };

  const content = (
    <div className="flex flex-col gap-3">
      {loadError ? <VeitAlert variant="error">{loadError}</VeitAlert> : null}
      {error ? <VeitAlert variant="error">{error}</VeitAlert> : null}
      {passkeys == null ? (
        <p className="m-0 text-sm text-muted-foreground">{t.loading}</p>
      ) : passkeys.length === 0 ? (
        <p className="m-0 text-sm text-muted-foreground">{t.passkeysEmpty}</p>
      ) : (
        <VeitList className="divide-y divide-border/60">
          {passkeys.map((key) => (
            <VeitListItem
              key={key.id}
              leading={
                <span className="inline-flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground" aria-hidden>
                  <Fingerprint className="size-4" />
                </span>
              }
              title={key.name}
              meta={
                key.createdAt != null && key.createdAt !== ''
                  ? veitAccountFormat(t.passkeyAddedOn, { date: formatLocalizedDate(locale, key.createdAt) })
                  : undefined
              }
              actions={
                onRemove ? (
                  <VeitIconButton
                    variant="ghost"
                    size="sm"
                    label={`${t.passkeyRemove}: ${key.name}`}
                    icon={<Trash2 className="size-4" aria-hidden />}
                    disabled={busy}
                    onClick={() => {
                      pending.current = key;
                      setRemoving(key);
                    }}
                  />
                ) : undefined
              }
            />
          ))}
        </VeitList>
      )}
      {onAdd ? (
        <div>
          <VeitButton type="button" variant="secondary" size="sm" disabled={busy} onClick={() => setAdding(true)}>
            <Plus className="size-4" aria-hidden />
            {t.passkeyAdd}
          </VeitButton>
        </div>
      ) : null}
      {onAdd ? (
        <VeitPromptDialog
          open={adding}
          onClose={() => setAdding(false)}
          title={t.passkeyAddTitle}
          placeholder={t.passkeyNamePlaceholder}
          initialValue={nameSuggestion}
          submitLabel={t.passkeyAdd}
          cancelLabel={t.cancel}
          disabled={busy}
          onSubmit={(name) => run(() => onAdd(name))}
        />
      ) : null}
      {onRemove ? (
        <VeitConfirmDialog
          open={removing != null}
          onClose={() => setRemoving(null)}
          title={t.passkeyRemoveTitle}
          message={veitAccountFormat(t.passkeyRemoveMessage, { name: removing?.name ?? '' })}
          confirmLabel={t.passkeyRemove}
          cancelLabel={t.cancel}
          destructive
          onConfirm={async () => {
            const key = pending.current;
            pending.current = null;
            if (key) await run(() => onRemove(key.id)).catch(() => undefined);
          }}
        />
      ) : null}
    </div>
  );

  if (embedded) return <div id={id}>{content}</div>;
  return (
    <VeitSettingsSection
      id={id}
      title={title ?? t.passkeysTitle}
      description={description ?? t.passkeysDescription}
      icon={Fingerprint}
    >
      {content}
    </VeitSettingsSection>
  );
}
