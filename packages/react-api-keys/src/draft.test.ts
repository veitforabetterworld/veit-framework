import assert from 'node:assert/strict';
import { it } from 'node:test';
import { draftInput, draftOf, draftValid, toggled, type VeitApiKeyScope } from './draft.ts';

const permissions = [{ id: 'read', label: 'Lesen' }, { id: 'write', label: 'Schreiben' }];
const resources = [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }];

it('neuer Schlüssel: alle Rechte, alle Einträge, erst mit Bezeichnung gültig', () => {
  const scope: VeitApiKeyScope = { permissions, resources };
  const draft = draftOf(scope, null);
  assert.deepEqual(draft, { label: '', permissions: ['read', 'write'], all_resources: true, resources: [] });
  assert.equal(draftValid(scope, draft), false);
  assert.equal(draftValid(scope, { ...draft, label: 'x' }), true);
  assert.equal(draftValid(scope, { ...draft, label: 'x', permissions: [] }), false);
  assert.deepEqual(draftInput({ ...draft, label: ' x ', resources: ['a'] }), { label: 'x', permissions: ['read', 'write'], all_resources: true, resources: [] });
});

it('ein Eintrag je Schlüssel mit festen Rechten', () => {
  const scope: VeitApiKeyScope = { permissions: [], fixedPermissions: ['talk'], resources, single: true };
  assert.deepEqual(draftOf(scope, null), { label: '', permissions: ['talk'], all_resources: false, resources: ['a'] });
  const key = { id: '1', label: 'k', prefix: 'p', permissions: ['old'], all_resources: true, resources: ['b'], created_at: '', last_used_at: null, revoked_at: null, revealable: false };
  assert.deepEqual(draftOf(scope, key), { label: 'k', permissions: ['talk'], all_resources: false, resources: ['b'] });
  assert.equal(draftValid({ ...scope, resources: [] }, { ...draftOf({ ...scope, resources: [] }, null), label: 'x' }), false);
});

it('schaltet Einträge um', () => {
  assert.deepEqual(toggled(['a'], 'b', true), ['a', 'b']);
  assert.deepEqual(toggled(['a', 'b'], 'a', false), ['b']);
});
