import 'dotenv/config';
import express, { NextFunction, Request, Response } from 'express';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { resolve } from 'node:path';
import { z } from 'zod';
import { databaseConfigured, pool } from './db.js';


declare module 'express-session' { interface SessionData { userId?: string; csrfToken?: string } }

const app = express();
const port = Number(process.env.PORT ?? 4000);
const isProduction = process.env.NODE_ENV === 'production';
const PgStore = connectPgSimple(session);
const sessionSecret = process.env.SESSION_SECRET;
if (!sessionSecret || sessionSecret.length < 32 || sessionSecret.startsWith('replace-with')) throw new Error('Set SESSION_SECRET to at least 32 random characters.');

app.disable('x-powered-by');
app.set('trust proxy', isProduction ? 1 : false);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: false }));
app.use(session({
  ...(databaseConfigured ? { store: new PgStore({ pool, tableName: 'session', createTableIfMissing: false, pruneSessionInterval: 60 * 15 }) } : {}),
  name: 'janasetu.sid',
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, secure: isProduction, sameSite: 'lax', maxAge: 7 * 24 * 60 * 60 * 1000, path: '/' },
}));

const fail = (res: Response, status: number, error: string) => res.status(status).json({ error });
const toE164India=(value:string)=>{const digits=value.replace(/\D/g,'');return digits.length===10?`+91${digits}`:`+${digits}`;};
const languageSchema = z.enum(['en', 'hi', 'kn']).catch('en');
const emailSchema = z.string().trim().email().max(254).transform((email) => email.toLowerCase());
const passwordSchema = z.string().min(12).max(72).refine((password) => Buffer.byteLength(password, 'utf8') <= 72);
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false, handler: (_req, res) => fail(res, 429, 'rate_limited') });
const registrationLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: 'draft-8', legacyHeaders: false, handler: (_req, res) => fail(res, 429, 'rate_limited') });
const saveSession = (req: Request) => new Promise<void>((resolve,reject)=>req.session.save(error=>error?reject(error):resolve()));
const regenerateSession = (req: Request) => new Promise<void>((resolve,reject)=>req.session.regenerate(error=>error?reject(error):resolve()));

function csrfProtection(req: Request, res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || req.path === '/csrf') return next();
  const supplied = req.get('x-csrf-token') ?? '';
  const expected = req.session.csrfToken ?? '';
  const left = Buffer.from(supplied);
  const right = Buffer.from(expected);
  if (!expected || left.length !== right.length || !timingSafeEqual(left, right)) return fail(res, 403, 'csrf_invalid');
  return next();
}
app.use('/api', csrfProtection);

app.get('/api/csrf', (req, res) => {
  req.session.csrfToken ??= randomBytes(32).toString('base64url');
  res.setHeader('Cache-Control', 'no-store');
  res.json({ token: req.session.csrfToken });
});
app.get('/api/health', async (_req, res) => {
  if (!databaseConfigured) return res.json({ status: 'ok', database: 'not-configured', mode: 'read-only-demo' });
  try { await pool.query('SELECT 1'); res.json({ status: 'ok', database: 'connected' }); }
  catch { fail(res, 503, 'database_unavailable'); }
});
app.use('/api', (req, res, next) => {
  if (!databaseConfigured && !['/health', '/csrf'].includes(req.path)) return fail(res, 503, 'database_unavailable');
  next();
});
const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY']),
  mobileNumber: z.string().trim().regex(/^(\+91[- ]?)?[6-9]\d{9}$/),
  address: z.string().trim().min(4).max(300),
  locality: z.string().trim().min(2).max(120),
  district: z.string().trim().min(2).max(120),
  state: z.string().trim().min(2).max(100),
  pinCode: z.string().regex(/^\d{6}$/),
  privacy: z.literal(true),
  email: emailSchema,
  password: passwordSchema,
  confirmPassword: passwordSchema,
  preferredLanguage: languageSchema,
}).refine((data) => data.password === data.confirmPassword);

app.post('/api/auth/register', registrationLimiter, async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return fail(res, 400, 'invalid_input');
  const data = parsed.data;
  const birthTime = new Date(`${data.dateOfBirth}T00:00:00Z`).getTime();
  if (!Number.isFinite(birthTime) || birthTime > Date.now()) return fail(res, 400, 'invalid_input');
  const passwordHash = await bcrypt.hash(data.password, 12);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const user = await client.query(`INSERT INTO users (full_name,email,password_hash,role,account_status,preferred_language)
      VALUES ($1,$2,$3,'CITIZEN','ACTIVE',$4) RETURNING user_id`, [data.fullName, data.email, passwordHash, data.preferredLanguage]);
    const userId = user.rows[0].user_id as string;
    await client.query(`INSERT INTO citizen_profiles (user_id,date_of_birth,gender,mobile_number,residential_address,locality,district,state,pin_code,privacy_acknowledgement_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,now())`, [userId, data.dateOfBirth, data.gender, toE164India(data.mobileNumber), data.address, data.locality, data.district, data.state, data.pinCode]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    if ((error as { code?: string }).code === '23505') return fail(res, 409, 'email_taken');
    console.error('Registration transaction failed:', error instanceof Error ? error.message : 'unknown error');
    return fail(res, 500, 'generic');
  } finally { client.release(); }
  return res.status(201).json({ status: 'REGISTERED' });
});

type AppUser = { id: string; name: string; email: string; role: 'CITIZEN' | 'GOVERNMENT'; department: string | null; preferredLanguage: 'en' | 'hi' | 'kn' };
const establishLoginSession=async(req:Request,userId:string)=>{await regenerateSession(req);req.session.userId=userId;req.session.csrfToken=randomBytes(32).toString('base64url');await saveSession(req);};
const loginSchema = z.object({ email: emailSchema, password: z.string().min(1).max(72).refine((password) => Buffer.byteLength(password, 'utf8') <= 72), role: z.enum(['CITIZEN', 'GOVERNMENT']), preferredLanguage: languageSchema });
app.post('/api/auth/login', loginLimiter, async (req, res) => {
  const parsed=loginSchema.safeParse(req.body); if(!parsed.success)return fail(res,400,'invalid_input');
  const {email,password,role,preferredLanguage}=parsed.data;
  const query=role==='CITIZEN'
    ? await pool.query(`SELECT u.*,NULL::text AS department_name FROM users u WHERE u.email=$1 AND u.role='CITIZEN'`,[email])
    : await pool.query(`SELECT u.*,d.department_name FROM government_allowlist g JOIN users u ON lower(u.email)=lower(g.email) AND u.role=g.assigned_role AND u.department_id=g.department_id JOIN departments d ON d.department_id=g.department_id WHERE lower(g.email)=lower($1) AND g.enabled=true AND d.status='ACTIVE'`,[email]);
  const found=query.rows[0] as {user_id:string;full_name:string;email:string;password_hash:string;account_status:string;role:string;department_name:string|null;preferred_language:'en'|'hi'|'kn'}|undefined;
  const validPassword=await bcrypt.compare(password,found?.password_hash??'$2b$12$BZ8UpCj0RmqB2sUi5RHyTOfZ7NTiLl81KJzJ/8pXjhk8d62ePn7oK');
  if(!found||!validPassword||found.account_status!=='ACTIVE')return fail(res,401,'invalid_credentials');
  await pool.query('UPDATE users SET preferred_language=$2,updated_at=now() WHERE user_id=$1',[found.user_id,preferredLanguage]);
  await establishLoginSession(req,found.user_id);
  const user: AppUser = {
    id: found.user_id, name: found.full_name, email: found.email,
    role, department: found.department_name, preferredLanguage
  };
  return res.json({ user });
});
app.get('/api/auth/me', async (req, res) => {
  if (!req.session.userId) return fail(res, 401, 'unauthenticated');
  const result = await pool.query(`SELECT u.user_id,u.full_name,u.email,u.role,u.preferred_language,d.department_name
    FROM users u LEFT JOIN departments d ON d.department_id=u.department_id
    LEFT JOIN government_allowlist g ON lower(g.email)=lower(u.email) AND g.enabled=true AND g.assigned_role=u.role AND g.department_id=u.department_id
    WHERE u.user_id=$1 AND u.account_status='ACTIVE' AND (u.role='CITIZEN' OR (g.email IS NOT NULL AND d.status='ACTIVE'))`, [req.session.userId]);
  const row = result.rows[0] as { user_id: string; full_name: string; email: string; role: string; preferred_language: 'en'|'hi'|'kn'; department_name: string|null } | undefined;
  if (!row) { req.session.destroy(() => undefined); return fail(res, 401, 'unauthenticated'); }
  const user: AppUser = { id: row.user_id, name: row.full_name, email: row.email, role: row.role === 'CITIZEN' ? 'CITIZEN' : 'GOVERNMENT', department: row.department_name, preferredLanguage: row.preferred_language };
  return res.json({ user });
});

app.post('/api/profile/language', async (req, res) => {
  if (!req.session.userId) return fail(res, 401, 'unauthenticated');
  const parsed = z.object({ language: z.enum(['en', 'hi', 'kn']) }).safeParse(req.body);
  if (!parsed.success) return fail(res, 400, 'invalid_input');
  await pool.query('UPDATE users SET preferred_language=$2,updated_at=now() WHERE user_id=$1', [req.session.userId, parsed.data.language]);
  return res.json({ ok: true });
});

app.get('/api/profile',async(req,res)=>{const actor=await activeActor(req);if(!actor)return fail(res,401,'unauthenticated');if(actor.role!=='CITIZEN')return fail(res,403,'forbidden');const result=await pool.query(`SELECT u.full_name,u.email,u.preferred_language,p.date_of_birth,p.gender,p.mobile_number,p.residential_address,p.locality,p.district,p.state,p.pin_code FROM users u JOIN citizen_profiles p USING(user_id) WHERE u.user_id=$1`,[actor.user_id]);return res.json({profile:result.rows[0]});});
app.put('/api/profile',async(req,res)=>{const actor=await activeActor(req);if(!actor)return fail(res,401,'unauthenticated');if(actor.role!=='CITIZEN')return fail(res,403,'forbidden');const body=z.object({fullName:z.string().trim().min(2).max(120),mobileNumber:z.string().trim().regex(/^(\+91[- ]?)?[6-9]\d{9}$/),address:z.string().trim().min(4).max(300),locality:z.string().trim().min(2).max(120),district:z.string().trim().min(2).max(120),state:z.string().trim().min(2).max(100),pinCode:z.string().regex(/^\d{6}$/)}).safeParse(req.body);if(!body.success)return fail(res,400,'invalid_input');const c=await pool.connect();try{await c.query('BEGIN');await c.query('UPDATE users SET full_name=$2,updated_at=now() WHERE user_id=$1',[actor.user_id,body.data.fullName]);await c.query('UPDATE citizen_profiles SET mobile_number=$2,residential_address=$3,locality=$4,district=$5,state=$6,pin_code=$7 WHERE user_id=$1',[actor.user_id,toE164India(body.data.mobileNumber),body.data.address,body.data.locality,body.data.district,body.data.state,body.data.pinCode]);await c.query('COMMIT');return res.json({ok:true});}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}});

app.post('/api/auth/logout', async (req, res) => {
  if (!req.session.userId) return res.status(204).end();
  await new Promise<void>((resolve) => req.session.destroy(() => resolve()));
  res.clearCookie('janasetu.sid', { httpOnly: true, secure: isProduction, sameSite: 'lax', path: '/' });
  return res.status(204).end();
});

const civicModules = ['publicpulse','impactmap','publicvoice','complaint'] as const;
function classifyFeedback(text:string){const source=text.toLocaleLowerCase();const groups:[string,RegExp][]=[['road_safety',/safety|safe|accident|crossing|सुरक्षा|दुर्घटना|ರಕ್ಷಣೆ|ಅಪಘಾತ/u],['accessibility',/wheelchair|ramp|accessible|दिव्यांग|सुलभ|ವಿಕಲಚೇತನ|ಪ್ರವೇಶ/u],['traffic',/traffic|congestion|jam|यातायात|जाम|ಸಂಚಾರ|ದಟ್ಟಣೆ/u],['environment',/tree|pollution|environment|पेड़|प्रदूषण|ಮರ|ಮಾಲಿನ್ಯ|ಪರಿಸರ/u],['budget',/budget|cost|expenditure|खर्च|बजट|ವೆಚ್ಚ|ಬಜೆಟ್/u],['public_facilities',/park|school|hospital|library|facility|सुविधा|अस्पताल|पार्क|ಸೌಲಭ್ಯ|ಆಸ್ಪತ್ರೆ|ಉದ್ಯಾನ/u]];return groups.find(([,pattern])=>pattern.test(source))?.[0]??'other';}
const activeActor = async (req: Request) => {
  if (!req.session.userId) return null;
  const result = await pool.query(`SELECT u.user_id,u.role,u.department_id,u.full_name FROM users u WHERE u.user_id=$1 AND u.account_status='ACTIVE'
    AND (u.role='CITIZEN' OR EXISTS (
      SELECT 1 FROM government_allowlist g JOIN departments d USING(department_id)
      WHERE lower(g.email)=lower(u.email) AND g.assigned_role=u.role
        AND g.department_id=u.department_id AND g.enabled AND d.status='ACTIVE'
    ))`, [req.session.userId]);
  return result.rows[0] as {user_id:string;role:string;department_id:string|null;full_name:string}|undefined ?? null;
};
app.get('/api/interdepartment/messages',async(req,res)=>{
  const actor=await activeActor(req);if(!actor)return fail(res,401,'unauthenticated');if(actor.role==='CITIZEN')return fail(res,403,'forbidden');
  const messages=await pool.query(`SELECT m.message_id,m.posting_department,m.work_department,m.area,m.title,m.body,m.created_at,u.full_name AS author FROM interdepartment_messages m JOIN users u ON u.user_id=m.created_by ORDER BY m.created_at DESC LIMIT 100`);
  const ids=messages.rows.map(m=>m.message_id);const replies=ids.length?await pool.query(`SELECT r.reply_id,r.message_id,r.department,r.body,r.created_at,u.full_name AS author FROM interdepartment_replies r JOIN users u ON u.user_id=r.replier_id WHERE r.message_id=ANY($1::uuid[]) ORDER BY r.created_at`,[ids]):{rows:[]};
  return res.json({messages:messages.rows.map(m=>({...m,replies:replies.rows.filter(r=>r.message_id===m.message_id)}))});
});
app.post('/api/interdepartment/messages',async(req,res)=>{
  const actor=await activeActor(req);if(!actor)return fail(res,401,'unauthenticated');if(actor.role==='CITIZEN')return fail(res,403,'forbidden');
  const parsed=z.object({postingDepartment:z.string().trim().min(2).max(120),workDepartment:z.string().trim().min(2).max(120),area:z.string().trim().min(2).max(200),title:z.string().trim().min(4).max(160),body:z.string().trim().min(4).max(3000)}).safeParse(req.body);if(!parsed.success)return fail(res,400,'invalid_input');
  const p=parsed.data;const result=await pool.query(`INSERT INTO interdepartment_messages(created_by,posting_department,work_department,area,title,body) VALUES($1,$2,$3,$4,$5,$6) RETURNING message_id`,[actor.user_id,p.postingDepartment,p.workDepartment,p.area,p.title,p.body]);
  await pool.query(`INSERT INTO civic_notifications(recipient_id,title,body) SELECT u.user_id,'Interdepartment work announcement',$1 FROM users u LEFT JOIN departments d ON d.department_id=u.department_id WHERE u.user_id<>$2 AND u.role IN ('DEPARTMENT_OFFICIAL','DEPARTMENT_ADMIN','SYSTEM_ADMIN') AND u.account_status='ACTIVE' AND (lower(trim(d.department_name))=lower(trim($3)) OR u.role='SYSTEM_ADMIN')`,[`${p.postingDepartment} requested work from ${p.workDepartment} at ${p.area}: ${p.title}`,actor.user_id,p.workDepartment]);
  return res.status(201).json({message_id:result.rows[0].message_id});
});
app.post('/api/interdepartment/messages/:id/replies',async(req,res)=>{
  const actor=await activeActor(req);if(!actor)return fail(res,401,'unauthenticated');if(actor.role==='CITIZEN')return fail(res,403,'forbidden');if(!z.string().uuid().safeParse(req.params.id).success)return fail(res,400,'invalid_input');
  const parsed=z.object({department:z.string().trim().min(2).max(120),body:z.string().trim().min(2).max(3000)}).safeParse(req.body);if(!parsed.success)return fail(res,400,'invalid_input');
  const result=await pool.query(`INSERT INTO interdepartment_replies(message_id,replier_id,department,body) SELECT message_id,$2,$3,$4 FROM interdepartment_messages WHERE message_id=$1 RETURNING reply_id`,[req.params.id,actor.user_id,parsed.data.department,parsed.data.body]);if(!result.rowCount)return fail(res,404,'not_found');await pool.query(`INSERT INTO civic_notifications(recipient_id,title,body) SELECT m.created_by,'Interdepartment reply received',m.title || ' · ' || $1 FROM interdepartment_messages m WHERE m.message_id=$2 AND m.created_by<>$3`,[`${parsed.data.department}: ${parsed.data.body}`,req.params.id,actor.user_id]);return res.status(201).json({reply_id:result.rows[0].reply_id});
});
app.get('/api/public-meetings',async(req,res)=>{
  const actor=await activeActor(req);if(!actor)return fail(res,401,'unauthenticated');
  const rows=await pool.query(`SELECT m.meeting_id,m.title,m.description,m.meeting_date::text,m.day_of_week,m.participating_departments,m.status,m.last_rescheduled_from::text,m.change_reason,m.updated_at,COUNT(r.citizen_id)::int AS registration_count,COALESCE(bool_or(r.citizen_id=$1),false) AS registered FROM public_meetings m LEFT JOIN public_meeting_registrations r ON r.meeting_id=m.meeting_id WHERE ($2<>'CITIZEN' OR ((m.status='PUBLISHED' AND m.meeting_date >= (now() AT TIME ZONE 'Asia/Kolkata')::date) OR (m.status='CANCELLED' AND EXISTS(SELECT 1 FROM public_meeting_registrations mine WHERE mine.meeting_id=m.meeting_id AND mine.citizen_id=$1)))) GROUP BY m.meeting_id ORDER BY m.meeting_date,m.created_at DESC LIMIT 100`,[actor.user_id,actor.role]);
  return res.json({meetings:rows.rows});
});
app.post('/api/public-meetings',async(req,res)=>{
  const actor=await activeActor(req);if(!actor)return fail(res,401,'unauthenticated');if(actor.role==='CITIZEN')return fail(res,403,'forbidden');
  const parsed=z.object({title:z.string().trim().min(4).max(160),description:z.string().trim().min(4).max(3000),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),participatingDepartments:z.string().trim().min(2).max(500),dayOfWeek:z.string().optional()}).safeParse(req.body);
  if(!parsed.success)return fail(res,400,'invalid_input');const date=new Date(`${parsed.data.date}T00:00:00Z`);if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==parsed.data.date)return fail(res,400,'invalid_input');
  const day=date.toLocaleDateString('en-US',{weekday:'long',timeZone:'UTC'});const client=await pool.connect();try{await client.query('BEGIN');const result=await client.query(`INSERT INTO public_meetings(created_by,title,description,meeting_date,day_of_week,participating_departments) VALUES($1,$2,$3,$4,$5,$6) RETURNING meeting_id`,[actor.user_id,parsed.data.title,parsed.data.description,parsed.data.date,day,parsed.data.participatingDepartments]);
    await client.query(`INSERT INTO civic_notifications(recipient_id,title,body) SELECT user_id,'New public meeting',$1 FROM users WHERE role='CITIZEN' AND account_status='ACTIVE'`,[`${parsed.data.title} · ${parsed.data.date}`]);await client.query('COMMIT');
    return res.status(201).json({meeting_id:String(result.rows[0].meeting_id)});
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
});
app.patch('/api/public-meetings/:id/reschedule',async(req,res)=>{
  const actor=await activeActor(req);if(!actor)return fail(res,401,'unauthenticated');if(actor.role==='CITIZEN')return fail(res,403,'forbidden');
  if(!z.string().uuid().safeParse(req.params.id).success)return fail(res,400,'invalid_input');
  const parsed=z.object({date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),reason:z.string().trim().min(4).max(500)}).safeParse(req.body);if(!parsed.success)return fail(res,400,'invalid_input');
  const date=new Date(`${parsed.data.date}T00:00:00Z`);if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==parsed.data.date||parsed.data.date<(await pool.query("SELECT (now() AT TIME ZONE 'Asia/Kolkata')::date::text AS today")).rows[0].today)return fail(res,400,'invalid_input');
  const day=date.toLocaleDateString('en-US',{weekday:'long',timeZone:'UTC'});const client=await pool.connect();
  try{await client.query('BEGIN');const updated=await client.query(`UPDATE public_meetings SET last_rescheduled_from=meeting_date,meeting_date=$2,day_of_week=$3,change_reason=$4,updated_at=now() WHERE meeting_id=$1 AND status='PUBLISHED' AND meeting_date >= (now() AT TIME ZONE 'Asia/Kolkata')::date RETURNING meeting_id,title,meeting_date::text,last_rescheduled_from::text`,[req.params.id,parsed.data.date,day,parsed.data.reason]);
    if(!updated.rowCount){await client.query('ROLLBACK');return fail(res,404,'meeting_not_reschedulable');}
    const meeting=updated.rows[0];await client.query(`INSERT INTO civic_notifications(recipient_id,title,body) SELECT citizen_id,'Public meeting rescheduled',$1 FROM public_meeting_registrations WHERE meeting_id=$2`,[`${meeting.title} has been rescheduled from ${meeting.last_rescheduled_from} to ${meeting.meeting_date}. Reason: ${parsed.data.reason}`,meeting.meeting_id]);
    await client.query('COMMIT');return res.json({meeting});
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
});
app.patch('/api/public-meetings/:id/cancel',async(req,res)=>{
  const actor=await activeActor(req);if(!actor)return fail(res,401,'unauthenticated');if(actor.role==='CITIZEN')return fail(res,403,'forbidden');
  if(!z.string().uuid().safeParse(req.params.id).success)return fail(res,400,'invalid_input');
  const parsed=z.object({reason:z.string().trim().min(4).max(500)}).safeParse(req.body);if(!parsed.success)return fail(res,400,'invalid_input');
  const client=await pool.connect();try{await client.query('BEGIN');const updated=await client.query(`UPDATE public_meetings SET status='CANCELLED',change_reason=$2,updated_at=now() WHERE meeting_id=$1 AND status='PUBLISHED' AND meeting_date >= (now() AT TIME ZONE 'Asia/Kolkata')::date RETURNING meeting_id,title,meeting_date::text`,[req.params.id,parsed.data.reason]);
    if(!updated.rowCount){await client.query('ROLLBACK');return fail(res,404,'meeting_not_cancellable');}
    const meeting=updated.rows[0];await client.query(`INSERT INTO civic_notifications(recipient_id,title,body) SELECT citizen_id,'Public meeting cancelled',$1 FROM public_meeting_registrations WHERE meeting_id=$2`,[`${meeting.title} scheduled for ${meeting.meeting_date} was cancelled. Reason: ${parsed.data.reason}`,meeting.meeting_id]);
    await client.query('COMMIT');return res.json({meeting});
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
});
app.post('/api/public-meetings/:id/register',async(req,res)=>{
  const actor=await activeActor(req);if(!actor)return fail(res,401,'unauthenticated');if(actor.role!=='CITIZEN')return fail(res,403,'forbidden');
  if(!z.string().uuid().safeParse(req.params.id).success)return fail(res,400,'invalid_input');
  const meeting=await pool.query("SELECT meeting_id,created_by,title,meeting_date::text FROM public_meetings WHERE meeting_id=$1 AND status='PUBLISHED' AND meeting_date >= (now() AT TIME ZONE 'Asia/Kolkata')::date",[req.params.id]);
  if(!meeting.rowCount)return fail(res,404,'not_found');
  const registration=await pool.query('INSERT INTO public_meeting_registrations(meeting_id,citizen_id) VALUES($1,$2) ON CONFLICT(meeting_id,citizen_id) DO NOTHING RETURNING citizen_id',[req.params.id,actor.user_id]);
  if(registration.rowCount)await pool.query(`INSERT INTO civic_notifications(recipient_id,title,body) VALUES($1,'Citizen registered for a public meeting',$2)`,[meeting.rows[0].created_by,`${meeting.rows[0].title} · ${meeting.rows[0].meeting_date}`]);
  return res.json({registered:true});
});
app.get('/api/impactmap/road-statuses',async(req,res)=>{
  const actor=await activeActor(req);if(!actor)return fail(res,401,'unauthenticated');
  const result=await pool.query('SELECT road_id,blocked,updated_at FROM impactmap_road_statuses ORDER BY road_id');
  return res.json({roads:result.rows});
});
app.put('/api/impactmap/road-statuses',async(req,res)=>{
  const actor=await activeActor(req);if(!actor)return fail(res,401,'unauthenticated');
  if(actor.role==='CITIZEN')return fail(res,403,'forbidden');
  const parsed=z.object({roadIds:z.array(z.string().regex(/^r([1-9]|1[0-9]|2[01])$/)).min(1).max(21),status:z.enum(['BLOCKED','OPEN'])}).safeParse(req.body);
  if(!parsed.success||new Set(parsed.data.roadIds).size!==parsed.data.roadIds.length)return fail(res,400,'invalid_input');
  const client=await pool.connect();try{
    await client.query('BEGIN');
    const changedRoads:string[]=[];for(const id of parsed.data.roadIds){const changed=await client.query('INSERT INTO impactmap_road_statuses(road_id,blocked,updated_by) VALUES($1,$2,$3) ON CONFLICT(road_id) DO UPDATE SET blocked=EXCLUDED.blocked,updated_by=EXCLUDED.updated_by,updated_at=now() WHERE impactmap_road_statuses.blocked IS DISTINCT FROM EXCLUDED.blocked RETURNING road_id',[id,parsed.data.status==='BLOCKED',actor.user_id]);if(changed.rowCount)changedRoads.push(id);}
    if(changedRoads.length)await client.query(`INSERT INTO civic_notifications(recipient_id,title,body) SELECT user_id,'ImpactMap road status changed',$1 FROM users WHERE role='CITIZEN' AND account_status='ACTIVE'`,[`Road ${changedRoads.join(', ')} are now marked ${parsed.data.status.toLowerCase()}.`]);
    await client.query('COMMIT');return res.json({roadIds:parsed.data.roadIds,status:parsed.data.status});
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
});
app.get('/api/civic', async (req,res) => {
  const actor=await activeActor(req); if(!actor) return fail(res,401,'unauthenticated');
  const moduleKey=z.enum(civicModules).safeParse(req.query.module); if(!moduleKey.success) return fail(res,400,'invalid_input');
  const rows=actor.role==='CITIZEN'
    ? await pool.query(`SELECT r.record_id,r.module_key,r.title,r.description,r.status,CASE WHEN r.owner_id=$2 OR r.module_key<>'complaint' THEN r.payload ELSE r.payload-'photos' END AS payload,r.created_at,CASE WHEN r.module_key='publicvoice' THEN NULL ELSE u.full_name END AS author FROM civic_records r JOIN users u ON u.user_id=r.owner_id WHERE r.module_key=$1 AND (r.status IN ('APPROVED','PUBLISHED','IN_PROGRESS','RESOLVED','UNDER_REVIEW','CONSIDERED','ACCEPTED','REJECTED') OR r.owner_id=$2) ORDER BY r.created_at DESC LIMIT 100`,[moduleKey.data,actor.user_id])
    : await pool.query(`SELECT r.record_id,r.module_key,r.title,r.description,r.status,r.payload,r.created_at,u.full_name AS author,CASE WHEN r.module_key='complaint' THEN u.email END AS complainant_email,CASE WHEN r.module_key='complaint' THEN p.mobile_number END AS complainant_mobile,CASE WHEN r.module_key='complaint' THEN p.residential_address END AS complainant_address,CASE WHEN r.module_key='complaint' THEN p.locality END AS complainant_locality,CASE WHEN r.module_key='complaint' THEN p.district END AS complainant_district,CASE WHEN r.module_key='complaint' THEN p.state END AS complainant_state,CASE WHEN r.module_key='complaint' THEN p.pin_code END AS complainant_pin FROM civic_records r JOIN users u ON u.user_id=r.owner_id LEFT JOIN citizen_profiles p ON p.user_id=u.user_id WHERE r.module_key=$1 AND (r.department_id=$2 OR r.department_id IS NULL) AND NOT EXISTS (SELECT 1 FROM official_complaint_dismissals d WHERE r.module_key='complaint' AND d.record_id=r.record_id AND d.official_id=$3) ORDER BY r.created_at DESC LIMIT 100`,[moduleKey.data,actor.department_id,actor.user_id]);
  return res.json({records:rows.rows});
});
app.post('/api/civic', async (req,res) => {
  const actor=await activeActor(req); if(!actor) return fail(res,401,'unauthenticated');
  const parsed=z.object({module:z.enum(civicModules),title:z.string().trim().min(4).max(160),description:z.string().trim().max(3000).default(''),payload:z.record(z.string(),z.unknown()).default({})}).safeParse(req.body);
  if(!parsed.success) return fail(res,400,'invalid_input');
  const governmentModules=['publicpulse','impactmap'];
  if((actor.role==='CITIZEN'&&!['complaint','publicvoice'].includes(parsed.data.module))||(actor.role!=='CITIZEN'&&!governmentModules.includes(parsed.data.module))) return fail(res,403,'forbidden');
  let status='SUBMITTED';
  if(parsed.data.module==='impactmap') { const p=parsed.data.payload; if(!Array.isArray(p.roadIds)||p.roadIds.length<1||p.roadIds.some(id=>typeof id!=='string'||!/^r([1-9]|1[0-9]|2[01])$/.test(id))||typeof p.startDate!=='string'||typeof p.endDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(p.startDate)||!/^\d{4}-\d{2}-\d{2}$/.test(p.endDate)||p.startDate>p.endDate||typeof p.fullClosure!=='boolean') return fail(res,400,'invalid_input'); }
  if(parsed.data.module==='publicpulse') { const p=parsed.data.payload; if(typeof p.budget!=='number'||!Number.isFinite(p.budget)||p.budget<0||typeof p.progress!=='number'||!Number.isInteger(p.progress)||p.progress<0||p.progress>100||typeof p.milestone!=='string'||p.milestone.length>200||(p.expenditure!==undefined&&(typeof p.expenditure!=='number'||!Number.isFinite(p.expenditure)||p.expenditure<0||p.expenditure>p.budget))) return fail(res,400,'invalid_input'); }
  if(parsed.data.module==='publicvoice'&&(typeof parsed.data.payload.category!=='string'||parsed.data.payload.category.length>80)) return fail(res,400,'invalid_input');
  if(parsed.data.module==='publicvoice')parsed.data.payload={...parsed.data.payload,category:classifyFeedback(`${parsed.data.title} ${parsed.data.description}`)};
  if(parsed.data.module==='complaint'&&parsed.data.payload.photos!==undefined){
    const photos=parsed.data.payload.photos;
    if(actor.role!=='CITIZEN'||!Array.isArray(photos)||photos.length>3||photos.some(photo=>{if(!photo||typeof photo!=='object')return true;const p=photo as Record<string,unknown>;if(typeof p.name!=='string'||p.name.length>200||typeof p.type!=='string'||!['image/jpeg','image/png','image/webp'].includes(p.type)||typeof p.dataUrl!=='string'||typeof p.size!=='number'||!Number.isInteger(p.size)||p.size<1||p.size>2*1024*1024)return true;const match=p.dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/);if(!match||match[1]!==p.type)return true;const bytes=Buffer.from(match[2],'base64');if(bytes.length!==p.size)return true;return p.type==='image/png'?!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):p.type==='image/jpeg'?!bytes.subarray(0,3).equals(Buffer.from([255,216,255])):bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP';}))return fail(res,400,'invalid_input');
  }
  const result=await pool.query(`INSERT INTO civic_records(module_key,owner_id,department_id,title,description,status,payload) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING record_id,status`,[parsed.data.module,actor.user_id,actor.department_id,parsed.data.title,parsed.data.description,status,JSON.stringify(parsed.data.payload)]);
  const row=result.rows[0];
  if(actor.role==='CITIZEN') {
    const staff=await pool.query(`SELECT user_id FROM users WHERE ($1::uuid IS NULL OR department_id=$1 OR role='SYSTEM_ADMIN') AND role IN ('DEPARTMENT_ADMIN','SYSTEM_ADMIN') AND account_status='ACTIVE'`,[actor.department_id]);
    for(const staffer of staff.rows) await pool.query('INSERT INTO civic_notifications(recipient_id,record_id,title,body) VALUES($1,$2,$3,$4)',[staffer.user_id,row.record_id,'New citizen submission',parsed.data.title]);
  }
  return res.status(201).json({record:row});
});
app.post('/api/civic/:id/dismiss',async(req,res)=>{
  const actor=await activeActor(req);if(!actor)return fail(res,401,'unauthenticated');if(actor.role==='CITIZEN')return fail(res,403,'forbidden');
  const parsed=z.object({decision:z.enum(['RESOLVED','REJECTED']),note:z.string().trim().max(1000).default('')}).safeParse(req.body);if(!parsed.success||parsed.data.decision==='REJECTED'&&parsed.data.note.length<4)return fail(res,400,'invalid_input');
  const client=await pool.connect();try{await client.query('BEGIN');
    const record=await client.query(`SELECT record_id,owner_id,title FROM civic_records WHERE record_id=$1 AND module_key='complaint' AND (department_id=$2 OR department_id IS NULL)`,[req.params.id,actor.department_id]);if(!record.rowCount){await client.query('ROLLBACK');return fail(res,404,'not_found');}
    await client.query(`INSERT INTO official_complaint_dismissals(official_id,record_id,decision) VALUES($1,$2,$3) ON CONFLICT(official_id,record_id) DO UPDATE SET decision=excluded.decision,dismissed_at=now()`,[actor.user_id,req.params.id,parsed.data.decision]);
    await client.query(`INSERT INTO civic_audit_log(actor_id,record_id,action,details) VALUES($1,$2,'LOCAL_DISMISSAL',$3)`,[actor.user_id,req.params.id,JSON.stringify(parsed.data)]);
    if(parsed.data.decision==='REJECTED')await client.query(`INSERT INTO civic_notifications(recipient_id,record_id,title,body) VALUES($1,$2,'Complaint rejection explanation',$3)`,[record.rows[0].owner_id,req.params.id,`${record.rows[0].title}: ${parsed.data.note}`]);
      await client.query('COMMIT');return res.json({dismissed:true});
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
});
app.patch('/api/civic/:id/status', async (req,res) => {
  const actor=await activeActor(req); if(!actor) return fail(res,401,'unauthenticated');
  if(actor.role==='CITIZEN') return fail(res,403,'forbidden');
  const parsed=z.object({status:z.enum(['UNDER_REVIEW','CONSIDERED','APPROVED','ACCEPTED','PUBLISHED','IN_PROGRESS','RESOLVED','REJECTED','CLOSED']),note:z.string().max(1000).default('')}).safeParse(req.body);
  if(!parsed.success||parsed.data.status==='REJECTED'&&parsed.data.note.trim().length<4) return fail(res,400,'invalid_input');
  const client=await pool.connect();
   try { await client.query('BEGIN'); const updated=await client.query(`UPDATE civic_records SET status=$1,payload=CASE WHEN $4<>'' THEN payload||jsonb_build_object('decisionNote',$4) ELSE payload END,updated_at=now() WHERE record_id=$2 AND (department_id=$3 OR department_id IS NULL) AND module_key IN ('publicpulse','impactmap','publicvoice','complaint') AND (($1='UNDER_REVIEW' AND module_key='publicvoice' AND status='SUBMITTED') OR ($1='CONSIDERED' AND module_key='publicvoice' AND status='UNDER_REVIEW') OR ($1='ACCEPTED' AND module_key='publicvoice' AND status='CONSIDERED' AND length($4)>0) OR ($1='APPROVED' AND module_key<>'publicvoice' AND status IN ('SUBMITTED','UNDER_REVIEW')) OR ($1='PUBLISHED' AND status='APPROVED' AND module_key IN ('impactmap','publicpulse')) OR ($1='IN_PROGRESS' AND status='APPROVED' AND module_key='complaint') OR ($1='RESOLVED' AND status='IN_PROGRESS' AND module_key='complaint') OR ($1='REJECTED' AND ((module_key='publicvoice' AND status='CONSIDERED' AND length($4)>0) OR (module_key<>'publicvoice' AND status IN ('SUBMITTED','UNDER_REVIEW','APPROVED'))))) RETURNING record_id,owner_id,title,status,module_key`,[parsed.data.status,req.params.id,actor.department_id,parsed.data.note]); if(!updated.rowCount){await client.query('ROLLBACK');return fail(res,404,'not_found_or_invalid_transition');} const r=updated.rows[0]; await client.query('INSERT INTO civic_audit_log(actor_id,record_id,action,details) VALUES($1,$2,$3,$4)',[actor.user_id,r.record_id,parsed.data.status,JSON.stringify({note:parsed.data.note})]); if(r.module_key==='impactmap'&&parsed.data.status==='PUBLISHED') await client.query(`INSERT INTO civic_notifications(recipient_id,record_id,title,body) SELECT user_id,$1,'Locality disruption advisory',$2 FROM users WHERE role='CITIZEN' AND account_status='ACTIVE'`,[r.record_id,`${r.title}: simulated closure published`]); else await client.query('INSERT INTO civic_notifications(recipient_id,record_id,title,body) VALUES($1,$2,$3,$4)',[r.owner_id,r.record_id,'Submission update',parsed.data.status==='REJECTED'?`${r.title}: rejected. ${parsed.data.note.trim()}`:`${r.title}: ${parsed.data.status}`]); await client.query('COMMIT'); return res.json({record:r}); } catch(error){await client.query('ROLLBACK');throw error;} finally{client.release();}
});
app.patch('/api/civic/:id/project-progress',async(req,res)=>{const actor=await activeActor(req);if(!actor)return fail(res,401,'unauthenticated');if(actor.role==='CITIZEN')return fail(res,403,'forbidden');const parsed=z.object({progress:z.number().int().min(0).max(100),budget:z.number().finite().min(0),expenditure:z.number().finite().min(0),milestone:z.string().trim().min(1).max(200),delayReason:z.string().max(500).default(''),revisedEndDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()}).safeParse(req.body);if(!parsed.success||parsed.data.expenditure>parsed.data.budget)return fail(res,400,'invalid_input');const client=await pool.connect();try{await client.query('BEGIN');const update=await client.query(`UPDATE civic_records SET payload=payload||$1::jsonb,updated_at=now() WHERE record_id=$2 AND module_key='publicpulse' AND status IN ('APPROVED','PUBLISHED') AND department_id=$3 RETURNING record_id,owner_id,title,payload,status`,[JSON.stringify(parsed.data),req.params.id,actor.department_id]);if(!update.rowCount){await client.query('ROLLBACK');return fail(res,404,'not_found_or_invalid_transition');}const row=update.rows[0];await client.query('INSERT INTO civic_audit_log(actor_id,record_id,action,details) VALUES($1,$2,$3,$4)',[actor.user_id,row.record_id,'PROJECT_PROGRESS_UPDATED',JSON.stringify({progress:parsed.data.progress,milestone:parsed.data.milestone,delayReason:parsed.data.delayReason})]);await client.query(`INSERT INTO civic_notifications(recipient_id,record_id,title,body) SELECT user_id,$1,'Public project update',$2 FROM users WHERE role='CITIZEN' AND account_status='ACTIVE'`,[row.record_id,`${row.title}: progress updated to ${parsed.data.progress}%`]);await client.query('COMMIT');return res.json({record:row});return res.json({record:row});}catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}});
app.get('/api/notifications',async(req,res)=>{const actor=await activeActor(req);if(!actor)return fail(res,401,'unauthenticated');const rows=await pool.query('SELECT notification_id,record_id,title,body,read_at,created_at FROM civic_notifications WHERE recipient_id=$1 ORDER BY created_at DESC LIMIT 50',[actor.user_id]);return res.json({notifications:rows.rows});});
app.post('/api/notifications/read-all',async(req,res)=>{const actor=await activeActor(req);if(!actor)return fail(res,401,'unauthenticated');const result=await pool.query('UPDATE civic_notifications SET read_at=now() WHERE recipient_id=$1 AND read_at IS NULL',[actor.user_id]);return res.json({ok:true,updated:result.rowCount??0});});
app.post('/api/notifications/:id/read',async(req,res)=>{const actor=await activeActor(req);if(!actor)return fail(res,401,'unauthenticated');await pool.query('UPDATE civic_notifications SET read_at=now() WHERE notification_id=$1 AND recipient_id=$2',[req.params.id,actor.user_id]);return res.json({ok:true});});


if (isProduction) {
  const webRoot = resolve(process.cwd(), 'dist');
  app.use(express.static(webRoot, { index: false }));
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
      res.sendFile(resolve(webRoot, 'index.html'), (error) => { if (error) next(error); });
      return;
    }
    next();
  });
}

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled API error:', error instanceof Error ? error.message : 'unknown error');
  if (!res.headersSent) return fail(res, 500, 'generic');
});

app.listen(port, () => console.log(`JANASETU API listening on port ${port}`));
