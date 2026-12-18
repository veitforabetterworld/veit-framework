import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createLiveRooms, type LiveSocket } from './index.js';

function socket(readyState = 1): LiveSocket & { sent: string[] } {
  const sent: string[] = [];
  return { readyState, sent, send: (d: string) => void sent.push(d) };
}

describe('createLiveRooms', () => {
  it('publishes to open sockets of the room only', () => {
    const rooms = createLiveRooms();
    const a = socket();
    const b = socket();
    const closed = socket(3);
    const other = socket();
    rooms.subscribe('1', a);
    rooms.subscribe('1', b);
    rooms.subscribe('1', closed);
    rooms.subscribe('2', other);
    rooms.publish('1', 5);
    assert.deepEqual(a.sent, ['{"type":"sync","id":"1","revision":5}']);
    assert.equal(b.sent.length, 1);
    assert.equal(closed.sent.length, 0);
    assert.equal(other.sent.length, 0);
  });

  it('forgets empty rooms and survives failing sends', () => {
    const rooms = createLiveRooms();
    const bad: LiveSocket = { readyState: 1, send: () => { throw new Error('gone'); } };
    const good = socket();
    rooms.subscribe('1', bad);
    rooms.subscribe('1', good);
    rooms.publish('1', 1);
    assert.equal(good.sent.length, 1);
    rooms.unsubscribe('1', bad);
    rooms.unsubscribe('1', good);
    assert.equal(rooms.size(), 0);
    rooms.publish('1', 2);
  });
});
