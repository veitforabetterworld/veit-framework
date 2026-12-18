import websocket from '@fastify/websocket';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { WebSocket } from 'ws';
import type { LiveRooms, LiveSyncMessage } from './index.js';

/**
 * WebSocket-Route für Live-Sync: `GET <path>?id=<objekt>`. Der Dienst prüft den Zugriff (Sitzung oder Einbettungs-
 * Token aus der Anfrage) und liefert die aktuelle Revision; das Paket hält Räume, Handshake, Ping und Aufräumen.
 *
 *   const rooms = createLiveRooms();
 *   await registerFastifyLiveSync(app, {
 *     path: '/v1/ws/map', rooms,
 *     authorize: async (req, id) => (await getMapForRead(req, Number(id))) != null,
 *     loadRevision: async (id) => (await fetchMap(Number(id)))?.revision ?? null,
 *   });
 *   // nach jeder Änderung: rooms.publish(String(mapId), revision)
 *
 * Schließt mit 1008 `missing_params`, `unauthorized` oder `not_found`, mit 1011 bei internen Fehlern.
 */
export type FastifyLiveSyncOptions = {
  path: string;
  rooms: LiveRooms;
  /** Darf die Anfrage das Objekt sehen? */
  authorize: (req: FastifyRequest, id: string) => Promise<boolean>;
  /** Aktuelle Revision; null, wenn es das Objekt nicht (mehr) gibt. */
  loadRevision: (id: string) => Promise<number | null>;
};

const POLICY_VIOLATION = 1008;
const INTERNAL_ERROR = 1011;
const ID = /^[A-Za-z0-9_-]{1,64}$/;

export async function registerFastifyLiveSync(app: FastifyInstance, options: FastifyLiveSyncOptions): Promise<void> {
  if (!app.hasDecorator('websocketServer')) await app.register(websocket, { options: { maxPayload: 1024 } });

  app.get(options.path, { websocket: true }, async (socket: WebSocket, req: FastifyRequest) => {
    let subscribed: string | null = null;
    let engaged = false;
    socket.on('close', () => {
      if (subscribed != null) options.rooms.unsubscribe(subscribed, socket);
      subscribed = null;
    });
    socket.on('message', (raw) => {
      if (!engaged) return;
      try {
        const msg = JSON.parse(String(raw)) as { type?: unknown };
        if (msg?.type === 'ping') socket.send(JSON.stringify({ type: 'pong' } satisfies LiveSyncMessage));
      } catch {
        // Unlesbare Nachrichten ignorieren.
      }
    });

    try {
      const id = String((req.query as Record<string, unknown>).id ?? '');
      if (!ID.test(id)) return socket.close(POLICY_VIOLATION, 'missing_params');
      if (!(await options.authorize(req, id))) return socket.close(POLICY_VIOLATION, 'unauthorized');
      const revision = await options.loadRevision(id);
      if (revision == null) return socket.close(POLICY_VIOLATION, 'not_found');
      if (socket.readyState !== 1) return;
      subscribed = id;
      options.rooms.subscribe(id, socket);
      engaged = true;
      socket.send(JSON.stringify({ type: 'hello', id, revision } satisfies LiveSyncMessage));
    } catch (err) {
      req.log.error({ err }, 'live_sync_handshake_failed');
      if (subscribed != null) options.rooms.unsubscribe(subscribed, socket);
      try {
        socket.close(INTERNAL_ERROR, 'internal_error');
      } catch {
        // schon zu
      }
    }
  });
}
