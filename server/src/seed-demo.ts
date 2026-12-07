import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { pool } from './db.js';

const citizenPassword=process.env.DEMO_CITIZEN_PASSWORD;
const officialPassword=process.env.DEMO_GOV_PASSWORD;
if(!citizenPassword||!officialPassword||citizenPassword.length<12||officialPassword.length<12)throw new Error('Set DEMO_CITIZEN_PASSWORD and DEMO_GOV_PASSWORD (12+ characters) in .env.');
const citizenEmail='citizen@example.test';
const officialEmail='official@example.test';
const client=await pool.connect();
try{
 await client.query('BEGIN');
 const dep=await client.query("INSERT INTO departments(department_name) VALUES('Civic Works') ON CONFLICT(department_name) DO UPDATE SET status='ACTIVE' RETURNING department_id");
 const departmentId=dep.rows[0].department_id as string;
 const [citizenHash,officialHash]=await Promise.all([bcrypt.hash(citizenPassword,12),bcrypt.hash(officialPassword,12)]);
 const citizen=await client.query(`INSERT INTO users(full_name,email,password_hash,role,account_status,email_verified_at,preferred_language) VALUES('Asha Demo',$1,$2,'CITIZEN','ACTIVE',now(),'en') ON CONFLICT(email) DO UPDATE SET full_name=EXCLUDED.full_name,password_hash=EXCLUDED.password_hash,account_status='ACTIVE',email_verified_at=now() RETURNING user_id`,[citizenEmail,citizenHash]);
 const official=await client.query(`INSERT INTO users(full_name,email,password_hash,role,account_status,email_verified_at,department_id) VALUES('Ravi Official',$1,$2,'DEPARTMENT_ADMIN','ACTIVE',now(),$3) ON CONFLICT(email) DO UPDATE SET full_name=EXCLUDED.full_name,password_hash=EXCLUDED.password_hash,account_status='ACTIVE',department_id=EXCLUDED.department_id RETURNING user_id`,[officialEmail,officialHash,departmentId]);
 await client.query("INSERT INTO government_allowlist(email,assigned_role,department_id,enabled) VALUES($1,'DEPARTMENT_ADMIN',$2,true) ON CONFLICT(email) DO UPDATE SET assigned_role=EXCLUDED.assigned_role,department_id=EXCLUDED.department_id,enabled=true",[officialEmail,departmentId]);
 await client.query(`INSERT INTO citizen_profiles(user_id,date_of_birth,gender,mobile_number,residential_address,locality,district,state,pin_code,privacy_acknowledgement_at) VALUES($1,'1998-05-12','PREFER_NOT_TO_SAY','+919876543210','12 Sample Lane','Demo Nagar','Bengaluru Urban','Karnataka','560001',now()) ON CONFLICT(user_id) DO NOTHING`,[citizen.rows[0].user_id]);
 const citizenId=citizen.rows[0].user_id as string; const govId=official.rows[0].user_id as string;
 const samples=[
  ['publicpulse','Demo community park renewal','Phase 1 of the fictional park renewal is under way.','PUBLISHED',{budget:2500000,milestone:'Groundwork',progress:35},govId,departmentId],
  ['crossroad','Park Road resurfacing coordination','Proposed works overlap the Main Road schedule.','UNDER_REVIEW',{startDate:'2026-07-10',endDate:'2026-07-20',latitude:12.97,longitude:77.59,conflicts:[]},govId,departmentId],
  ['impactmap','Main Road maintenance advisory','Fictional locality travel advisory; simulated values only.','PUBLISHED',{roadIds:['r2'],startDate:'2026-07-10',endDate:'2026-07-20',fullClosure:true,fictional:true},govId,departmentId],
  ['publicvoice','Safer school crossing consultation','Share feedback on the proposed crossing near Demo School.','PUBLISHED',{consultationType:'survey'},govId,departmentId],
  ['accessable','Demo Library entrance audit','Ramp access and tactile signs are under review.','APPROVED',{stepFree:true,facilityType:'library'},govId,departmentId],
 ];
 for(const [module,title,description,status,payload,owner,dept] of samples){await client.query(`INSERT INTO civic_records(module_key,owner_id,department_id,title,description,status,payload) SELECT $1,$2,$3,$4,$5,$6,$7 WHERE NOT EXISTS (SELECT 1 FROM civic_records WHERE module_key=$1 AND owner_id=$2 AND title=$4)`,[module,owner,dept,title,description,status,JSON.stringify(payload)]);}
 await client.query(`INSERT INTO civic_notifications(recipient_id,title,body) SELECT $1::uuid,'Welcome to JANASETU','Your demo account is ready to explore the prototype.' WHERE NOT EXISTS (SELECT 1 FROM civic_notifications WHERE recipient_id=$1::uuid AND title='Welcome to JANASETU') UNION ALL SELECT $2::uuid,'ImpactMap advisory','A simulated Main Road closure is published for the demo locality.' WHERE NOT EXISTS (SELECT 1 FROM civic_notifications WHERE recipient_id=$2::uuid AND title='ImpactMap advisory')`,[citizenId,citizenId]);
 await client.query('COMMIT');
 console.log(`Seeded demonstration accounts: ${citizenEmail} and ${officialEmail}.`);
}catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();await pool.end();}
