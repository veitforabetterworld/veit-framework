/**
 * Live-Sync über Revisionen: jede Änderung an einem Objekt (Karte, Board, Kalender …) zählt dessen Revision hoch und
 * meldet sie allen offenen Verbindungen dieses Objekts; die Clients laden dann neu. Kein gemeinsames Editieren, nur
 * „es hat sich etwas geändert“. Die Räume liegen im Speicher eines Prozesses (ein pm2-Prozess je Instanz).
 *
 * Nachrichten (JSON):
 * - Server → Client: `{ type: 'hello', id, revision }` nach dem Verbinden, `{ type: 'sync', id, revision }` nach jeder
 *   Änderung, `{ type: 'pong' }` auf `{ type: 'ping' }`.
 */

/** Was die Räume von einer Verbindung brauchen (WebSocket aus `ws`). */
export type LiveSocket = {
  readonly readyState: number;
  send(data: string): void;
};

export type LiveSyncMessage =
  | { type: 'hello'; id: string; revision: number }
  | { type: 'sync'; id: string; revision: number }
  | { type: 'pong' };

export type LiveRooms = {
  subscribe(id: string, socket: LiveSocket): void;
  unsubscribe(id: string, socket: LiveSocket): void;
  /** Meldet die neue Revision an alle offenen Verbindungen des Objekts. */
  publish(id: string, revision: number): void;
  /** Anzahl offener Verbindungen (für Tests und Health). */
  size(id?: string): number;
};

const OPEN = 1;

export function createLiveRooms(): LiveRooms {
  const rooms = new Map<string, Set<LiveSocket>>();
  return {
    subscribe(id, socket) {
      let set = rooms.get(id);
      if (!set) rooms.set(id, (set = new Set()));
      set.add(socket);
    },
    unsubscribe(id, socket) {
      const set = rooms.get(id);
      if (!set) return;
      set.delete(socket);
      if (set.size === 0) rooms.delete(id);
    },
    publish(id, revision) {
      const set = rooms.get(id);
      if (!set) return;
      const data = JSON.stringify({ type: 'sync', id, revision } satisfies LiveSyncMessage);
      for (const socket of set) {
        if (socket.readyState !== OPEN) continue;
        try {
          socket.send(data);
        } catch {
          // Verbindung bricht gerade ab; `close` räumt auf.
        }
      }
    },
    size(id) {
      if (id !== undefined) return rooms.get(id)?.size ?? 0;
      let n = 0;
      for (const set of rooms.values()) n += set.size;
      return n;
    },
  };
}
