# Academic Management Portal

React + NestJS + SQLite database course project (Track 1). This revision adds Staff student-profile editing and fixes registration, time tickets, role checks, published-grade protection and degree-credit calculation.

## Requirements

- Node.js 24 LTS, version 24.15 or newer within major 24. Verified on 24.21.0 with SQLite 3.53.2 through better-sqlite3.
- npm and a modern browser. Python is optional, only for the archived index benchmark.
- Windows native-module installations may need the C++ Build Tools if a compatible prebuilt better-sqlite3 binary is unavailable. After changing Node versions, run npm rebuild better-sqlite3 inside backend.

## Start locally (two terminals, from this repository)

Backend:

```powershell
cd backend
npm ci
Copy-Item .env.example .env
npm run build
npm run start:prod
```

Frontend:

```powershell
cd frontend
npm ci
Copy-Item .env.example .env
npm run dev
```

Open http://localhost:5173 (use localhost consistently for cookies). Backend API: http://localhost:3000/api. Production requires a strong JWT_SECRET and HTTPS because cookies become Secure when NODE_ENV=production. The .env.example secret is a placeholder. Development creates a temporary secret when none is supplied, invalidating sessions on restart.

The frontend defaults to `http://localhost:3000/api` when `VITE_API_PATH` is unset or blank, so copying the frontend `.env.example` is optional for the standard local setup. A value in `.env`, a mode-specific environment file or the shell overrides this default. Restart Vite after changing it; production builds also read this value when building.

### Login troubleshooting

The seeded student account remains `tmchan` / `tmchan123!`; this revision does not reset existing passwords. If a local database has a changed password, it retains that password.

- `Failed to connect to the server`: confirm the backend is running on port 3000 and open the frontend at `http://localhost:5173`. Before the API-default fix, a fresh checkout without `frontend/.env` sent requests to `undefined/auth/login`. Pull the updated branch and restart Vite, or copy `frontend/.env.example` to `frontend/.env` and restart it.
- `User not found` or `Incorrect password`: the API is responding; check which database `DB_PATH` selects and whether that database contains the original demonstration account. Do not overwrite an existing database to troubleshoot login.
- Login returns to the sign-in page: use `localhost` consistently for both frontend and API, and sign in again after a backend restart. Use the documented HTTPS configuration when running with `NODE_ENV=production`.

## Database options

The supplied pjDB.db is the team's original sample database. At first startup migration 002-integrity runs before HTTP handlers become available. Keep a backup before using a database containing work you want to preserve. The initializer never overwrites an existing file.

For a clean, repeatable demonstration, from backend run:

```powershell
npm run db:init -- ../demo.db
```

Then set DB_PATH=../demo.db in backend/.env and restart with npm run start:prod. The fresh demo includes the original seeded accounts, courses and qualifications plus a DEMO-CS programme, an assigned lecturer and a current 14-day registration window for tmchan. Issue new tickets through the Staff UI when the window expires. Use --schema-only to create an empty database. DB_PATH and UPLOAD_DIR may also be absolute paths.

Demo accounts: Staff alexwong / alexwong123!; Student tmchan / tmchan123!. These are demonstration credentials, not deployment accounts.

## Verification

```powershell
cd backend
npm test
cd ../frontend
npm run build
```

npm test compiles the backend and runs 28 real SQLite/API tests using Node's test runner. It uses disposable databases in the operating-system temp directory; it never writes the supplied pjDB.db. Tests cover role denials, profile updates, invalid data, UTC ticket boundaries, 18/21-credit limits, injected rollback failures, concurrent registration, grade/CGPA rules, request history, protected documents, seeding and migration. The immutable backend/test/fixtures/legacy.db is the migration fixture.

Browser evidence for this delivery is provided beside the report. A manual repeat: login as Staff, open Student Profiles, search tmchan, change a phone number, save and reload; login as Student and register CS101; login as Staff and publish F for CS101; verify Student DegreeWorks shows zero earned credits and that registration locks the graded course. Use a new demo database for a clean repeat.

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
