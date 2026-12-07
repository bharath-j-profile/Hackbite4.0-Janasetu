import 'dotenv/config';
import EmbeddedPostgres from 'embedded-postgres';
import { existsSync } from 'node:fs';

const password = process.env.PG_LOCAL_PASSWORD ?? 'janasetu-local-development-only';
const database = process.env.PG_LOCAL_DATABASE ?? 'janasetu';
const postgres = new EmbeddedPostgres({
  databaseDir: './data/postgres',
  user: 'janasetu',
  password,
  port: Number(process.env.PG_LOCAL_PORT ?? 5432),
  persistent: true,
  autoRehydrateSymlinks: true,
  onLog: (message) => console.log(`[postgres] ${message}`),
  onError: (error) => console.error('[postgres]', error),
});

// Preserve and reuse an existing local cluster. initialise() runs initdb and
// fails on a populated data directory, which is the normal case after first run.
if (!existsSync('./data/postgres/PG_VERSION')) await postgres.initialise();
await postgres.start();
try { await postgres.createDatabase(database); } catch (error) {
  if (!(error instanceof Error) || !/already exists/i.test(error.message)) throw error;
}
console.log(`Local PostgreSQL ready on port ${process.env.PG_LOCAL_PORT ?? '5432'}; database ${database}. Press Ctrl+C to stop.`);
const stop = async () => { await postgres.stop(); process.exit(0); };
process.once('SIGINT', () => void stop());
process.once('SIGTERM', () => void stop());
