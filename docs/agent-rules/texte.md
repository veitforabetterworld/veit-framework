# Regeln für Texte der Oberfläche

Jeder Text wird in sechs weitere Sprachen übersetzt. Darum gibt es jede Aussage nur einmal.

- **Erst suchen, dann schreiben.** Vor einem neuen Text im Katalog (`src/i18n/de.ts` bzw. `locales/de.json`) nach einem
  passenden suchen, auch nach ähnlichen Formulierungen, und ihn wiederverwenden. Ein neuer Schlüssel nur, wenn die
  Aussage wirklich neu ist.
- **Ähnliche Texte vermeiden.** Nicht „Speichern fehlgeschlagen“, „Konnte nicht gespeichert werden“ und „Tag konnte nicht
  gespeichert werden“ nebeneinander, sondern die gemeinsame Meldung (`common.msg_*` bzw. `msg*`): gespeichert, gelöscht,
  nicht gefunden, laden/speichern/löschen/anlegen fehlgeschlagen, keine Treffer, noch keine Einträge, wirklich löschen?,
  Pflichtfeld, keine Berechtigung.
- **Was der Zusammenhang schon sagt, gehört nicht in den Text.** Im Dialog „Raum löschen“ reicht „Wirklich löschen?“.
  Ein eigener Text lohnt sich nur, wenn er der Person hilft, etwas anderes zu tun (Ursache, nächster Schritt, Folge).
- **Kein Text auf Vorrat.** Wer eine Stelle entfernt, entfernt ihre Texte aus `de` und `en`.
- **Immer `de` und `en` zusammen.** Weitere Sprachen nie von Hand anlegen, die erzeugt der Textdienst.
- **Schlüssel ausschreiben:** `t('raum.titel')` oder ein Muster mit festem Anfang (`` t(`raum.art_${art}`) ``), damit die
  Prüfung ihn findet. Server-Codes, die auf einen gemeinsamen Text zeigen, stehen in `aliases`.

`check-i18n-texts.mjs` (pre-commit und `typecheck`) lehnt doppelte, unbenutzte und fehlende Texte ab. Den Fund beheben,
nicht die Prüfung umgehen; `--allow-duplicate <schlüssel>` nur für gleich geschriebene Wörter mit anderer Bedeutung.
