# Offline lesen und bearbeiten

Lesen: `@veit/offline-store` (Antworten auf dem Gerät). Bearbeiten: `@veit/offline-sync`. Es gibt nur **einen** Speicherweg,
mit und ohne Netz: eine Änderung kommt in die Warteschlange, wird sofort angezeigt und gesendet, sobald es geht.

**Server** (`@veit/offline-sync/server`)

- `OFFLINE_SYNC_SCHEMA_SQL` als `prepareStep` der Migrationen.
- `reserveIds`: Prozedur, die Geräten IDs für neue Objekte gibt. Neue Objekte haben so sofort ihre endgültige ID.
- Eine Prozedur `save({ changes })` je Dokument (Karte, Kalender, Board …) ersetzt die einzelnen create/patch/delete:
  `saveChanges` ruft je Änderung `save` auf (eigene Transaktion), darin `claimId` beim Anlegen, `savePatch` beim Ändern,
  `unchangedSince` vor dem Löschen. Ablehnen mit `SyncRefused(code)`. Die Rechte prüft weiter die App, je Änderung.
- `finish` zählt die Revision hoch und meldet sie über den Live-Sync.

**Gerät** (`@veit/offline-sync`)

- `createSyncLock`, `createIdPool` (`refill`, solange Netz da ist), `createSyncQueue({ store, name, lock, send })`.
- Anzeige = Kopie vom Server + `applyChanges(objekte, art, wartende)`. Nach dem Laden einer Revision `settle`.
- `flush` beim Start, bei neuer Änderung, wenn Live-Sync verbindet und nach einer Pause; `peek(scope)` mit `problem` ist
  die Konfliktliste, `insist` sendet die eigene Fassung noch einmal, `replace` verwirft sie.

**Regeln:** Verschiedene Felder: beides gilt. Gleiches Feld, anderer Wert: der Stand auf dem Server bleibt, die Person
wird gefragt. Gelöscht, aber inzwischen geändert: bleibt, Nachfrage. Geändert, aber inzwischen gelöscht: bleibt gelöscht,
lässt sich neu anlegen. Was zusammengehört (die Form einer Fläche, die Positionen einer Rechnung) ist **ein** Feld.

**Nicht offline:** was der Server endgültig vergibt oder nach außen schickt, z. B. fortlaufende Rechnungsnummern, das
Festschreiben einer Rechnung, E-Mails und Freigaben. Entwürfe davon gehen offline.
