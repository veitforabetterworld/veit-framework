import assert from 'node:assert/strict';
import { test } from 'node:test';
import { liveRetryMs, liveRevision, openLiveConnection } from './connection.js';

class FakeSocket {
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  sent: string[] = [];
  closed = false;
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.closed = true;
    this.onclose?.();
  }
}

test('Wartezeit wächst bis 30 Sekunden', () => {
  assert.deepEqual([0, 1, 4, 5, 50].map(liveRetryMs), [1000, 2000, 16_000, 30_000, 30_000]);
});

test('nur hello und sync tragen eine Revision', () => {
  assert.equal(liveRevision('{"type":"hello","id":"3","revision":7}'), 7);
  assert.equal(liveRevision('{"type":"sync","id":"3","revision":8}'), 8);
  assert.equal(liveRevision('{"type":"pong"}'), null);
  assert.equal(liveRevision('kaputt'), null);
});

test('verbindet neu, weckt sofort und hört nach close auf', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const sockets: FakeSocket[] = [];
  const revisions: number[] = [];
  const states: boolean[] = [];
  const live = openLiveConnection({
    open: () => {
      const socket = new FakeSocket();
      sockets.push(socket);
      return socket as unknown as WebSocket;
    },
    onRevision: (revision) => revisions.push(revision),
    onConnected: (connected) => states.push(connected),
  });
  sockets[0]!.onopen!();
  sockets[0]!.onmessage!({ data: '{"type":"hello","revision":4}' });
  t.mock.timers.tick(25_000);
  assert.deepEqual(sockets[0]!.sent, ['{"type":"ping"}']);

  sockets[0]!.onclose!();
  assert.equal(sockets.length, 1);
  t.mock.timers.tick(1000);
  assert.equal(sockets.length, 2);
  sockets[1]!.onclose!();
  live.wake();
  assert.equal(sockets.length, 3);
  live.wake();
  assert.equal(sockets.length, 3);

  live.close();
  t.mock.timers.tick(60_000);
  assert.equal(sockets.length, 3);
  assert.ok(sockets[2]!.closed);
  assert.deepEqual(revisions, [4]);
  assert.deepEqual(states, [true, false, false]);
});
