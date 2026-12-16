import { act, cleanup, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { VEIT_LOCALE_STORAGE_KEY } from './core.js';
import { VeitLocaleProvider, useVeitLocale } from './VeitLocaleProvider.js';
import { VeitLocaleSwitch } from './VeitLocaleSwitch.js';

function Show() {
  const { locale } = useVeitLocale();
  return <p data-testid="locale">{locale}</p>;
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});

describe('VeitLocaleProvider mit nachgeladenen Sprachen', () => {
  it('nimmt die gespeicherte Wahl, sobald die App die Sprache kennt; alte Keys bleiben dabei erhalten', () => {
    localStorage.setItem('plenivo_locale', 'fr');
    let load: (locales: string[]) => void = () => undefined;
    function App() {
      const [locales, setLocales] = useState<string[]>(['de', 'en']);
      load = setLocales;
      return (
        <VeitLocaleProvider locales={locales} legacyStorageKeys={['plenivo_locale']}>
          <Show />
          <VeitLocaleSwitch />
        </VeitLocaleProvider>
      );
    }
    render(<App />);
    expect(localStorage.getItem(VEIT_LOCALE_STORAGE_KEY)).toBe('fr');
    expect(['de', 'en']).toContain(screen.getByTestId('locale').textContent);
    act(() => load(['de', 'en', 'fr']));
    expect(screen.getByTestId('locale').textContent).toBe('fr');
    // Die Auswahl zeigt alle Sprachen der App, die gewählte ist ausgewählt.
    expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('fr');
    expect(screen.getAllByRole('option')).toHaveLength(3);
  });
});
