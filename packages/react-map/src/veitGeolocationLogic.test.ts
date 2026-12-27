import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  VEIT_ACCURACY_MAX_RADIUS_M,
  isVeitGeoPermissionDenied,
  requestVeitGeolocation,
  veitAccuracyRadius,
  veitHeadingFromOrientation,
} from './veitGeolocationLogic.ts';

function position(lat: number, lng: number, accuracy = 30): GeolocationPosition {
  return {
    coords: { latitude: lat, longitude: lng, accuracy, altitude: null, altitudeAccuracy: null, heading: null, speed: null, toJSON: () => ({}) },
    timestamp: 1,
    toJSON: () => ({}),
  } as GeolocationPosition;
}

type Fake = { geo: Geolocation; calls: PositionOptions[]; watches: number };

function fakeGeo(answer: (call: number) => GeolocationPosition | { code: number }, watch?: () => GeolocationPosition): Fake {
  const fake: Fake = { calls: [], watches: 0, geo: undefined as unknown as Geolocation };
  fake.geo = {
    getCurrentPosition: (ok: PositionCallback, fail?: PositionErrorCallback | null, options?: PositionOptions) => {
      fake.calls.push(options ?? {});
      const r = answer(fake.calls.length);
      if ('coords' in r) ok(r);
      else fail?.(r as GeolocationPositionError);
    },
    watchPosition: (ok: PositionCallback) => {
      fake.watches += 1;
      if (watch) ok(watch());
      return fake.watches;
    },
    clearWatch: () => {},
  } as Geolocation;
  return fake;
}

test('ohne Geolocation: null', async () => {
  assert.equal(await requestVeitGeolocation('default', undefined), null);
});

test('erst grob (Netz), genau nur wenn grob scheitert', async () => {
  const quick = fakeGeo(() => position(48.1, 11.5));
  const pos = await requestVeitGeolocation('default', quick.geo);
  assert.deepEqual([pos?.lng, pos?.lat, pos?.accuracy], [11.5, 48.1, 30]);
  assert.equal(quick.calls.length, 1);
  assert.equal(quick.calls[0]?.enableHighAccuracy, false);

  const second = fakeGeo((n) => (n === 1 ? { code: 3 } : position(1, 2)));
  assert.equal((await requestVeitGeolocation('interactive', second.geo))?.lat, 1);
  assert.equal(second.calls[1]?.enableHighAccuracy, true);
  assert.equal(second.calls[0]?.timeout, 6_000);
});

test('Zeitüberschreitungen: danach kurz beobachten', async () => {
  const fake = fakeGeo(() => ({ code: 3 }), () => position(52, 13));
  assert.equal((await requestVeitGeolocation('default', fake.geo))?.lng, 13);
  assert.equal(fake.calls.length, 2);
  assert.equal(fake.watches, 1);
});

test('Verweigerung bricht sofort ab', async () => {
  const fake = fakeGeo(() => ({ code: 1 }));
  assert.equal(await requestVeitGeolocation('default', fake.geo), null);
  assert.equal(fake.calls.length, 1);
  assert.equal(fake.watches, 0);
  assert.equal(isVeitGeoPermissionDenied({ code: 1 }), true);
  assert.equal(isVeitGeoPermissionDenied({ code: 2 }), false);
});

test('Kompass: iOS-Wert direkt, alpha gegen den Uhrzeigersinn', () => {
  assert.equal(veitHeadingFromOrientation({ alpha: 10, webkitCompassHeading: 370 }), 10);
  assert.equal(veitHeadingFromOrientation({ alpha: 90, absolute: true }), 270);
  assert.equal(veitHeadingFromOrientation({ alpha: 0, absolute: true }), 0);
  assert.equal(veitHeadingFromOrientation({ alpha: null, absolute: true }), null);
});

test('Kompass: alpha ohne Nordbezug wird verworfen', () => {
  assert.equal(veitHeadingFromOrientation({ alpha: 90 }), null);
  assert.equal(veitHeadingFromOrientation({ alpha: 90, absolute: false }), null);
});

test('Kompass: Querformat rechnet den Bildschirmwinkel ein', () => {
  assert.equal(veitHeadingFromOrientation({ alpha: 0, absolute: true }, 90), 90);
  assert.equal(veitHeadingFromOrientation({ alpha: null, webkitCompassHeading: 300 }, 90), 30);
});

test('Genauigkeitskreis: nur positive Werte, begrenzt', () => {
  assert.equal(veitAccuracyRadius(25), 25);
  assert.equal(veitAccuracyRadius(0), null);
  assert.equal(veitAccuracyRadius(null), null);
  assert.equal(veitAccuracyRadius(1e6), VEIT_ACCURACY_MAX_RADIUS_M);
});
