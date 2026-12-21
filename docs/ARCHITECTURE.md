# Architecture

## Stack

| Layer | Choice |
|---|---|
| Web framework | Next.js 16 App Router (Turbopack), React 19, Server Components and Server Actions |
| Language | TypeScript (strict) |
| Styling | Tailwind CSS v4 with design tokens (`ink` navy, `gold`, `ivory`, `paper`) in `src/app/globals.css` |
| Database | PostgreSQL via Prisma 7 (`@prisma/adapter-pg`); client generated to `src/generated/prisma` |
| Auth | Custom: bcrypt passwords, email OTP second step, HMAC-signed `evp_session` cookie, DB-backed sessions (12h) |
| Validation | Zod on every server action |
| Email | Nodemailer SMTP, with every message recorded in `EmailOutbox` |
| Files | Local disk / mounted volume (`STORAGE_DIR`), served only through `/api/files/[id]` after authorisation |
| AI | Anthropic Claude (`@anthropic-ai/sdk`) with a deterministic rules fallback |
| Tests | Vitest unit tests; Playwright end-to-end scripts used during QA |

## Layout

```
src/
  app/
    [locale]/(site)/      public site: home, services, suppliers, assistant, how it works, fees, contact,
                          missing service, register (entity/supplier), login, recover, privacy, terms
    [locale]/app/         signed-in portals: entity, supplier and platform (admin/*) share one shell;
                          the sidebar and each page are filtered by account kind and permission
    api/files/[id]        authorised file download
    api/cron              scheduled jobs (Bearer CRON_SECRET)
    sitemap.ts, robots.ts SEO
  proxy.ts                locale routing (/ → /ar or /en by cookie, then Accept-Language)
  server/*-actions.ts     all mutations ("use server"), grouped by area
  lib/                    domain logic: permissions, requests, tenders, money/fees, catalog search,
                          notify, audit, jobs, ai, storage, email, otp, crypto, settings
  components/             ui kit (ui.tsx), site chrome, app shell, client widgets
prisma/
  schema.prisma, migrations/, seed.ts, seed-demo.ts, seed-data/ (catalogue from the report)
```

## Request handling

Every server action goes through `act()` in `src/lib/actions.ts`:

1. Parse the `FormData` with a Zod schema. Field errors go back to the form in both languages.
2. Load the session user and check account kind and permission (`can(user, perm)` in `lib/permissions.ts`).
3. Run the domain function inside a transaction where needed.
4. Write a hash-chained `AuditLog` row and send notifications.
5. Return an `ActionState`, or redirect.

Pages use `guard()` (signed-in, kind and permission) or `ctx()` (optional user) from `lib/page.ts`.

## Data isolation

- `requestScope(user)` in `lib/requests.ts` is the single filter for requests.
  - An entity sees its own entity's requests.
  - A supplier sees only requests it was invited to or selected for.
  - Platform staff see requests according to their role.
- The same scope protects deliverables, messages and file downloads.
- Tender bids are sealed. Amounts stay hidden from everyone, platform included, until the bid deadline passes and the tender moves to EVALUATING.
- Bidders stay anonymous until the award, according to the tender's disclosure rule.
- Chat messages pass through `lib/contact-filter.ts`, which blocks phone numbers, emails, URLs and IBANs (anti-circumvention).

## Business rules enforced in code

- **Prices.** No prices are invented. A card without approved pricing shows "يحدد بعد اكتمال الحصر واعتماد التسعير".
- **Ratings.** No ratings are invented. A supplier with no completed request shows "لا تقييم بعد".
- **Supplier status.** Only `APPROVED` suppliers appear publicly and are eligible for requests, tenders and AI suggestions.
- **Automatic suspension.** A supplier whose essential document expires is suspended automatically by the documents job.
- **Platform fee.**
  - The fee is always shown in a breakdown (`lib/money.ts`).
  - Initial approval of a request is blocked until the owner approves the fee settings.
  - Each request keeps a snapshot of the fee at selection.
- **Supplier search.** The owner must approve a candidate before it is contacted (`APPROVED_FOR_CONTACT`).
- **Staff names.** Staff names are never shown to clients or suppliers. The UI shows a team name instead (e.g. "خدمة المتعاملين").
- **Bank account changes.** A new supplier bank account needs a sensitive OTP, finance activation and a safety window before any payout.

## Scheduled jobs (`lib/jobs.ts`)

| Job | Effect |
|---|---|
| `documents` | Sends expiry alerts at 60/30/7 days, marks documents EXPIRED, and auto-suspends suppliers whose essential document expired |
| `deadlines` | Expires unanswered invitations (and returns the request to the auditor if nobody answered); expires offers past their validity date |
| `tenders` | Moves OPEN tenders past their deadline to EVALUATING, or to CLOSED_NO_BIDS if no bids came in |
| `savedSearches` | Notifies users of new matching services and deactivates expired searches |
| `cleanup` | Deletes expired sessions and OTP codes |

All jobs are idempotent. Trigger them with `GET /api/cron` and an `Authorization: Bearer $CRON_SECRET` header, or from Admin → Settings → "Run jobs now".

## AI assistant (`lib/ai.ts`)

1. Rules first. The assistant matches keywords and synonyms against the catalogue.
2. If an API key is set and the user consented, Claude ranks and explains the matches. It returns structured JSON, and any slug not in the catalogue is dropped.
3. Suppliers come only from `eligibleSuppliers()`, so only approved suppliers are suggested.
4. Every run is stored in `AiDecision` together with its input, output, sources and model. The log is visible at Admin → AI log.
5. The assistant never sends, contracts or pays. It shows an AI disclosure and offers a route to a human.
