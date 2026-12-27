import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { Client } from 'pg';

import { loadEnvFile, readConfig } from '../config.js';

const folder = join(import.meta.dirname, '../../migrations');
const LOCK = 727_001; // any fixed number: stops two copies from changing the tables at the same time

/**
 * Runs the files in /migrations that this database has not had yet, in order, and remembers them.
 * Never edit a file that has already run on a real database: add a new one.
 */
export async function migrate(databaseUrl: string): Promise<string[]> {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK]);
    await client.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, ran_at timestamptz NOT NULL DEFAULT now())',
    );
    const { rows } = await client.query<{ name: string }>('SELECT name FROM schema_migrations');
    const done = new Set(rows.map((row) => row.name));
    const waiting = (await readdir(folder)).filter((name) => name.endsWith('.sql') && !done.has(name)).sort();

    for (const name of waiting) {
      // All or nothing: a file that fails halfway leaves the tables as they were.
      await client.query('BEGIN');
      try {
        await client.query(await readFile(join(folder, name), 'utf8'));
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw new Error(`Migration ${name} failed and was undone`, { cause: error });
      }
    }
    return waiting;
  } finally {
    await client.end(); // also lets go of the lock
  }
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  loadEnvFile();
  const ran = await migrate(readConfig().databaseUrl);
  console.log(ran.length ? `Updated the tables: ${ran.join(', ')}` : 'The tables are up to date.');
}
