import 'dotenv/config';
import pg from 'pg';

const { Pool } = pg;
// DATABASE_URL may be omitted for a static-only demo deployment. When present,
// it may point to a hosted PostgreSQL service such as Render Postgres.
export const databaseConfigured = Boolean(process.env.DATABASE_URL);

export const pool = new Pool({
  ...(process.env.DATABASE_URL ? { connectionString: process.env.DATABASE_URL } : {}),
  ssl: process.env.PGSSLMODE === 'require' ? { rejectUnauthorized: true } : undefined,
  max: 12,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

pool.on('error', (error) => console.error('Unexpected PostgreSQL pool error:', error.message));
