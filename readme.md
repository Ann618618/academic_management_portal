# Academic Management Portal

React + NestJS + SQLite database course project (Track 1). This revision adds Staff student-profile editing and fixes registration, time tickets, role checks, published-grade protection and degree-credit calculation.

## Requirements

- Node.js 24 LTS, version 24.15 or newer within major 24. Verified on 24.21.0 with SQLite 3.53.2 through better-sqlite3.
- npm and a modern browser. Python is optional, only for the archived index benchmark.
- Windows native-module installations may need the C++ Build Tools if a compatible prebuilt better-sqlite3 binary is unavailable. After changing Node versions, run npm rebuild better-sqlite3 inside backend.

## Start a working local demo (two terminals, from this repository)

Backend:

```powershell
cd backend
npm ci
npm run start:demo
```

Frontend:

```powershell
cd frontend
npm ci
npm run dev
```

Open http://localhost:5173 (use localhost consistently for cookies). Backend API: http://localhost:3000/api. No `.env` file is required for these default demo commands. `start:demo` creates a separate `demo.db` on first use and reuses it on subsequent starts, preserving changes. It runs in development mode and stores uploaded files in `demo-uploads/`. It does not change the supplied `pjDB.db`. Use Ctrl+C in each terminal to stop.

Production requires a strong JWT_SECRET and HTTPS because cookies become Secure when NODE_ENV=production. For an explicitly configured database/deployment, copy `backend/.env.example` to `backend/.env`, set the appropriate values, then run `npm run build` and `npm run start:prod`. The demo command does not load this `.env`; use `DEMO_DB_PATH` in the shell to choose a different demonstration database. The example secret is a placeholder. Development creates a temporary secret when none is supplied, invalidating sessions on restart.

The frontend defaults to `http://localhost:3000/api` when `VITE_API_PATH` is unset or blank, so copying the frontend `.env.example` is optional for the standard local setup. A value in `.env`, a mode-specific environment file or the shell overrides this default. Restart Vite after changing it; production builds also read this value when building.

### Login troubleshooting

The seeded student account remains `tmchan` / `tmchan123!`; this revision does not reset existing passwords. If a local database has a changed password, it retains that password.

- `Failed to connect to the server`: confirm the backend is running on port 3000 and open the frontend at `http://localhost:5173`. Before the API-default fix, a fresh checkout without `frontend/.env` sent requests to `undefined/auth/login`. Pull the updated branch and restart Vite, or copy `frontend/.env.example` to `frontend/.env` and restart it.
- `User not found` or `Incorrect password`: the API is responding; check which database `DB_PATH` selects and whether that database contains the original demonstration account. Do not overwrite an existing database to troubleshoot login.
- Login returns to the sign-in page: use `localhost` consistently for both frontend and API, and sign in again after a backend restart. Use the documented HTTPS configuration when running with `NODE_ENV=production`.

## Database options

The supplied pjDB.db is the team's original sample database. At first startup migration 002-integrity runs before HTTP handlers become available. Keep a backup before using a database containing work you want to preserve. The initializer never overwrites an existing file.

For a clean demonstration, `npm run start:demo` is the recommended command. It creates data only when the target database does not exist. To repeat a demonstration without modifying an earlier database, from backend run:

```powershell
$env:DEMO_DB_PATH = "../demo-second-run.db"
npm run start:demo
```

Choose a new filename for each fresh repeat and do not commit generated databases or uploads. Remove the shell override afterward with `Remove-Item Env:DEMO_DB_PATH`. A fresh demo includes 12 accounts (6 Staff, 6 Student), 60 courses and 12 qualifications plus a DEMO-CS programme, an assigned lecturer and a current registration window ending 14 days after initialization for tmchan. Issue new tickets through the Staff UI when the window expires. Other seeded students can log in, but Staff must assign their programmes and tickets before registration.

For database initialization alone, use `npm run db:init -- ../new-demo.db`; add `--schema-only` to create an empty database. The initializer refuses to overwrite existing files. DB_PATH and UPLOAD_DIR may also be absolute paths when using `start:prod`.

Demo accounts: Staff `alexwong` / `alexwong123!`; Student `tmchan` / `tmchan123!`. The other ten original seed accounts also use `tmchan123!`, matching the original seed hashes. All 12 have been authenticated by the automated tests. These are demonstration credentials, not deployment accounts; existing databases keep any changed passwords.

## Verification

```powershell
cd backend
npm test
cd ../frontend
npm test
npm run build
```

npm test compiles the backend and runs 44 real SQLite/API/startup tests using Node's test runner. It uses disposable databases in the operating-system temp directory; it never writes the supplied pjDB.db. Tests cover all seed logins, account/course/programme creation, role denials, profile updates, invalid data, UTC ticket boundaries, 18/21-credit limits, injected rollback failures, concurrent registration, grade/CGPA rules, request history, real HTTP attachment uploads/downloads, seeding, migration and demo startup/reuse. The immutable backend/test/fixtures/legacy.db is the migration fixture. The frontend's 2 tests resolve the actual Vite configuration for development and production builds, checking blank/default and custom API URLs.

The browser suite runs 34 checks using actual Chrome interactions: both roles, 20 application pages, profile saves, registration/deregistration, attachment submission, decisions and reviewer display, course creation/update, published grades and role restrictions. It modifies the database: always use a fresh disposable demo. With backend and frontend running as above, use a third terminal at the repository root:

```powershell
npm install --no-save --package-lock=false playwright-core
node scripts/browser-workflows.mjs
```

An installed Chrome browser is required. Override `CHROME_PATH` if necessary. `FRONTEND_URL` defaults to `http://localhost:5173`, and `EVIDENCE_DIR` defaults to `browser-evidence`. To test the built frontend, stop Vite dev, run `npm run build` and `npm run preview -- --port 5173 --strictPort` inside frontend, restart the backend with a different fresh demo database, and repeat the browser suite. Detailed results and coverage limits are in `docs/validation-2026-11-30.md`.

## Layout

| Path | Purpose |
|---|---|
| create.sql | Current schema and six original indexes plus pending-request uniqueness |
| database/migrations/002-integrity.sql | One-time legacy migration, request history and rule triggers |
| database/integrity.sql | Standalone equivalent rule-trigger definitions |
| database/demo-workflows.sql | Synthetic workflow data for fresh demonstrations |
| scripts/init-db.mjs | Safe fresh database initializer |
| backend/src | Controllers, services, guards, SQLite connection and serialized handlers |
| backend/test | Executable integration tests and immutable migration fixture |
| frontend/src | React views including StudentProfileManagement |
| scripts/benchmark.py | Historical six-index benchmark, using archived baseline schema |
| reports | Original performance evidence; read REVISION-NOTE.md |

## Business rules and scope

- Student registration requires an active UTC ticket [start,end), an active course in an active enrolled major/minor, unique course codes, and final load at most 18 credits (21 after approved overload). Drops and additions commit together.
- One database connection is shared. A global interceptor queues all HTTP handlers, including reads, so handlers cannot interleave transactions. This deliberately trades throughput for simple correctness in a single-process course prototype. Do not run multiple backend workers against this design without redesigning transaction/concurrency handling.
- Only assigned teaching Staff can publish/correct course grades. Valid grades are A+, A, A-, B+, B, B-, C+, C, C-, D and F. Saving publishes immediately; there is no draft/release stage. Published grades cannot be cleared or dropped; graded-course credit values are locked. F contributes zero grade points but contributes attempted credits to CGPA, and earns no graduation credits.
- Staff student editing uses a field whitelist and parameterized SQL. IDs, roles, account fields and CGPA cannot be changed through that endpoint. Staff is one broad management role; departmental subroles are not modeled.
- Request decisions only transition PENDING to APPROVED or REJECTED. Several rejected requests can be retained, with at most one pending overload per student.
- Attachments are owner/Staff-only downloads; uploads have a 5 MB limit and extension/MIME checks. This is not antivirus scanning. Department images have a separate authenticated allowlist path.
- The existing schema has no semester, course section, retake attempt, timetable, capacity or prerequisite model. Credit load and overload approval apply to the single enrollment set. Degree audit is a syllabus-credit progress indicator, not a complete institutional graduation decision.
- Students can update their own profile through the pre-existing flow. Staff profile edits have no version/history table, so concurrent edits to one profile use the last successful save.

## Performance evidence and deliverables

reports/benchmark-results.json and the optimization reports are the group's 2026-11-21 experiment (SQLite 3.51.0), not new measurements of this revised application. Five affected queries had a median p50 improvement of 14.6x; staff-wide mitigation regressed; storage and writes increased. See reports/REVISION-NOTE.md for reproduction and limits.

Original online repository: https://github.com/ivanchantf/academic_management_portal

Revision review: https://github.com/ivanchantf/academic_management_portal/pull/2 . The final report and submission metadata are supplied separately. Group number, majors, individual contributions and final repository/video revision links must be confirmed by the group. The original video does not demonstrate the new Staff editor and should be updated to fit the required 5–8 minutes.
