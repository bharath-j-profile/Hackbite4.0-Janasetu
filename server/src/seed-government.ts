import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { pool } from './db.js';

async function seed() {
  const { GOV_NAME: name, GOV_EMAIL: rawEmail, GOV_PASSWORD: password, GOV_DEPARTMENT: department = 'Public Services', GOV_ROLE: role = 'DEPARTMENT_OFFICIAL' } = process.env;
  if (!name || !rawEmail || !password || password.length < 12) throw new Error('Set GOV_NAME, GOV_EMAIL, and a GOV_PASSWORD of at least 12 characters.');
  if (!['DEPARTMENT_OFFICIAL', 'DEPARTMENT_ADMIN', 'SYSTEM_ADMIN'].includes(role)) throw new Error('GOV_ROLE is invalid.');
  const email = rawEmail.toLowerCase().trim();
  const passwordHash = await bcrypt.hash(password, 12);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const dept = await client.query('INSERT INTO departments (department_name) VALUES ($1) ON CONFLICT (department_name) DO UPDATE SET status = \'ACTIVE\' RETURNING department_id', [department]);
    const departmentId = dept.rows[0].department_id as string;
    await client.query(`INSERT INTO users (full_name,email,password_hash,role,account_status,email_verified_at,department_id)
      VALUES ($1,$2,$3,$4,'ACTIVE',now(),$5)
      ON CONFLICT (email) DO UPDATE SET full_name=EXCLUDED.full_name,password_hash=EXCLUDED.password_hash,role=EXCLUDED.role,account_status='ACTIVE',department_id=EXCLUDED.department_id,updated_at=now()`, [name, email, passwordHash, role, departmentId]);
    await client.query(`INSERT INTO government_allowlist (email,assigned_role,department_id,enabled) VALUES ($1,$2,$3,true)
      ON CONFLICT (email) DO UPDATE SET assigned_role=EXCLUDED.assigned_role,department_id=EXCLUDED.department_id,enabled=true`, [email, role, departmentId]);
    await client.query('COMMIT');
    console.log(`Provisioned government account ${email} for ${department}.`);
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}

seed().catch((error) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; }).finally(() => pool.end());
