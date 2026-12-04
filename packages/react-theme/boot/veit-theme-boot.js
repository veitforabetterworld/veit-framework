/*
 * @veit/react-theme – Boot-Skript. Setzt vor React data-theme an <html> und content von <meta name="theme-color">,
 * damit beim Laden nichts aufblitzt. Als externes, klassisches Skript im <head> einbinden (kein Inline-Skript wegen
 * CSP script-src 'self', kein type="module", kein defer/async), nach der theme-color-Meta:
 *
 *   <meta name="theme-color" content="#0b1220" data-light="#f4f7fb" data-dark="#0b1220" />
 *   <script src="/veit-theme-boot.js" data-legacy-keys="alter_key"></script>
 *
 * Gleiche Logik und Werte wie src/core.ts (VEIT_THEME_*); src/core.test.ts prüft die Übereinstimmung.
 */
(function () {
  var KEY = 'veit-theme';
  var ATTRIBUTE = 'data-theme';
  var QUERY = '(prefers-color-scheme: light)';
  var META = 'meta[name="theme-color"]';
  var LEGACY_ATTRIBUTE = 'data-legacy-keys';

  function isResolved(value) {
    return value === 'light' || value === 'dark';
  }

  var choice = 'system';
  try {
    var store = window.localStorage;
    var script = document.currentScript;
    var legacy = script && script.getAttribute(LEGACY_ATTRIBUTE);
    if (legacy) {
      var current = store.getItem(KEY);
      var keys = legacy.split(',');
      for (var i = 0; i < keys.length; i++) {
        var key = keys[i].trim();
        if (!key || key === KEY) continue;
        var old = store.getItem(key);
        if (old === null) continue;
        if (!isResolved(current) && isResolved(old)) {
          store.setItem(KEY, old);
          current = old;
        }
        store.removeItem(key);
      }
    }
    var stored = store.getItem(KEY);
    if (isResolved(stored)) choice = stored;
  } catch (e) {
    /* Speicher nicht nutzbar: System */
  }

  var theme = choice;
  if (choice === 'system') {
    theme = window.matchMedia && window.matchMedia(QUERY).matches ? 'light' : 'dark';
  }
  document.documentElement.setAttribute(ATTRIBUTE, theme);

  var meta = document.querySelector(META);
  var color = meta && meta.getAttribute('data-' + theme);
  if (color) meta.setAttribute('content', color);
})();
