import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { nextPath, signInErrorKey } from './signInError.ts';

describe('Rückkehr vom Konto', () => {
  it('nennt den Grund einer Ablehnung', () => {
    assert.equal(signInErrorKey('?next=%2F'), null);
    assert.equal(signInErrorKey('?sso_error=no_access'), 'auth.sso_error.no_access');
    assert.equal(signInErrorKey('?sso_error=neu'), 'auth.sso_error.internal');
  });

  it('führt nur auf Seiten dieser App weiter', () => {
    assert.equal(nextPath('?next=%2Fmaps%2F3%3Fa%3D1'), '/maps/3?a=1');
    for (const bad of ['', '?next=https%3A%2F%2Fboese.example', '?next=%2F%2Fboese.example', '?next=%2F%5Cboese.example', '?next=maps']) assert.equal(nextPath(bad), '/');
  });
});
