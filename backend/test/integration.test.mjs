import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import Database from 'better-sqlite3';
import bcrypt from 'bcrypt';
import {NestFactory} from '@nestjs/core';
import {DataSource} from 'typeorm';
import {JwtService} from '@nestjs/jwt';
import cookieParser from 'cookie-parser';
import {initializeDatabase} from '../../scripts/init-db.mjs';
import {degreeProgress} from '../../frontend/src/utils/academicRules.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'amp-tests-'));
process.env.DB_PATH=path.join(temp,'test.db');
process.env.UPLOAD_DIR=path.join(temp,'uploads');
process.env.JWT_SECRET='integration-only-secret-not-for-deployment';
initializeDatabase(process.env.DB_PATH,{demo:false});
const {AppModule}=await import('../dist/app.module.js');
const {ApiErrorFilter}=await import('../dist/common/api-error.filter.js');
const {EnrollmentService}=await import('../dist/enrollment/enrollment.service.js');
const {utcDateTime}=await import('../dist/common/validation.js');
let app,source,db,base,staff,otherStaff,sequence=0;
const hash=bcrypt.hashSync('Demo-pass-123!',4);
const jwt=new JwtService({secret:process.env.JWT_SECRET});
const run=(sql,...args)=>db.prepare(sql).run(...args);
const one=(sql,...args)=>db.prepare(sql).get(...args);
const cookie=u=>'amp_access_token='+jwt.sign({User_ID:u.uid});
function user(role='Student') {
 const n=++sequence;
 const uid=Number(run('INSERT INTO Users(Name,HKID,DOB,Email,Entry_DT,DID) VALUES(?,?,?,?,?,1)',`Test Person ${n}`,`TEST-${n}`,'2003-01-01',`test${n}@example.test`,'2024-09-01').lastInsertRowid);
 run('INSERT INTO Accounts VALUES(?,?,?)',`test${n}`,hash,uid);
 const id=Number(run(role==='Staff'?'INSERT INTO Staffs(User_ID) VALUES(?)':'INSERT INTO Students(User_ID) VALUES(?)',uid).lastInsertRowid);
 if(role==='Student')run("INSERT INTO Programme_Major_Enrollments VALUES(?,'TEST-CS',CURRENT_DATE,'ENROLLED')",id);
 return {uid,id,role,username:`test${n}`};
}
function ticket(u,from='2020-01-01 00:00:00',to='2099-01-01 00:00:00') {run('INSERT INTO Time_Tickets(From_DT,To_DT,Holder_Student_ID,Issued_DT,Issued_Staff_ID) VALUES(?,?,?,CURRENT_TIMESTAMP,?)',from,to,u.id,staff.id);}
function enroll(u,codes,grade=null){for(const code of codes)run('INSERT INTO Course_Enrollments VALUES(?,?,CURRENT_DATE,?)',u.id,code,grade);}
async function api(url,u,body,method=body===undefined?'GET':'POST') {
 const response=await fetch(base+url,{method,headers:{...(u?{Cookie:cookie(u)}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 const text=await response.text();let data;try{data=JSON.parse(text);}catch{data=text;}
 return {status:response.status,data,headers:response.headers};
}
async function rejected(promise,status) {const r=await promise;assert.equal(r.status,status,JSON.stringify(r.data));assert.equal(r.data.success,false);return r;}
const reg=(u,register=[],deregister=[])=>api('/enrollment/enroll-courses',u,{register,deregister});
const codes=['T01','T02','T03','T04','T05','T06','T07','T08'];

before(async()=>{
 app=await NestFactory.create(AppModule,{logger:false});app.use(cookieParser());app.setGlobalPrefix('api');app.useGlobalFilters(new ApiErrorFilter());await app.listen(0,'127.0.0.1');
 base=(await app.getUrl())+'/api';source=app.get(DataSource);db=source.driver.databaseConnection;
 run("INSERT INTO Departments(DID,Name) VALUES(1,'Test Department')");staff=user('Staff');otherStaff=user('Staff');
 run("INSERT INTO Programmes VALUES('TEST-CS','Test Programme',24,'ACTIVE',1)");run("INSERT INTO Major_Programmes VALUES('TEST-CS',4,6,'BSc')");
 for(const code of [...codes,'HEAVY','INACTIVE','FOREIGN']) {
  run('INSERT INTO Courses(Course_Code,Name,Credits,Status,Created_DT,Offered_DID) VALUES(?,?,?,?,CURRENT_DATE,1)',code,`Test course ${code}`,code==='HEAVY'?4:3,code==='INACTIVE'?'INACTIVE':'ACTIVE');
  if(code!=='FOREIGN')run("INSERT INTO Major_Programmes_Courses VALUES('TEST-CS',?)",code);
  run('INSERT INTO Teach VALUES(?,?)',staff.id,code);
 }
});
after(async()=>{if(app)await app.close();if(source?.isInitialized)await source.destroy();fs.rmSync(temp,{recursive:true,force:true});});

test('Unauthenticated requests fail and student management access is denied',async()=>{
 await rejected(api('/profile/students'),401);const u=user();
 for(const [url,body,method] of [['/profile/students',undefined,'GET'],['/auth/list-accounts',undefined,'GET'],['/profile/students/'+u.id,{Name:'Forged'},'PUT'],['/timeticket/issue',{},'POST'],['/teach/release-grades',{},'POST'],['/course/create',{},'POST'],['/request/process-overload',{},'POST']]) {
  const r=await api(url,u,body,method);assert.equal(r.status,403,url+JSON.stringify(r.data));
 }
});
test('Role is loaded from database, not a forged role claim in a signed session',async()=>{
 const u=user();const token=jwt.sign({User_ID:u.uid,UserType:'Staff'});
 const r=await fetch(base+'/profile/students',{headers:{Cookie:'amp_access_token='+token}});assert.equal(r.status,403);
});
test('Real login sets HttpOnly SameSite cookie and never returns hash or token',async()=>{
 const u=user();const r=await api('/auth/login',null,{username:u.username,password:'Demo-pass-123!'});assert.equal(r.data.success,true);assert.match(r.headers.get('set-cookie'),/HttpOnly/);assert.match(r.headers.get('set-cookie'),/SameSite=Lax/);assert.equal(r.data.token,undefined);assert.doesNotMatch(JSON.stringify(r.data),/PasswordHash|\$2b\$/);
 const list=await api('/auth/list-accounts',staff);assert.equal(list.data.success,true);assert.doesNotMatch(JSON.stringify(list.data),/PasswordHash|\$2b\$/);
});
test('Staff searches and edits the intended student; changes persist',async()=>{
 const u=user();const found=await api('/profile/students?q='+u.username,staff);assert.deepEqual(found.data.students.map(s=>s.Student_ID),[u.id]);
 const r=await api('/profile/students/'+u.id,staff,{Name:'Edited Student',Gender:'Female',Email:'edited@example.test',DID:null},'PUT');assert.equal(r.status,200,JSON.stringify(r.data));assert.equal(r.data.profile.Name,'Edited Student');
 assert.equal((await api('/profile/student',u)).data.profile.Name,'Edited Student');assert.equal(one('SELECT Name FROM Users WHERE User_ID=?',staff.uid).Name.startsWith('Test Person'),true);
});
test('Profile rejects privilege fields, invalid dates, missing students and duplicate email atomically',async()=>{
 const a=user(),b=user();for(const input of [{User_ID:b.uid},{CGPA:4.3},{DOB:'2024-02-30'},{DID:99999},{Email:'bad'}])await rejected(api('/profile/students/'+a.id,staff,input,'PUT'),400);
 await rejected(api('/profile/students/99999',staff),404);
 const old=one('SELECT Name,Email FROM Users WHERE User_ID=?',a.uid);await rejected(api('/profile/students/'+a.id,staff,{Name:'Must roll back',Email:one('SELECT Email FROM Users WHERE User_ID=?',b.uid).Email},'PUT'),409);assert.deepEqual(one('SELECT Name,Email FROM Users WHERE User_ID=?',a.uid),old);
});
test('Student own-profile editing remains isolated to the authenticated user',async()=>{
 const a=user(),b=user();const p=(await api('/profile/student',a)).data.profile;const other=one('SELECT * FROM Users WHERE User_ID=?',b.uid);
 assert.equal((await api('/profile/student',a,{...p,User_ID:b.uid,Name:'Own edit',Gender:'Female'},'PUT')).status,200);
 assert.equal(one('SELECT Name FROM Users WHERE User_ID=?',a.uid).Name,'Own edit');assert.deepEqual(one('SELECT * FROM Users WHERE User_ID=?',b.uid),other);
});
test('Staff own profile updates include gender without shifted SQL parameters',async()=>{
 const p=(await api('/profile/staff',staff)).data.profile;const r=await api('/profile/staff',staff,{...p,Gender:'Female',Phone_No:'12345678'},'PUT');assert.equal(r.status,200);assert.equal(r.data.profile.Gender,'Female');assert.equal(r.data.profile.Phone_No,'12345678');
});
test('Timezone conversion, invalid calendar values, and zone-less times are handled',()=>{
 assert.equal(utcDateTime('2026-12-01T00:30:00+08:00'),'2026-11-30 16:30:00');
 for(const v of ['2026-02-30T01:00:00Z','2026-01-01T24:00:00Z','2026-01-01T01:00','bad'])assert.throws(()=>utcDateTime(v));
});
test('Issuing tickets validates the full batch and rolls back earlier inserts',async()=>{
 const u=user();const body={student_ids:[u.id,99999],from_date_time:'2026-12-01T00:00:00+08:00',to_date_time:'2026-12-01T01:00:00+08:00'};
 await rejected(api('/timeticket/issue',staff,body),404);assert.equal(one('SELECT COUNT(*) n FROM Time_Tickets WHERE Holder_Student_ID=?',u.id).n,0);
 const r=await api('/timeticket/issue',staff,{...body,student_ids:[u.id]});assert.equal(r.data.issuedCount,1);assert.equal(one('SELECT From_DT FROM Time_Tickets WHERE Holder_Student_ID=?',u.id).From_DT,'2026-11-30 16:00:00');
 await rejected(api('/timeticket/issue',staff,{...body,student_ids:[u.id],to_date_time:body.from_date_time}),400);
});
test('No ticket, expired ticket and not-yet-started ticket reject registration',async()=>{
 for(const mode of ['absent','expired','future']){const u=user();if(mode==='expired')ticket(u,'2000-01-01 00:00:00','2001-01-01 00:00:00');if(mode==='future')ticket(u,'2098-01-01 00:00:00','2099-01-01 00:00:00');await rejected(reg(u,['T01']),400);assert.equal(one('SELECT COUNT(*) n FROM Course_Enrollments WHERE Student_ID=?',u.id).n,0);}
});
test('Registration window includes start and excludes end at a UTC day boundary',async()=>{
 const u=user();ticket(u,'2030-01-01 23:59:59','2030-01-02 00:00:00');const RealDate=globalThis.Date;
 try{let now='2030-01-01T23:59:59Z';globalThis.Date=class extends RealDate{constructor(...a){super(...(a.length?a:[now]));}static now(){return new RealDate(now).getTime();}};
  const service=app.get(EnrollmentService);assert.equal((await service.enrollCourses({User_ID:u.uid},[],[])).success,true);now='2030-01-02T00:00:00Z';await assert.rejects(service.enrollCourses({User_ID:u.uid},[],[]),/No active/);
 }finally{globalThis.Date=RealDate;}
});
test('18 credits accepted; 21 without approval rejected without partial enrollment',async()=>{
 const u=user();ticket(u);assert.equal((await reg(u,codes.slice(0,6))).data.credits,18);await rejected(reg(u,['T07']),400);assert.equal(one('SELECT COUNT(*) n FROM Course_Enrollments WHERE Student_ID=?',u.id).n,6);
});
test('Approved overload permits 21 but rejects 24 credits',async()=>{
 const u=user();ticket(u);run("INSERT INTO Credit_Overload_Requests(Reason,Status,Submit_DT,Process_DT,Submitted_Student_ID,Processed_Staff_ID) VALUES('Test','APPROVED',CURRENT_DATE,CURRENT_TIMESTAMP,?,?)",u.id,staff.id);
 assert.equal((await reg(u,codes.slice(0,7))).data.credits,21);await rejected(reg(u,['T08']),400);
});
test('Inactive, non-programme and withdrawn-programme courses are rejected',async()=>{
 const u=user();ticket(u);for(const code of ['INACTIVE','FOREIGN','MISSING'])await rejected(reg(u,[code]),400);
 run("UPDATE Programme_Major_Enrollments SET Status='WITHDRAWN' WHERE Student_ID=?",u.id);await rejected(reg(u,['T01']),400);
});
test('Duplicate codes, overlapping changes and already-enrolled courses are rejected',async()=>{
 const u=user();ticket(u);await rejected(reg(u,['T01','T01']),400);await rejected(reg(u,['T01'],['T01']),400);await reg(u,['T01']);await rejected(reg(u,['T01']),409);
});
test('A combined drop/add uses final credits and succeeds atomically',async()=>{
 const u=user();ticket(u);enroll(u,codes.slice(0,6));assert.equal((await reg(u,['T07'],['T01'])).data.credits,18);assert.equal(one('SELECT COUNT(*) n FROM Course_Enrollments WHERE Student_ID=?',u.id).n,6);assert.equal(one("SELECT 1 FROM Course_Enrollments WHERE Student_ID=? AND Course_Code='T01'",u.id),undefined);
});
test('Mid-write database failure restores dropped courses and rolls back added courses',async()=>{
 const u=user();ticket(u);enroll(u,['T01']);db.exec(`CREATE TRIGGER test_abort BEFORE INSERT ON Course_Enrollments WHEN NEW.Student_ID=${u.id} AND NEW.Course_Code='T03' BEGIN SELECT RAISE(ABORT,'Injected test failure'); END`);
 try{await rejected(reg(u,['T02','T03'],['T01']),409);assert.deepEqual(db.prepare('SELECT Course_Code FROM Course_Enrollments WHERE Student_ID=?').all(u.id),[{Course_Code:'T01'}]);}finally{db.exec('DROP TRIGGER test_abort');}
});
test('Concurrent registrations cannot bypass the credit limit',async()=>{
 const u=user();ticket(u);enroll(u,codes.slice(0,5));const outcomes=await Promise.all([reg(u,['T06']),reg(u,['T07'])]);assert.deepEqual(outcomes.map(r=>r.status).sort(),[201,400]);assert.equal(one('SELECT COUNT(*) n FROM Course_Enrollments WHERE Student_ID=?',u.id).n,6);
});
test('Grade batches validate enum, teaching assignment and enrollment before writes',async()=>{
 const u=user();enroll(u,['T01']);const body={course_code:'T01',grades:[{student_id:u.id,grade:'A'}]};
 await rejected(api('/teach/release-grades',otherStaff,body),403);await rejected(api('/teach/release-grades',staff,{...body,grades:[{student_id:u.id,grade:'X'}]}),400);
 await rejected(api('/teach/release-grades',staff,{...body,grades:[...body.grades,{student_id:99999,grade:'B'}]}),400);assert.equal(one("SELECT Grade FROM Course_Enrollments WHERE Student_ID=? AND Course_Code='T01'",u.id).Grade,null);
});
test('Published grades are immediately visible; weighted CGPA includes F as zero',async()=>{
 const u=user();enroll(u,['T01','HEAVY']);for(const [code,grade] of [['T01','A'],['HEAVY','F']])assert.equal((await api('/teach/release-grades',staff,{course_code:code,grades:[{student_id:u.id,grade}]})).data.success,true);
 const r=await api('/enrollment/my-enrolled-courses',u);assert.equal(r.data.cgpa,1.71);assert.deepEqual(r.data.courses.map(c=>c.Grade).sort(),['A','F']);
});
test('Published grade cannot be cleared, deregistered or invalidated by credit change',async()=>{
 const u=user();ticket(u);enroll(u,['T01'],'A');await rejected(reg(u,[],['T01']),400);
 await rejected(api('/teach/release-grades',staff,{course_code:'T01',grades:[{student_id:u.id,grade:null}]}),400);
 assert.throws(()=>run("DELETE FROM Course_Enrollments WHERE Student_ID=? AND Course_Code='T01'",u.id));assert.throws(()=>run("UPDATE Courses SET Credits=5 WHERE Course_Code='T01'"));assert.throws(()=>run("UPDATE Course_Enrollments SET Grade='X' WHERE Student_ID=?",u.id));
});
test('Failed and ungraded courses earn no graduation credits',()=>{
 const syllabus=[{Course_Code:'A',Credits:3},{Course_Code:'B',Credits:4},{Course_Code:'C',Credits:3}];const result=degreeProgress(syllabus,[{Course_Code:'A',Grade:'A'},{Course_Code:'B',Grade:'F'},{Course_Code:'C',Grade:null}]);assert.equal(result.totalEarnedCredits,3);assert.deepEqual(result.remainingSyllabusCourses.map(c=>c.Course_Code),['B']);
});
test('Multiple rejected overload requests retain history; pending duplicates and repeat decisions fail',async()=>{
 const u=user();for(let i=0;i<2;i++){
  assert.equal((await api('/request/submit-overload',u,{reason:'Test study plan'})).data.success,true);assert.equal((await api('/request/submit-overload',u,{reason:'Duplicate'})).data.success,false);
  const id=one("SELECT Request_ID FROM Credit_Overload_Requests WHERE Submitted_Student_ID=? AND Status='PENDING'",u.id).Request_ID;
  assert.equal((await api('/request/process-overload',staff,{requestId:id,status:'REJECTED'})).data.success,true);await rejected(api('/request/process-overload',staff,{requestId:id,status:'APPROVED'}),409);
 }assert.equal(one("SELECT COUNT(*) n FROM Credit_Overload_Requests WHERE Submitted_Student_ID=? AND Status='REJECTED'",u.id).n,2);
});
test('Mitigation requests require enrollment and allow a single pending-state decision',async()=>{
 const u=user();const body={assessmentDate:'2026-11-30',courseCode:'T02',reason:'Test medical absence'};await rejected(api('/request/submit-mitigation',u,body),400);enroll(u,['T02']);assert.equal((await api('/request/submit-mitigation',u,body)).data.success,true);
 const id=one('SELECT Request_ID FROM Mitigation_Requests WHERE Submitted_Student_ID=?',u.id).Request_ID;assert.equal((await api('/request/process-mitigation',staff,{requestId:id,status:'APPROVED'})).data.success,true);await rejected(api('/request/process-mitigation',staff,{requestId:id,status:'REJECTED'}),409);
});
test('Supporting documents require owner or Staff and cannot be read anonymously',async()=>{
 const owner=user(),other=user();fs.mkdirSync(path.join(process.env.UPLOAD_DIR,'overload'),{recursive:true});fs.writeFileSync(path.join(process.env.UPLOAD_DIR,'overload','proof.pdf'),'%PDF-test-fixture');
 run("INSERT INTO Credit_Overload_Requests(Reason,Submit_DT,Submitted_Student_ID,File_Path) VALUES('Test',CURRENT_DATE,?,'uploads/overload/proof.pdf')",owner.id);
 await rejected(api('/uploads/overload/proof.pdf'),401);await rejected(api('/uploads/overload/proof.pdf',other),403);assert.equal((await api('/uploads/overload/proof.pdf',owner)).status,200);assert.equal((await api('/uploads/overload/proof.pdf',staff)).status,200);
});
function restoreState() {
 const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all();
 return {
  // An absent AUTOINCREMENT counter and a zero counter both allocate ID 1 next.
  rows:Object.fromEntries(tables.map(({name})=>[name,db.prepare(`SELECT * FROM "${name.replaceAll('"','""')}"`).all().filter(row=>name!=='sqlite_sequence'||row.seq>0).map(row=>JSON.stringify(row)).sort()])),
  triggers:db.prepare("SELECT name,sql FROM sqlite_master WHERE type='trigger' ORDER BY name").all(),
 };
}
test('Staff restores published grades and CGPA without weakening grade or access protection',async()=>{
 const u=user();ticket(u);enroll(u,['T01'],'A');enroll(u,['HEAVY'],'F');
 const before=restoreState(),snapshot=(await api('/backup',staff,{})).data.snapshot;
 assert.ok(snapshot);await rejected(api(`/backup/${snapshot.name}/restore`,u,{confirm:'RESTORE'}),403);
 await rejected(api(`/backup/${snapshot.name}/restore`,staff,{confirm:'wrong'}),403);
 run("UPDATE Course_Enrollments SET Grade='B' WHERE Student_ID=? AND Course_Code='T01'",u.id);
 const r=await api(`/backup/${snapshot.name}/restore`,staff,{confirm:'RESTORE'});
 assert.equal(r.data.success,true,JSON.stringify(r.data));assert.deepEqual(restoreState(),before);
 assert.deepEqual(r.data.result.health,{integrity:'ok',foreignKeys:0});
 assert.equal((await api('/enrollment/my-enrolled-courses',u)).data.cgpa,1.71);
 await rejected(reg(u,[],['T01']),400);
 assert.throws(()=>run('DELETE FROM Course_Enrollments WHERE Student_ID=?',u.id),/Published grades cannot be deregistered/);
 assert.throws(()=>run('UPDATE Course_Enrollments SET Grade=NULL WHERE Student_ID=?',u.id),/Published grades cannot be cleared/);
 assert.throws(()=>run("UPDATE Courses SET Credits=5 WHERE Course_Code='T01'"),/Credits of graded courses cannot change/);
});
test('A mid-restore failure rolls back every row and the grade protection trigger',async()=>{
 const {BackupService}=await import('../dist/backup/backup.service.js');
 const u=user();enroll(u,['T01'],'A');const snapshot=(await api('/backup',staff,{})).data.snapshot;
 run("UPDATE Course_Enrollments SET Grade='B' WHERE Student_ID=?",u.id);
 db.exec(`CREATE TRIGGER test_restore_abort BEFORE INSERT ON Course_Enrollments WHEN NEW.Student_ID=${u.id} BEGIN SELECT RAISE(ABORT,'Injected restore failure'); END`);
 try {
  const before=restoreState();assert.throws(()=>app.get(BackupService).restore(snapshot.name),/Injected restore failure/);
  assert.deepEqual(restoreState(),before);assert.equal(db.inTransaction,false);
  assert.equal(db.pragma('integrity_check',{simple:true}),'ok');assert.deepEqual(db.pragma('foreign_key_check'),[]);
  assert.throws(()=>run('DELETE FROM Course_Enrollments WHERE Student_ID=?',u.id),/Published grades cannot be deregistered/);
 }finally{db.exec('DROP TRIGGER test_restore_abort');}
});
test('Safety snapshot recovery also restores graded data and its protection',async()=>{
 const {BackupService}=await import('../dist/backup/backup.service.js');const service=app.get(BackupService);
 const u=user();enroll(u,['T01'],'A');const snapshot=(await api('/backup',staff,{})).data.snapshot;
 run("UPDATE Course_Enrollments SET Grade='B' WHERE Student_ID=?",u.id);
 const before=restoreState(),health=service.health;
 service.health=()=>({integrity:'injected health failure',foreignKeys:0});
 try{assert.throws(()=>service.restore(snapshot.name),/rolled back to the pre-restore snapshot/);}finally{service.health=health;}
 assert.deepEqual(restoreState(),before);assert.deepEqual(service.health(),{integrity:'ok',foreignKeys:0});
 assert.throws(()=>run('DELETE FROM Course_Enrollments WHERE Student_ID=?',u.id),/Published grades cannot be deregistered/);
});
test('Migration preserves the supplied database rows and passes integrity checks',()=>{
 const file=path.join(temp,'legacy.db');fs.copyFileSync(path.join(root,'pjDB.db'),file);const legacy=new Database(file);legacy.pragma('foreign_keys=ON');
 const counts=()=>Object.fromEntries(legacy.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name<>'Schema_Migrations'").all().map(({name})=>[name,legacy.prepare(`SELECT COUNT(*) n FROM "${name}"`).get().n]));const original=counts();
 legacy.exec(fs.readFileSync(path.join(root,'database/migrations/002-integrity.sql'),'utf8'));assert.deepEqual(counts(),original);assert.deepEqual(legacy.pragma('foreign_key_check'),[]);assert.equal(legacy.pragma('integrity_check',{simple:true}),'ok');legacy.close();
});
test('Fresh seeded database has valid references and initializer refuses overwrite',()=>{
 const file=path.join(temp,'demo.db');initializeDatabase(file);assert.throws(()=>initializeDatabase(file),/EEXIST/);const demo=new Database(file);assert.deepEqual(demo.pragma('foreign_key_check'),[]);assert.equal(demo.prepare('SELECT COUNT(*) n FROM Qualifications').get().n,12);assert.ok(demo.prepare('SELECT COUNT(*) n FROM Teach').get().n>0);demo.close();
});
test('Migration marker prevents repeated rebuilds on application restart',async()=>{
 const row=one("SELECT * FROM Schema_Migrations WHERE Version='002-integrity'");await app.close();await source.destroy();app=await NestFactory.create(AppModule,{logger:false});await app.init();source=app.get(DataSource);db=source.driver.databaseConnection;assert.deepEqual(one("SELECT * FROM Schema_Migrations WHERE Version='002-integrity'"),row);assert.deepEqual(db.pragma('foreign_key_check'),[]);
});
