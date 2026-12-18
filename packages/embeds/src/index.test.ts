import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { embedTokenFromRequest, frameAncestors, normalizeAllowedOrigins, normalizeOrigin, parseAllowedOrigins } from './index.js';

const T = '0b6f5c2e-3d4a-4b8e-9f10-123456789abc';

describe('embedTokenFromRequest', () => {
  it('reads the header first, then the query', () => {
    assert.equal(embedTokenFromRequest({ headers: { 'x-veit-embed-token': T } }), T);
    assert.equal(embedTokenFromRequest({ headers: {}, query: { embed: T.toUpperCase() } }), T);
    assert.equal(embedTokenFromRequest({ headers: { 'x-veit-embed-token': 'nope' }, query: { embed: T } }), null);
    assert.equal(embedTokenFromRequest({ headers: {} }), null);
  });
});

describe('origins', () => {
  it('normalizes and deduplicates', () => {
    assert.equal(normalizeOrigin('beispiel.de/pfad'), 'https://beispiel.de');
    assert.equal(normalizeOrigin('http://localhost:8080/'), 'http://localhost:8080');
    assert.equal(normalizeOrigin('javascript:alert(1)'), null);
    assert.deepEqual(normalizeAllowedOrigins(['b.de', 'https://a.de/', 'b.de', '']), ['https://a.de', 'https://b.de']);
    assert.deepEqual(parseAllowedOrigins(['a.de', 3]), ['https://a.de']);
    assert.deepEqual(parseAllowedOrigins(null), []);
  });

  it('builds frame-ancestors', () => {
    assert.equal(frameAncestors(null), "frame-ancestors 'none'");
    assert.equal(frameAncestors([]), 'frame-ancestors *');
    assert.equal(frameAncestors(['https://a.de', 'https://b.de']), 'frame-ancestors https://a.de https://b.de');
  });
});
