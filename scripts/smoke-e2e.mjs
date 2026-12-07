import 'dotenv/config';
import assert from 'node:assert/strict';
import pg from 'pg';
const origin = process.env.E2E_ORIGIN ?? 'http://localhost:4000';
const testDbUrl = new URL(process.env.DATABASE_URL);
if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(testDbUrl.hostname.toLowerCase())) throw new Error('E2E cleanup is restricted to the local JANASETU database.');
const testDb = new pg.Pool({ connectionString: process.env.DATABASE_URL });
await testDb.query("DELETE FROM civic_records WHERE module_key='complaint' AND title='Integration test streetlight' AND description='Test-only complaint'");
async function post(path, body, cookie, csrf) {
  return fetch(origin + path, {method:'POST', headers:{'content-type':'application/json','x-csrf-token':csrf,cookie},body:JSON.stringify(body)});
}
async function session() {
  const response = await fetch(origin + '/api/csrf');
  assert.equal(response.status, 200);
  return {cookie:response.headers.get('set-cookie').split(';')[0], csrf:(await response.json()).token};
}
async function login(email,password,role) {
  const anonymous = await session();
  const response = await post('/api/auth/login',{email,password,role,preferredLanguage:'en'},anonymous.cookie,anonymous.csrf);
  assert.equal(response.status,200);
  const {user} = await response.json();
  assert.equal(user.role, role);
  assert.equal(user.email, email);
  const cookie = response.headers.get('set-cookie').split(';')[0];
  assert.notEqual(cookie,anonymous.cookie);
  const me = await fetch(origin+'/api/auth/me',{headers:{cookie}});
  assert.equal(me.status,200);
  assert.equal((await me.json()).user.id,user.id);
  const csrf = (await fetch(origin+'/api/csrf',{headers:{cookie}}).then(r=>r.json())).token;
  return {cookie,csrf,user};
}
const registrationSession=await session();
const email=`citizen-${Date.now()}@example.test`;
const password='CitizenTest!2026';
const registration={fullName:'Mira Integration',dateOfBirth:'1995-04-10',gender:'PREFER_NOT_TO_SAY',mobileNumber:'9876543210',address:'4 Test Lane',locality:'Demo Nagar',district:'Bengaluru Urban',state:'Karnataka',pinCode:'560001',email,password,confirmPassword:password,privacy:true,preferredLanguage:'en'};
const register=await post('/api/auth/register',registration,registrationSession.cookie,registrationSession.csrf);assert.equal(register.status,201,await register.text());
const wrongLogin=await post('/api/auth/login',{email,password:'Incorrect!2026',role:'CITIZEN',preferredLanguage:'en'},registrationSession.cookie,registrationSession.csrf);assert.equal(wrongLogin.status,401);
const {cookie,csrf}=await login(email,password,'CITIZEN');
for(const removedModule of ['crossroad','accessable']){const response=await post('/api/civic',{module:removedModule,title:'Removed module probe',description:'Must not be accepted.',payload:{}},cookie,csrf);assert.equal(response.status,400);}
const denied=await post('/api/auth/login',{email,password,role:'GOVERNMENT'},registrationSession.cookie,registrationSession.csrf);
assert.equal(denied.status,401);
if(process.env.CITIZEN_EMAIL&&process.env.CITIZEN_PASSWORD){const suppliedCitizen=await login(process.env.CITIZEN_EMAIL,process.env.CITIZEN_PASSWORD,'CITIZEN');assert.equal(suppliedCitizen.user.role,'CITIZEN');const signedOut=await post('/api/auth/logout',{},suppliedCitizen.cookie,suppliedCitizen.csrf);assert.equal(signedOut.status,204);}
const complaint=await post('/api/civic',{module:'complaint',title:'Integration test streetlight',description:'Test-only complaint',payload:{}},cookie,csrf);const complaintText=await complaint.text();assert.equal(complaint.status,201,complaintText);const complaintId=JSON.parse(complaintText).record.record_id;
const forbidden=await fetch(origin+`/api/civic/${complaintId}/status`,{method:'PATCH',headers:{'content-type':'application/json','x-csrf-token':csrf,cookie},body:JSON.stringify({status:'APPROVED'})});assert.equal(forbidden.status,403);
await testDb.query('DELETE FROM civic_records WHERE record_id=$1 AND module_key=\'complaint\'', [complaintId]);
assert.equal((await fetch(origin+'/api/profile',{headers:{cookie}})).status,200);
const feedback=await post('/api/civic',{module:'publicvoice',title:'Safer school crossing',description:'Please add a protected crossing to improve road safety near the school.',payload:{category:'other'}},cookie,csrf);assert.equal(feedback.status,201,await feedback.clone().text());const feedbackRecords=await fetch(origin+'/api/civic?module=publicvoice',{headers:{cookie}}).then(r=>r.json());const feedbackRecord=feedbackRecords.records.find(row=>row.title==='Safer school crossing');assert.equal(feedbackRecord.payload.category,'road_safety');
const {cookie:govCookie,csrf:govCsrf}=await login('official@example.test',process.env.DEMO_GOV_PASSWORD,'GOVERNMENT');
for(const status of ['UNDER_REVIEW','CONSIDERED']){const result=await fetch(origin+`/api/civic/${feedbackRecord.record_id}/status`,{method:'PATCH',headers:{'content-type':'application/json','x-csrf-token':govCsrf,cookie:govCookie},body:JSON.stringify({status})});assert.equal(result.status,200,await result.clone().text());}
const feedbackDecision=await fetch(origin+`/api/civic/${feedbackRecord.record_id}/status`,{method:'PATCH',headers:{'content-type':'application/json','x-csrf-token':govCsrf,cookie:govCookie},body:JSON.stringify({status:'ACCEPTED',note:'The protected crossing is included in the revised plan.'})});assert.equal(feedbackDecision.status,200,await feedbackDecision.clone().text());const tracked=await fetch(origin+'/api/civic?module=publicvoice',{headers:{cookie}}).then(r=>r.json());const trackedFeedback=tracked.records.find(row=>row.record_id===feedbackRecord.record_id);assert.equal(trackedFeedback.status,'ACCEPTED');assert.match(trackedFeedback.payload.decisionNote,/revised plan/);
const pulse=await post('/api/civic',{module:'publicpulse',title:'E2E school accessibility works',description:'Progress update integration test.',payload:{budget:10000,expenditure:3000,milestone:'Foundation',progress:25,startDate:'2026-12-01',endDate:'2027-03-01'}},govCookie,govCsrf);assert.equal(pulse.status,201,await pulse.clone().text());const pulseId=(await pulse.json()).record.record_id;
for(const status of ['APPROVED','PUBLISHED']){const result=await fetch(origin+`/api/civic/${pulseId}/status`,{method:'PATCH',headers:{'content-type':'application/json','x-csrf-token':govCsrf,cookie:govCookie},body:JSON.stringify({status})});assert.equal(result.status,200,await result.clone().text());}
const unauthorizedProgress=await fetch(origin+`/api/civic/${pulseId}/project-progress`,{method:'PATCH',headers:{'content-type':'application/json','x-csrf-token':csrf,cookie},body:JSON.stringify({progress:50,budget:10000,expenditure:4000,milestone:'Roof',delayReason:''})});assert.equal(unauthorizedProgress.status,403);
const progressUpdate=await fetch(origin+`/api/civic/${pulseId}/project-progress`,{method:'PATCH',headers:{'content-type':'application/json','x-csrf-token':govCsrf,cookie:govCookie},body:JSON.stringify({progress:50,budget:10000,expenditure:4000,milestone:'Roof',delayReason:''})});assert.equal(progressUpdate.status,200,await progressUpdate.clone().text());const visibleProjects=await fetch(origin+'/api/civic?module=publicpulse',{headers:{cookie}}).then(r=>r.json());assert.equal(visibleProjects.records.find(row=>row.record_id===pulseId).payload.progress,50);
const owner=process.env.GOV_EMAIL&&process.env.GOV_PASSWORD?await login(process.env.GOV_EMAIL,process.env.GOV_PASSWORD,'GOVERNMENT'):null;
if(owner){
 const announce=await post('/api/interdepartment/messages',{postingDepartment:'Water Department',workDepartment:'Communication Department',area:'Demo Nagar Block 4',title:'E2E water line work notice',body:'Valve maintenance is scheduled in the listed area.'},govCookie,govCsrf);assert.equal(announce.status,201,await announce.clone().text());const announcement=(await announce.json()).message;
 const otherFeed=await fetch(origin+'/api/interdepartment/messages',{headers:{cookie:owner.cookie}});assert.equal(otherFeed.status,200);assert.ok((await otherFeed.json()).messages.some(row=>row.message_id===announcement.message_id));
 const reply=await post(`/api/interdepartment/messages/${announcement.message_id}/replies`,{department:'Communication Department',body:'Public notice will be shared with residents.'},owner.cookie,owner.csrf);assert.equal(reply.status,201,await reply.clone().text());const feedAfterReply=await fetch(origin+'/api/interdepartment/messages',{headers:{cookie:govCookie}}).then(r=>r.json());assert.equal(feedAfterReply.messages.find(row=>row.message_id===announcement.message_id).replies.length,1);
 assert.equal((await fetch(origin+'/api/interdepartment/messages',{headers:{cookie}})).status,403);
 const meetingDate=new Date(Date.now()+8*86400000).toISOString().slice(0,10),meetingDay=new Date(`${meetingDate}T00:00:00Z`).toLocaleDateString('en-US',{weekday:'long',timeZone:'UTC'});
 const meetingResponse=await post('/api/public-meetings',{title:'E2E neighborhood planning meeting',description:'Review upcoming water and road maintenance in the community.',date:meetingDate,dayOfWeek:meetingDay,participatingDepartments:'Water Department, Public Services'},owner.cookie,owner.csrf);assert.equal(meetingResponse.status,201,await meetingResponse.clone().text());const meeting=(await meetingResponse.json()).meeting;
 assert.equal((await post('/api/public-meetings',{title:'Citizen meeting injection',description:'Citizens cannot publish official meetings.',date:meetingDate,dayOfWeek:meetingDay,participatingDepartments:'Other'},cookie,csrf)).status,403);
 const citizenMeetings=await fetch(origin+'/api/public-meetings',{headers:{cookie}}).then(r=>r.json());assert.ok(citizenMeetings.meetings.some(row=>row.meeting_id===meeting.meeting_id));
 const firstRegistration=await post(`/api/public-meetings/${meeting.meeting_id}/register`,{},cookie,csrf);assert.equal(firstRegistration.status,200,await firstRegistration.clone().text());assert.equal((await firstRegistration.json()).registration_count,1);
 const duplicateRegistration=await post(`/api/public-meetings/${meeting.meeting_id}/register`,{},cookie,csrf);assert.equal((await duplicateRegistration.json()).registration_count,1);
 const governmentMeetings=await fetch(origin+'/api/public-meetings',{headers:{cookie:owner.cookie}}).then(r=>r.json());assert.equal(governmentMeetings.meetings.find(row=>row.meeting_id===meeting.meeting_id).registration_count,1);
 assert.equal((await fetch(origin+'/api/resources',{headers:{cookie:owner.cookie}})).status,404);
}
for(const status of ['APPROVED','IN_PROGRESS','RESOLVED']){const result=await fetch(origin+`/api/civic/${complaintId}/status`,{method:'PATCH',headers:{'content-type':'application/json','x-csrf-token':govCsrf,cookie:govCookie},body:JSON.stringify({status,note:'Reviewed in E2E'})});assert.equal(result.status,200,await result.text());}
const disruption=await post('/api/civic',{module:'impactmap',title:'E2E road advisory',description:'Simulated test only',payload:{roadIds:['r2'],startDate:'2026-12-10',endDate:'2026-12-20',fullClosure:true,fictional:true}},govCookie,govCsrf);const disruptionText=await disruption.text();assert.equal(disruption.status,201,disruptionText);const disruptionId=JSON.parse(disruptionText).record.record_id;
for(const status of ['APPROVED','PUBLISHED']){const result=await fetch(origin+`/api/civic/${disruptionId}/status`,{method:'PATCH',headers:{'content-type':'application/json','x-csrf-token':govCsrf,cookie:govCookie},body:JSON.stringify({status,note:'E2E'})});assert.equal(result.status,200,await result.text());}
const notifications=await fetch(origin+'/api/notifications',{headers:{cookie}}).then(r=>r.json());assert.ok(notifications.notifications.some(n=>n.record_id===disruptionId));
const logout=await post('/api/auth/logout',{},cookie,csrf);
assert.equal(logout.status,204);
assert.equal((await fetch(origin+'/api/auth/me',{headers:{cookie}})).status,401);
console.log('Passed auth and role checks, Infrastructure project progress, public meeting creation/registration counts, government interdepartmental announcements/replies, ImpactMap publishing, notifications, and ResourceRelay removal.');
await testDb.end();
