/**
 * Vite-Plugin für das Boot-Skript von @veit/react-theme. Liefert `veit-theme-boot.js` im Dev-Server und im Build aus
 * (gleicher Stand wie das Framework, keine Kopie in public/) und setzt in index.html an den Anfang von <head>:
 *
 *   <meta name="theme-color" content="<dark>" data-light="<light>" data-dark="<dark>">
 *   <script src="<base>veit-theme-boot.js" data-legacy-keys="…"></script>
 *
 * Eine vorhandene <meta name="theme-color"> in index.html wird ersetzt.
 */
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';

export const VEIT_THEME_BOOT_FILE = 'veit-theme-boot.js';

const META_RE = /<meta\b[^>]*\bname=["']theme-color["'][^>]*>\s*/gi;

/** Inhalt des Boot-Skripts (für eigene Build-Setups ohne Vite). */
export function veitThemeBootSource() {
  return readFileSync(new URL('./boot/veit-theme-boot.js', import.meta.url), 'utf8');
}

/** @param {import('./vite.d.mts').VeitThemeBootOptions} options */
export function veitThemeBoot(options) {
  const { themeColors, legacyStorageKeys = [] } = options ?? {};
  if (!themeColors?.light || !themeColors?.dark) {
    throw new Error('veitThemeBoot: themeColors { light, dark } fehlt'); // i18n-ignore: Build-Fehler
  }
  const source = veitThemeBootSource();
  let base = '/';
  return {
    name: 'veit-theme-boot',
    configResolved(config) {
      base = config.base.endsWith('/') ? config.base : `${config.base}/`;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if ((req.url ?? '').split('?')[0] !== `${base}${VEIT_THEME_BOOT_FILE}`) return next();
        res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
        res.end(source);
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: VEIT_THEME_BOOT_FILE, source });
    },
    transformIndexHtml(html) {
      const scriptAttrs = { src: `${base}${VEIT_THEME_BOOT_FILE}` };
      if (legacyStorageKeys.length > 0) scriptAttrs['data-legacy-keys'] = legacyStorageKeys.join(',');
      return {
        html: html.replace(META_RE, ''),
        tags: [
          {
            tag: 'meta',
            attrs: { name: 'theme-color', content: themeColors.dark, 'data-light': themeColors.light, 'data-dark': themeColors.dark },
            injectTo: 'head-prepend',
          },
          { tag: 'script', attrs: scriptAttrs, injectTo: 'head-prepend' },
        ],
      };
    },
  };
}
