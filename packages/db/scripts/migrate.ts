// Walks up to the repo-root .env: `pnpm db:migrate` runs with cwd = packages/db, where
// `dotenv/config` found nothing and silently fell back to the localhost default.
import '@dejavue/core/env-preload';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { waitForDatabase } from '../src/client';

const url = process.env.DATABASE_URL ?? 'postgres://dejavue:dejavue@localhost:5432/dejavue';
const migrationsFolder = fileURLToPath(new URL('../migrations', import.meta.url));

const sql = postgres(url, { max: 1 });
const db = drizzle(sql);

try {
  // The database can become healthy before the application network path is ready.
  await waitForDatabase({
    ping: () => sql`select 1`,
    onRetry: (attempt, error) => {
      const code = error instanceof Error && 'code' in error ? String(error.code) : '';
      const transient = ['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EHOSTUNREACH', 'EAI_AGAIN', '57P03', 'CONNECTION_CLOSED', 'CONNECT_TIMEOUT'];
      if (attempt >= 8 || !transient.includes(code)) throw error;
      console.warn('Waiting for the database connection before running migrations.');
    },
  });
  await migrate(db, { migrationsFolder });
  console.log('✓ migrations applied');
} catch (err) {
  console.error('✗ migration failed:', err);
  process.exitCode = 1;
} finally {
  await sql.end();
}
