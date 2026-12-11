import { useRef, type ReactNode } from 'react';
import { Link, Navigate, Outlet, useHref, useLocation, useNavigate } from 'react-router-dom';
import { ProtectedRoute, useAuth } from '@veit/react-auth';
import {
  AppShell,
  VEIT_PAGE_WIDTH_CLASS,
  VeitContainerStageProvider,
  VeitEmptyState,
  VeitPage,
  VeitPageWidthProvider,
  VeitSpinner,
  VeitTabBar,
  useVeitContainerStage,
} from '@veit/react-controls';
import { resolveVeitAdminTexts, type VeitAdminTexts } from './texts.js';

/** Ein Reiter des Adminbereichs: Pfad der Seite, Beschriftung, optional Icon und Zähler bzw. Badge. */
export type VeitAdminNavItem = {
  path: string;
  label: ReactNode;
  /** Vor dem Text, z. B. `<Users className="size-4" />`. */
  icon?: ReactNode;
  /** Zähler hinter dem Text (z. B. offene Meldungen); 0 oder leer blendet ihn aus. */
  count?: number;
  /** Eigenes Element hinter dem Text (z. B. `VeitStatusBadge`). */
  badge?: ReactNode;
};

/** Breite von Reitern und Seiten; `VeitPage` ohne eigenes `width` übernimmt sie. */
export type VeitAdminWidth = 'narrow' | 'default' | 'wide' | 'full';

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
   * Die Seiten füllen die Höhe (Karten): Reiter und Seite als Flex-Spalte mit `min-h-0 flex-1`, die Reiter stehen
   * vollbreit. Der Host-Rahmen muss dann ebenfalls eine Viewport-Höhe haben (`AppShell variant="viewport"`).
   */
  fill?: boolean;
  /** Breite von Reitern und Inhalt (Standard `default`); Seiten mit `VeitPage` übernehmen sie. */
  width?: VeitAdminWidth;
  /** Rechts neben den Reitern, z. B. „Abmelden“ oder ein Link zur Konsole. */
  actions?: ReactNode;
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
 * zentralen Konto (`user.is_admin`, sonst dieselbe Meldung überall), Reiter aus einer Liste (`VeitTabBar`, gemessen,
 * Überlauf in „Mehr“), darunter die Seite. Einen eigenen Zugangsschutz gibt es nicht: jede App nutzt für `/admin`
 * das zentrale Konto. Misst die Containerstufe einmal und reicht sie an die Seiten weiter.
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
  width = 'default',
  actions,
  locale,
  children,
}: Omit<VeitAdminLayoutProps, 'texts'> & { texts: VeitAdminTexts }) {
  const { user } = useAuth<AdminUser>();
  const location = useLocation();
  const navigate = useNavigate();
  // Links mit dem basename des Routers (Mittelklick, neuer Tab); Klicks navigieren ohne Seitenwechsel.
  const rootHref = useHref('/').replace(/\/$/, '');
  const frameRef = useRef<HTMLDivElement | null>(null);
  const stage = useVeitContainerStage(frameRef);

  if (!user?.is_admin) {
    return (
      <VeitPage width="compact">
        <VeitEmptyState
          tone="locked"
          title={texts.noAccessTitle}
          description={texts.noAccessText}
          actions={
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
  const page = children ?? <Outlet />;
  const showTabs = items.length > 1;
  const barWidth = fill ? '' : VEIT_PAGE_WIDTH_CLASS[width];
  return (
    <div ref={frameRef} className={fill ? 'flex min-h-0 flex-1 flex-col' : 'flex flex-col'}>
      <VeitContainerStageProvider stage={stage}>
        {showTabs || actions != null ? (
          <div className={`mx-auto flex w-full min-w-0 shrink-0 items-end gap-3 px-4 pt-4 sm:px-6 ${barWidth}`.trim()}>
            {showTabs ? (
              <div className="min-w-0 flex-1">
                <VeitTabBar
                  semantics="nav"
                  ariaLabel={texts.navLabel}
                  locale={locale}
                  value={active}
                  onNavigate={(_href, path) => navigate(path)}
                  items={items.map((item) => ({
                    id: item.path,
                    label: item.label,
                    icon: item.icon,
                    count: item.count,
                    badge: item.badge,
                    href: `${rootHref}${item.path}`,
                  }))}
                />
              </div>
            ) : (
              <div className="min-w-0 flex-1" />
            )}
            {actions != null ? <div className="flex shrink-0 items-center gap-2 pb-1">{actions}</div> : null}
          </div>
        ) : null}
        <VeitPageWidthProvider width={width}>
          {fill ? <div className="flex min-h-0 flex-1 flex-col">{page}</div> : page}
        </VeitPageWidthProvider>
      </VeitContainerStageProvider>
    </div>
  );
}
