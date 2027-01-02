import { useNavigation, useRoute } from '@react-navigation/native';
import { VeitAvatar, veitAccountTextsFor } from '@veit/react-account';
import { useVeitAuth, useVeitSignOut, veitAuthErrorText, veitAuthText } from '@veit/react-auth';
import { VeitLocaleSwitch } from '@veit/react-i18n';
import { SPACE, TARGET, useVeitMenuAnchor, useVeitSchemeTool, useVeitStage, useVeitTheme, useVeitToast, useVeitUiLocale, VeitButton, VeitIconButton, VeitMenu, VeitPressable, VeitText, type VeitIconType, type VeitMenuItem, type VeitTool } from '@veit/ui';
import { LogOut, UserRound } from 'lucide-react-native';
import { createContext, useContext, useLayoutEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { veitNavigate } from './navigation.js';
import { appTexts } from './texts.js';

export type VeitNavItem = { to: string; label: string; icon: VeitIconType };

/** Einmal in `createVeitApp` angegeben, auf allen Hauptseiten gleich. */
export type VeitMainHeaderOptions = {
  logo?: ReactNode;
  /** Hauptseiten: in der Leiste, auf dem Handy im Konto-Menü. */
  useNav?: () => readonly VeitNavItem[];
  /** Symbole neben dem Konto, z. B. eine Glocke mit der Zahl der ungelesenen Mitteilungen. */
  useTools?: () => readonly VeitTool[];
  /** Weitere Einträge im Konto-Menü zwischen Konto und Abmelden. */
  useAccountItems?: () => readonly VeitMenuItem[];
  /** Kontoseite, Standard `/account`. */
  accountPath?: string;
};

export const MainHeaderContext = createContext<VeitMainHeaderOptions & { name: string }>({ name: '' });
const none = () => [];

/** Kopfzeile der Hauptseiten: Marke, Navigation, Darstellung, Sprache und Konto. Unterseiten nehmen `VeitPageHeader`. */
export function VeitMainHeader({ title }: { title?: string }) {
  const { name, logo, useNav = none, useTools = none, useAccountItems = none, accountPath = '/account' } = useContext(MainHeaderContext);
  const { colors } = useVeitTheme();
  const insets = useSafeAreaInsets();
  const locale = useVeitUiLocale();
  const { id: _, priority: __, ...scheme } = useVeitSchemeTool();
  const compact = useVeitStage() === 'compact';
  const navigation = useNavigation();
  const here = useRoute().name;
  const nav = useNav();
  const tools = useTools();
  const accountItems = useAccountItems();
  useLayoutEffect(() => navigation.setOptions({ title }), [navigation, title]);
  const isHere = (to: string) => here === to || here.startsWith(`${to}/`);
  const go = (to: string) => () => void veitNavigate(to);
  const navEntries: VeitMenuItem[] = nav.map(({ to, label, icon }) => ({ key: to, label, icon, selected: isHere(to), onPress: go(to) }));

  return (
    <View role="banner" style={{ paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right, backgroundColor: colors.card, borderBottomWidth: 1, borderColor: colors.border }}>
      <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', gap: SPACE[1], paddingHorizontal: compact ? SPACE[3] : SPACE[6] }}>
        <VeitPressable href="/" label={name} onPress={go('/')} style={{ minHeight: TARGET, flexDirection: 'row', alignItems: 'center', gap: SPACE[2], flexShrink: 1 }}>
          {logo}
          <VeitText variant="title" lines={1} style={{ flexShrink: 1 }}>
            {name}
          </VeitText>
        </VeitPressable>
        <View role={compact ? undefined : 'navigation'} aria-label={compact ? undefined : appTexts(locale).nav} style={{ flex: 1, flexDirection: 'row', gap: SPACE[1], marginLeft: SPACE[3] }}>
          {compact ? null : nav.map(({ to, label }) => <VeitButton key={to} variant="ghost" title={label} href={to} pressed={isHere(to)} onPress={go(to)} />)}
        </View>
        {tools.map(({ id, priority: _priority, group: _group, ...tool }) => (
          <VeitIconButton key={id} {...tool} />
        ))}
        <VeitIconButton {...scheme} />
        <View>
          <VeitLocaleSwitch />
        </View>
        <View>
          <Account items={[...(compact ? navEntries : []), { key: accountPath, label: appTexts(locale).account, icon: UserRound, selected: isHere(accountPath), onPress: go(accountPath) }, ...accountItems]} />
        </View>
      </View>
    </View>
  );
}

function Account({ items }: { items: readonly VeitMenuItem[] }) {
  const { user, loading, signIn } = useVeitAuth();
  const signOut = useVeitSignOut();
  const locale = useVeitUiLocale();
  const toast = useVeitToast();
  const menu = useVeitMenuAnchor();
  if (loading) return <View style={{ width: TARGET }} />;
  if (!user) {
    return <VeitButton title={veitAuthText(locale, 'auth.login')} onPress={() => void signIn({ next: '/' }).catch((error: unknown) => toast({ message: veitAuthErrorText(locale, error), tone: 'error' }))} />;
  }
  return (
    <>
      <VeitPressable ref={menu.ref} label={`${appTexts(locale).account}: ${user.display_name}`} expanded={menu.open} onPress={menu.show} style={{ width: TARGET, height: TARGET, alignItems: 'center', justifyContent: 'center' }}>
        <VeitAvatar name={user.display_name} uri={user.picture_url} size={32} />
      </VeitPressable>
      <VeitMenu open={menu.open} anchor={menu.anchor} onClose={menu.hide} title={user.display_name} items={[...items, { key: 'sign-out', label: veitAccountTextsFor(locale).signOut, icon: LogOut, destructive: true, onPress: () => signOut() }]} />
    </>
  );
}
