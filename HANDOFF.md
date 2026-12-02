# Ajja handoff

Shop for a family studio in Collegeville, Pennsylvania. People enquire first. The site does not take payment. Currency is USD. Names, prices, phone, email, hours, and the street stay empty until he types them.

Commands live in `AGENTS.md`. Values live in `.env.local`, which is never committed. This file lists variable names only.

## Environment names

Shop:

- `DATABASE_URL`
- `BLOB_READ_WRITE_TOKEN`
- `SESSION_SECRET`
- `CRON_SECRET`

Owner sign-in and notifications:

- `OWNER_EMAIL`
- `RESEND_API_KEY`
- `EMAIL_FROM`

Staff door, local setup:

- `DEV_ADMIN_EMAIL`
- `DEV_ADMIN_PASSWORD`
- `DEV_ADMIN_TOTP_SECRET`

Photo tidy-up (image-to-image studio sweep):

- `OPENROUTER_API_KEY`

Neon companions already pulled beside `DATABASE_URL`:

- `DATABASE_URL_UNPOOLED`
- `NEON_PROJECT_ID`
- `PGDATABASE`
- `PGHOST`
- `PGHOST_UNPOOLED`
- `PGPASSWORD`
- `PGUSER`
- `POSTGRES_DATABASE`
- `POSTGRES_HOST`
- `POSTGRES_PASSWORD`
- `POSTGRES_PRISMA_URL`
- `POSTGRES_URL`
- `POSTGRES_URL_NON_POOLING`
- `POSTGRES_URL_NO_SSL`
- `POSTGRES_USER`

Also pulled with the Vercel link: `VERCEL_OIDC_TOKEN`.

Optional seed override: `SEED_DIR`.

## Seed

`pnpm seed` runs `node scripts/seed.mjs`. It reads `SEED_DIR`, then `seed/photos`, then `/Users/arnavhazra/Downloads/ajja-art-site-assets`. It strips photo metadata, uploads WebP files to Blob, and creates drafts.

39 poured-painting photographs are in as drafts. Titles and prices are empty, on purpose. Drafts stay off the shop.

Categories Paintings, Woodwork, and Handwork are labels he can rename. The photographs are not assigned to those categories.

## Desk

The desk lives at `/desk`. The sign-in form is public; every inner page, server action, and API write still checks the session.

Main sign-in is email + password, checked against `admin_users.password_hash` (scrypt). Five wrong tries lock that account for 15 minutes. Change the password at the desk screen **Account**.

Create an account or reset a password from a terminal with the production `DATABASE_URL` in the environment:

```
pnpm admin:password owner@example.com
```

It prints a new random password once. Set `NEW_ADMIN_PASSWORD` to choose one instead. The columns come from `drizzle/0002_admin_password.sql`.

Other doors, linked under the form: **Email me a code** (`?code=1`) waits on `OWNER_EMAIL`, `RESEND_API_KEY`, and `EMAIL_FROM`. **Staff with app code** (`?staff=1`) asks for `DEV_ADMIN_EMAIL`, `DEV_ADMIN_PASSWORD`, and a TOTP code from `DEV_ADMIN_TOTP_SECRET`.

Cheat sheet: `/desk/help/print` (`app/desk/help/print/page.tsx`).

The hero headline in settings is “Paintings, woodwork, and pieces made by hand.” The desk keeps `copyNeedsApproval` and shows “Needs your approval.” That line is on the desk. The public site does not show it.

The home hero photograph is a priority `<Image>` shown whole on its plate. See `DESIGN.md`.

## Backups

Desk screen **Bring in / Save a copy** (`app/desk/files/page.tsx`). **Save a copy** calls `GET /api/desk/backup`, downloads `ajja-backup.zip` (words plus photographs), and sets `lastBackupAt`.

Cron is `GET /api/cron/publish`, daily (`0 13 * * *` in `vercel.json`). The request must send `Authorization: Bearer` plus `CRON_SECRET`. The job publishes scheduled pieces, deletes enquiries older than the retention setting (365 days unless that setting changes), hard-deletes trash older than 30 days including their Blob files, and stores a daily encrypted backup in Blob. Restore only from **Files → Restore an automatic backup** after typing `RESTORE`; the app first saves a fresh encrypted safety copy, then replaces catalog, messages, settings, and photo references. Password hashes and live sessions are never exported.

## Google Business Profile

Fill only what is already true.

- Name: Ajja
- Place: Collegeville, Pennsylvania, United States
- Website: the public shop
- What people do: send an enquiry. Payment is arranged off the site.
- Map on the site: the town search, `https://maps.google.com/?q=Collegeville%2C%20Pennsylvania`

Leave these open until he supplies them:

- Phone
- Email
- Hours
- Street

The public site does not list a street or hours until the owner supplies them. Do not invent them on the profile.

## Sign-in recovery

The desk has a password door and an email-code door. If the owner forgets the
password: visit `/desk?code=1`, enter the `OWNER_EMAIL` address from the
env, and a one-time code is emailed to it. That door only appears when
`OWNER_EMAIL` is set (it is, in `.env.local` / Vercel env). There is no
password-reset email — the code door is the recovery path.

## E2E environment

`pnpm test:e2e` needs an isolated (non-production) Neon branch:

- `E2E_ISOLATED=1` — confirms the suite targets a throwaway database
- `E2E_DATABASE_URL` — pooled connection string for the isolated branch
- `E2E_SESSION_SECRET` — session secret fixture (e.g. `e2e-fixture-secret-32chars`)
- `E2E_BLOB_API_URL` — point uploads at the local blob mock (e.g. `https://e2e.public.blob.vercel-storage.com`)
- `E2E_BLOB_READ_WRITE_TOKEN` — dummy token accepted by the local blob mock
- `E2E_DESK_EMAIL`, `OWNER_EMAIL`, `EMAIL_FROM`, `DEV_ADMIN_*` — desk sign-in fixtures

The prod suite (`playwright.prod.config.ts`) serves everything over TLS because
the shipped CSP sends `upgrade-insecure-requests`, which WebKit honours even on
loopback. `e2e/blob-mock.mjs` answers Blob API calls on :443 as
`e2e.public.blob.vercel-storage.com` (add to `/etc/hosts`), and
`e2e/https-proxy.mjs` terminates TLS in front of `next start` on :3443. Both
share a self-signed cert at `e2e/.blob-mock-cert.pem` (gitignored) — regenerate
with:

```
openssl req -x509 -newkey rsa:2048 -nodes \
  -keyout e2e/.blob-mock-key.pem -out e2e/.blob-mock-cert.pem -days 365 \
  -subj "/CN=e2e.local" \
  -addext "subjectAltName=DNS:e2e.public.blob.vercel-storage.com,DNS:localhost,IP:127.0.0.1"
```

Binding :443 needs `sudo -n setcap 'cap_net_bind_service=+ep' "$(readlink -f "$(which node)")"`
on a fresh VM. `pnpm exec playwright install` fetches the WebKit and Firefox
binaries.

## Watching the site

- Vercel Analytics + Speed Insights are wired in `app/layout.tsx`; page and
  Core Web Vitals data land on the project's Vercel dashboard — nothing else
  to configure.
- First-party shop events (views, enquiries, saves) flow through
  `EventBeacon` into `app/api/events`.
- `GET /api/health` returns `{ ok: true }` when the app can reach the
  database, 503 otherwise — point an uptime check at it.
- CI runs lint, typecheck, unit tests and a real `pnpm build` on every push
  and PR, with zero secrets (containerised Postgres behind a Neon-protocol
  proxy). A red build means the change does not ship.

## Rolling back

- Site: Vercel dashboard → Deployments → pick the last good production
  deployment → **Promote to Production**. Instant rollback, no rebuild.
- Data: Neon console → the project → **Branches** → the production branch →
  **Restore** — instant point-in-time restore to before the bad change.
- The desk **Save a copy** zip (words + photographs) is the off-site backup;
  take one before any risky change and after publishing batches.
