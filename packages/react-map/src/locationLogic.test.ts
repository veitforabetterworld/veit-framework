import assert from 'node:assert/strict';
import { it } from 'node:test';
import { browserHeading, browserPosition } from './locationLogic.ts';

const at = (latitude: number, longitude: number) => ({ coords: { latitude, longitude, accuracy: 30, heading: -1, speed: null }, timestamp: 1 }) as GeolocationPosition;

/** `answers`: je Versuch eine Position oder ein Fehlercode, danach die des Beobachtens. */
function fake(answers: (GeolocationPosition | number)[], watched: GeolocationPosition | number = 3) {
  const asked: PositionOptions[] = [];
  let cleared = 0;
  const answer = (result: GeolocationPosition | number, ok: PositionCallback, fail?: PositionErrorCallback | null) => (typeof result === 'number' ? fail?.({ code: result } as GeolocationPositionError) : ok(result));
  const geo = {
    getCurrentPosition: (ok: PositionCallback, fail?: PositionErrorCallback | null, options: PositionOptions = {}) => {
      asked.push(options);
      answer(answers.shift()!, ok, fail);
    },
    watchPosition: (ok: PositionCallback, fail?: PositionErrorCallback | null) => {
      setTimeout(() => answer(watched, ok, fail));
      return 7;
    },
    clearWatch: () => (cleared += 1),
  } as unknown as Geolocation;
  return { geo, asked, cleared: () => cleared };
}

it('fragt genau erst nach, wenn die schnelle Ortung scheitert', async () => {
  const { geo, asked } = fake([3, at(48, 11)]);
  assert.deepEqual(await browserPosition(geo), { lngLat: [11, 48], accuracy: 30, heading: null, speed: null, timestamp: 1 });
  assert.deepEqual(asked.map((options) => options.enableHighAccuracy), [false, true]);
});

it('beobachtet zuletzt kurz und hört wieder auf', async () => {
  const { geo, cleared } = fake([3, 2], at(1, 2));
  assert.deepEqual((await browserPosition(geo) as { lngLat: unknown }).lngLat, [2, 1]);
  assert.equal(cleared(), 1);
});

it('gibt nach einer Absage auf', async () => {
  const { geo, asked } = fake([1]);
  assert.equal(await browserPosition(geo), 'denied');
  assert.equal(asked.length, 1);
});

it('kennt Nord nur mit absolutem Kompass', () => {
  assert.equal(browserHeading({ alpha: 90, absolute: true }, 0), 270);
  assert.equal(browserHeading({ alpha: 90, absolute: false }, 0), null);
  assert.equal(browserHeading({ alpha: null, webkitCompassHeading: 300 }, 90), 30);
});
