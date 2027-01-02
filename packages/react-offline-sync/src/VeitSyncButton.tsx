import { insist, type SyncClient, type SyncEntry } from '@veit/offline-sync';
import { SPACE, useVeitUiLocale, VeitAlert, VeitButton, VeitPanel, VeitPopup, VeitText } from '@veit/ui';
import { CloudUpload, TriangleAlert } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { syncTexts } from './texts.js';
import { useVeitSyncOverview } from './useVeitSync.js';

/** Was die Person zu einer Änderung sieht. Ohne `mine`/`theirs` (z. B. die Form einer Fläche) steht nur der Name des Felds. */
export type VeitSyncDescription = { title: string; fields: readonly { label: string; mine?: string; theirs?: string }[] };

export type VeitSyncButtonProps<Kind extends string, IdKind extends string> = {
  client: SyncClient<Kind, IdKind>;
  /** Nur Änderungen dieses Bereichs, z. B. der offenen Karte. */
  scope?: string;
  describe: (entry: SyncEntry<Kind>, scope: string) => VeitSyncDescription;
  /** Woraus die ID kommt, wenn etwas Gelöschtes neu angelegt wird. */
  idKind: (kind: Kind) => IdKind;
  /** Satz zu einem Code, mit dem der Server abgelehnt hat. */
  codeText: (code: string) => string;
  errorText: (error: unknown) => string;
  /** Offene Änderungen eines Bereichs, auf den man keinen Zugriff mehr hat, als Datei geben. */
  onDownload: (scope: string, entries: readonly SyncEntry<Kind>[]) => Promise<void>;
};

/** Mit Verbindung ist eine Änderung nach einem Augenblick gesendet; der Knopf soll dafür nicht aufblitzen. */
const PATIENCE_MS = 3000;

function useLasting(on: boolean): boolean {
  const [lasting, setLasting] = useState(false);
  useEffect(() => {
    if (!on) return setLasting(false);
    const timer = setTimeout(() => setLasting(true), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [on]);
  return lasting;
}

/** Offene Änderungen und Konflikte: ein Knopf, der nur da ist, wenn es etwas gibt, und die Liste dazu. */
export function VeitSyncButton<Kind extends string, IdKind extends string>({ client, scope, describe, idKind, codeText, errorText, onDownload }: VeitSyncButtonProps<Kind, IdKind>) {
  const texts = syncTexts(useVeitUiLocale());
  const overview = useVeitSyncOverview(client);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const problems = overview.problems.filter((problem) => scope === undefined || problem.scope === scope);
  const lost = overview.lost.filter((other) => scope === undefined || other === scope);
  const waiting = useLasting(overview.waiting > 0) ? overview.waiting : 0;
  const count = problems.length + waiting;
  if (count === 0 && lost.length === 0 && !open) return null;

  const run = (action: () => Promise<unknown>) => async () => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  };
  const drop = (at: string, entries: readonly SyncEntry<Kind>[]) => run(() => client.queue.replace(at, entries.map(({ no }) => no)));
  /** Alles zum selben Objekt: ohne das Anlegen ist auch das Übrige hinfällig. */
  const same = (at: string, { change: { kind, id } }: SyncEntry<Kind>) => client.queue.peek(at).filter(({ change }) => change.kind === kind && change.id === id);
  const takeMine = (at: string, entry: SyncEntry<Kind>) =>
    run(async () => {
      if (entry.problem?.status === 'gone') {
        const all = same(at, entry);
        const [id] = await client.ids.take(idKind(entry.change.kind));
        const fields = Object.assign({}, ...all.map(({ change }) => (change.op === 'delete' ? {} : change.fields)));
        const again = insist({ ...entry, change: { ...entry.change, op: 'patch', fields, base: {} } }, id);
        await client.queue.replace(at, all.map(({ no }) => no), again ? [again] : []);
      } else {
        const again = insist(entry);
        await client.queue.replace(at, [entry.no], again ? [again] : []);
      }
      await client.flush();
    });

  return (
    <>
      <VeitButton variant="secondary" icon={problems.length > 0 || lost.length > 0 ? TriangleAlert : CloudUpload} title={`${texts.open}: ${count}`} onPress={() => setOpen(true)} />
      <VeitPopup open={open} onClose={() => setOpen(false)} title={texts.open} error={error}>
        {waiting > 0 ? (
          <View style={{ gap: SPACE[1] }}>
            <VeitText variant="label">{texts.waiting.replace('{n}', String(waiting))}</VeitText>
            <VeitText tone="muted">{texts.waitingHint}</VeitText>
          </View>
        ) : null}
        {lost.map((at) => {
          const entries = client.queue.peek(at);
          return (
            <VeitPanel key={at}>
              <VeitAlert tone="warning">{texts.lost}</VeitAlert>
              <Buttons>
                <VeitButton title={texts.download} onPress={run(() => onDownload(at, entries))} disabled={busy} />
                <VeitButton variant="destructive" title={texts.discard} onPress={drop(at, entries)} disabled={busy} />
              </Buttons>
            </VeitPanel>
          );
        })}
        {problems.length > 0 ? <VeitText variant="label">{texts.decide.replace('{n}', String(problems.length))}</VeitText> : null}
        {problems.map(({ scope: at, entry }) => {
          const { title, fields } = describe(entry, at);
          const problem = entry.problem!;
          const solvable = problem.status !== 'refused';
          return (
            <VeitPanel key={`${at}/${entry.no}`} title={title} description={problem.status === 'refused' ? codeText(problem.code) : texts[problem.status === 'gone' ? 'gone' : 'changed']}>
              {fields.map(({ label, mine, theirs }) => (
                <View key={label}>
                  <VeitText variant="label">{label}</VeitText>
                  {mine === undefined ? null : <VeitText>{`${texts.mine}: ${mine || '—'}`}</VeitText>}
                  {theirs === undefined ? null : <VeitText tone="muted">{`${texts.theirs}: ${theirs || '—'}`}</VeitText>}
                </View>
              ))}
              <Buttons>
                <VeitButton variant="secondary" title={texts.discard} onPress={drop(at, entry.change.op === 'create' || problem.status === 'gone' ? same(at, entry) : [entry])} disabled={busy} />
                {solvable ? <VeitButton title={problem.status === 'gone' ? texts.createAgain : entry.change.op === 'delete' ? texts.deleteAnyway : texts.takeMine} onPress={takeMine(at, entry)} disabled={busy} /> : null}
              </Buttons>
            </VeitPanel>
          );
        })}
      </VeitPopup>
    </>
  );
}

const Buttons = ({ children }: { children: React.ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: SPACE[2] }}>{children}</View>;
