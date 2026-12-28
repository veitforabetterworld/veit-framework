import { veitMailSettingsGroup, VeitSettingsGroups, type VeitAppSettingsClient, type VeitSettingsGroup, type VeitSettingsValues } from '@veit/react-app-settings';
import { veitAuthErrorText } from '@veit/react-auth/core';
import { useVeitTexts, useVeitUiLocale, VeitAlert, VeitButton, VeitLoading } from '@veit/ui';
import { useCallback, useEffect, useMemo, useState } from 'react';

/** Reiter „Einstellungen“: die Gruppen der App, danach der Mailversand mit Test-Mail (`mail={false}` ohne). */
export function VeitAdminSettings({ client, groups = [], mail = true, fieldErrorText }: { client: VeitAppSettingsClient; groups?: readonly VeitSettingsGroup[]; mail?: boolean; fieldErrorText?: (code: string) => string | undefined }) {
  const locale = useVeitUiLocale();
  const { retry } = useVeitTexts();
  const [values, setValues] = useState<VeitSettingsValues | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError(null);
    try {
      setValues(await client.list());
    } catch (cause) {
      setError(veitAuthErrorText(locale, cause));
    }
  }, [client, locale]);
  useEffect(() => void load(), [load]);
  const all = useMemo(() => (mail ? [...groups, veitMailSettingsGroup(locale, client)] : groups), [client, groups, locale, mail]);
  if (error) return <VeitAlert action={<VeitButton variant="secondary" title={retry} onPress={() => void load()} />}>{error}</VeitAlert>;
  return values ? <VeitSettingsGroups client={client} groups={all} values={values} onSaved={setValues} fieldErrorText={fieldErrorText} /> : <VeitLoading />;
}
