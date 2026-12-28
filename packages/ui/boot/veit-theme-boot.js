/*
 * Setzt vor dem ersten Bild `data-theme` und `color-scheme` an <html> und die Farbe der Browserleiste, damit beim Laden
 * nichts aufblitzt. Externes Skript wegen CSP `script-src 'self'`; das Vite-Plugin `veitUi` bindet es ein.
 * Gleiche Regeln wie src/core/scheme.ts, scheme.test.ts prüft das.
 */
(function () {
  var choice = null;
  try {
    choice = window.localStorage.getItem('veit-theme');
  } catch (e) {
    /* Speicher gesperrt: wie im System */
  }
  var scheme = choice === 'light' || choice === 'dark' ? choice : window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  var root = document.documentElement;
  root.setAttribute('data-theme', scheme);
  root.style.colorScheme = scheme;
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', meta.getAttribute('data-' + scheme));
})();
