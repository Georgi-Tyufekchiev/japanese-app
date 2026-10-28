import { describe, expect, it } from 'vitest';

import { wasmEngine } from '../engine';
import { LIMITS } from '../protocol';
import { createSqlServer } from '../server';
import { loadSqlite } from './wasmSupport';

async function setup() {
  const sqlite = await loadSqlite();
  const db = new sqlite.oo1.DB(':memory:', 'c');
  db.exec('CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT)');
  const server = createSqlServer(wasmEngine(sqlite, db));
  server.connect('a', { sql: true });
  server.connect('b', { sql: true });
  let id = 0;
  const ask = (client: string, op: string, sql: string, params: unknown = []) =>
    server.handle(client, { id: ++id, kind: 'sql', op, sql, params });
  return { server, ask };
}

describe('the sql level', () => {
  it('runs the four methods', async () => {
    const { ask } = await setup();
    expect(await ask('a', 'run', 'INSERT INTO t (v) VALUES (?)', ['x'])).toMatchObject({
      ok: true,
      value: { lastInsertRowId: 1, changes: 1 },
    });
    expect(await ask('a', 'all', 'SELECT v FROM t')).toMatchObject({ ok: true, value: [{ v: 'x' }] });
    expect(await ask('a', 'first', 'SELECT v FROM t WHERE id = ?', [2])).toMatchObject({ ok: true, value: null });
    expect(await ask('a', 'exec', 'DELETE FROM t')).toMatchObject({ ok: true });
  });

  it('answers a failing statement with its error, keeping the request id', async () => {
    const { ask } = await setup();
    const response = await ask('a', 'all', 'SELECT * FROM missing');
    expect(response).toMatchObject({ ok: false });
    expect(response.id).toBeGreaterThan(0);
  });

  it('refuses clients without SQL rights, unknown clients and malformed requests (pc-reader.md 10.2-10.3)', async () => {
    const { server, ask } = await setup();
    server.connect('overlay', { sql: false });
    expect(await ask('overlay', 'all', 'SELECT 1')).toMatchObject({ ok: false, error: 'This client may not use SQL.' });
    expect(await ask('stranger', 'all', 'SELECT 1')).toMatchObject({ ok: false });
    expect(await ask('a', 'drop', 'SELECT 1')).toMatchObject({ ok: false, error: 'Unknown operation.' });
    expect(await ask('a', 'all', 'x'.repeat(LIMITS.sqlChars + 1))).toMatchObject({ ok: false });
    expect(await ask('a', 'all', 'SELECT ?', [{ nested: true }])).toMatchObject({ ok: false, error: 'Bad parameters.' });
    expect(await server.handle('a', null)).toMatchObject({ ok: false, error: 'Not a request.' });
  });

  it("holds other clients' statements while a transaction is open (pc-reader.md 6.3)", async () => {
    const { ask } = await setup();
    await ask('a', 'exec', 'BEGIN IMMEDIATE');
    await ask('a', 'run', "INSERT INTO t (v) VALUES ('from a')");
    let bDone = false;
    const b = ask('b', 'run', "INSERT INTO t (v) VALUES ('from b')").then((r) => {
      bDone = true;
      return r;
    });
    await new Promise((r) => setTimeout(r, 20));
    expect(bDone).toBe(false);
    // a rolls back: b's insert must not have been part of a's transaction.
    await ask('a', 'exec', 'ROLLBACK');
    expect(await b).toMatchObject({ ok: true });
    expect(await ask('a', 'all', 'SELECT v FROM t')).toMatchObject({ value: [{ v: 'from b' }] });
  });

  it('rolls back and releases when the owner of a transaction disconnects', async () => {
    const { server, ask } = await setup();
    await ask('a', 'exec', 'BEGIN IMMEDIATE');
    await ask('a', 'run', "INSERT INTO t (v) VALUES ('lost')");
    const b = ask('b', 'all', 'SELECT v FROM t');
    server.disconnect('a');
    expect(await b).toMatchObject({ ok: true, value: [] });
  });
});
