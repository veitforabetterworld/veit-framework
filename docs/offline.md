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

**Gerät** (`@veit/offline-sync`, Oberfläche `@veit/react-offline-sync`)

- `createSyncClient({ store, name, sizes, reserve, send, beforeSend, failure })` einmal je App. `save(scope, changes)` legt ab
  und sendet; `ids.take(art)` gibt reservierte IDs. `beforeSend` lädt z. B. Fotos hoch, `failure` sagt, ob der Zugriff weg
  ist (`lost`) oder es später wieder versucht wird.
- Anzeige = Kopie vom Server + `applyChanges(objekte, art, wartende)`, ohne Einträge mit `problem` und ohne solche, deren
  `revision` die Kopie schon hat. Nach dem Laden einer Revision `queue.settle`.
- `useVeitSync(client, …)` im Hintergrund der App: sendet beim Start, wenn die Verbindung zurück ist und in Abständen.
- `VeitSyncButton`: offene Änderungen und Konflikte. Die App beschreibt nur, was geändert wurde (`describe`).
- `createVeitAuth({ unsent })`: warnt vor dem Abmelden, solange etwas offen ist.
- Fotos im Browser bis zum Senden: `keepVeitUnsentFile`, `readVeitUnsentFile`, `dropVeitUnsentFile` (`@veit/react-web-push`).

**Regeln:** Verschiedene Felder: beides gilt. Gleiches Feld, anderer Wert: der Stand auf dem Server bleibt, die Person
wird gefragt. Gelöscht, aber inzwischen geändert: bleibt, Nachfrage. Geändert, aber inzwischen gelöscht: bleibt gelöscht,
lässt sich neu anlegen. Was zusammengehört (die Form einer Fläche, die Positionen einer Rechnung) ist **ein** Feld.

**Nicht offline:** was der Server endgültig vergibt oder nach außen schickt, z. B. fortlaufende Rechnungsnummern, das
Festschreiben einer Rechnung, E-Mails und Freigaben. Entwürfe davon gehen offline.
