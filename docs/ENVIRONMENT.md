# Environment variables, integrations and credentials

A template is in `.env.example`. Never commit `.env`; it is already in `.gitignore`.

## Variables

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `APP_URL` | Yes (prod) | Public base URL for metadata, the sitemap and email links |
| `SESSION_SECRET` | Yes | 32+ characters; signs session cookies. The app refuses to start sessions without it. |
| `DATA_ENCRYPTION_KEY` | Yes | 32 bytes, base64; encrypts IBANs. Rotating it needs a re-encryption script. |
| `STORAGE_DIR` | Yes | Persistent directory for uploads (default `./storage`) |
| `CRON_SECRET` | Yes | 16+ characters; protects `/api/cron`. If missing, the endpoint returns 503. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | For email | Without `SMTP_HOST`, emails are stored in Admin → Outbox as LOGGED and are not sent. |
| `PLATFORM_COLLECTION_IBAN`, `..._BANK`, `..._BENEFICIARY` | For payments | The collection account shown on invoices. Empty means the UI says the details are pending. |
| `PAYMENT_GATEWAY_PROVIDER`, `PAYMENT_GATEWAY_SECRET_KEY` | No | Reserved. No gateway adapter exists yet, so keep this `none`. |
| `ANTHROPIC_API_KEY` | No | Enables Claude in the assistant and offer comparison |
| `AI_MODEL` | No | Default `claude-opus-5-5` |
| `AI_ENABLED` | No | Set `false` to force rules-only mode even with a key |
| `SEED_STAFF_PASSWORD` | No | Password for the seeded staff accounts. Otherwise random passwords are printed once. |
| `ALLOW_DEMO_SEED` | No | Allows the demo seed in production. Use on demo servers only. |
| `ALLOW_OTP_ON_SCREEN` | No | Shows sign-in codes on screen when there is no SMTP in production. **Insecure**; demo servers only. |

## Integration status

| Integration | Status | What is needed to go live |
|---|---|---|
| Email (SMTP) | Implemented | An SMTP account (e.g. Amazon SES, Microsoft 365, SendGrid) with SPF/DKIM for the sending domain. Until then sign-in codes cannot reach users in production. |
| Bank transfer collection | Implemented | Finance matches transfers by reference and confirms them in Admin → Finance. Needs the licensed entity's collection account details. |
| Online payment gateway | **Not implemented** | The report leaves the provider as an open decision. Once one is chosen (e.g. a UAE acquirer), build a checkout and webhook adapter in `src/lib/payments.ts` and add it to `IMPLEMENTED`. The UI never simulates card payments. |
| Supplier payouts | Implemented as a ledger | Transfers happen in the bank. Finance records the transfer reference. No bank API integration. |
| AI (Anthropic Claude) | Implemented; off without a key | An Anthropic API key, plus a signed DPA and legal review before client data is sent. Users must tick a consent box for each request. Without a key the assistant uses catalogue rules only and says so. |
| File storage | Local disk / volume | For multiple servers, mount shared storage, or add an S3-compatible adapter in `src/lib/storage.ts`. |
| Antivirus scanning | **Not implemented** | Uploads are type-checked by magic bytes and size-limited. Add ClamAV or a cloud scanner and set `scanStatus` to `CLEAN` after it passes. |
| SMS / WhatsApp | Not implemented | The report does not require it for launch; OTP goes by email. |
| UAE Pass / government SSO | Not implemented | An open decision in the report. It would need UAE Pass onboarding credentials. |
| Scheduler | Implemented (endpoint) | A cron service must call `/api/cron` (see DEPLOYMENT.md). |

## External accounts and credentials to obtain

1. A PostgreSQL host, with backups enabled.
2. An SMTP provider and DNS access for SPF, DKIM and DMARC.
3. The domain and a TLS certificate.
4. The collection bank account of the licensed legal entity.
5. An Anthropic API key, with the DPA signed (optional).
6. A cron or scheduler service (system cron, the hosting platform's scheduler, or GitHub Actions).
7. Later: a payment gateway merchant account, antivirus or scanning service, and UAE Pass, if those are chosen.
