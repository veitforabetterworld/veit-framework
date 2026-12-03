/// <reference types="vite/client" />

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  VEIT_THEME_ATTRIBUTE,
  VEIT_THEME_COLOR_ATTRIBUTES,
  VEIT_THEME_COLOR_META,
  VEIT_THEME_LEGACY_ATTRIBUTE,
  VEIT_THEME_MEDIA_QUERY,
  VEIT_THEME_STORAGE_KEY,
  applyVeitTheme,
  migrateVeitThemeLegacyKeys,
  nextVeitThemeChoice,
  readVeitThemeChoice,
  resolveVeitTheme,
  storeVeitThemeChoice,
  type VeitThemeChoice,
} from './core.js';
import BOOT_SOURCE from '../boot/veit-theme-boot.js?raw';
import { installFakeMatchMedia, resetDocument, themeColorContent } from './testSupport.js';

const COLORS = { light: '#ffffff', dark: '#111111' };

/** Führt das Boot-Skript aus wie der Browser im <head>, optional mit data-legacy-keys am Skript-Tag. */
function runBoot(legacyKeys?: string): void {
  const script = document.createElement('script');
  if (legacyKeys) script.setAttribute(VEIT_THEME_LEGACY_ATTRIBUTE, legacyKeys);
  Object.defineProperty(document, 'currentScript', { configurable: true, get: () => script });
  try {
    new Function(BOOT_SOURCE)();
  } finally {
    Object.defineProperty(document, 'currentScript', { configurable: true, get: () => null });
  }
}

/** Gleicher Ablauf mit core.ts, wie ihn der Provider beim Start macht. */
function runCore(legacyKeys?: string): void {
  migrateVeitThemeLegacyKeys(legacyKeys ? legacyKeys.split(',') : []);
  applyVeitTheme(resolveVeitTheme(readVeitThemeChoice()));
}

beforeEach(() => resetDocument(COLORS));
afterEach(() => localStorage.clear());

describe('core', () => {
  it('Standard ist System, ohne Eintrag im Speicher', () => {
    expect(readVeitThemeChoice()).toBe('system');
    storeVeitThemeChoice('dark');
    expect(localStorage.getItem(VEIT_THEME_STORAGE_KEY)).toBe('dark');
    storeVeitThemeChoice('system');
    expect(localStorage.getItem(VEIT_THEME_STORAGE_KEY)).toBeNull();
  });

  it('ignoriert ungültige Werte', () => {
    localStorage.setItem(VEIT_THEME_STORAGE_KEY, 'system');
    expect(readVeitThemeChoice()).toBe('system');
    localStorage.setItem(VEIT_THEME_STORAGE_KEY, 'blau');
    expect(readVeitThemeChoice()).toBe('system');
  });

  it('schaltet System → Hell → Dunkel → System', () => {
    const seen: VeitThemeChoice[] = ['system'];
    for (let i = 0; i < 3; i++) seen.push(nextVeitThemeChoice(seen[seen.length - 1]!));
    expect(seen).toEqual(['system', 'light', 'dark', 'system']);
  });

  it('löst System über matchMedia auf', () => {
    installFakeMatchMedia(true);
    expect(resolveVeitTheme('system')).toBe('light');
    installFakeMatchMedia(false);
    expect(resolveVeitTheme('system')).toBe('dark');
    expect(resolveVeitTheme('light')).toBe('light');
  });

  it('übernimmt alte Keys einmal und löscht sie', () => {
    localStorage.setItem('alt_a', 'system');
    localStorage.setItem('alt_b', 'light');
    localStorage.setItem('alt_c', 'dark');
    migrateVeitThemeLegacyKeys(['alt_a', 'alt_b', 'alt_c']);
    expect(localStorage.getItem(VEIT_THEME_STORAGE_KEY)).toBe('light');
    expect(localStorage.getItem('alt_a')).toBeNull();
    expect(localStorage.getItem('alt_b')).toBeNull();
    expect(localStorage.getItem('alt_c')).toBeNull();
  });

  it('ein vorhandener veit-theme-Wert gewinnt gegen alte Keys', () => {
    localStorage.setItem(VEIT_THEME_STORAGE_KEY, 'dark');
    localStorage.setItem('alt', 'light');
    migrateVeitThemeLegacyKeys(['alt']);
    expect(localStorage.getItem(VEIT_THEME_STORAGE_KEY)).toBe('dark');
    expect(localStorage.getItem('alt')).toBeNull();
  });

  it('setzt data-theme und theme-color, legt die Meta bei Bedarf an', () => {
    applyVeitTheme('light');
    expect(document.documentElement.getAttribute(VEIT_THEME_ATTRIBUTE)).toBe('light');
    expect(themeColorContent()).toBe(COLORS.light);
    resetDocument();
    applyVeitTheme('dark', COLORS);
    expect(document.documentElement.getAttribute(VEIT_THEME_ATTRIBUTE)).toBe('dark');
    expect(themeColorContent()).toBe(COLORS.dark);
    expect(document.querySelector(VEIT_THEME_COLOR_META)?.getAttribute(VEIT_THEME_COLOR_ATTRIBUTES.light)).toBe(COLORS.light);
  });
});

describe('Boot-Skript', () => {
  it('nutzt dieselben Konstanten wie core.ts', () => {
    expect(BOOT_SOURCE).toContain(`'${VEIT_THEME_STORAGE_KEY}'`);
    expect(BOOT_SOURCE).toContain(`'${VEIT_THEME_ATTRIBUTE}'`);
    expect(BOOT_SOURCE).toContain(`'${VEIT_THEME_MEDIA_QUERY}'`);
    expect(BOOT_SOURCE).toContain(`'${VEIT_THEME_COLOR_META}'`);
    expect(BOOT_SOURCE).toContain(`'${VEIT_THEME_LEGACY_ATTRIBUTE}'`);
    expect(VEIT_THEME_COLOR_ATTRIBUTES).toEqual({ light: 'data-light', dark: 'data-dark' });
  });

  const cases: { name: string; systemLight: boolean; stored?: Record<string, string>; legacy?: string }[] = [
    { name: 'System hell', systemLight: true },
    { name: 'System dunkel', systemLight: false },
    { name: 'gespeichert hell bei System dunkel', systemLight: false, stored: { [VEIT_THEME_STORAGE_KEY]: 'light' } },
    { name: 'gespeichert dunkel bei System hell', systemLight: true, stored: { [VEIT_THEME_STORAGE_KEY]: 'dark' } },
    { name: 'ungültiger Wert', systemLight: true, stored: { [VEIT_THEME_STORAGE_KEY]: 'system' } },
    { name: 'alter Key', systemLight: true, stored: { plenivo_theme: 'dark' }, legacy: 'plenivo_theme' },
    { name: 'alter Key, veit-theme gewinnt', systemLight: true, stored: { [VEIT_THEME_STORAGE_KEY]: 'light', alt: 'dark' }, legacy: 'alt, x' },
  ];

  for (const c of cases) {
    it(`verhält sich wie core.ts: ${c.name}`, () => {
      const outcome = (run: (legacy?: string) => void) => {
        resetDocument(COLORS);
        installFakeMatchMedia(c.systemLight);
        for (const [key, value] of Object.entries(c.stored ?? {})) localStorage.setItem(key, value);
        run(c.legacy);
        return {
          theme: document.documentElement.getAttribute(VEIT_THEME_ATTRIBUTE),
          color: themeColorContent(),
          storage: { ...localStorage },
        };
      };
      expect(outcome(runBoot)).toEqual(outcome(runCore));
    });
  }

  it('lässt die Meta ohne Farben unverändert', () => {
    resetDocument();
    installFakeMatchMedia(true);
    runBoot();
    expect(document.documentElement.getAttribute(VEIT_THEME_ATTRIBUTE)).toBe('light');
    expect(themeColorContent()).toBeNull();
  });
});
