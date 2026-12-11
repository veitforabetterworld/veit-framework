import { useId, type ReactNode } from 'react';
import { VeitAlert, VeitHeaderBar, VeitSkipToMain, VeitSpinner, useVeitWidthAtLeast } from '@veit/react-controls';
import {
  VEIT_AUTH_CARD_FRAMED_FROM_PX,
  veitAuthLayoutTextsFor,
  type VeitAuthLayoutTexts,
} from './veitAuthLayoutTexts.js';

/** Dienst, zu dem es nach der Anmeldung weitergeht (Ziel-Zeile in der Karte, nicht in der Kopfzeile). */
export type VeitAuthTarget = {
  name: string;
  /** Logo als Bild, quadratisch. */
  logoSrc?: string;
  /** Logo als Element statt `logoSrc`. */
  logo?: ReactNode;
};

/** Adresse aus dem ersten Schritt als Chip oben in der Karte, mit „Ändern“ (zurück zum ersten Schritt). */
export type VeitAuthIdentity = {
  label: string;
  onChange?: () => void;
};

/**
 * Rechtstext-Links unter der Anmeldung. Adressen kommen aus der Konfiguration des Hosts (beim Plenivo-Konto
 * `/impressum` und `/datenschutz` der Plenivo-Landing), nie aus dem Framework.
 */
export type VeitAuthLegalLinks = {
  imprintUrl?: string;
  privacyUrl?: string;
};

/** Was jede Anmeldeseite eines Hosts gleich hat: Kopfzeile, Ziel, Rechtstexte, Sprache. */
export type VeitAuthFrame = {
  /**
   * Marke in der Kopfzeile, immer die des Kontos bzw. der App (z. B. `<VeitHeaderBrand name="Plenivo-Konto" …/>`),
   * nie die des Zieldienstes. Ohne `brand` und `actions` keine Kopfzeile.
   */
  brand?: ReactNode;
  /** Rechts in der Kopfzeile, z. B. `VeitThemeSwitch`, `VeitLocaleSwitch`. */
  actions?: ReactNode;
  target?: VeitAuthTarget | null;
  legal?: VeitAuthLegalLinks | null;
  /** Sprache der eingebauten Texte (`de`, `en`, `de-DE` …); Standard die Sprache des Dokuments. */
  locale?: string;
  texts?: Partial<VeitAuthLayoutTexts>;
};

export type VeitAuthLayoutProps = VeitAuthFrame & {
  /** Überschrift der Karte (`h1`). */
  title: ReactNode;
  identity?: VeitAuthIdentity | null;
  /** Fehlermeldung über dem Inhalt (`VeitAlert error`). */
  error?: ReactNode;
  /** Erfolgsmeldung über dem Inhalt (`VeitAlert success`). */
  notice?: ReactNode;
  /** Statt des Inhalts ein Spinner mit Text, z. B. „Weiter zu Tracker …“ (Laden, Weiterleitung). */
  loading?: { label: string } | null;
  /** Unter der Karte, z. B. Links „Passwort vergessen?“, „Konto erstellen“. */
  footer?: ReactNode;
  children?: ReactNode;
};

const LINK = 'text-primary no-underline hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm';

function UserGlyph() {
  return (
    <svg
      className="size-3.5 shrink-0 text-muted-foreground"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <circle cx="12" cy="8" r="5" />
      <path d="M20 21a8 8 0 0 0-16 0" />
    </svg>
  );
}

/**
 * Rahmen aller Anmeldeseiten (Konto und `@veit/react-auth`): Kopfzeile in voller Breite mit der Marke des Kontos,
 * darunter die Karte. Gemessen an der Seite: ab 480 px Karte 440 px mittig, darunter randlos in voller Breite; Links
 * unter der Karte, Rechtstexte ganz unten. Der Zieldienst steht als „Weiter zu …“ in der Karte.
 */
export function VeitAuthLayout({
  brand,
  actions,
  target,
  legal,
  locale,
  texts,
  title,
  identity,
  error,
  notice,
  loading,
  footer,
  children,
}: VeitAuthLayoutProps) {
  const t = { ...veitAuthLayoutTextsFor(locale), ...texts };
  const titleId = useId();
  const { ref, atLeast: framed } = useVeitWidthAtLeast(VEIT_AUTH_CARD_FRAMED_FROM_PX);
  const hasHeader = brand != null || actions != null;
  const hasLegal = Boolean(legal?.imprintUrl || legal?.privacyUrl);

  const card = framed
    ? 'rounded-2xl border border-border bg-card p-7 shadow-lg'
    : 'border-b border-border bg-card px-5 py-6';

  return (
    <div ref={ref} className="flex min-h-dvh flex-col bg-background text-foreground">
      <VeitSkipToMain label={t.skipToMain} />
      {hasHeader ? <VeitHeaderBar brand={brand} actions={actions} locale={locale} /> : null}
      <main
        id="main-content"
        tabIndex={-1}
        className={`flex flex-1 flex-col items-center outline-none ${framed ? 'px-4 pt-18' : ''}`.trim()}
      >
        <div className={`flex w-full flex-col gap-5 ${framed ? 'max-w-auth-card' : ''}`.trim()}>
          <section aria-labelledby={titleId} className={`flex min-w-0 flex-col gap-4 ${card}`}>
            {target ? (
              <p className="m-0 flex min-w-0 items-center gap-2.5 text-sm text-muted-foreground">
                {target.logoSrc ? <img src={target.logoSrc} alt="" className="size-7 shrink-0 rounded-lg" /> : null}
                {target.logo != null ? <span className="flex shrink-0 items-center">{target.logo}</span> : null}
                <span className="min-w-0 truncate">
                  {t.continueTo} <b className="font-semibold text-foreground">{target.name}</b>
                </span>
              </p>
            ) : null}
            <h1 id={titleId} className="m-0 text-xl font-semibold tracking-tight">
              {title}
            </h1>
            {identity ? (
              <div className="flex min-w-0 items-center gap-2 rounded-full border border-border bg-muted py-1 pl-2.5 pr-1 text-sm">
                <UserGlyph />
                <span className="min-w-0 flex-1 truncate">{identity.label}</span>
                {identity.onChange ? (
                  <button
                    type="button"
                    onClick={identity.onChange}
                    aria-label={t.identityChangeLabel(identity.label)}
                    className={`shrink-0 touch-manipulation px-2 py-1 text-sm font-medium pointer-coarse:min-h-11 ${LINK}`}
                  >
                    {t.identityChange}
                  </button>
                ) : null}
              </div>
            ) : null}
            {error ? <VeitAlert variant="error">{error}</VeitAlert> : null}
            {notice ? <VeitAlert variant="success">{notice}</VeitAlert> : null}
            {loading ? (
              <div className="flex items-center gap-3 py-2 text-sm text-muted-foreground" role="status" aria-live="polite">
                <VeitSpinner size="lg" />
                <span>{loading.label}</span>
              </div>
            ) : (
              children
            )}
          </section>
          {footer != null ? (
            <div className="flex flex-col items-center gap-1.5 px-4 text-center text-sm">{footer}</div>
          ) : null}
        </div>
        {hasLegal ? (
          <nav
            aria-label={t.legal}
            className="mt-auto flex flex-wrap justify-center gap-x-4 gap-y-1 px-4 pb-4 pt-8 text-xs text-muted-foreground"
          >
            {legal?.imprintUrl ? (
              <a href={legal.imprintUrl} className="rounded-sm hover:text-foreground hover:underline">
                {t.imprint}
              </a>
            ) : null}
            {legal?.privacyUrl ? (
              <a href={legal.privacyUrl} className="rounded-sm hover:text-foreground hover:underline">
                {t.privacy}
              </a>
            ) : null}
          </nav>
        ) : (
          <div className="pb-8" aria-hidden />
        )}
      </main>
    </div>
  );
}

/** Klassen eines Textlinks auf den Anmeldeseiten (Footer-Links, Link in der Einwilligung). */
export const veitAuthLinkClass = LINK;
