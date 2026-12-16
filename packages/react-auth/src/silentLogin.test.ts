import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { veitShouldTrySilentLogin, type VeitSilentLoginEnv } from './silentLogin.ts';

const base: VeitSilentLoginEnv = {
  cookie: 'veit_sso_hint=1',
  userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/140 Safari/537.36',
  webdriver: false,
  framed: false,
  standalone: false,
  search: '',
};

describe('veitShouldTrySilentLogin', () => {
  it('einmal je Browsersitzung', () => {
    assert.equal(veitShouldTrySilentLogin(base), true);
    assert.equal(veitShouldTrySilentLogin({ ...base, cookie: 'a=1; veit_sso_hint=1; veit_sso_checked=1' }), false);
  });
  it('nur mit dem Hinweis des Kontos (Gäste gehen keinen Umweg)', () => {
    assert.equal(veitShouldTrySilentLogin({ ...base, cookie: '' }), false);
    assert.equal(veitShouldTrySilentLogin({ ...base, cookie: 'veit_sso_hint=0' }), false);
  });
  it('nicht für Bots, Tests, iFrames und die installierte App', () => {
    assert.equal(veitShouldTrySilentLogin({ ...base, userAgent: 'Mozilla/5.0 (compatible; Googlebot/2.1)' }), false);
    assert.equal(veitShouldTrySilentLogin({ ...base, webdriver: true }), false);
    assert.equal(veitShouldTrySilentLogin({ ...base, framed: true }), false);
    assert.equal(veitShouldTrySilentLogin({ ...base, standalone: true }), false);
  });
  it('nicht nach einer abgelehnten Anmeldung', () => {
    assert.equal(veitShouldTrySilentLogin({ ...base, search: '?sso_error=no_access' }), false);
  });
});
