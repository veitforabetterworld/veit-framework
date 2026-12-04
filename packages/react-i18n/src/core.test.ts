import { afterEach, describe, expect, it } from 'vitest';

import {
  VEIT_LOCALE_SESSION_KEY,
  VEIT_LOCALE_STORAGE_KEY,
  fillPlaceholders,
  initialVeitLocale,
  matchVeitLocale,
  migrateVeitLocaleLegacyKeys,
  nextVeitLocale,
} from './core.js';

const LOCALES = ['de', 'en'] as const;

function setBrowser(languages: string[]) {
  Object.defineProperty(navigator, 'languages', { configurable: true, get: () => languages });
}

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  setBrowser(['en-US']);
});

describe('core', () => {
  it('bildet Angaben auf die Sprachen der App ab', () => {
    expect(matchVeitLocale('de', LOCALES)).toBe('de');
    expect(matchVeitLocale('de-AT', LOCALES)).toBe('de');
    expect(matchVeitLocale('EN_us', LOCALES)).toBe('en');
    expect(matchVeitLocale('fr', LOCALES)).toBeNull();
    expect(matchVeitLocale('', LOCALES)).toBeNull();
    expect(matchVeitLocale(null, LOCALES)).toBeNull();
    expect(matchVeitLocale('pt', ['de', 'pt-br'])).toBe('pt-br');
  });

  it('Start: Tab vor Browser-Speicher vor Browser-Sprache vor erster Sprache', () => {
    setBrowser(['fr-FR']);
    expect(initialVeitLocale(LOCALES)).toBe('de');
    setBrowser(['fr-FR', 'en-GB']);
    expect(initialVeitLocale(LOCALES)).toBe('en');
    localStorage.setItem(VEIT_LOCALE_STORAGE_KEY, 'de');
    expect(initialVeitLocale(LOCALES)).toBe('de');
    sessionStorage.setItem(VEIT_LOCALE_SESSION_KEY, 'en');
    expect(initialVeitLocale(LOCALES)).toBe('en');
  });

  it('übernimmt alte Keys einmal und löscht sie', () => {
    localStorage.setItem('tracker-locale', 'en');
    localStorage.setItem('kaputt', 'xx');
    migrateVeitLocaleLegacyKeys(['kaputt', 'tracker-locale'], LOCALES);
    expect(localStorage.getItem(VEIT_LOCALE_STORAGE_KEY)).toBe('en');
    expect(localStorage.getItem('tracker-locale')).toBeNull();
    expect(localStorage.getItem('kaputt')).toBeNull();
  });

  it('ein vorhandener veit-locale-Wert gewinnt gegen alte Keys', () => {
    localStorage.setItem(VEIT_LOCALE_STORAGE_KEY, 'de');
    localStorage.setItem('alt', 'en');
    migrateVeitLocaleLegacyKeys(['alt'], LOCALES);
    expect(localStorage.getItem(VEIT_LOCALE_STORAGE_KEY)).toBe('de');
    expect(localStorage.getItem('alt')).toBeNull();
  });

  it('schaltet reihum und füllt Platzhalter', () => {
    expect(nextVeitLocale('de', LOCALES)).toBe('en');
    expect(nextVeitLocale('en', LOCALES)).toBe('de');
    expect(fillPlaceholders('{a} und {b}', { a: 1 })).toBe('1 und {b}');
  });
});
