import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { VEIT_THEME_STORAGE_KEY } from './core.js';
import { installFakeMatchMedia, resetDocument, themeColorContent, type FakeSystem } from './testSupport.js';
import { useVeitTheme, VeitThemeProvider } from './VeitThemeProvider.js';
import { VeitThemeSwitch } from './VeitThemeSwitch.js';

const COLORS = { light: '#f4f7fb', dark: '#0b1220' };

function Probe() {
  const { choice, resolved } = useVeitTheme();
  return <output data-testid="probe">{`${choice}/${resolved}`}</output>;
}

function renderApp(props: { legacyStorageKeys?: string[]; themeColors?: typeof COLORS; locale?: 'de' | 'en' } = {}) {
  const { locale, ...providerProps } = props;
  return render(
    <VeitThemeProvider {...providerProps}>
      <VeitThemeSwitch locale={locale} />
      <Probe />
    </VeitThemeProvider>,
  );
}

const probe = () => screen.getByTestId('probe').textContent;
const theme = () => document.documentElement.getAttribute('data-theme');
const button = () => screen.getByRole('button');

let system: FakeSystem;

beforeEach(() => {
  resetDocument();
  system = installFakeMatchMedia(false);
});
afterEach(() => cleanup());

describe('VeitThemeProvider', () => {
  it('Standard ist System und folgt der Systemeinstellung', () => {
    renderApp({ themeColors: COLORS });
    expect(probe()).toBe('system/dark');
    expect(theme()).toBe('dark');
    expect(localStorage.getItem(VEIT_THEME_STORAGE_KEY)).toBeNull();
  });

  it('reagiert live auf eine Änderung der Systemeinstellung', () => {
    renderApp({ themeColors: COLORS });
    act(() => system.setLight(true));
    expect(probe()).toBe('system/light');
    expect(theme()).toBe('light');
    expect(themeColorContent()).toBe(COLORS.light);
  });

  it('schaltet durch und speichert: System → Hell → Dunkel → System', () => {
    renderApp({ themeColors: COLORS });
    expect(button().getAttribute('aria-label')).toBe('Darstellung: System');

    fireEvent.click(button());
    expect(probe()).toBe('light/light');
    expect(localStorage.getItem(VEIT_THEME_STORAGE_KEY)).toBe('light');
    expect(button().getAttribute('aria-label')).toBe('Darstellung: Hell');

    fireEvent.click(button());
    expect(probe()).toBe('dark/dark');
    expect(localStorage.getItem(VEIT_THEME_STORAGE_KEY)).toBe('dark');
    expect(button().getAttribute('aria-label')).toBe('Darstellung: Dunkel');

    fireEvent.click(button());
    expect(probe()).toBe('system/dark');
    expect(localStorage.getItem(VEIT_THEME_STORAGE_KEY)).toBeNull();
  });

  it('eine feste Wahl ignoriert die Systemeinstellung', () => {
    localStorage.setItem(VEIT_THEME_STORAGE_KEY, 'dark');
    renderApp();
    act(() => system.setLight(true));
    expect(probe()).toBe('dark/dark');
    expect(theme()).toBe('dark');
  });

  it('übernimmt alte Keys einmal', () => {
    localStorage.setItem('plenivo_theme', 'light');
    renderApp({ legacyStorageKeys: ['plenivo_theme'] });
    expect(probe()).toBe('light/light');
    expect(localStorage.getItem(VEIT_THEME_STORAGE_KEY)).toBe('light');
    expect(localStorage.getItem('plenivo_theme')).toBeNull();
  });

  it('setzt theme-color aus den Props passend zum Modus', () => {
    renderApp({ themeColors: COLORS });
    expect(themeColorContent()).toBe(COLORS.dark);
    fireEvent.click(button());
    expect(themeColorContent()).toBe(COLORS.light);
  });

  it('nimmt ohne Props die Farben der Meta aus index.html', () => {
    resetDocument({ light: '#eeeeee', dark: '#222222' });
    renderApp();
    expect(themeColorContent()).toBe('#222222');
    fireEvent.click(button());
    expect(themeColorContent()).toBe('#eeeeee');
  });

  it('übernimmt eine Wahl aus einem anderen Tab', () => {
    renderApp();
    localStorage.setItem(VEIT_THEME_STORAGE_KEY, 'light');
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: VEIT_THEME_STORAGE_KEY, newValue: 'light' }));
    });
    expect(probe()).toBe('light/light');
  });

  it('beschriftet auf Englisch', () => {
    renderApp({ locale: 'en' });
    expect(button().getAttribute('aria-label')).toBe('Appearance: System');
  });

  it('meldet sich beim Abbau von matchMedia ab', () => {
    const view = renderApp();
    expect(system.listeners()).toBe(1);
    view.unmount();
    expect(system.listeners()).toBe(0);
  });

  it('useVeitTheme ohne Provider wirft', () => {
    expect(() => render(<Probe />)).toThrow(/VeitThemeProvider/);
  });
});
