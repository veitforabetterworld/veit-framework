import { SPACE, useVeitTheme, useVeitToast, useVeitUiLocale, VeitAlert, VeitButton, VeitField, VeitLoading, VeitPage, VeitPanel, VeitText } from '@veit/ui';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { veitAuthErrorText, veitAuthText } from './messages.js';
import { nextPath, signInErrorKey } from './signInError.js';
import { useVeitAuth } from './VeitAuth.js';

const web = Platform.OS === 'web';
const search = () => (web ? window.location.search : '');

/** Mittige Karte für Anmeldung und Konto: Logo, Titel, Meldung, Inhalt, darunter z. B. Impressum und Datenschutz. */
export function VeitAuthFrame({ header, logo, title, description, error, notice, footer, children }: { header?: ReactNode; logo?: ReactNode; title: string; description?: string; error?: string | null; notice?: string | null; footer?: ReactNode; children?: ReactNode }) {
  return (
    <VeitPage header={header} width="form">
      <View style={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: SPACE[4], paddingVertical: SPACE[6] }}>
        <VeitPanel style={{ width: '100%', maxWidth: 420, padding: SPACE[6] }}>
          <View style={{ alignItems: 'center', gap: SPACE[2] }}>
            {logo}
            <VeitText variant="heading" center>
              {title}
            </VeitText>
            {description ? (
              <VeitText tone="muted" center>
                {description}
              </VeitText>
            ) : null}
          </View>
          {error ? <VeitAlert>{error}</VeitAlert> : null}
          {notice ? <VeitAlert tone="success">{notice}</VeitAlert> : null}
          {children}
        </VeitPanel>
        {footer}
      </View>
    </VeitPage>
  );
}

/** Knöpfe „Anmelden“ und „Registrieren“ samt Fehler, für die Startseite einer App oder in `VeitSignInScreen`. */
export function VeitSignInButtons({ next }: { next?: string }) {
  const { signIn, signInLocally, refresh, ready, error: sessionError } = useVeitAuth();
  const locale = useVeitUiLocale();
  const [busy, setBusy] = useState<'signIn' | 'register' | null>(null);
  const [error, setError] = useState<unknown>(null);
  const start = (kind: 'signIn' | 'register') => async () => {
    setBusy(kind);
    setError(null);
    try {
      await signIn({ register: kind === 'register', next });
    } catch (cause) {
      setError(cause);
    }
    setBusy(null);
  };
  const shown = error ?? sessionError;
  return (
    <View style={{ gap: SPACE[3], alignSelf: 'stretch' }}>
      {shown ? (
        <VeitAlert action={sessionError && !error ? <VeitButton variant="secondary" title={veitAuthText(locale, 'auth.retry')} onPress={() => void refresh()} /> : undefined}>{veitAuthErrorText(locale, shown)}</VeitAlert>
      ) : null}
      {ready ? (
        <>
          <VeitButton wide title={veitAuthText(locale, 'auth.login')} busy={busy === 'signIn'} disabled={busy !== null} onPress={() => void start('signIn')()} />
          <VeitButton wide variant="secondary" title={veitAuthText(locale, 'auth.register')} busy={busy === 'register'} disabled={busy !== null} onPress={() => void start('register')()} />
        </>
      ) : (
        <VeitText tone="muted">{veitAuthText(locale, 'auth.sso_unavailable')}</VeitText>
      )}
      {__DEV__ ? <LocalSignIn onSubmit={signInLocally} /> : null}
    </View>
  );
}

/** Nur in der Entwicklung, gegen `LOCAL_LOGIN=1` der API. */
function LocalSignIn({ onSubmit }: { onSubmit: (email: string, password: string) => Promise<void> }) {
  const locale = useVeitUiLocale();
  const { colors } = useVeitTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  return (
    <View style={{ gap: SPACE[3], paddingTop: SPACE[3], borderTopWidth: 1, borderColor: colors.border }}>
      <VeitField label={veitAuthText(locale, 'account.email')} value={email} onChangeText={setEmail} autoCapitalize="none" inputMode="email" />
      <VeitField label={veitAuthText(locale, 'account.password')} value={password} onChangeText={setPassword} password error={error} />
      <VeitButton
        variant="secondary"
        title={veitAuthText(locale, 'auth.login')}
        onPress={() => {
          setError(null);
          onSubmit(email.trim(), password).catch((cause: unknown) => setError(veitAuthErrorText(locale, cause)));
        }}
      />
    </View>
  );
}

/**
 * Anmeldeseite (`deniedPath` von `@veit/oidc-client`): im Browser geht es ohne Umweg zum Konto; nur nach einer
 * Ablehnung bleibt sie stehen und sagt warum. In der App zeigt sie die Knöpfe. `onDone`: angemeldet, weiter auf `next`.
 */
export function VeitSignInScreen({ onDone, ...frame }: { onDone: (next: string) => void; header?: ReactNode; logo?: ReactNode; description?: string; footer?: ReactNode }) {
  const { user, loading, signIn } = useVeitAuth();
  const locale = useVeitUiLocale();
  const [query] = useState(search);
  const refusal = signInErrorKey(query);
  const next = nextPath(query);
  const signedIn = user !== null;
  const goOn = web && !loading && !signedIn && refusal === null && !__DEV__;
  useEffect(() => {
    if (signedIn) onDone(next);
    else if (goOn) void signIn({ next });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur wenn sich der Stand der Anmeldung ändert
  }, [signedIn, goOn]);
  const waiting = loading || signedIn || goOn;
  return (
    <VeitAuthFrame {...frame} title={veitAuthText(locale, 'auth.login')} error={refusal && !waiting ? veitAuthText(locale, refusal) : null}>
      {waiting ? <VeitLoading label={veitAuthText(locale, 'auth.sso_redirecting')} /> : <VeitSignInButtons next={next} />}
    </VeitAuthFrame>
  );
}

/** Inhalt nur für Angemeldete. Im Browser geht es sonst direkt zum Konto und zurück; in der App erscheint `fallback`. */
export function VeitSignedIn({ fallback, children }: { fallback: ReactNode; children: ReactNode }) {
  const { user, loading, error, signIn } = useVeitAuth();
  const leave = web && !__DEV__ && !loading && !user && !error;
  useEffect(() => {
    if (leave) void signIn();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- einmal, sobald feststeht, dass niemand angemeldet ist
  }, [leave]);
  if (user) return <>{children}</>;
  return loading || leave ? <VeitLoading /> : <>{fallback}</>;
}

/**
 * Abmelden für Knöpfe und Menüs; was nicht klappt (ohne Verbindung), steht im Toast. Liegen noch Änderungen auf dem
 * Gerät, fragt er vorher nach.
 */
export function useVeitSignOut(): (done?: () => void) => void {
  const { signOut, unsent } = useVeitAuth();
  const toast = useVeitToast();
  const locale = useVeitUiLocale();
  const leave = (done?: () => void) => void signOut().then(done, (error: unknown) => toast({ message: veitAuthErrorText(locale, error), tone: 'error' }));
  return (done) =>
    void unsent().then((count) => {
      if (count === 0) return leave(done);
      toast({ message: veitAuthText(locale, 'auth.unsent'), tone: 'error', action: { label: veitAuthText(locale, 'auth.sign_out_anyway'), onPress: () => leave(done) } });
    });
}
