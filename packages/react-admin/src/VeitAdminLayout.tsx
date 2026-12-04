import type { ReactNode } from 'react';
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ProtectedRoute, useAuth } from '@veit/react-auth';
import { AppShell, VeitEmptyState, VeitPage, VeitSpinner, VeitTabBar } from '@veit/react-controls';
import { resolveVeitAdminTexts, type VeitAdminTexts } from './texts.js';

/** Ein Reiter des Adminbereichs: Pfad der Seite und Beschriftung. */
export type VeitAdminNavItem = { path: string; label: ReactNode };

export type VeitAdminLayoutProps = {
  /** Reiter in dieser Reihenfolge, z. B. Benutzer, fachliche Seiten, Einstellungen. */
  items: readonly VeitAdminNavItem[];
  /** Login der App (`…/auth/login` von `@veit/oidc-client`); ohne Sitzung geht es dorthin und zurück. */
  loginUrl: string;
  /** Sprache für die Texte, z. B. `useI18n().locale`. */
  locale: string;
  texts?: Partial<VeitAdminTexts>;
  /** Pfad des Bereichs (Standard `/admin`); genau dort geht es zum ersten Reiter. */
  basePath?: string;
  /** Ziel des Links „Zur Startseite“ für Konten ohne Admin-Rolle. */
  homePath?: string;
  /**
   * Die Seiten füllen die Höhe (Karten): Reiter und Seite als Flex-Spalte mit `min-h-0 flex-1`. Der Host-Rahmen
   * muss dann ebenfalls eine Viewport-Höhe haben (`AppShell variant="viewport"`).
   */
  fill?: boolean;
  /** Statt `<Outlet />`, wenn die Seiten nicht als Kind-Routen hängen. */
  children?: ReactNode;
};

/** Der Reiter, dessen Pfad am längsten zum aktuellen Pfad passt. */
export function veitAdminActivePath(items: readonly VeitAdminNavItem[], pathname: string): string | undefined {
  const matches = items.filter((item) => pathname === item.path || pathname.startsWith(`${item.path.replace(/\/$/, '')}/`));
  return matches.sort((a, b) => b.path.length - a.path.length)[0]?.path;
}

type AdminUser = { is_admin?: boolean };

/**
 * Der Rahmen des Adminbereichs in jeder App: angemeldet (sonst zum zentralen Konto), mit Admin-Rolle aus dem
 * zentralen Konto (`user.is_admin`, sonst dieselbe Meldung überall), Reiter aus einer Liste, darunter die Seite.
 * Kopfzeile und Branding bleiben im Rahmen der App, in den der Host diese Route hängt.
 */
export function VeitAdminLayout(props: VeitAdminLayoutProps) {
  const texts = resolveVeitAdminTexts(props.locale, props.texts);
  return (
    <ProtectedRoute
      loginPath={props.loginUrl}
      external
      loadingFallback={
        <AppShell variant="center">
          <VeitSpinner size="lg" label={texts.loading} />
        </AppShell>
      }
    >
      <AdminArea {...props} texts={texts} />
    </ProtectedRoute>
  );
}

function AdminArea({
  items,
  texts,
  basePath = '/admin',
  homePath = '/',
  fill = false,
  children,
}: Omit<VeitAdminLayoutProps, 'texts'> & { texts: VeitAdminTexts }) {
  const { user } = useAuth<AdminUser>();
  const location = useLocation();
  const navigate = useNavigate();

  if (!user?.is_admin) {
    return (
      <VeitPage width="compact">
        <VeitEmptyState
          title={texts.noAccessTitle}
          description={texts.noAccessText}
          action={
            <Link className="text-sm text-primary underline-offset-4 hover:underline" to={homePath}>
              {texts.toHome}
            </Link>
          }
        />
      </VeitPage>
    );
  }

  const base = basePath.replace(/\/$/, '');
  const here = location.pathname.replace(/\/$/, '');
  if (here === base && items[0] && items[0].path.replace(/\/$/, '') !== base) {
    return <Navigate to={items[0].path} replace />;
  }

  const active = veitAdminActivePath(items, location.pathname) ?? items[0]?.path ?? '';
  return (
    <div className={fill ? 'flex min-h-0 flex-1 flex-col' : 'flex flex-col'}>
      {items.length > 1 && (
        <div className="mx-auto w-full max-w-6xl shrink-0 px-4 pt-4 sm:px-6">
          <VeitTabBar
            ariaLabel={texts.navLabel}
            value={active}
            onChange={(path) => navigate(path)}
            items={items.map((item) => ({ id: item.path, label: item.label }))}
          />
        </div>
      )}
      {fill ? <div className="flex min-h-0 flex-1 flex-col">{children ?? <Outlet />}</div> : (children ?? <Outlet />)}
    </div>
  );
}
