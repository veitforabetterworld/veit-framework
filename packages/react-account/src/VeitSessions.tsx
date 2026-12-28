import { formatLocalizedDateTime, type VeitClientKind } from '@veit/intl';
import { veitAuthErrorText } from '@veit/react-auth/core';
import { SPACE, useVeitTexts, useVeitTheme, useVeitUiLocale, VeitAlert, VeitBadge, VeitButton, VeitConfirm, VeitIcon, VeitList, VeitListItem, VeitLoading, VeitPanel, type VeitIconType } from '@veit/ui';
import { AppWindow, Globe, HelpCircle, Monitor, Smartphone, TabletSmartphone } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Path, Svg } from 'react-native-svg';
import { VEIT_BROWSER_BRAND_ICONS } from './browserBrandIcons.js';
import type { VeitAccountClient, VeitAccountSession } from './client.js';
import { accountTexts } from './texts.js';

const ICONS: Record<VeitClientKind, VeitIconType> = { browser: Globe, app: AppWindow, android: Smartphone, ios: TabletSmartphone, desktop: Monitor, unknown: HelpCircle };

/** Logo des Browsers auf weißer Kachel (dafür sind die Logos gemacht), sonst das Symbol der Geräteart. */
function ClientIcon({ clientKind = 'unknown', browser }: Pick<VeitAccountSession, 'clientKind' | 'browser'>) {
  const { colors, radius } = useVeitTheme();
  const brand = browser ? VEIT_BROWSER_BRAND_ICONS[browser] : undefined;
  return (
    <View aria-hidden style={{ width: 36, height: 36, borderRadius: radius, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: brand ? '#ffffff' : colors.muted }}>
      {brand ? (
        <Svg viewBox={brand.viewBox} width={20} height={20} fill={brand.stroke ? 'none' : brand.color} stroke={brand.stroke ? brand.color : undefined} strokeWidth={brand.stroke ? 2 : undefined} strokeLinecap="round" strokeLinejoin="round">
          {brand.paths.map((d) => (
            <Path key={d} d={d} />
          ))}
        </Svg>
      ) : (
        <VeitIcon icon={ICONS[clientKind]} size={18} color={colors.mutedForeground} />
      )}
    </View>
  );
}

/** Angemeldete Geräte dieser App, dieses Gerät zuerst; die anderen lassen sich einzeln oder zusammen abmelden. */
export function VeitSessionsPanel({ client }: { client: VeitAccountClient }) {
  const locale = useVeitUiLocale();
  const texts = accountTexts(locale);
  const { retry } = useVeitTexts();
  const [sessions, setSessions] = useState<readonly VeitAccountSession[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState<VeitAccountSession | 'others' | null>(null);
  const load = useCallback(async () => {
    try {
      const list = await client.listSessions();
      setSessions([...list.filter((session) => session.isCurrent), ...list.filter((session) => !session.isCurrent)]);
      setError(null);
    } catch (cause) {
      setError(veitAuthErrorText(locale, cause));
    }
  }, [client, locale]);
  useEffect(() => void load(), [load]);

  const others = sessions?.filter((session) => !session.isCurrent) ?? [];
  const revoke = async () => {
    try {
      for (const session of asking === 'others' ? others : asking ? [asking] : []) await client.revokeSession(session.id);
    } catch (cause) {
      setError(veitAuthErrorText(locale, cause));
      return;
    }
    await load();
  };
  const time = (text: string, value: string) => text.replace('{time}', formatLocalizedDateTime(locale, value));
  return (
    <VeitPanel title={texts.sessions} description={texts.sessionsHint}>
      {error ? <VeitAlert action={<VeitButton variant="secondary" title={retry} onPress={() => void load()} />}>{error}</VeitAlert> : null}
      {sessions ? (
        <View style={{ marginHorizontal: -SPACE[3] }}>
          <VeitList plain>
            {sessions.map((session) => (
              <VeitListItem
                key={session.id}
                leading={<ClientIcon {...session} />}
                title={session.name}
                description={[session.detail ?? time(texts.since, session.since), time(texts.lastSeen, session.lastSeen)].join(' · ')}
                badge={
                  <>
                    {session.isCurrent ? <VeitBadge tone="primary">{texts.current}</VeitBadge> : null}
                    {session.badges?.map((badge) => <VeitBadge key={badge}>{badge}</VeitBadge>)}
                  </>
                }
                trailing={session.isCurrent ? null : <VeitButton variant="secondary" title={texts.signOut} label={`${texts.signOut}: ${session.name}`} onPress={() => setAsking(session)} />}
              />
            ))}
          </VeitList>
        </View>
      ) : error ? null : (
        <VeitLoading />
      )}
      {others.length > 1 ? <VeitButton variant="secondary" title={texts.revokeOthers} onPress={() => setAsking('others')} /> : null}
      <VeitConfirm
        open={asking !== null}
        onClose={() => setAsking(null)}
        title={asking === 'others' ? texts.revokeOthersTitle : texts.revokeTitle}
        message={asking === 'others' ? texts.revokeOthersMessage : texts.revokeMessage.replace('{name}', asking?.name ?? '')}
        confirmLabel={texts.signOut}
        destructive
        onConfirm={revoke}
      />
    </VeitPanel>
  );
}
