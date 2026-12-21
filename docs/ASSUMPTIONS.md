# Assumptions, open decisions and known issues

## Assumptions made during the build

| Topic | Assumption | How to change |
|---|---|---|
| Brand name | Placeholder "منصة الفعاليات / Events Platform" (the report leaves it TBD) | Admin → Settings |
| Legal entity | Placeholder "[الكيان المرخص]"; permit flag off | Admin → Settings |
| Platform fee | 0% and **not approved** by default. VAT 5% (UAE). | Admin → Settings → Fee |
| Payment model | Client pays the platform by bank transfer; the platform pays the supplier after stage approval | Settings, plus code for a gateway |
| Second sign-in factor | Email OTP on every sign-in, plus a sensitive OTP for bank changes | `lib/otp.ts` |
| Session length | 12 hours, absolute | `lib/session.ts` |
| Attachments | 10 MB; PDF, PNG, JPEG, WebP, DOCX, XLSX | Admin → Settings |
| Document alerts | 60 / 30 / 7 days before expiry | Admin → Settings |
| Sensitive request threshold | Audience of 10,000 or more needs owner approval | Admin → Settings |
| Bank safety window | 72 hours after a new bank account is activated | Admin → Settings |
| Currency | AED only | — |
| Catalogue | Imported from the report's service list; real supplier prices are entered by suppliers and approved by the platform | Admin → Catalogue |

## Open decisions for the business

1. The brand name and visual identity (logo). The navy and gold palette is already applied.
2. The fee value and who pays it.
3. Online payment gateway: whether to use one, and which provider.
4. The SMTP provider and sending domain.
5. AI: whether to enable the provider, the DPA, and whether visitors may use it.
6. Hosting region and data residency.
7. UAE Pass or other SSO.
8. Legal texts (terms, privacy, supplier and entity agreements). The seeded versions are drafts based on the report.

## Known issues and limits

- **`npm audit`: 3 high-severity advisories in `effect`.** They come from `@prisma/config` and affect the Prisma **CLI** used for migrations, not the runtime client. The automatic fix downgrades Prisma, which would break the app. Re-check when Prisma releases an update.
- **No antivirus scanning** of uploads. Files are only type-checked (`scanStatus = TYPE_CHECKED`).
- **No online payment gateway.** Bank transfer only, and never simulated.
- **File storage is local.** Running several servers needs shared storage or an object storage adapter.
- **AI runs in rules-only mode** until `ANTHROPIC_API_KEY` is set.
- **Image credits:** the original Unsplash photo links were not recorded (see `public/images/CREDITS.md`).
- **Tests:** unit tests cover the pure modules (fees, IBAN, chat filter, audit hash). The end-to-end journeys were verified with Playwright scripts during QA (see QA.md) but are not yet part of the repo's test suite.
