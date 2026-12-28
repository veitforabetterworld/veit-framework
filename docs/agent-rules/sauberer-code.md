# Regeln für Umbauten: kein Altbestand

Sauberer Code geht vor Kompatibilität. Umbauten dürfen brechend sein; dass Projekte dafür bei einem Update des Frameworks
häufiger angepasst werden, ist gewollt.

- **Alt wird ersetzt, nicht ergänzt.** Wer etwas umbaut, entfernt die alte Fassung in derselben Änderung: Code, Namen,
  Texte, Tests, Abhängigkeiten, Doku.
- **Keine alten Namen.** Keine Aliase, kein `@deprecated`, keine Props „eine Version lang“, keine Weiterleitungs-Exporte,
  keine Namen mit `legacy`, `old`, `v2`. Der neue Baustein bekommt den besten Namen, auch wenn ihn vorher ein anderer hatte.
- **Keine Übergangslösungen im laufenden Code.** Kein zweiter Weg „für ältere Clients“, kein stilles Umrechnen alter
  Formate. Apps und Webseite werden zusammen mit der API ausgeliefert.
- **Brechende Änderungen im Framework** stehen in `CHANGES.md` mit „Vorher / Nachher“. Wer in einem Projekt den Stand des
  Frameworks hebt, passt das Projekt in derselben Änderung ganz an, ohne eigene Zwischenschicht.
- **Einmalige Migrationen** kommen weg, sobald sie in Produktion gelaufen sind.

Zwei Grenzen, damit nichts verloren geht:

- **Gespeicherte Daten** der Nutzer werden umgestellt, nicht liegen gelassen. Gelöscht werden sie nur nach Rückfrage.
- **Datenbank in zwei Schritten:** Erst liest der Code die Spalte nicht mehr, der nächste Deploy entfernt sie. Sonst
  bricht das Zurückrollen eines Deploys (`docs/deploy-release.md`).
