import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, describe, it } from 'node:test';
import { runInNewContext } from 'node:vm';
import { chooseVeitScheme, nextVeitSchemeChoice, readVeitSchemeChoice, subscribeVeitScheme, VEIT_SCHEME_STORAGE_KEY } from './scheme.ts';

function useStorage(values: Record<string, string>) {
  const items = new Map(Object.entries(values));
  const storage = { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value), removeItem: (key: string) => void items.delete(key) };
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
  return { items, storage };
}

afterEach(() => {
  Object.defineProperty(globalThis, 'localStorage', { value: undefined, configurable: true });
});

describe('Wahl der Darstellung', () => {
  it('merkt sich hell und dunkel, System steht nicht im Speicher', () => {
    const { items } = useStorage({});
    let told = 0;
    const stop = subscribeVeitScheme(() => told++);
    chooseVeitScheme('dark');
    assert.equal(items.get(VEIT_SCHEME_STORAGE_KEY), 'dark');
    assert.equal(readVeitSchemeChoice(), 'dark');
    chooseVeitScheme('system');
    assert.equal(items.size, 0);
    stop();
    chooseVeitScheme('light');
    assert.equal(told, 2);
  });

  it('ohne nutzbaren Speicher gilt die Wahl bis zum Neuladen', () => {
    Object.defineProperty(globalThis, 'localStorage', { value: undefined, configurable: true });
    chooseVeitScheme('light');
    assert.equal(readVeitSchemeChoice(), 'light');
  });

  it('schaltet im Kreis', () => {
    assert.deepEqual((['system', 'light', 'dark'] as const).map(nextVeitSchemeChoice), ['light', 'dark', 'system']);
  });
});

describe('Boot-Skript', () => {
  const source = readFileSync(new URL('../../boot/veit-theme-boot.js', import.meta.url), 'utf8');
  for (const stored of [null, 'light', 'dark', 'quatsch']) {
    for (const systemLight of [true, false]) {
      it(`wie die App: gespeichert ${stored}, System ${systemLight ? 'hell' : 'dunkel'}`, () => {
        const { storage } = useStorage(stored ? { [VEIT_SCHEME_STORAGE_KEY]: stored } : {});
        const attributes: Record<string, string> = {};
        const meta: Record<string, string> = { 'data-light': '#fff', 'data-dark': '#000' };
        runInNewContext(source, {
          window: { localStorage: storage, matchMedia: () => ({ matches: systemLight }) },
          document: {
            documentElement: { style: {}, setAttribute: (name: string, value: string) => void (attributes[name] = value) },
            querySelector: () => ({ getAttribute: (name: string) => meta[name], setAttribute: (name: string, value: string) => void (meta[name] = value) }),
          },
        });
        const choice = readVeitSchemeChoice();
        const expected = choice === 'system' ? (systemLight ? 'light' : 'dark') : choice;
        assert.equal(attributes['data-theme'], expected);
        assert.equal(meta.content, expected === 'light' ? '#fff' : '#000');
      });
    }
  }
});
