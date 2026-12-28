import { veitAuthErrorText } from '@veit/react-auth/core';
import { useVeitTexts, useVeitToast, useVeitUiLocale, VeitAlert, VeitButton, VeitLoading, VeitPanel, VeitSwitch, VeitText } from '@veit/ui';
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import type { VeitPushClient, VeitPushStatus } from './client.js';
import { device } from './device';
import type { VeitPushObstacle } from './device.types.js';
import { ensureVeitPush, stopVeitPush } from './push.js';
import { pushTexts, veitPushObstacleText } from './texts.js';

type State = { status: VeitPushStatus; endpoint: string | null; obstacle: VeitPushObstacle | null };

/** Abschnitt der Kontoseite: Mitteilungen für alle Geräte und für dieses, mit Test. */
export function VeitPushPanel({ client }: { client: VeitPushClient }) {
  const locale = useVeitUiLocale();
  const texts = pushTexts(locale);
  const { retry } = useVeitTexts();
  const toast = useVeitToast();
  const [state, setState] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    const subscription = await device.current().catch(() => null);
    // Der Server kann die Anmeldung verloren haben (anderes Konto, neues Token): still erneuern.
    if (subscription) await client.subscribe(subscription).catch(() => undefined);
    const status = await client.status();
    setState({ status, endpoint: subscription?.endpoint ?? null, obstacle: await device.obstacle(status) });
  }, [client]);
  const run = useCallback(
    async (action: () => Promise<unknown>) => {
      setBusy(true);
      setError(null);
      try {
        await action();
        await load();
      } catch (cause) {
        setError(veitAuthErrorText(locale, cause));
      }
      setBusy(false);
    },
    [load, locale],
  );
  useEffect(() => void run(async () => undefined), [run]);
  return (
    <VeitPanel title={texts.title} description={texts.description}>
      {error ? <VeitAlert action={state ? undefined : <VeitButton variant="secondary" title={retry} onPress={() => void run(async () => undefined)} />}>{error}</VeitAlert> : null}
      {state ? (
        <>
          {state.obstacle ? (
            <VeitAlert tone="info" action={state.obstacle === 'denied' && device.openSettings ? <VeitButton variant="secondary" title={texts.openSettings} onPress={device.openSettings} /> : undefined}>
              {veitPushObstacleText(locale, state.obstacle)}
            </VeitAlert>
          ) : null}
          <VeitSwitch label={texts.enabled} description={texts.enabledHint} value={state.status.enabled} disabled={busy} onChange={(on) => void run(() => client.setEnabled(on))} />
          <VeitSwitch
            label={texts.thisDevice}
            description={Platform.OS === 'web' ? texts.thisDeviceHint : undefined}
            value={state.endpoint !== null}
            disabled={busy || (state.obstacle !== null && state.endpoint === null)}
            onChange={(on) => void run(() => (on ? ensureVeitPush(client) : stopVeitPush(client)))}
          />
          <VeitText variant="small" tone="muted">{texts.devices.replace('{n}', String(state.status.devices))}</VeitText>
          {state.endpoint ? (
            <VeitButton
              variant="secondary"
              title={texts.test}
              disabled={busy}
              onPress={() => void run(async () => {
                await client.test(state.endpoint!);
                toast({ message: texts.testSent, tone: 'success' });
              })}
            />
          ) : null}
        </>
      ) : error ? null : (
        <VeitLoading />
      )}
    </VeitPanel>
  );
}
