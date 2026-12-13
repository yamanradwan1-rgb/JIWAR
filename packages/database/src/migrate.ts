import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import type { Pool } from 'pg';

const directory = new URL('../../../database/migrations/', import.meta.url);

async function migrations() {
  const names = (await readdir(directory)).filter(name => name.endsWith('.sql')).sort();
  return Promise.all(names.map(async (name, i) => {
    if (!/^\d{3}_[a-z_]+\.sql$/.test(name) || Number(name.slice(0, 3)) !== i + 1) {
      throw new Error('Expected contiguous migration sequence');
    }
    const source = await readFile(new URL(name, directory), 'utf8');
    if (!source.trim()) throw new Error('Empty migration: ' + name);
    const hash = createHash('sha256').update(source).digest('hex');
    return { name, source, hash };
  }));
}

/** Dedicated migration pool only. Roles and database are provisioned separately. */
export async function migrate(admin: Pool): Promise<string[]> {
  const wanted = await migrations();
  if (!wanted.length) throw new Error('No migrations available');
  const client = await admin.connect();
  let discard = false;
  try {
    await client.query(`BEGIN;
      SET LOCAL ROLE jiwar_owner;
      SET LOCAL search_path = pg_catalog;
      SET LOCAL lock_timeout = '1s';
      SET LOCAL statement_timeout = '10s';
      SELECT pg_advisory_xact_lock(hashtextextended('jiwar:migrate', 0));
      CREATE SCHEMA IF NOT EXISTS jiwar AUTHORIZATION jiwar_owner;
      CREATE TABLE IF NOT EXISTS jiwar.migrations (
        filename text PRIMARY KEY, digest text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now()
      )`);
    const { rows } = await client.query('SELECT filename, digest FROM jiwar.migrations ORDER BY filename');
    if (rows.some((row, i) => row.filename !== wanted[i]?.name || row.digest !== wanted[i]?.hash)) {
      throw new Error('Applied migration history differs from source');
    }
    const applied = [];
    for (const { name, source, hash } of wanted.slice(rows.length)) {
      await client.query(source);
      await client.query('INSERT INTO jiwar.migrations(filename,digest) VALUES($1,$2)', [name, hash]);
      applied.push(name);
    }
    const result = await client.query('COMMIT');
    if (result.command !== 'COMMIT') throw new Error('Migration rolled back');
    return applied;
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch { discard = true; }
    throw error;
  } finally {
    client.release(discard);
  }
}
