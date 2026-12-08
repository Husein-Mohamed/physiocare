# PhysioCare

A practice management system for physiotherapy clinics: patients, scheduling, SOAP notes, treatment plans, home exercise programmes, billing and an audit trail.

| Layer    | Stack                                                                                          |
| -------- | ---------------------------------------------------------------------------------------------- |
| Web      | Next.js 16 (App Router, Cache Components), React 19, Tailwind CSS 4, TanStack Query, Radix UI |
| API      | NestJS 12 (ESM), Zod validation through Standard Schema, JWT access + rotating refresh tokens  |
| Data     | MongoDB (replica set) with Prisma 6.19                                                        |
| Shared   | `@physio/shared`: Zod schemas, enums, DTO types and billing maths used by both sides          |

## Quick start

You need Node.js 22.22+ (24 LTS recommended) and MongoDB 7+ installed locally (only the `mongod` binary is used).

```bash
npm install
cp apps/api/.env.example apps/api/.env        # then set both JWT secrets to random 32+ char strings
cp apps/web/.env.example apps/web/.env.local

npm run db            # terminal 1: starts a single-node replica set on port 27018 (data in .mongo-data/)
npm run build:shared
npm run db:push       # creates collections and indexes
npm run db:seed       # demo data (refuses to run with NODE_ENV=production)

npm run dev:api       # terminal 2: http://localhost:4000/api
npm run dev:web       # terminal 3: http://localhost:3000
```

Generate a secret with `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`.

### Why a replica set?

Prisma's MongoDB connector needs transactions, and MongoDB only offers them on a replica set. `npm run db` runs a private single-node set on port 27018, so it never touches a MongoDB service you already run on 27017. Instead you can use MongoDB Atlas, or Docker (`mongo:7 --replSet rs0`, then run `rs.initiate()` once). Either way, point `DATABASE_URL` at it.

### Demo accounts

All use the password `Physio2026!`.

| Email                      | Role            |
| -------------------------- | --------------- |
| `admin@physiocare.dev`     | Administrator   |
| `amina@physiocare.dev`     | Physiotherapist |
| `daniel@physiocare.dev`    | Physiotherapist |
| `sara@physiocare.dev`      | Physiotherapist |
| `frontdesk@physiocare.dev` | Front desk      |

## Roles

| Capability                                   | Admin     | Physiotherapist | Front desk |
| -------------------------------------------- | --------- | --------------- | ---------- |
| Patients and scheduling                      | ✓         | ✓               | ✓          |
| Clinical records (plans, notes, programmes)  | read only | ✓               | –          |
| Exercise library                             | ✓         | ✓               | –          |
| Billing                                      | ✓         | –               | ✓          |
| Progress reports, discharging a patient      | ✓         | ✓               | –          |
| Staff accounts, audit log, reports           | ✓         | –               | –          |
| Clinic settings (details, fees, defaults)    | ✓         | –               | –          |

The API enforces these rules. The UI only hides what a role can't use.

## How it works

```
apps/web  ──/api/* rewrite──▶  apps/api  ──Prisma──▶  MongoDB (replica set)
   └──────── both import ────────┘
              packages/shared
```

- **One origin.** Next.js rewrites `/api/*` to the API, so the browser only ever talks to the web origin. That keeps the auth cookies first-party.
- **Auth.** A 15-minute JWT sits in the httpOnly cookie `pc_access`. The refresh token is opaque, only its HMAC is stored, and it lives in the httpOnly cookie `pc_refresh`, scoped to `/api/auth`. Refresh tokens rotate on every use, and reusing an old one revokes the whole session. Each access token is tied to its session: on every request the API checks that the session is still live and the account active, and reads the role from the database, so signing out, deactivating a user, changing their role or changing a password takes effect on the next request. Tokens are HS256 with a fixed issuer and audience. Login responses take the same time whether or not the email exists, and login is rate limited.
- **Scheduling.** Overlaps are checked for both the therapist and the patient inside a transaction that takes a per-person lock document. Concurrent bookings for the same slot therefore conflict instead of both succeeding. A `409` includes the clashing appointment, so the UI can show it in local time. Status changes follow an explicit state machine (`APPOINTMENT_TRANSITIONS` in `packages/shared`). Repeat bookings (every 1, 2 or 4 weeks, up to 26 visits) are computed in the browser's local time, so a 09:00 visit stays at 09:00 across daylight-saving changes. Each date is booked separately: dates that clash are skipped and listed, and the rest are booked.
- **Clinic settings.** A single `clinic_settings` document holds the clinic's name and contact details (printed on invoices and progress reports), the currency, the standard session fee, the tax rate, payment terms and the default appointment length. New invoices and bookings start from these values.
- **Reports.** Monthly payments collected, completed visits, new patients and no-show rate, plus clinician workload and the mix of visit types, all bucketed by the viewer's local calendar month.
- **Discharge.** Discharging a patient completes their open treatment plans, ends active home programmes and cancels future bookings in one transaction. The printable progress report summarises attendance, the pain trend, plan goals and outcome measures from signed notes.
- **Clinical notes.** SOAP format. Only the author can edit a draft. Signing needs all four sections, and a signed note is locked. An appointment can have at most one note.
- **Billing.** Totals are always computed on the server (`computeInvoiceTotals`). A session can only be on one live invoice. Payments are applied with optimistic concurrency, so they can never exceed the balance. An invoice can only be voided while nothing has been paid on it.
- **Audit.** Every write, and every view of a clinical record, is logged with user, route and status. Request bodies are never stored.
- **Validation.** One Zod schema per payload in `packages/shared` drives both the API (`StandardSchemaValidationPipe`) and the forms (`react-hook-form` with `zodResolver`).

## Scripts

| Command                | What it does                                     |
| ---------------------- | ------------------------------------------------ |
| `npm run db`           | Start the local MongoDB replica set              |
| `npm run dev:api`      | API in watch mode                                |
| `npm run dev:web`      | Web app in dev mode                              |
| `npm run db:push`      | Sync the Prisma schema to the database           |
| `npm run db:seed`      | Wipe and reseed demo data                        |
| `npm run build`        | Build shared, API and web for production         |
| `npm test`             | API unit tests (Vitest)                          |
| `npm run test:api`     | API unit + end-to-end tests                      |
| `npm run test:browser` | Browser tests in Chrome (Playwright)             |
| `npm run test:all`     | Everything above, in order                       |

## Testing

The tests never touch your real database. Each run starts its own throwaway MongoDB on a free local
port (data in a temp folder), loads the demo seed, and deletes it afterwards. The API ignores `.env`
when `NODE_ENV=test`, and the test launcher refuses any database that isn't `127.0.0.1/physiocare_e2e`.
You need MongoDB Community Server installed (or `MONGOD_PATH` set); it does not need to be running.

- **API end-to-end** (`apps/api/test/*.e2e-spec.ts`, ~140 tests, about 30 s): the real app (guards,
  validation, Prisma) over HTTP. Covers sign-in, cookies, refresh rotation and replay detection,
  sign-out and deactivation, rate limiting, the full role matrix, patients, booking conflicts and
  repeat series, visit statuses, treatment plans, SOAP note signing and locking, exercises and home
  programmes, discharge, invoices, payments (including two payments racing), voiding, staff,
  settings, reports and the audit log.
- **Browser** (`e2e/*.spec.ts`, about 1 min plus a build): your installed Chrome against a production
  build of the web app (built into `apps/web/.next-e2e`, so your own build is untouched) on ports
  3101/4101. Covers sign-in and sign-out, redirects, every page for each role, registering a patient,
  and the phone layout. Any page error, console error or CSP violation fails the test. Set
  `E2E_BROWSER_CHANNEL=chromium` (after `npx playwright install chromium`) if Chrome isn't installed.
  Failure screenshots and traces land in `test-results/`; `npx playwright show-report` opens the report.

## Production notes

**Deploying to Vercel:** follow [DEPLOY.md](DEPLOY.md) step by step. It covers the database, both projects and their settings.

- Set `NODE_ENV=production` (automatic on Vercel), use strong unique JWT secrets, and serve over HTTPS. Cookies are `Secure` in production. In production the API refuses to start with the example secrets, with the same value for both secrets, or with a non-https `CORS_ORIGINS` (localhost excepted).
- The web app sends a Content-Security-Policy (same-origin scripts, styles, fonts and API calls; no framing), HSTS, and the usual hardening headers.
- Never commit `apps/api/.env` or `apps/web/.env.local`; both are git-ignored. If a real database password or secret has ever been shared or committed, rotate it.
- Set `CORS_ORIGINS` to the web origin and `API_URL` (web) to the API's internal address.
- Run the API with `npm run start:prod -w @physio/api` and the web app with `npm run start -w @physio/web` after `npm run build`.
- Use a managed MongoDB replica set with backups. Patient data is health data, so check the regulations that apply to you (e.g. HIPAA, GDPR) before going live.
