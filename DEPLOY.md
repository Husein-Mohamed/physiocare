# Deploying PhysioCare to Vercel

PhysioCare runs as **two Vercel projects from this one repository**:

| Project            | Root Directory | What it is                                                         |
| ------------------ | -------------- | ------------------------------------------------------------------ |
| `physiocare` (web) | `apps/web`     | The Next.js app people open. It forwards `/api/*` to the API.      |
| `physiocare-api`   | `apps/api`     | The NestJS API, running as a Vercel Function.                      |

Browsers only ever talk to the web project. It passes `/api` requests on to the API, so the
sign-in cookies stay on your own domain and no cross-site setup is needed. The build settings for
both projects are already in their `vercel.json` files, so you don't have to set build commands.

Allow about 20 minutes. Steps 1–2 happen once, on your computer.

---

## 1. Create the production database (MongoDB Atlas)

Use a **new, empty database** just for production, never your development data. The demo seed
creates accounts with a password that is published in this repository.

1. In Atlas, open your cluster and pick a new database name, e.g. `physiocare_prod`. It's created
   on first use.
2. **Database Access** → add a database user just for production, with `readWrite` on
   `physiocare_prod` only. Use a long generated password.
3. **Network Access** → add `0.0.0.0/0`. Vercel Functions don't have fixed IP addresses, so Atlas
   can't allow-list them individually. The strong password and Atlas's TLS still protect the data.
4. On your computer, create `apps/api/.env.production` from the example and fill it in:

   ```bash
   cp apps/api/.env.production.example apps/api/.env.production
   ```

   `DATABASE_URL` is the connection string for the user above, with `/physiocare_prod` in it.
   `ADMIN_*` is your own first administrator account. This file is git-ignored; never commit it.

5. Run the one-time setup. It creates the indexes and your administrator, and never deletes
   anything:

   ```bash
   npm run db:setup:prod -w @physio/api
   ```

6. Delete the `ADMIN_PASSWORD` line from `.env.production`.

## 2. Generate the two secrets

Run this twice and keep both values (they must be different):

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

## 3. Deploy the API

1. In Vercel: **Add New → Project**, then import the `physiocare` GitHub repository.
2. Name it `physiocare-api`, and set **Root Directory** to `apps/api`.
3. Under **Environment Variables**, add:

   | Name                 | Value                                                              |
   | -------------------- | ------------------------------------------------------------------ |
   | `DATABASE_URL`       | the production connection string from step 1                       |
   | `JWT_ACCESS_SECRET`  | first secret from step 2                                           |
   | `JWT_REFRESH_SECRET` | second secret from step 2                                          |
   | `CORS_ORIGINS`       | the web app's address, e.g. `https://physiocare.vercel.app`        |

   Do **not** add `NODE_ENV`. Vercel handles it, and the API always runs in production mode there.
4. **Deploy**. When it's done, open `https://physiocare-api.vercel.app/api/health` (use your
   project's domain). You should see `{"status":"ok",…}`.

## 4. Deploy the web app

1. **Add New → Project** again, with the same repository.
2. Name it `physiocare`, and set **Root Directory** to `apps/web`.
3. Environment variables:

   | Name                      | Value                                                        |
   | ------------------------- | ------------------------------------------------------------ |
   | `API_URL`                 | the API's production domain, e.g. `https://physiocare-api.vercel.app` |
   | `NEXT_PUBLIC_DEMO_LOGINS` | `false`                                                      |

   Use the API's **production domain**, not the address of a single deployment. Deployment
   addresses change, and Vercel may put a login wall in front of them.
4. **Deploy**, then open the site and sign in with the administrator from step 1.

If the web app ends up on a different address than the one you put in `CORS_ORIGINS` (a custom
domain, say), update `CORS_ORIGINS` on the API project and redeploy it.

## 5. First sign-in

1. **My account** → change your password.
2. **Clinic settings** → clinic name, currency, session fee, tax.
3. **Staff** → add your physiotherapists and front-desk staff.

---

## Things to know

- **Preview deployments share production data.** Vercel builds a preview for every branch and
  pull request, and each one uses the same `API_URL`. To keep previews away from real patients,
  set `API_URL` (web) and `DATABASE_URL` (API) differently for the **Preview** environment, or turn
  previews off.
- **Rate limits are per server instance.** Sign-in is limited to 10 attempts a minute per address
  and account, but each running copy of the API counts separately. That's fine for a clinic; a
  large public deployment would want a shared store (e.g. Redis).
- **Audit log addresses.** Requests reach the API through the web project, so the IP address in
  the audit log may be Vercel's rather than the user's.
- **First request after a quiet spell** takes a second or two while the API starts.
- **Custom domain:** add it to the web project (**Settings → Domains**), then add it to
  `CORS_ORIGINS` on the API.

## If something goes wrong

| Symptom                                               | Fix                                                                                  |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Web build fails: "Set the API_URL environment variable" | Add `API_URL` to the web project and redeploy.                                     |
| API logs "Invalid environment configuration"          | The message names the variable. Secrets must be 32+ characters and different; `CORS_ORIGINS` must be `https://`. |
| `/api/health` returns 500 or times out                | Atlas **Network Access** must include `0.0.0.0/0`; check the `DATABASE_URL` user and password. |
| Sign-in works but you're immediately signed out       | `API_URL` must be `https://`, and the API must be on its production domain.          |
| "Incorrect email or password" for your admin          | Re-run step 1.5. It reports whether an administrator already exists.                 |

## Before every release

```bash
npm run test:all   # unit, API end-to-end and browser tests (see README → Testing)
```
