// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { VEIT_THEME_BOOT_FILE, veitThemeBoot, veitThemeBootSource } from '../vite.mjs';

type IndexHtmlResult = { html: string; tags: { tag: string; attrs: Record<string, string>; injectTo: string }[] };

function plugin(base = '/', legacyStorageKeys?: string[]) {
  const p = veitThemeBoot({ themeColors: { light: '#fff', dark: '#000' }, legacyStorageKeys }) as unknown as {
    configResolved: (config: { base: string }) => void;
    transformIndexHtml: (html: string) => IndexHtmlResult;
    generateBundle: (this: { emitFile: (file: unknown) => void }) => void;
  };
  p.configResolved({ base });
  return p;
}

describe('Vite-Plugin veitThemeBoot', () => {
  it('setzt Meta vor das Skript an den Anfang von <head> und ersetzt eine alte theme-color', () => {
    const result = plugin('/app', ['plenivo_theme']).transformIndexHtml(
      '<html><head><meta name="theme-color" content="#16a34a" /><title>x</title></head></html>',
    );
    expect(result.html).not.toContain('#16a34a');
    expect(result.tags.map((t) => t.tag)).toEqual(['meta', 'script']);
    expect(result.tags[0]!.attrs).toEqual({ name: 'theme-color', content: '#000', 'data-light': '#fff', 'data-dark': '#000' });
    expect(result.tags[1]!.attrs).toEqual({ src: `/app/${VEIT_THEME_BOOT_FILE}`, 'data-legacy-keys': 'plenivo_theme' });
    expect(result.tags.every((t) => t.injectTo === 'head-prepend')).toBe(true);
  });

  it('gibt das Boot-Skript im Build aus', () => {
    const files: unknown[] = [];
    plugin().generateBundle.call({ emitFile: (file) => files.push(file) });
    expect(files).toEqual([{ type: 'asset', fileName: VEIT_THEME_BOOT_FILE, source: veitThemeBootSource() }]);
  });

  it('verlangt beide Farben', () => {
    expect(() => veitThemeBoot({ themeColors: { light: '#fff' } as { light: string; dark: string } })).toThrow(/themeColors/);
  });
});
