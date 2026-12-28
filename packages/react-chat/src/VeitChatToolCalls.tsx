import { SPACE, useVeitTheme, useVeitUiLocale, VeitBadge, VeitDisclosure, VeitText } from '@veit/ui';
import { ScrollView, View } from 'react-native';
import { veitChatFormatData, veitChatRunMetaParts, veitChatToolSummary, type VeitChatRunMeta, type VeitChatToolStatus } from './chatLogic.js';
import { chatTexts } from './texts.js';

export type VeitChatToolCall = {
  id: string;
  /** Lesbarer Name, z. B. „Einschalten“. */
  name: string;
  status?: VeitChatToolStatus;
  /** Kurze Angabe, z. B. „Kalender · 240 ms“. */
  detail?: string;
  /** Text unverändert, sonst als JSON. */
  input?: unknown;
  output?: unknown;
};

const TONES = { ok: 'success', error: 'error', running: undefined } as const;

/** Was ein Assistent zwischen Frage und Antwort getan hat: eine Zeile „2 Aktionen · …“, aufgeklappt jeder Aufruf. */
export function VeitChatToolCalls({ calls, run }: { calls: readonly VeitChatToolCall[]; run?: VeitChatRunMeta | null }) {
  const { colors, radius } = useVeitTheme();
  const locale = useVeitUiLocale();
  const texts = chatTexts(locale);
  if (calls.length === 0) return null;
  const { label, names, status } = veitChatToolSummary(calls, texts);
  const statusText = { ok: texts.toolOk, error: texts.toolError, running: texts.toolRunning };
  const meta = veitChatRunMetaParts(run, texts, locale);
  return (
    <View style={{ maxWidth: 560, marginTop: SPACE[4] }}>
      <VeitDisclosure title={[label, names, status === 'ok' ? '' : statusText[status]].filter(Boolean).join(' · ')}>
        {meta.length > 0 ? <VeitText variant="small" tone="muted">{meta.join(' · ')}</VeitText> : null}
        {calls.map((call) => {
          const data = [{ title: texts.toolInput, text: veitChatFormatData(call.input) }, { title: texts.toolOutput, text: veitChatFormatData(call.output) }].filter(({ text }) => text !== '');
          return (
            <View key={call.id} style={{ paddingHorizontal: SPACE[3], paddingVertical: SPACE[2], borderWidth: 1, borderColor: colors.border, borderRadius: radius, backgroundColor: colors.card }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: SPACE[2] }}>
                <VeitText variant="label">{call.name}</VeitText>
                <VeitBadge tone={TONES[call.status ?? 'ok']}>{statusText[call.status ?? 'ok']}</VeitBadge>
                {call.detail ? <VeitText variant="small" tone="muted">{call.detail}</VeitText> : null}
              </View>
              {data.length > 0 ? (
                <VeitDisclosure title={texts.toolShowData}>
                  {data.map(({ title, text }) => (
                    <View key={title} style={{ gap: SPACE[1] }}>
                      <VeitText variant="small" tone="muted">{title}</VeitText>
                      <ScrollView horizontal style={{ borderRadius: radius, backgroundColor: colors.muted }} contentContainerStyle={{ padding: SPACE[2] }}>
                        <VeitText selectable variant="small" style={{ fontFamily: 'monospace' }}>{text}</VeitText>
                      </ScrollView>
                    </View>
                  ))}
                </VeitDisclosure>
              ) : null}
            </View>
          );
        })}
      </VeitDisclosure>
    </View>
  );
}
