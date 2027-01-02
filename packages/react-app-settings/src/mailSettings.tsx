import { veitAuthErrorText, VeitApiError } from '@veit/react-auth/core';
import { SPACE, useVeitUiLocale, VeitAlert, VeitButton, VeitText } from '@veit/ui';
import { useState } from 'react';
import { View } from 'react-native';
import type { VeitAppSettingsClient } from './client.js';
import { settingsTexts } from './texts.js';
import { veitSettingText, type VeitSettingsGroup } from './values.js';

/** Gruppe „E-Mail-Versand“ mit den Schlüsseln aus `@veit/app-settings/smtp` und einem Knopf für eine Test-Mail. */
export function veitMailSettingsGroup(locale: string, client: Pick<VeitAppSettingsClient, 'testMail'>): VeitSettingsGroup {
  const texts = settingsTexts(locale);
  return {
    id: 'smtp',
    title: texts.mail,
    description: texts.mailHint,
    fields: [
      { key: 'smtp_host', label: texts.host, kind: 'text', placeholder: 'mail.example.org' },
      { key: 'smtp_port', label: texts.port, kind: 'number', placeholder: '587' },
      { key: 'smtp_secure', label: texts.secure, hint: texts.secureHint, kind: 'toggle' },
      { key: 'smtp_user', label: texts.user, kind: 'text' },
      { key: 'smtp_password', label: texts.password, kind: 'secret' },
      { key: 'smtp_from', label: texts.from, hint: texts.fromHint, kind: 'text' },
      { key: 'smtp_tls_reject_unauthorized', label: texts.verifyCertificate, hint: texts.verifyCertificateHint, kind: 'toggle', defaultOn: true },
    ],
    summary: (values) => {
      const host = veitSettingText(values, 'smtp_host');
      if (!host) return texts.notConfigured;
      const from = veitSettingText(values, 'smtp_from');
      return `${host}:${veitSettingText(values, 'smtp_port') || '587'}${from ? `, ${texts.from} ${from}` : ''}`;
    },
    extra: ({ dirty }) => <TestMail dirty={dirty} send={client.testMail} />,
  };
}

function TestMail({ dirty, send }: { dirty: boolean; send: () => Promise<unknown> }) {
  const locale = useVeitUiLocale();
  const texts = settingsTexts(locale);
  const [state, setState] = useState<'idle' | 'busy' | 'sent' | { error: string }>('idle');
  const run = async () => {
    setState('busy');
    try {
      await send();
      setState('sent');
    } catch (cause) {
      // Die Antwort des Mailservers zeigt, was falsch ist, z. B. das Passwort.
      const detail = cause instanceof VeitApiError && cause.detail ? ` (${cause.detail})` : '';
      setState({ error: `${veitAuthErrorText(locale, cause)}${detail}` });
    }
  };
  return (
    <View style={{ gap: SPACE[2] }}>
      {state === 'sent' ? <VeitAlert tone="success">{texts.testMailSent}</VeitAlert> : null}
      {typeof state === 'object' ? <VeitAlert>{state.error}</VeitAlert> : null}
      <VeitButton variant="secondary" title={texts.testMail} busy={state === 'busy'} disabled={dirty} onPress={() => void run()} />
      {dirty ? <VeitText variant="small" tone="muted">{texts.testMailSaveFirst}</VeitText> : null}
    </View>
  );
}
