# Event Services Platform · منصة خدمات الفعاليات

A bilingual (Arabic RTL first, English LTR) marketplace for event services in the UAE. Government
entities and event organisers find approved suppliers, send requests, compare offers, run sealed
tenders, approve milestones, pay by bank transfer and rate the work. The platform audits requests,
reviews suppliers and their documents, and keeps finance, customer care and the audit trail.

The build follows the technical report v0.3 (2026-12-20): 53 screens (S-01..S-53) and
87 requirements (REQ-001..087). The brand name is still to be decided and is set in
Admin → Settings.

## Quick start (local)

Requires Node 22+ and PostgreSQL 14+.

```bash
cp .env.example .env          # fill in DATABASE_URL, SESSION_SECRET, DATA_ENCRYPTION_KEY, CRON_SECRET
npm install                   # also runs prisma generate
npm run db:migrate            # apply migrations
npm run db:seed               # catalogue, agreements, five platform staff accounts
npm run db:seed:demo          # optional: labelled "[اختبار]" demo entities and suppliers
npm run dev                   # http://localhost:3000
```

Demo accounts (only after `db:seed:demo`; password `Demo#Test2026`):

| Organisation code | Email | Role |
|---|---|---|
| ENT-2026-00001 | entity.admin@demo.test | Entity admin (Abu Dhabi) |
| ENT-2026-00002 | organizer.admin@demo.test | Entity admin (Dubai, English) |
| SUP-2026-00001 | supplier.av@demo.test | Supplier admin |
| SUP-2026-00002 | supplier.safety@demo.test | Supplier admin |
| SUP-2026-00003 | supplier.marketing@demo.test | Supplier admin |

Platform staff (`owner@`, `auditor@`, `finance@`, `care@`, `growth@platform.local`) sign in without
an organisation code. Their password is `SEED_STAFF_PASSWORD`, or a random one printed once by the seed.
Sign-in uses a password and then a 6-digit code. Without SMTP, in development, the code is shown on screen.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run db:migrate` | Apply migrations (`prisma migrate deploy`) |
| `npm run db:seed` | Idempotent base seed |
| `npm run db:seed:demo` | Labelled demo data (refused in production unless `ALLOW_DEMO_SEED=true`) |
| `npm test` | Unit tests (Vitest) |
| `npm run typecheck` | TypeScript check |

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Database structure](docs/DATABASE.md)
- [Environment variables, integrations and credentials](docs/ENVIRONMENT.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Admin guide](docs/ADMIN-GUIDE.md)
- [Assumptions, open decisions and known issues](docs/ASSUMPTIONS.md)
- [QA record](docs/QA.md)
- [Image credits](public/images/CREDITS.md)
