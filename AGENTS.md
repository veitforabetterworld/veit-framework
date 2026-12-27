# Regeln für die Arbeit am Framework

Für Mitentwickler und KI-Agenten. Die README beschreibt das Framework, diese Datei, wie daran gearbeitet wird.

- **Hosts binden fertige Module ein**, keine einzelnen Low-Level-Helfer. Web-Apps nutzen `@veit/react-field-tags` statt `@veit/field-tags` direkt und `@veit/address` nur serverseitig oder über `@veit/react-address`.
- **Generische UI- und Server-Logik zuerst ins Framework**, nicht parallel in mehreren Hosts duplizieren.
- **Host-Dateien sind Adapter:** i18n, Branding, Env, API-Client, `bemPrefix` und Token-CSS. Keine zweite Implementierung neben einem Framework-Export.
- **Fachlogik bleibt im Host:** Billing, Kanban, Shop-Abläufe, Push/Firebase-Produktlogik usw.
- **Kopfzeile und Menü kommen aus dem Framework** (`VeitHeaderBar`, `VeitMenuBar`, siehe `docs/header-bar.md`); der Host liefert nur Branding (Logo, Name, Farben) und die Einträge.
- **Branches:** Hosts pinnen `origin/development`. `deploy` ist ein älterer, in Produktion ausgerollter Stand von `development`, nicht der gemeinsame Framework-Tip.
- Brechende Änderungen kommen in `CHANGES.md`.
- **Commits ohne KI-Mitautoren:** keine `Co-Authored-By:`/`Co-authored-by:`- oder `Made-with:`-Zeilen für Claude, Cursor oder andere Agenten.
- **Dateinamen nie nur in der Schreibweise verschieden:** Komponente `VeitXyz.tsx`, reine Logik `veitXyzLogic.ts`. `VeitXyz.tsx` neben `veitXyz.ts` löst unter Windows und macOS auf dieselbe Datei auf; `scripts/check-file-name-casing.mjs` (pre-commit-Vorlage, CI) blockt das.
- **Texte wiederverwenden:** keine doppelten oder ähnlichen Texte, siehe [docs/agent-rules/texte.md](docs/agent-rules/texte.md). Die Datei gilt auch in den Hosts: deren `CLAUDE.md` bindet sie mit `@veit-framework/docs/agent-rules/texte.md` ein.
- **Wenig Überschreibbares:** Verhalten und Maße (Stufen, Haltezeiten, Abstände, Rastpunkte) legt das Framework fest; Props gibt es für Inhalt und Bedeutung, nicht für Feinabstimmung.
