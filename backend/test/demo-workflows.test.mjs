import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import net from 'node:net';
import Database from 'better-sqlite3';
import { initializeDatabase } from '../../scripts/init-db.mjs';

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'amp-demo-workflows-'));
const filename = initializeDatabase(path.join(temp, 'demo.db'));
const db = new Database(filename);
db.pragma('foreign_keys=ON');
let server,
  base,
  staff,
  student,
  otherStudent,
  serverLog = '';
const get = (sql, ...args) => db.prepare(sql).get(...args);
const all = (sql, ...args) => db.prepare(sql).all(...args);
async function api(
  url,
  cookie,
  body,
  method = body === undefined ? 'GET' : 'POST',
) {
  const form = body instanceof FormData;
  const r = await fetch(base + url, {
    method,
    headers: {
      ...(cookie ? { Cookie: cookie } : {}),
      ...(!form && body !== undefined
        ? { 'Content-Type': 'application/json' }
        : {}),
    },
    body: body === undefined ? undefined : form ? body : JSON.stringify(body),
  });
  const text = await r.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: r.status, data, headers: r.headers };
}
async function login(username, password) {
  const r = await api('/auth/login', null, { username, password });
  assert.equal(r.data.success, true, JSON.stringify(r.data));
  return r.headers.get('set-cookie').split(';')[0];
}
async function bad(promise, status) {
  const r = await promise;
  assert.equal(r.status, status, JSON.stringify(r.data));
  assert.equal(r.data.success, false);
  return r;
}
const counts = () =>
  get(
    'SELECT (SELECT COUNT(*) FROM Users) users,(SELECT COUNT(*) FROM Accounts) accounts,(SELECT COUNT(*) FROM Students) students,(SELECT COUNT(*) FROM Staffs) staffs',
  );
const account = (username, userType = 'Student') => ({
  username,
  password: 'Demo-test-123!',
  userType,
  name: 'Workflow ' + username,
  hkid: 'TEST-' + username,
  dob: '2003-01-02',
  address: 'Synthetic test address',
  gender: 'Female',
  phoneNo: '12345678',
  email: username + '@example.test',
  emergencyPhoneNo: '87654321',
  emergencyContactPerson: 'Test contact',
  entryDt: '2026-09-01',
  department: '1',
  officeAddress: 'Test office',
  officeNo: 'T101',
});

before(async () => {
  const listener = net.createServer();
  await new Promise((r) => listener.listen(0, '127.0.0.1', r));
  const port = listener.address().port;
  await new Promise((r) => listener.close(r));
  base = `http://127.0.0.1:${port}/api`;
  server = spawn(process.execPath, ['dist/main.js'], {
    cwd: path.join(root, 'backend'),
    windowsHide: true,
    env: {
      ...process.env,
      PORT: String(port),
      HOST: '127.0.0.1',
      DB_PATH: filename,
      UPLOAD_DIR: path.join(temp, 'uploads'),
      JWT_SECRET: 'demo-workflow-test-secret',
      NODE_ENV: 'development',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout.on('data', (b) => (serverLog += b));
  server.stderr.on('data', (b) => (serverLog += b));
  let ready = false;
  for (let i = 0; i < 100; i++) {
    try {
      await api('/auth/check-identity');
      ready = true;
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  assert.ok(ready, serverLog);
  staff = await login('alexwong', 'alexwong123!');
  student = await login('tmchan', 'tmchan123!');
  otherStudent = await login('cylee', 'tmchan123!');
});
after(async () => {
  if (server && server.exitCode === null)
    await new Promise((r) => {
      server.once('exit', r);
      server.kill();
    });
  db.close();
  fs.rmSync(temp, { recursive: true, force: true });
});

test('All 12 seeded accounts authenticate and retain the correct role', async () => {
  const rows = all(
    "SELECT a.Username,CASE WHEN s.User_ID IS NOT NULL THEN 'Staff' ELSE 'Student' END role FROM Accounts a LEFT JOIN Staffs s ON s.User_ID=a.User_ID",
  );
  assert.equal(rows.length, 12);
  for (const a of rows) {
    const cookie = await login(
      a.Username,
      a.Username === 'alexwong' ? 'alexwong123!' : 'tmchan123!',
    );
    const r = await api('/auth/check-identity', cookie);
    assert.equal(r.data.user.Username, a.Username);
    assert.equal(r.data.user.UserType, a.role);
  }
});
test('Malformed login is a client error; incorrect credentials do not create a session', async () => {
  for (const body of [
    {},
    { username: [], password: 'x' },
    { username: 'tmchan', password: null },
  ])
    await bad(api('/auth/login', null, body), 400);
  const r = await api('/auth/login', null, {
    username: 'tmchan',
    password: 'wrong',
  });
  assert.equal(r.data.success, false);
  assert.equal(r.headers.get('set-cookie'), null);
});
test('Staff can create usable Student and Staff accounts', async () => {
  for (const role of ['Student', 'Staff']) {
    const data = account('created' + role, role);
    const r = await api('/auth/create-account', staff, data);
    assert.equal(r.data.success, true, JSON.stringify(r.data));
    const cookie = await login(data.username, data.password);
    assert.equal(
      (await api('/auth/check-identity', cookie)).data.user.UserType,
      role,
    );
  }
});
test('Invalid account role and duplicate email cannot leave orphan records', async () => {
  let before = counts();
  await bad(
    api('/auth/create-account', staff, account('badrole', 'Administrator')),
    400,
  );
  assert.deepEqual(counts(), before);
  for (const overrides of [
    { username: 'x'.repeat(151) },
    { password: 'x'.repeat(73) },
  ]) {
    await bad(
      api('/auth/create-account', staff, {
        ...account('invalidlength'),
        ...overrides,
      }),
      400,
    );
    assert.deepEqual(counts(), before);
  }
  const data = {
    ...account('duplicateemail'),
    email: 'createdStudent@example.test',
  };
  const r = await api('/auth/create-account', staff, data);
  assert.equal(r.data.success, false);
  assert.deepEqual(counts(), before);
});
test('Staff creates and updates a course that is searchable before teacher assignment', async () => {
  let r = await api('/course/create', staff, {
    courseCode: 'QA101',
    name: 'QA Course',
    description: 'Synthetic workflow',
    difficulty: 'B1',
    credits: 3,
    offeringDepartment: 1,
  });
  assert.equal(r.data.success, true, JSON.stringify(r.data));
  r = await api('/course/get-courses-catalog', student);
  assert.equal(r.status, 200);
  const course = r.data.courses
    .flatMap((d) => d.courses)
    .find((c) => c.course_code === 'QA101');
  assert.ok(course, 'Unassigned course omitted from catalog');
  assert.deepEqual(course.teachers, []);
  r = await api(
    '/course/update',
    staff,
    {
      Course_Code: 'QA101',
      Name: 'Updated QA Course',
      Description: 'Updated',
      Difficulty: 'B2',
      Status: 'ACTIVE',
      Offered_DID: 1,
    },
    'PUT',
  );
  assert.equal(r.data.success, true);
  assert.equal(
    get("SELECT Name FROM Courses WHERE Course_Code='QA101'").Name,
    'Updated QA Course',
  );
});
test('Course updates reject nonexistent courses and invalid status', async () => {
  const body = {
    Course_Code: 'DOES-NOT-EXIST',
    Name: 'Bad',
    Description: '',
    Difficulty: 'B1',
    Status: 'ACTIVE',
    Offered_DID: 1,
  };
  await bad(api('/course/update', staff, body, 'PUT'), 404);
  await bad(
    api(
      '/course/update',
      staff,
      { ...body, Course_Code: 'QA101', Status: 'INVALID' },
      'PUT',
    ),
    400,
  );
});
test('Major and minor programmes save multiple course associations and reject absent targets', async () => {
  for (const type of ['Major', 'Minor']) {
    const code = 'QA-' + type;
    let r = await api('/programme/create', staff, {
      code,
      title: code,
      creditRequire: 18,
      degreeAwarded: 'BSc',
      normativeDurationYears: 4,
      maxDurationYears: 6,
      offeringDepartment: 1,
      programmeType: type,
    });
    assert.equal(r.data.success, true, JSON.stringify(r.data));
    r = await api(
      '/programme/update',
      staff,
      {
        code,
        title: code + ' revised',
        creditsRequired: 18,
        degreeAwarded: 'BSc',
        normativeDurationYears: 4,
        maxDurationYears: 6,
        offeringDepartment: 1,
        status: 'ACTIVE',
        coursesCoverage: ['CS101', 'CS102'],
      },
      'PUT',
    );
    assert.equal(r.data.success, true, JSON.stringify(r.data));
    assert.deepEqual(
      (await api('/programme/syllabus/' + code, student)).data.courses
        .map((c) => c.Course_Code)
        .sort(),
      ['CS101', 'CS102'],
    );
  }
  await bad(
    api(
      '/programme/update',
      staff,
      {
        code: 'MISSING',
        title: 'Missing',
        creditsRequired: 3,
        status: 'ACTIVE',
        offeringDepartment: 1,
        coursesCoverage: [],
      },
      'PUT',
    ),
    404,
  );
});
test('Invalid programme association rolls back title and syllabus changes', async () => {
  const before = get(
    "SELECT Title FROM Programmes WHERE Programme_Code='DEMO-CS'",
  );
  const courses = all(
    "SELECT * FROM Major_Programmes_Courses WHERE Programme_Code='DEMO-CS'",
  );
  const r = await api(
    '/programme/update',
    staff,
    {
      code: 'DEMO-CS',
      title: 'Must roll back',
      creditsRequired: 18,
      degreeAwarded: 'BSc',
      normativeDurationYears: 4,
      maxDurationYears: 6,
      offeringDepartment: 1,
      status: 'ACTIVE',
      coursesCoverage: ['CS101', 'MISSING'],
    },
    'PUT',
  );
  assert.equal(r.data.success, false);
  assert.deepEqual(
    get("SELECT Title FROM Programmes WHERE Programme_Code='DEMO-CS'"),
    before,
  );
  assert.deepEqual(
    all(
      "SELECT * FROM Major_Programmes_Courses WHERE Programme_Code='DEMO-CS'",
    ),
    courses,
  );
});
test('New student is assigned major, issued an active ticket and registers/deregisters', async () => {
  const u = get(
    "SELECT s.Student_ID FROM Students s JOIN Accounts a ON a.User_ID=s.User_ID WHERE a.Username='createdStudent'",
  );
  const cookie = await login('createdStudent', 'Demo-test-123!');
  assert.equal(
    (
      await api('/enrollment/assign-major', staff, {
        studentId: u.Student_ID,
        majorId: 'DEMO-CS',
      })
    ).data.success,
    true,
  );
  assert.equal(
    (
      await api('/timeticket/issue', staff, {
        student_ids: [u.Student_ID],
        from_date_time: new Date(Date.now() - 3600000).toISOString(),
        to_date_time: new Date(Date.now() + 3600000).toISOString(),
      })
    ).data.success,
    true,
  );
  for (const body of [
    { register: ['CS101'], deregister: [] },
    { register: [], deregister: ['CS101'] },
  ])
    assert.equal(
      (await api('/enrollment/enroll-courses', cookie, body)).data.success,
      true,
    );
  assert.equal(
    (await api('/enrollment/my-enrolled-courses', cookie)).data.courses.length,
    0,
  );
});
test('Seeded student registers using the automatically generated time ticket', async () => {
  const r = await api('/enrollment/enroll-courses', student, {
    register: ['CS101'],
    deregister: [],
  });
  assert.equal(r.data.success, true, JSON.stringify(r.data));
});
test('Mitigation PDF upload, owner/Staff download and rejection work end to end', async () => {
  const form = new FormData();
  form.set('assessmentDate', '2026-11-30');
  form.set('courseCode', 'CS101');
  form.set('reason', 'Synthetic absence evidence');
  form.set(
    'supportingDocument',
    new Blob(['%PDF-1.4\nTest fixture'], { type: 'application/pdf' }),
    'evidence.pdf',
  );
  let r = await api('/request/submit-mitigation', student, form);
  assert.equal(r.data.success, true, JSON.stringify(r.data));
  const request = (await api('/request/my-mitigation', student)).data
    .requests[0];
  assert.ok(request.File_Path);
  for (const cookie of [student, staff])
    assert.equal((await api('/' + request.File_Path, cookie)).status, 200);
  await bad(api('/' + request.File_Path, otherStudent), 403);
  await bad(api('/' + request.File_Path), 401);
  assert.equal(
    (
      await api('/request/process-mitigation', staff, {
        requestId: request.Request_ID,
        status: 'REJECTED',
      })
    ).data.success,
    true,
  );
  r = await api('/request/my-mitigation', student);
  assert.equal(r.data.requests[0].Status, 'REJECTED');
  assert.ok(r.data.requests[0].Processed_By);
});
test('Overload approval identifies its reviewer and permits 21 credits', async () => {
  assert.equal(
    (
      await api('/request/submit-overload', student, {
        reason: 'Synthetic study plan',
      })
    ).data.success,
    true,
  );
  const request = (await api('/request/my-overload', student)).data.requests[0];
  assert.equal(
    (
      await api('/request/process-overload', staff, {
        requestId: request.Request_ID,
        status: 'APPROVED',
      })
    ).data.success,
    true,
  );
  const reviewed = (await api('/request/my-overload', student)).data
    .requests[0];
  assert.ok(reviewed.Processed_By, 'Missing reviewer name');
  const eligible = all(
    "SELECT m.Course_Code FROM Major_Programmes_Courses m JOIN Courses c ON c.Course_Code=m.Course_Code WHERE Programme_Code='DEMO-CS' AND m.Course_Code<>'CS101' AND c.Credits=3 ORDER BY m.Course_Code LIMIT 6",
  ).map((c) => c.Course_Code);
  assert.equal(
    eligible.length,
    6,
    'Demo needs seven three-credit courses for this scenario',
  );
  const r = await api('/enrollment/enroll-courses', student, {
    register: eligible,
    deregister: [],
  });
  assert.equal(r.data.success, true, JSON.stringify(r.data));
  assert.equal(r.data.credits, 21);
});
test('Upload rejects unsupported types and oversized documents', async () => {
  for (const [name, type, bytes, status] of [
    ['bad.txt', 'text/plain', 'bad', 400],
    ['large.pdf', 'application/pdf', new Uint8Array(5 * 1024 * 1024 + 1), 413],
  ]) {
    const form = new FormData();
    form.set('reason', 'Invalid upload');
    form.set('supportingDocument', new Blob([bytes], { type }), name);
    await bad(api('/request/submit-overload', otherStudent, form), status);
  }
});
test('Password changes require the old password; logout clears the browser cookie', async () => {
  const cookie = await login('createdStudent', 'Demo-test-123!');
  assert.equal(
    (
      await api('/auth/change-password', cookie, {
        oldPassword: 'wrong',
        newPassword: 'Changed-pass-123!',
      })
    ).data.success,
    false,
  );
  assert.equal(
    (
      await api('/auth/change-password', cookie, {
        oldPassword: 'Demo-test-123!',
        newPassword: 'Changed-pass-123!',
      })
    ).data.success,
    true,
  );
  assert.equal(
    (
      await api('/auth/login', null, {
        username: 'createdStudent',
        password: 'Demo-test-123!',
      })
    ).data.success,
    false,
  );
  const changed = await login('createdStudent', 'Changed-pass-123!');
  const r = await api('/auth/logout', changed, {});
  assert.equal(r.data.success, true);
  assert.match(r.headers.get('set-cookie'), /amp_access_token=;/);
});
test('Catalog remains usable without teacher assignments; demo database remains consistent', async () => {
  assert.deepEqual(db.pragma('foreign_key_check'), []);
  assert.equal(db.pragma('integrity_check', { simple: true }), 'ok');
  const teachers = all('SELECT * FROM Teach');
  db.exec('DELETE FROM Teach');
  try {
    const r = await api('/course/get-courses-catalog', student);
    assert.equal(r.status, 200);
    assert.ok(r.data.courses.length > 0);
  } finally {
    db.transaction(() => {
      for (const t of teachers)
        db.prepare('INSERT INTO Teach(Staff_ID,Course_Code) VALUES(?,?)').run(
          t.Staff_ID,
          t.Course_Code,
        );
    })();
  }
});
