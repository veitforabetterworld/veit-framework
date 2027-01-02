import { DarkTheme, DefaultTheme, NavigationContainer, useIsFocused } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { VeitSignedIn, VeitSignInScreen } from '@veit/react-auth';
import { useVeitTheme, VeitLoading, VeitPageActive, VeitUiProvider, type VeitBrand, type VeitErrorText } from '@veit/ui';
import { Suspense, useEffect, useMemo, type ComponentType, type ReactNode } from 'react';
import { veitEnv } from './env';
import { container, linkingFor, navigationReady, NOT_FOUND, veitNavigate } from './navigation.js';
import { OfflineNotice } from './OfflineNotice.js';
import { PageBoundary } from './PageBoundary.js';
import { MainHeaderContext, type VeitMainHeaderOptions } from './VeitMainHeader.js';
import { pageEntry, type VeitPages } from './pages.js';

type Provider = ComponentType<{ children: ReactNode }>;

export type VeitAppOptions = {
  /** Name im Reiter des Browsers. */
  name: string;
  brand: VeitBrand;
  /** Eigene Ladeanimation statt des Kreises. */
  loading?: ReactNode;
  /** Von `createVeitAuth`. */
  AuthProvider: Provider;
  /** Von `createVeitI18n`. */
  i18n: { I18nProvider: Provider; useI18n: () => { locale: string } };
  pages: VeitPages;
  /** Lesbarer Satz zu einem Fehler: Popups zeigen Fehler ihrer Aktionen damit selbst. */
  errorText?: VeitErrorText;
  /** Inhalt der Anmeldeseite `/anmelden` (`deniedPath` von `@veit/oidc-client`). */
  SignIn?: { logo?: ReactNode; useDescription?: () => string; footer?: ReactNode };
  /** Inhalt von `VeitMainHeader`. */
  MainHeader?: VeitMainHeaderOptions;
  /** Was auf jeder Seite läuft und nichts zeigt: Offline-Abgleich, `useVeitPushOpen(veitNavigate)`. */
  Background?: ComponentType;
};

const SIGN_IN = '/anmelden';
const Stack = createNativeStackNavigator<Record<string, Record<string, string | undefined> | undefined>>();

/** Die ganze App aus ihren Seiten. Browser und Android nehmen dieselbe. */
export function createVeitApp({ name, brand, loading, AuthProvider, i18n, pages, errorText, SignIn = {}, MainHeader = {}, Background }: VeitAppOptions): ComponentType {
  const { I18nProvider, useI18n } = i18n;
  const mainHeader = { ...MainHeader, name };

  function SignInPage() {
    const { useDescription, ...frame } = SignIn;
    return <VeitSignInScreen {...frame} description={useDescription?.()} onDone={(next) => void veitNavigate(next, { replace: true })} />;
  }

  const all: VeitPages = { [SIGN_IN]: SignInPage, ...pages };
  const linking = linkingFor(all, [veitEnv.origin, ...(veitEnv.signIn ? [`${veitEnv.signIn.scheme}://`] : [])]);
  const screens = Object.entries(all).map(([path, entry]) => ({ path, component: typeof entry === 'string' ? redirectTo(entry) : frame(entry) }));

  function frame(entry: Exclude<VeitPages[string], string>) {
    const { page: Page, signedIn } = pageEntry(entry);
    return function Framed() {
      const page = <Page />;
      return (
        <VeitPageActive.Provider value={useIsFocused()}>
          <PageBoundary>
            <Suspense fallback={<VeitLoading />}>{signedIn ? <VeitSignedIn fallback={<SignInPage />}>{page}</VeitSignedIn> : page}</Suspense>
          </PageBoundary>
        </VeitPageActive.Provider>
      );
    };
  }

  function Pages() {
    const { colors, scheme } = useVeitTheme();
    const theme = useMemo(() => {
      const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
      return { ...base, colors: { ...base.colors, primary: colors.primary, background: colors.background, card: colors.card, text: colors.foreground, border: colors.border } };
    }, [colors, scheme]);
    return (
      <NavigationContainer
        ref={container}
        theme={theme}
        linking={linking}
        onReady={navigationReady}
        documentTitle={{ formatter: (options) => (options?.title ? `${options.title} – ${name}` : name) }}
      >
        <Stack.Navigator initialRouteName="/" screenOptions={{ headerShown: false }}>
          {screens.map(({ path, component }) => (
            <Stack.Screen key={path} name={path} component={component} />
          ))}
          <Stack.Screen name={NOT_FOUND} component={Home} />
        </Stack.Navigator>
        {Background ? <Background /> : null}
      </NavigationContainer>
    );
  }

  function Ui() {
    const { locale } = useI18n();
    return (
      <VeitUiProvider brand={brand} locale={locale} loading={loading} errorText={errorText}>
        <OfflineNotice>
          <MainHeaderContext.Provider value={mainHeader}>
            <Pages />
          </MainHeaderContext.Provider>
        </OfflineNotice>
      </VeitUiProvider>
    );
  }

  return function VeitApp() {
    return (
      <AuthProvider>
        <I18nProvider>
          <Ui />
        </I18nProvider>
      </AuthProvider>
    );
  };
}

function redirectTo(path: string) {
  return function Redirect() {
    useEffect(() => void veitNavigate(path, { replace: true }), []);
    return null;
  };
}
const Home = redirectTo('/');
