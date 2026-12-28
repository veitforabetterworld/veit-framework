import assert from 'node:assert/strict';
import { it } from 'node:test';
import { draftOf, sameDraft, settingStored, type VeitSettingsGroup } from './values.ts';

const group: VeitSettingsGroup = {
  id: 'g',
  title: 'G',
  fields: [
    { key: 'host', label: 'Host', kind: 'text' },
    { key: 'check', label: 'Prüfen', kind: 'toggle', defaultOn: true },
    { key: 'secure', label: 'TLS', kind: 'toggle' },
    { key: 'pass', label: 'Passwort', kind: 'secret' },
  ],
};

it('Entwurf: Vorgabe der Schalter, Geheimnisse bleiben leer', () => {
  const values = { host: 'mail', pass: { stored: true } };
  const draft = draftOf(group, values);
  assert.deepEqual(draft, { host: 'mail', check: '1', secure: '0', pass: '' });
  assert.deepEqual(draftOf(group, { check: '0', secure: '1' }), { host: '', check: '0', secure: '1', pass: '' });
  assert.equal(settingStored(values, 'pass'), true);
  assert.equal(settingStored(values, 'host'), false);
  assert.equal(sameDraft(draft, { ...draft }), true);
  assert.equal(sameDraft(draft, { ...draft, pass: null }), false);
});
