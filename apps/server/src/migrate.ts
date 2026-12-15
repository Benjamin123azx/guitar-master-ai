/** Kör SQL-filerna i migrations/ i ordning, en gång var. */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

export async function migrate(url: string, dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations')) {
  const c = new pg.Client({ connectionString: url }); await c.connect();
  try {
    await c.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    const done = new Set((await c.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
    const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
    const applied: string[] = [];
    for (const f of files) {
      if (done.has(f)) continue;
      await c.query('BEGIN');
      try { await c.query(readFileSync(join(dir, f), 'utf8')); await c.query('INSERT INTO schema_migrations(name) VALUES ($1)', [f]); await c.query('COMMIT'); applied.push(f) }
      catch (e) { await c.query('ROLLBACK'); throw e }
    }
    return applied;
  } finally { await c.end() }
}
