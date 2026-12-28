import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { VEIT_LOCALES, VEIT_LOCALE_STORAGE_KEY } from './core.js';
import { createVeitI18n } from './createVeitI18n.js';
import { flattenVeitCatalog } from './flatten.js';
import { VEIT_I18N_LOAD_TIMEOUT_MS, veitI18nCacheKey } from './remote.js';

const de = { hello: 'Hallo {name}', only: 'Nur deutsch', bye: 'Tschüss', empty: '' };
const en: Record<keyof typeof de, string> = { hello: 'Hello {name}', only: '', bye: 'Bye', empty: '' };
const SERVICE = 'https://texte.example/api/v1/i18n';

type Reply = { status: number; body?: unknown; etag?: string };

/** Fetch-Attrappe: Antworten je URL, `pending` hält die Antwort zurück, bis `release()` gerufen wird. */
function mockFetch(replies: Record<string, Reply>, { pending = false } = {}) {
  const calls: { url: string; ifNoneMatch: string | null }[] = [];
  const waiting: (() => void)[] = [];
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    // Liste der Sprachen: alle fertig, wenn der Test nichts anderes sagt; zählt nicht zu den Abrufen.
    if (/\/i18n\/[^/]+$/.test(url)) {
      const list = replies[url] ?? { status: 200, body: { locales: VEIT_LOCALES } };
      return new Response(JSON.stringify(list.body ?? {}), { status: list.status });
    }
    const headers = new Headers(init?.headers);
    calls.push({ url, ifNoneMatch: headers.get('If-None-Match') });
    if (pending) await new Promise<void>((resolve) => waiting.push(resolve));
    const reply = replies[url] ?? { status: 404, body: {} };
    if (reply.status === 0) throw new TypeError('offline');
    return new Response(reply.status === 304 ? null : JSON.stringify(reply.body ?? {}), {
      status: reply.status,
      headers: reply.etag ? { ETag: reply.etag } : {},
    });
  });
  vi.stubGlobal('fetch', fn);
  return { calls, release: () => waiting.splice(0).forEach((resolve) => resolve()) };
}

function make(app = 'demo') {
  return createVeitI18n({ app, catalogs: { de, en }, serviceUrl: SERVICE });
}

function Probe({ i18n }: { i18n: ReturnType<typeof make> }) {
  const { t, tf, locale, formatNumber } = i18n.useI18n();
  return (
    <div>
      <p data-testid="hello">{tf('hello', { name: 'Ada' })}</p>
      <p data-testid="only">{t('only')}</p>
      <p data-testid="bye">{t('bye')}</p>
      <p data-testid="locale">{locale}</p>
      <p data-testid="number">{formatNumber(1.5)}</p>
    </div>
  );
}

function show(i18n: ReturnType<typeof make>) {
  return render(
    <i18n.I18nProvider>
      <Probe i18n={i18n} />
    </i18n.I18nProvider>,
  );
}

async function flush() {
  await act(async () => {
    for (let i = 0; i < 5; i += 1) await Promise.resolve();
  });
}

beforeEach(() => {
  Object.defineProperty(navigator, 'languages', { configurable: true, get: () => ['en-US'] });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

describe('Textdienst', () => {
  it('bestimmt die Sprache beim ersten Rendern und lädt still die Überschreibungen', async () => {
    localStorage.setItem(VEIT_LOCALE_STORAGE_KEY, 'de');
    const { calls } = mockFetch({ [`${SERVICE}/demo/de`]: { status: 200, body: { version: '7', messages: { bye: 'Servus' } } } });
    const i18n = make();
    show(i18n);
    // Erstes Bild: gebündelt, ohne Ladeanzeige.
    expect(screen.getByTestId('locale').textContent).toBe('de');
    expect(screen.getByTestId('bye').textContent).toBe('Tschüss');
    expect(screen.queryByRole('progressbar')).toBeNull();
    await flush();
    expect(calls.map((call) => call.url)).toEqual([`${SERVICE}/demo/de`]);
    expect(screen.getByTestId('bye').textContent).toBe('Servus');
    expect(JSON.parse(localStorage.getItem(veitI18nCacheKey('demo', 'de'))!)).toEqual({ version: '7', messages: { bye: 'Servus' } });
  });

  it('Cache-Treffer: andere Sprache sofort, ohne Ladeanzeige, Abruf mit If-None-Match (304)', async () => {
    localStorage.setItem(VEIT_LOCALE_STORAGE_KEY, 'fr');
    localStorage.setItem(veitI18nCacheKey('demo', 'fr'), JSON.stringify({ version: 'v3', messages: { hello: 'Bonjour {name}' } }));
    const { calls } = mockFetch({ [`${SERVICE}/demo/fr`]: { status: 304 } });
    const i18n = make();
    show(i18n);
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByTestId('hello').textContent).toBe('Bonjour Ada');
    expect(screen.getByTestId('number').textContent).toBe('1,5');
    expect(document.documentElement.lang).toBe('fr');
    await flush();
    expect(calls).toEqual([{ url: `${SERVICE}/demo/fr`, ifNoneMatch: '"v3"' }]);
    expect(screen.getByTestId('hello').textContent).toBe('Bonjour Ada');
  });

  it('Cache wird im Hintergrund ersetzt, wenn der Dienst eine neue Version hat', async () => {
    localStorage.setItem(VEIT_LOCALE_STORAGE_KEY, 'fr');
    localStorage.setItem(veitI18nCacheKey('demo', 'fr'), JSON.stringify({ version: '1', messages: { hello: 'Salut {name}' } }));
    mockFetch({ [`${SERVICE}/demo/fr`]: { status: 200, etag: '"2"', body: { app: 'demo', locale: 'fr', version: '2', messages: { hello: 'Bonjour {name}' } } } });
    const i18n = make();
    show(i18n);
    expect(screen.getByTestId('hello').textContent).toBe('Salut Ada');
    await flush();
    expect(screen.getByTestId('hello').textContent).toBe('Bonjour Ada');
    expect(JSON.parse(localStorage.getItem(veitI18nCacheKey('demo', 'fr'))!).version).toBe('2');
  });

  it('ohne Cache: zugängliche Ladeanzeige ohne Schlüssel, dann die Texte', async () => {
    localStorage.setItem(VEIT_LOCALE_STORAGE_KEY, 'pl');
    const { release } = mockFetch(
      { [`${SERVICE}/demo/pl`]: { status: 200, body: { version: '1', messages: { hello: 'Cześć {name}', bye: 'Pa' } } } },
      { pending: true },
    );
    const i18n = make();
    const { container } = show(i18n);
    const status = screen.getByRole('progressbar');
    expect(status.getAttribute('aria-label')).toBe('Ładowanie…');
    expect(container.textContent).not.toMatch(/hello|bye|only/);
    release();
    await flush();
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByTestId('hello').textContent).toBe('Cześć Ada');
    expect(screen.getByTestId('bye').textContent).toBe('Pa');
  });

  it('ohne Antwort nach 4 s: Englisch; kommen die Texte später, gilt die Sprache', async () => {
    vi.useFakeTimers();
    localStorage.setItem(VEIT_LOCALE_STORAGE_KEY, 'it');
    const { release } = mockFetch(
      { [`${SERVICE}/demo/it`]: { status: 200, body: { version: '1', messages: { hello: 'Ciao {name}' } } } },
      { pending: true },
    );
    const i18n = make();
    show(i18n);
    expect(screen.getByRole('progressbar')).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(VEIT_I18N_LOAD_TIMEOUT_MS - 1);
    });
    expect(screen.getByRole('progressbar')).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByTestId('hello').textContent).toBe('Hello Ada');
    expect(screen.getByTestId('locale').textContent).toBe('it');
    expect(document.documentElement.lang).toBe('en');
    release();
    await flush();
    expect(screen.getByTestId('hello').textContent).toBe('Ciao Ada');
  });

  it('Dienst nicht erreichbar und kein Cache: sofort Englisch, ohne 4 s zu warten', async () => {
    localStorage.setItem(VEIT_LOCALE_STORAGE_KEY, 'cs');
    mockFetch({ [`${SERVICE}/demo/cs`]: { status: 0 } });
    const i18n = make();
    show(i18n);
    expect(screen.getByRole('progressbar')).toBeTruthy();
    await flush();
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByTestId('bye').textContent).toBe('Bye');
  });

  it('Wechsel zur Laufzeit ohne Cache: App bleibt mit den bisherigen Texten stehen, bis die neuen da sind', async () => {
    localStorage.setItem(VEIT_LOCALE_STORAGE_KEY, 'de');
    const { release } = mockFetch(
      { [`${SERVICE}/demo/es`]: { status: 200, body: { version: '1', messages: { bye: 'Adiós' } } } },
      { pending: true },
    );
    const i18n = make();
    let setLocale: (locale: 'es') => void = () => undefined;
    function Switcher() {
      setLocale = i18n.useI18n().setLocale;
      return null;
    }
    render(
      <i18n.I18nProvider>
        <Probe i18n={i18n} />
        <Switcher />
      </i18n.I18nProvider>,
    );
    release();
    await flush();
    act(() => setLocale('es'));
    expect(screen.getByTestId('locale').textContent).toBe('es');
    expect(screen.getByTestId('bye').textContent).toBe('Tschüss');
    expect(screen.getByRole('progressbar').getAttribute('aria-label')).toBe('Cargando…');
    release();
    await flush();
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByTestId('bye').textContent).toBe('Adiós');
  });

  it('Rückfallkette Sprache → en → de, nie der Schlüssel', async () => {
    localStorage.setItem(VEIT_LOCALE_STORAGE_KEY, 'nl');
    localStorage.setItem(veitI18nCacheKey('demo', 'nl'), JSON.stringify({ version: '1', messages: { hello: 'Hallo {name}!', bye: '' } }));
    mockFetch({ [`${SERVICE}/demo/nl`]: { status: 304 } });
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const i18n = make();
    show(i18n);
    expect(screen.getByTestId('hello').textContent).toBe('Hallo Ada!'); // nl
    expect(screen.getByTestId('bye').textContent).toBe('Bye'); // nl leer → en
    expect(screen.getByTestId('only').textContent).toBe('Nur deutsch'); // en leer → de
    // Unbekannter Schlüssel (z. B. dynamisch gebaut): leer, einmal gemeldet.
    const unknown = 'gibt.es.nicht' as keyof typeof de;
    expect(i18n.tr(unknown)).toBe('');
    expect(i18n.tr(unknown)).toBe('');
    expect(i18n.tr('empty')).toBe('');
    expect(errors).toHaveBeenCalledTimes(1);
    expect(String(errors.mock.calls[0]![0])).toContain('gibt.es.nicht');
    await flush();
  });

  it('Kataloge mit beliebigen string-Schlüsseln (Plenivo) und verschachteltes JSON', () => {
    const nested = { nav: { home: 'Start', steps: ['Eins', 'Zwei'] }, count: 3, off: false, gone: null };
    const flat = flattenVeitCatalog(nested);
    expect(flat).toEqual({ 'nav.home': 'Start', 'nav.steps.0': 'Eins', 'nav.steps.1': 'Zwei', count: '3', off: 'false' });
    const dynamic: Record<string, string> = flat;
    const i18n = createVeitI18n({ app: 'plenivo', catalogs: { de: dynamic, en: {} }, serviceUrl: null });
    const key: string = ['nav', 'home'].join('.');
    expect(i18n.tr(key)).toBe('Start');
  });

  it('ohne app: Fehler beim Aufruf', () => {
    expect(() => createVeitI18n({ app: '', catalogs: { de, en } })).toThrow(/app/);
  });

  it('bietet nur fertige Sprachen an und merkt sie sich', async () => {
    localStorage.setItem(VEIT_LOCALE_STORAGE_KEY, 'fr');
    mockFetch({ [`${SERVICE}/wahl`]: { status: 200, body: { locales: ['es', 'xx'] } } });
    const i18n = make('wahl');
    let offered: readonly string[] = [];
    const Locales = () => {
      offered = i18n.useI18n().locales;
      return null;
    };
    render(
      <i18n.I18nProvider>
        <Locales />
        <Probe i18n={i18n} />
      </i18n.I18nProvider>,
    );
    await flush();
    expect(offered).toEqual(['de', 'en', 'es']);
    // Französisch gibt es hier nicht: Browsersprache Englisch; die Wahl bleibt für andere Apps gespeichert.
    expect(screen.getByTestId('locale').textContent).toBe('en');
    expect(localStorage.getItem(VEIT_LOCALE_STORAGE_KEY)).toBe('fr');
    expect(localStorage.getItem('veit-i18n:wahl:locales')).toBe('["de","en","es"]');
  });

  it('ohne Antwort: de, en und Sprachen, deren Texte schon da sind', async () => {
    localStorage.setItem(veitI18nCacheKey('ohne-antwort', 'it'), JSON.stringify({ version: '1', messages: { bye: 'Ciao' } }));
    mockFetch({ [`${SERVICE}/ohne-antwort`]: { status: 404 } });
    const i18n = make('ohne-antwort');
    let offered: readonly string[] = [];
    const Locales = () => {
      offered = i18n.useI18n().locales;
      return null;
    };
    render(
      <i18n.I18nProvider>
        <Locales />
      </i18n.I18nProvider>,
    );
    await flush();
    expect(offered).toEqual(['de', 'en', 'it']);
  });
});
