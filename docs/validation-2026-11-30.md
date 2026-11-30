# Academic workflow revision: local validation

This revision adds Staff student-profile management and enforces registration, time-ticket, authorization and grade rules on the server. It was prepared against upstream commit `366f354064dc2907aa6f86e11d56b398c2233122`.

## Results

Local validation completed on 2026-11-30 using Windows, Node.js 24.21.0 and SQLite 3.53.2:

| Check | Result |
| --- | --- |
| Backend integration tests | 28 passed, 0 failed, 0 skipped |
| Browser workflow checks | 8 passed; no page JavaScript errors |
| Backend and frontend production builds | Passed |
| Migration of the original demonstration database | Row counts preserved in all 20 business tables |
| SQLite foreign-key and integrity checks | No foreign-key violations; integrity check returned `ok` |

The frontend build still reports a JavaScript bundle larger than 500 kB. These are local results, not results from GitHub Actions. The submission was compared with the validated source manifest; final preparation only removes tracking of the local frontend `.env`, cleans whitespace and adds this validation note.

## Reproduce

Follow the root `readme.md` for Node.js requirements, dependency installation, environment configuration and demo-database initialization. Run `npm test` inside `backend` and `npm run build` inside `frontend`.

The backend integration suite is `backend/test/integration.test.mjs`. It exercises HTTP authorization, registration time boundaries, concurrent credit-limit enforcement, transaction rollback, grade rules, student-profile validation, migrations and seed initialization.

For the browser checks, run the frontend and backend against a fresh demo database, install `playwright-core` as described in the README and run `node scripts/browser-smoke.mjs`. The script uses an installed Chrome browser; `CHROME_PATH` can override its location. A fresh database is required because the checks modify registrations and grades.

## Scope and evidence provenance

The historical performance reports remain the original group's SQLite 3.51.0 measurements from 2026-11-21. The performance benchmark was not rerun for this revision; see `reports/REVISION-NOTE.md`. The application still uses one enrollment set, with no semester, section, retake or draft-grade publication model. Multi-process load evaluation remains future work.

## Follow-up: fresh-checkout login configuration

After review, a fresh-checkout regression was reproduced: without `frontend/.env`, the login page sent `POST http://localhost:5173/undefined/auth/login` to Vite instead of the backend. The original `tmchan` / `tmchan123!` credentials still authenticated successfully through the API using a copy of the original database.

Vite now supplies `http://localhost:3000/api` when `VITE_API_PATH` is missing or blank, while preserving explicit endpoint configuration. A clean source archive with no frontend `.env` was tested in Chrome: `tmchan` reached the dashboard, stayed signed in after reload, and identity checks returned the expected student account. The frontend production build passed. The original database and account passwords were not changed.
