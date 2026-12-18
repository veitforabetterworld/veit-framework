# @veit/live-sync

„Es hat sich etwas geändert“ für offene Ansichten (Karte, Board, Kalender …), serverseitig. Jede Änderung zählt die
Revision eines Objekts hoch; das Paket meldet sie allen offenen WebSockets dieses Objekts, die Clients laden neu. Kein
gemeinsames Editieren. Die Räume liegen im Speicher des Prozesses (ein pm2-Prozess je Instanz).

```ts
import { createLiveRooms } from '@veit/live-sync';
import { registerFastifyLiveSync } from '@veit/live-sync/fastify';

export const rooms = createLiveRooms();
await registerFastifyLiveSync(app, {
  path: '/v1/ws/map',
  rooms,
  authorize: async (req, id) => (await readAccess(req, Number(id))) != null,   // Sitzung oder Einbettungs-Token
  loadRevision: async (id) => (await findMap(Number(id)))?.revision ?? null,   // null = gibt es nicht
});
// nach jeder Änderung:
rooms.publish(String(mapId), revision);
```

- **Protokoll:** `GET <path>?id=<objekt>` (Upgrade). Server → Client `{ type: 'hello', id, revision }` nach dem
  Verbinden, `{ type: 'sync', id, revision }` nach Änderungen, `{ type: 'pong' }` auf `{ type: 'ping' }`. Schließt mit
  1008 `missing_params`, `unauthorized`, `not_found`, mit 1011 bei internen Fehlern. Nachrichten höchstens 1 KB.
- **nginx:** eine eigene Location mit `Upgrade`/`Connection "upgrade"` und langem `proxy_read_timeout`.
- Registriert `@fastify/websocket`, wenn die App es noch nicht hat.
