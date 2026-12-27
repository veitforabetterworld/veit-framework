import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createAuthProvider, type AuthClient } from '@veit/react-auth';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { VEIT_LOCALE_SESSION_KEY, VEIT_LOCALE_STORAGE_KEY, getActiveLocale } from './core.js';
import { createVeitI18n } from './createVeitI18n.js';
import { VeitLocaleSwitch } from './VeitLocaleSwitch.js';

const de = { hello: 'Hallo {name}', errLamp: 'Lampe fehlt.', fieldName: 'Name' };
const en: Record<keyof typeof de, string> = { hello: 'Hello {name}', errLamp: 'Lamp missing.', fieldName: 'Name' };
const i18n = createVeitI18n({ app: 'test', catalogs: { de, en }, legacyStorageKeys: ['app-locale'], serviceUrl: null });
const { errorText } = i18n.errorTexts({ codes: { 'lamp.not_found': 'errLamp' }, fields: { name: 'fieldName' } });

function Probe() {
  const { tf, locale, formatNumber } = i18n.useI18n();
  return (
    <div>
      <p data-testid="text">{tf('hello', { name: 'Ada' })}</p>
      <p data-testid="locale">{locale}</p>
      <p data-testid="number">{formatNumber(1.25, 2)}</p>
      <p data-testid="outside">{i18n.tr('errLamp')}</p>
      <VeitLocaleSwitch />
    </div>
  );
}

type User = { id: string; locale: string | null };

function authWith(user: User | null) {
  const client = {
    getCurrentUser: async () => {
      if (!user) throw new Error('anonym');
      return user;
    },
    logout: async () => undefined,
  } as unknown as AuthClient<User>;
  return createAuthProvider(client);
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});

describe('createVeitI18n', () => {
  it('ohne Anmeldung: gespeicherte Wahl, Schalter speichert im Browser', () => {
    localStorage.setItem('app-locale', 'en');
    render(
      <i18n.I18nProvider>
        <Probe />
      </i18n.I18nProvider>,
    );
    expect(screen.getByTestId('text').textContent).toBe('Hello Ada');
    expect(localStorage.getItem('app-locale')).toBeNull();
    expect(document.documentElement.lang).toBe('en');
    const select = screen.getByRole('combobox');
    expect(select.getAttribute('aria-label')).toBe('Language');
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['Deutsch', 'English']);
    fireEvent.change(select, { target: { value: 'de' } });
    expect(screen.getByTestId('locale').textContent).toBe('de');
    expect(screen.getByTestId('number').textContent).toBe('1,25');
    expect(screen.getByTestId('outside').textContent).toBe('Lampe fehlt.');
    expect(localStorage.getItem(VEIT_LOCALE_STORAGE_KEY)).toBe('de');
    expect(sessionStorage.getItem(VEIT_LOCALE_SESSION_KEY)).toBeNull();
    expect(getActiveLocale()).toBe('de');
  });

  it('angemeldet gilt die Kontosprache; der Schalter nur für den Tab', async () => {
    localStorage.setItem(VEIT_LOCALE_STORAGE_KEY, 'de');
    const AuthProvider = authWith({ id: '1', locale: 'en-US' });
    render(
      <AuthProvider>
        <i18n.I18nProvider>
          <Probe />
        </i18n.I18nProvider>
      </AuthProvider>,
    );
    expect(await screen.findByText('Hello Ada')).toBeTruthy();
    expect(localStorage.getItem(VEIT_LOCALE_STORAGE_KEY)).toBe('en');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'de' } });
    expect(screen.getByTestId('locale').textContent).toBe('de');
    expect(sessionStorage.getItem(VEIT_LOCALE_SESSION_KEY)).toBe('de');
  });

  it('eine Wahl im Tab gewinnt gegen das Konto', async () => {
    sessionStorage.setItem(VEIT_LOCALE_SESSION_KEY, 'de');
    const AuthProvider = authWith({ id: '1', locale: 'en' });
    render(
      <AuthProvider>
        <i18n.I18nProvider>
          <Probe />
        </i18n.I18nProvider>
      </AuthProvider>,
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByTestId('locale').textContent).toBe('de');
  });

  it('accountLocale von außen und onChange am Schalter', () => {
    const saved: string[] = [];
    function Konto() {
      const [account, setAccount] = useState<string | null>('en');
      return (
        <i18n.I18nProvider accountLocale={account}>
          <Probe />
          <VeitLocaleSwitch
            onChange={(next) => {
              saved.push(next);
              setAccount(next);
            }}
          />
        </i18n.I18nProvider>
      );
    }
    render(<Konto />);
    expect(screen.getByTestId('locale').textContent).toBe('en');
    fireEvent.change(screen.getAllByRole('combobox')[1]!, { target: { value: 'de' } });
    expect(saved).toEqual(['de']);
    expect(screen.getByTestId('locale').textContent).toBe('de');
  });

  it('Fehlertexte über die Tabelle der App', () => {
    render(
      <i18n.I18nProvider>
        <Probe />
      </i18n.I18nProvider>,
    );
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'de' } });
    const lang = screen.getByTestId('locale').textContent;
    const lamp = lang === 'de' ? 'Lampe fehlt.' : 'Lamp missing.';
    expect(errorText({ code: 'lamp.not_found' })).toBe(lamp);
    expect(errorText({ code: 'validation', fields: ['name'] })).toMatch(/Name\.$/);
  });
});

describe('Verweise', () => {
  it('Code → gemeinsamer Text; unbekanntes Ziel ist ein Fehler', () => {
    const shared = createVeitI18n({ app: 'verweise', catalogs: { de: { gone: 'Weg.' } as Record<string, string>, en: { gone: 'Gone.' } }, aliases: { 'lamp.not_found': 'gone' }, serviceUrl: null });
    expect(shared.tr('lamp.not_found')).toBe(shared.tr('gone'));
    expect(shared.tr('gone')).not.toBe('');
    expect(() => createVeitI18n({ app: 'verweise', catalogs: { de, en }, aliases: { a: 'nope' }, serviceUrl: null })).toThrow(/nope/);
  });
});

describe('Typen', () => {
  it('Schlüssel kommen aus de; as-const-Kataloge gehen', () => {
    const fixed = { a: 'A', b: 'B' } as const;
    const typed = createVeitI18n({ app: 'typen', catalogs: { de: fixed, en: { a: 'A', b: 'B' } }, serviceUrl: null });
    expect(typed.tr('a')).toBe('A');
    // @ts-expect-error unbekannter Schlüssel
    expect(typed.tr('c')).toBe('');
    // @ts-expect-error en ohne alle Schlüssel aus de
    createVeitI18n({ app: 'typen', catalogs: { de: fixed, en: { a: 'A' } }, serviceUrl: null });
  });
});
