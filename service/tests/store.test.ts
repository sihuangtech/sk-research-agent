import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createClient } from '@libsql/client';
import { schemaVersion } from '../migrations.js';
import { Store } from '../store.js';

const versionOf = async (directory: string) => {
  const client = createClient({ url: `file:${join(directory, 'research.sqlite')}` });
  try {
    const row = (await client.execute("SELECT value FROM meta WHERE key = 'schema_version'")).rows[0];
    return Number(row?.value);
  } finally {
    client.close();
  }
};

test('the database records its schema version and keeps earlier data on upgrade', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'second-moon-store-'));
  try {
    // A database written before versions were recorded: same tables, no meta table.
    const legacy = createClient({ url: `file:${join(directory, 'research.sqlite')}` });
    await legacy.execute(
      'CREATE TABLE records (id TEXT PRIMARY KEY, kind TEXT NOT NULL, data TEXT NOT NULL)',
    );
    await legacy.execute({
      sql: 'INSERT INTO records (id, kind, data) VALUES (?, ?, ?)',
      args: ['m1', 'memories', JSON.stringify({ id: 'm1', content: 'kept' })],
    });
    legacy.close();
    const store = await Store.open(directory);
    assert.equal((await store.get('memories', 'm1')).content, 'kept');
    store.close();
    assert.equal(await versionOf(directory), schemaVersion);
    (await Store.open(directory)).close();
    assert.equal(await versionOf(directory), schemaVersion);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('a database from a newer release is refused, not rewritten', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'second-moon-store-'));
  try {
    (await Store.open(directory)).close();
    const client = createClient({ url: `file:${join(directory, 'research.sqlite')}` });
    await client.execute({
      sql: "UPDATE meta SET value = ? WHERE key = 'schema_version'",
      args: [String(schemaVersion + 1)],
    });
    client.close();
    await assert.rejects(Store.open(directory), /storeTooNew/);
    assert.equal(await versionOf(directory), schemaVersion + 1);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
