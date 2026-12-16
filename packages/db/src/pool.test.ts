import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { createPool } from './index.js';

const url = 'postgres://u:p@127.0.0.1:1/db';

describe('createPool', () => {
  afterEach(() => {
    delete process.env.DATABASE_POOL_MAX;
  });

  it('nimmt standardmäßig höchstens 5 Verbindungen', async () => {
    const pool = createPool({ connectionString: url });
    assert.equal(pool.options.max, 5);
    await pool.end();
  });

  it('DATABASE_POOL_MAX setzt den Standard, explizite Angaben gewinnen', async () => {
    process.env.DATABASE_POOL_MAX = '3';
    const fromEnv = createPool({ connectionString: url });
    const explicit = createPool({ connectionString: url, max: 8 });
    const viaPool = createPool({ connectionString: url, pool: { max: 2 } });
    assert.deepEqual([fromEnv.options.max, explicit.options.max, viaPool.options.max], [3, 8, 2]);
    await Promise.all([fromEnv.end(), explicit.end(), viaPool.end()]);
  });

  it('ignoriert ungültige Werte in DATABASE_POOL_MAX', async () => {
    process.env.DATABASE_POOL_MAX = 'viele';
    const pool = createPool({ connectionString: url });
    assert.equal(pool.options.max, 5);
    await pool.end();
  });
});
