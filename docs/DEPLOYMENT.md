# Deployment

The app is a standard Node.js server (`next start`) and needs a long-lived process. It is not a
static export, because it uses server actions, a database and persistent file storage.

## Requirements

- Node.js 22 LTS
- PostgreSQL 14+ (16 tested)
- A persistent volume for `STORAGE_DIR`
- HTTPS in front of the app (reverse proxy or platform load balancer). Cookies are `Secure` in production.

## Steps

```bash
git clone <repo> && cd event-services-platform
cp .env.example .env            # fill in every required value (docs/ENVIRONMENT.md)
npm ci                          # runs prisma generate
npm run db:migrate              # apply migrations
npm run db:seed                 # first deploy only; safe to rerun (idempotent)
npm run build
NODE_ENV=production npm start   # listens on PORT (default 3000)
```

After the first seed:
1. Sign in as `owner@platform.local`.
2. Change every staff password, or set `SEED_STAFF_PASSWORD` beforehand and rotate it after.
3. Go to **Admin → Settings** and set the brand name, the legal entity and the fee. Then approve the fee.

Do **not** run `db:seed:demo` on production. It is refused unless `ALLOW_DEMO_SEED=true`.

## Scheduled jobs

Call the cron endpoint at least hourly:

```bash
# crontab example
0 * * * * curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://your-domain/api/cron > /dev/null
```

To run selected jobs only, add `?jobs=documents,deadlines,tenders,savedSearches,cleanup`.

The tender deadline check is more accurate if it runs more often, e.g. every 10 minutes with `?jobs=tenders,deadlines`.

## Process and hosting options

- **VM or container:** run `npm start` under systemd, PM2 or Docker. Put Nginx or Caddy in front for TLS. Mount `STORAGE_DIR` on a persistent disk.
- **Managed platforms (Vercel, Render, Fly, AWS App Runner, etc.):** use a managed Postgres. Local disk there is ephemeral, so either mount a volume or add an object storage adapter first (see ENVIRONMENT.md). Use the platform scheduler for `/api/cron`.
- **UAE data residency:** if required, host the database and storage in a UAE region. This is an open decision in the report.

## Vercel + Neon (early launch)

The repo includes `vercel.json` and `scripts/vercel-build.sh`. On each deploy the build applies migrations, runs the
idempotent base seed and `prisma/seed-launch.ts`, then builds.

- Add a Neon Postgres database from the Vercel Marketplace (Storage tab). It sets `DATABASE_URL` and `DATABASE_URL_UNPOOLED`.
- Set `STORAGE_DRIVER=db` (no persistent disk on Vercel; files are kept in PostgreSQL, max 4 MB each).
- Set `APP_URL`, `SESSION_SECRET`, `DATA_ENCRYPTION_KEY`, `CRON_SECRET`, `SEED_STAFF_PASSWORD`.
- Without SMTP, set `ALLOW_OTP_ON_SCREEN=true` only for the early launch; replace with SMTP as soon as possible.
- Vercel Cron calls `/api/cron` daily (Hobby plan limit) with the `CRON_SECRET` bearer token. Use a more frequent external scheduler for production.

`seed-launch.ts` sets **temporary** values only when no platform settings exist yet: the brand name (flagged temporary)
and a 10% platform fee deducted from the supplier (flagged temporary). A banner on every page and a list in
Admin → Settings show what is still temporary. Bank details are never set by the seed; invoices say they are pending
until `PLATFORM_COLLECTION_*` is configured.

## Health checks and operations

- Liveness: `GET /ar` returns 200.
- Logs: stdout. Business events are in the audit log (Admin → Audit log), emails in Admin → Outbox, AI runs in Admin → AI log.
- Backups: back up the database and `STORAGE_DIR` together, and keep `DATA_ENCRYPTION_KEY` safe.
- Updates: `git pull && npm ci && npm run db:migrate && npm run build`, then restart.

## Pre-launch checklist

- [ ] All required env vars set; secrets generated randomly, not copied from examples
- [ ] SMTP verified (send a test sign-in code)
- [ ] Collection bank account configured
- [ ] Brand name, legal entity and fee set and approved in Settings
- [ ] Staff passwords changed; unused staff accounts disabled
- [ ] Cron configured and seen running (Admin → Audit log shows `jobs.run`)
- [ ] Backups scheduled and a restore tested
- [ ] Images replaced or credited (public/images/CREDITS.md)
- [ ] Legal texts (privacy, terms, agreements) reviewed by counsel
