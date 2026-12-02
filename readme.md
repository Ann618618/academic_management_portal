# Academic Management Portal

Academic Management Portal is a web application for managing course registration, student records, grades and academic requests. It provides separate workflows for students and staff.

## Features

| Students | Staff |
| --- | --- |
| Search, register for and deregister from courses | Create and update courses |
| View and update their own profile | Create student and staff accounts |
| View published grades | View and update student profiles and their own profile |
| Submit assessment mitigation requests | Assign and update course grades |
| Submit credit overload requests | Issue registration time tickets |
| Check degree-credit progress | Approve or reject mitigation and overload requests |

## Technology stack

The React frontend communicates with a NestJS REST API. The backend uses SQLite through TypeORM and better-sqlite3, with cookie-based authentication and role checks for student and staff access.

## Requirements

- Node.js 24 LTS, version 24.15 or newer within major 24.
- npm and a modern browser. Python is optional, only for the archived index benchmark.
- Windows native-module installations may need the C++ Build Tools if a compatible prebuilt better-sqlite3 binary is unavailable. After changing Node versions, run npm rebuild better-sqlite3 inside backend.

## Start locally (two terminals, from this repository)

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

Open http://localhost:5173 (use localhost consistently for cookies). Backend API: http://localhost:3000/api. No `.env` is required for this default local demo. The backend creates a separate `demo.db` on first start and reuses it afterward, preserving changes. Uploads go to `demo-uploads/`. Stop each server with Ctrl+C.

`start:demo` runs in development mode and does not load `backend/.env`. For an explicitly configured database or deployment, copy `backend/.env.example` to `backend/.env`, set the appropriate values, then run `npm run build` and `npm run start:prod`. Production requires a strong `JWT_SECRET` and HTTPS because cookies become Secure when `NODE_ENV=production`. The example secret is a placeholder. Development creates a temporary secret when none is supplied, invalidating sessions on restart.

The frontend defaults to `http://localhost:3000/api` when `VITE_API_PATH` is unset or blank, so copying the frontend `.env.example` is optional for the standard local setup. A value in `.env`, a mode-specific environment file or the shell overrides this default. Restart Vite after changing it; production builds also read this value when building.

### Login troubleshooting

- `Failed to connect to the server`: confirm the backend is running on port 3000 and that `VITE_API_PATH` points to its `/api` endpoint. Restart Vite after changing frontend environment settings.
- `User not found` or `Incorrect password`: check which database is in use (`DEMO_DB_PATH` for `start:demo`, `DB_PATH` for `start:prod`) and whether the account exists there. An existing database retains any password changes made by its users.
- Login returns to the sign-in page: use `localhost` consistently for both frontend and API, and sign in again after a backend restart. Use the documented HTTPS configuration when running with `NODE_ENV=production`.

## Database options

The bundled `pjDB.db` contains sample data. Database migrations run automatically at startup. Back up an existing database before applying migrations. The default `start:demo` command uses a separate `demo.db` and leaves `pjDB.db` untouched.

To start another fresh demonstration without changing an existing database, choose a new filename and run from backend:

```powershell
$env:DEMO_DB_PATH = "../demo-second-run.db"
npm run start:demo
```

Remove the shell override with `Remove-Item Env:DEMO_DB_PATH` when finished. A fresh demo includes 12 accounts (6 students and 6 staff), 60 courses, 12 qualifications, a DEMO-CS programme, an assigned lecturer and a registration window ending 14 days after initialization for `tmchan`. Staff can issue new tickets when the window expires. Other students need programme assignments and time tickets before registering.

For initialization without starting the server, use `npm run db:init -- ../new-demo.db`; add `--schema-only` to omit demo records. The initializer refuses to overwrite an existing file. `DB_PATH` and `UPLOAD_DIR` may also be absolute paths for configured deployments.

| Role | Username | Demo password |
| --- | --- | --- |
| Staff | `alexwong` | `alexwong123!` |
| Student | `tmchan` | `tmchan123!` |

These accounts are for local demonstrations. The other ten original seed accounts use `tmchan123!`. Restarting the demo preserves data and any changed passwords.

## Verification

```powershell
cd backend
npm test
cd ../frontend
npm test
npm run build
```

Backend `npm test` compiles the application and runs SQLite/API/startup tests using Node's test runner. Tests use disposable databases and cover authentication, permissions, profiles, registration, time tickets, grades, requests, initialization, migration and demo restarts. Migration tests copy the bundled `pjDB.db` into a temporary directory before applying migrations; the original file is left unchanged. Frontend `npm test` checks default and custom API configuration for development and production builds.

For browser workflow checks, start the frontend and backend against a fresh demo database, then run from the repository root:

```powershell
npm install --no-save --package-lock=false playwright-core
node scripts/browser-workflows.mjs
```

An installed Chrome browser is required; set `CHROME_PATH` if it is in a different location. `FRONTEND_URL` defaults to `http://localhost:5173`; results go to `browser-evidence` unless `EVIDENCE_DIR` is set. The suite modifies registrations, requests and grades, so use a new demo database for each run.

To check the production frontend bundle, stop Vite dev, run `npm run build` and `npm run preview -- --port 5173 --strictPort` in frontend, restart backend with a different fresh demo database, and repeat the browser suite. See [docs/validation-2026-11-30.md](docs/validation-2026-11-30.md) for measured results and coverage limits.

## Layout

| Path | Purpose |
|---|---|
| create.sql | Database schema and indexes |
| database/migrations/002-integrity.sql | One-time legacy migration, request history and rule triggers |
| database/integrity.sql | Standalone equivalent rule-trigger definitions |
| database/demo-workflows.sql | Synthetic workflow data for fresh demonstrations |
| scripts/init-db.mjs | Safe fresh database initializer |
| scripts/start-demo.mjs | Create or reuse a separate local demonstration database and start the backend |
| scripts/browser-workflows.mjs | Automated student and staff browser workflows |
| backend/src | API controllers, services, authentication and database access |
| backend/test | Executable integration tests and immutable migration fixture |
| frontend/src | React views and shared frontend logic |
| scripts/benchmark.py | Historical six-index benchmark, using archived baseline schema |
| reports | Database benchmark results and methodology |

## Business rules and scope

- Student registration requires an active UTC ticket [start,end), an active course in an active enrolled major/minor, unique course codes, and final load at most 18 credits (21 after approved overload). Drops and additions commit together.
- The backend uses one shared SQLite connection and serializes HTTP handlers. Run it as a single process; multiple workers require a different concurrency design.
- Only assigned teaching Staff can publish/correct course grades. Valid grades are A+, A, A-, B+, B, B-, C+, C, C-, D and F. Saving publishes immediately; there is no draft/release stage. Published grades cannot be cleared or dropped; graded-course credit values are locked. F contributes zero grade points but contributes attempted credits to CGPA, and earns no graduation credits.
- Staff can edit student profile fields, but not IDs, account credentials, roles or CGPA through the profile endpoint. Staff share one management role.
- Request decisions only transition PENDING to APPROVED or REJECTED. Several rejected requests can be retained, with at most one pending overload per student.
- Request attachments are accessible only to their owner or Staff. Uploads have a 5 MB limit and file-type checks.
- The existing schema has no semester, course section, retake attempt, timetable, capacity or prerequisite model. Credit load and overload approval apply to the single enrollment set. Degree audit is a syllabus-credit progress indicator, not a complete institutional graduation decision.
- Profile edits do not have a version history; concurrent edits use the last successful save.

## Database benchmarks

The `reports` directory contains a six-index benchmark measured on 2026-11-21 using SQLite 3.51.0. These results describe that SQL workload and schema, not current end-to-end application performance. See [reports/REVISION-NOTE.md](reports/REVISION-NOTE.md) for reproduction details and limitations.

## 🗄️ Backup and Restore

The whole database is a single file, so a mistaken delete has no undo. The application therefore snapshots itself and lets staff restore from the UI.

- One snapshot is taken every time the server starts, and one more every day at `02:00` while the server is running.
- Snapshots are written with `VACUUM INTO`, which asks SQLite for a consistent copy, instead of copying the file while it is being written.
- Every snapshot is checked with `integrity_check` and `foreign_key_check`; one that fails is deleted and never shown as usable.
- Staff can also take a snapshot on demand, download it, delete it, or restore from it at **Backup & Restore** in the account menu.
- Restoring first saves the current database as a `pre-restore` snapshot, then replaces every table inside one transaction. If the result fails its integrity check, the pre-restore snapshot is put back automatically.
- Old snapshots are pruned per kind: 7 scheduled, 20 manual, 5 startup and 5 pre-restore. Files live in `backups/` and are not committed.

Restoring requires typing `RESTORE`, because it replaces all data. Optional environment variables:

| Variable | Default | Meaning |
| --- | --- | --- |
| `BACKUP_DIR` | `backups/` next to the database | Where snapshots are written |
| `BACKUP_DAILY_AT` | `02:00` | Local time of the daily snapshot |
| `BACKUP_AUTO` | `true` | Set to `false` to disable the daily job |
