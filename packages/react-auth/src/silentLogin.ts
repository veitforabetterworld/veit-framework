/**
 * Stille Anmeldeprüfung (Single Sign-on): Hat die App keine Sitzung, fragt sie einmal je Browsersitzung beim Konto
 * nach (`prompt=none`). Ist man dort angemeldet, kommt man angemeldet zurück; sonst geht es ohne Fehlerseite zurück
 * auf dieselbe Seite (`@veit/oidc-client`). Wie Google oder Microsoft: zentrale Anmeldung, je App eine eigene Sitzung.
 *
 * Nur mit dem Hinweis-Cookie des Kontos (`veit_sso_hint=1`, Domain der Elterndomain, z. B. `plenivo.de`): Gäste ohne
 * Konto-Anmeldung gehen nie den Umweg. Dienste auf anderen Domains sehen den Hinweis nicht und prüfen nicht still.
 */

/** Merker für „in dieser Browsersitzung schon geprüft“ (Cookie ohne Ablauf, endet mit dem Browser). */
export const VEIT_SSO_SILENT_COOKIE = 'veit_sso_checked';

/** Hinweis des Kontos „dort angemeldet“ (veit-konto setzt ihn für die Elterndomain, ohne Geheimnis). */
export const VEIT_SSO_HINT_COOKIE = 'veit_sso_hint';

/** Bots, Vorschauen und automatisierte Browser: keine Weiterleitung (Suchmaschinen sehen die Seite, Tests bleiben ruhig). */
const AUTOMATED_AGENT = /bot|crawl|spider|slurp|preview|lighthouse|headless|facebookexternalhit|embedly|whatsapp|telegram/i;

export type VeitSilentLoginEnv = {
  cookie: string;
  userAgent: string;
  webdriver: boolean;
  /** Seite in einem iFrame (`window.top !== window`). */
  framed: boolean;
  /** Installierte App (`display-mode: standalone`, z. B. Android-TWA): dort blockiert Chrome Weiterleitungen ohne Antippen. */
  standalone: boolean;
  /** `location.search` der Seite. */
  search: string;
};

/** Ob die stille Prüfung jetzt laufen soll. */
export function veitShouldTrySilentLogin(env: VeitSilentLoginEnv): boolean {
  if (env.webdriver || env.framed || env.standalone) return false;
  if (AUTOMATED_AGENT.test(env.userAgent)) return false;
  // Nach einer abgelehnten Anmeldung (`?sso_error=`) zeigt die Seite den Grund, keine neue Runde.
  if (new URLSearchParams(env.search).has('sso_error')) return false;
  const cookies = env.cookie.split(';').map((part) => part.trim());
  if (!cookies.includes(`${VEIT_SSO_HINT_COOKIE}=1`)) return false;
  return !cookies.some((part) => part.startsWith(`${VEIT_SSO_SILENT_COOKIE}=`));
}

/** Die Umgebung im Browser; `null` außerhalb (Server, Tests ohne DOM). */
export function veitSilentLoginEnv(): VeitSilentLoginEnv | null {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  let framed = false;
  try {
    framed = window.top !== window.self;
  } catch {
    framed = true;
  }
  return {
    cookie: document.cookie,
    userAgent: navigator.userAgent,
    webdriver: navigator.webdriver === true,
    framed,
    standalone: window.matchMedia?.('(display-mode: standalone)').matches === true,
    search: window.location.search,
  };
}

/** Merker setzen, bevor die Seite zum Konto geht (sonst Schleife, falls die Rückkehr scheitert). */
export function veitMarkSilentLoginTried(): void {
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${VEIT_SSO_SILENT_COOKIE}=1; Path=/; SameSite=Lax${secure}`;
}
