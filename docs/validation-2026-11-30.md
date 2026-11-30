# Local validation — 2026-11-30

This follow-up was tested from a fresh checkout of PR #2 at `c1e19ea2a4bef62e853b9a789ee8623705de2b88`, followed by the fixes and regression tests included in this commit. Dependencies were installed with `npm ci` in both applications. Environment: Windows, Node.js 24.21.0, SQLite 3.53.2 and installed Chrome through Playwright.

## Results

| Check | Result |
| --- | --- |
| Backend SQLite / real HTTP / demo startup tests | 44 passed; 0 failures or skips |
| Frontend API configuration tests | 2 passed, for Vite serve and build |
| Chrome against Vite development server | 34 checks passed |
| Chrome against the built frontend through Vite preview | Same 34 checks passed independently |
| Page JavaScript errors and unexpected HTTP failures | None in either browser run |
| Backend and frontend builds | Passed; frontend retains the >500 kB bundle warning |
| Fresh seed database | 12 accounts, 6 Staff, 6 Students, 60 courses, 12 qualifications, 8 programmes and 1 current ticket |
| Seed authentication | All 12 accounts authenticated with their expected roles |
| SQLite integrity / foreign keys | `ok` / no violations |
| Demo startup and restart | Creates a usable new database, then preserves existing data on restart |

The 68 browser check executions represent 34 scenarios in two modes, not 68 distinct features. These are local test results, not GitHub Actions results. The browser uses a development-mode backend with HTTP cookies; Vite preview verifies the production frontend bundle, not an HTTPS deployment.

## Problems reproduced and fixed in this follow-up

- Course catalog excluded newly created courses without a teacher; with no teaching assignments the empty catalog could fail. Use a left join, an empty teachers array and an empty catalog array.
- Updates to nonexistent courses/programmes could report success. Check target existence and reject invalid metadata before changes. Remove MySQL-style `affectedRows` checks from SQLite programme updates and flatten course-association parameters.
- Student overload history omitted the reviewer because the API used `Submitted_By` while the UI expected `Processed_By`.
- Malformed login inputs and invalid account types were not properly rejected. Validate inputs and roles before inserts; enforce consistent username limits and bcrypt's 72-byte new-password bound. Invalid account creation and duplicate-email failures preserve row counts.
- A fresh checkout needed a reliable active demonstration dataset. `npm run start:demo` now creates/reuses a separate `demo.db` and leaves `pjDB.db` untouched. An existing demo is never reset automatically.

The earlier login fix remains covered: absent/blank `VITE_API_PATH` defaults to `http://localhost:3000/api`; explicit configuration is respected. Both demo roles log in and survive reload without a frontend `.env`.

## Coverage

The original 28 integration tests cover authorization, whitelisted profile changes, UTC ticket boundaries, 18/21-credit limits, concurrent registrations, transaction rollback, grade/CGPA rules, request history, protected files, legacy migration and seeding. Another 15 real-server tests cover every original account, account/course/programme CRUD paths, a new student's programme/ticket/registration flow, actual multipart uploads and restricted downloads, decisions, 21-credit registration after approval, password changes and logout. One startup test checks new-database creation and data retention after restart.

Browser interactions cover both roles and 20 role/page visits, own and Staff-managed profiles, register/drop/register, mitigation attachment submission and rejection, overload approval and reviewer display, course creation/update and discovery without teacher assignment, grade publication, degree audit, protected graded registrations and Staff-route denial for a Student.

The API tests exercise account creation, programme assignment and ticket issuance as writes. Browser tests visit those pages but do not submit every possible field combination. File tests check extension/MIME/size and authorization, not malicious PDF contents. Password/logout tests check the documented cookie behavior, not server-side revocation of an already copied token.

## Reproduce

Follow `readme.md`: install dependencies, run `npm test` in backend and frontend, and build frontend. Backend tests use disposable operating-system temporary directories, separate ports and upload folders. They do not modify the repository's original database.

For browser testing, start backend with `npm run start:demo` against a new `DEMO_DB_PATH`, start frontend, install `playwright-core` at the repository root with `npm install --no-save --package-lock=false playwright-core`, and run `node scripts/browser-workflows.mjs`. Optional variables: `CHROME_PATH`, `FRONTEND_URL`, `EVIDENCE_DIR`. Stop both servers when finished. Repeat with a different fresh demo database and Vite preview for the built frontend. Never reuse the database from a completed browser run: published grades intentionally block subsequent deregistration.

Demonstration credentials: `tmchan / tmchan123!` (Student), `alexwong / alexwong123!` (Staff). Other original seed accounts use `tmchan123!`. Only tmchan receives the demonstration major and a time ticket ending 14 days after initialization; Staff must configure other Students before registration. Changed passwords and existing tickets persist on restart.

## Earlier evidence and limits

The earlier delivery compared migration of the team's original database across all 20 business tables, preserving row counts. Its 28-test and 8-browser-check logs remain historical evidence; the expanded results above supersede their coverage totals.

The group's performance measurements remain the original 2026-11-21 SQLite 3.51.0 experiment, not a new benchmark of this revision. No new large-load/scalability, cross-browser, external-host or HTTPS deployment test is claimed. The prototype serializes handlers in one backend process and retains one enrollment set without semesters, sections, retakes or draft-grade publication. See `reports/REVISION-NOTE.md` and the root README for these boundaries.
