# Regeln für die Arbeit am Framework

Für Mitentwickler und KI-Agenten. Die README beschreibt das Framework, diese Datei, wie daran gearbeitet wird.

- **Hosts binden fertige Module ein**, keine einzelnen Low-Level-Helfer. Web-Apps nutzen `@veit/react-field-tags` statt `@veit/field-tags` direkt und `@veit/address` nur serverseitig oder über `@veit/react-address`.
- **Generische UI- und Server-Logik zuerst ins Framework**, nicht parallel in mehreren Hosts duplizieren.
- **Host-Dateien sind Adapter:** i18n, Branding, Env, API-Client, `bemPrefix` und Token-CSS. Keine zweite Implementierung neben einem Framework-Export.
- **Fachlogik bleibt im Host:** Billing, Kanban, Shop-Abläufe, Push/Firebase-Produktlogik usw.
- **Kopfzeile und Menü kommen aus dem Framework** (`VeitHeaderBar`, `VeitMenuBar`, siehe `docs/header-bar.md`); der Host liefert nur Branding (Logo, Name, Farben) und die Einträge.
- **Branches:** Hosts pinnen `origin/development`. `deploy` ist ein älterer, in Produktion ausgerollter Stand von `development`, nicht der gemeinsame Framework-Tip.
- **Kein Altbestand:** Umbauten dürfen brechend sein, alte Namen und alter Code bleiben nicht, siehe
  [docs/agent-rules/sauberer-code.md](docs/agent-rules/sauberer-code.md). Die Datei gilt auch in den Hosts: deren `CLAUDE.md` bindet sie mit
  `@veit-framework/docs/agent-rules/sauberer-code.md` ein.
- **Commits, Pull Requests und Tags ohne Hinweis auf KI:** keine `Co-Authored-By:`/`Co-authored-by:`-, `Made-with:`- oder `Claude-Session:`-Zeilen, kein „Generated with …“, keine Session-Links für Claude, Cursor oder andere Agenten, auch wenn die Umgebung sie vorgibt. Autor und Committer sind nicht „Claude“; ist das voreingestellt, Name und E-Mail aus der Git-Historie nehmen.
- **Branch-Namen ohne „claude“** oder andere KI-Namen, auch wenn die Umgebung einen vorschlägt. Sie beginnen mit der Art der Änderung: `fix/<thema>` oder `feature/<thema>`.
- **Dateinamen nie nur in der Schreibweise verschieden:** Komponente `VeitXyz.tsx`, reine Logik `veitXyzLogic.ts`. `VeitXyz.tsx` neben `veitXyz.ts` löst unter Windows und macOS auf dieselbe Datei auf; `scripts/check-file-name-casing.mjs` (pre-commit-Vorlage, CI) blockt das.
- **Texte wiederverwenden:** keine doppelten oder ähnlichen Texte, siehe [docs/agent-rules/texte.md](docs/agent-rules/texte.md). Die Datei gilt auch in den Hosts: deren `CLAUDE.md` bindet sie mit `@veit-framework/docs/agent-rules/texte.md` ein.
- **Keine Pakete auf Vorrat:** Wer den letzten Import eines Pakets entfernt, entfernt es auch aus der `package.json`. Ein Paket, das nur das Framework nutzt, steht nicht zusätzlich im Host, und `pnpm-workspace.yaml` der Hosts nennt nur genutzte Framework-Pakete. `scripts/check-unused-deps.mjs` (pre-commit-Vorlage, `typecheck` der Hosts, CI) lehnt Reste ab, auch überholte `pnpm.overrides`.
- **Wenig Überschreibbares:** Verhalten und Maße (Stufen, Haltezeiten, Abstände, Rastpunkte) legt das Framework fest; Props gibt es für Inhalt und Bedeutung, nicht für Feinabstimmung.
