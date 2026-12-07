import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pool } from './db.js';

try {
  for (const file of ['001_phase1.sql', '002_civic_modules.sql', '003_email_otp.sql', '004_password_login.sql', '005_resource_relay.sql', '006_meetings_and_interdepartment.sql', '007_official_complaint_dismissals.sql', '008_impactmap_road_statuses.sql', '012_remove_twilio_sms.sql', '013_public_meeting_changes.sql', '014_portal_account_emails.sql']) {
    const migration = await readFile(resolve(process.cwd(), 'server/migrations', file), 'utf8');
    await pool.query(migration);
    console.log(`Applied ${file}.`);
  }
} finally {
  await pool.end();
}
