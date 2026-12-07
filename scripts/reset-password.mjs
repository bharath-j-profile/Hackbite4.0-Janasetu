import 'dotenv/config';
import bcrypt from 'bcryptjs';
import pg from 'pg';

const email = process.env.RESET_EMAIL?.trim().toLowerCase();
const password = process.env.RESET_PASSWORD;
if (!process.env.DATABASE_URL || !email || !password || password.length < 12 || Buffer.byteLength(password) > 72) {
  throw new Error('Set DATABASE_URL, RESET_EMAIL and RESET_PASSWORD (12 characters minimum, 72 bytes maximum).');
}
const hash = await bcrypt.hash(password, 12);
const client = new pg.Client({connectionString: process.env.DATABASE_URL});
await client.connect();
try {
  await client.query('BEGIN');
  const account = await client.query('UPDATE users SET password_hash=$2,updated_at=now() WHERE email=$1 RETURNING user_id', [email,hash]);
  if (account.rowCount !== 1) throw new Error('Account not found.');
  await client.query("DELETE FROM session WHERE sess->>'userId'=$1", [account.rows[0].user_id]);
  await client.query('COMMIT');
  console.log('Password updated and previous sessions revoked.');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  await client.end();
}
