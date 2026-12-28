import { useVeitAuth, useVeitSignOut } from '@veit/react-auth';
import { SPACE, useVeitUiLocale, VeitButton, VeitList, VeitListItem, VeitPage, VeitPanel, VeitText } from '@veit/ui';
import { LogOut, MonitorSmartphone, ShieldCheck } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Linking, View } from 'react-native';
import type { VeitAccountClient } from './client.js';
import { accountTexts } from './texts.js';
import { VeitAvatar } from './VeitAvatar.js';
import { VeitSessionsPanel } from './VeitSessions.js';

/**
 * Kontoseite einer App: wer angemeldet ist (aus dem zentralen Konto, dort auch zu ändern), die eigenen Abschnitte der
 * App (`children`: Sprache, Darstellung, Push, API-Schlüssel …) und die angemeldeten Geräte. `manageUrl` ist die
 * Kontoseite des zentralen Kontos, z. B. `https://account.plenivo.de/konto`.
 */
export function VeitAccountPage({ client, manageUrl, header, onSignedOut, children }: { client: VeitAccountClient; manageUrl: string; header?: ReactNode; onSignedOut?: () => void; children?: ReactNode }) {
  const { user } = useVeitAuth();
  const signOut = useVeitSignOut();
  const texts = accountTexts(useVeitUiLocale());
  if (!user) return null;
  const base = manageUrl.replace(/\/+$/, '');
  const open = (path: string) => () => void Linking.openURL(`${base}${path}`);
  return (
    <VeitPage header={header} width="form">
      <VeitPanel title={texts.profile} description={texts.managed}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE[4] }}>
          <VeitAvatar name={user.display_name} uri={user.picture_url} size={56} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <VeitText variant="title">{user.display_name}</VeitText>
            <VeitText tone="muted" lines={1}>
              {user.email}
            </VeitText>
          </View>
        </View>
        <VeitButton title={texts.manage} href={base} onPress={open('')} />
        <View style={{ marginHorizontal: -SPACE[3] }}>
          <VeitList plain>
            <VeitListItem icon={ShieldCheck} title={texts.security} href={`${base}/sicherheit`} onPress={open('/sicherheit')} />
            <VeitListItem icon={MonitorSmartphone} title={texts.allDevices} href={`${base}/geraete`} onPress={open('/geraete')} />
            <VeitListItem icon={LogOut} title={texts.signOut} destructive onPress={() => signOut(onSignedOut)} />
          </VeitList>
        </View>
      </VeitPanel>
      {children}
      <VeitSessionsPanel client={client} />
    </VeitPage>
  );
}
