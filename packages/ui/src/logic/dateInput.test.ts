import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayOf, localDay, localTime, timeOf } from './dateInput.ts';

test('Tag und Uhrzeit überstehen Hin und Zurück', () => {
  for (const day of ['2027-01-31', '2024-02-29', '2027-03-28', '2027-10-31']) assert.equal(localDay(dayOf(day)!), day);
  for (const time of ['00:00', '12:30', '23:59']) assert.equal(localTime(timeOf(time)!), time);
  assert.equal(dayOf(''), null);
  assert.equal(timeOf('abends'), null);
});
