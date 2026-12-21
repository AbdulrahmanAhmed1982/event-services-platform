# QA record (2026-12-21)

The checks below ran against a local PostgreSQL 16 database with the demo seed. Scripts used Playwright (Chromium).

## Automated

- `npm run typecheck`: passes.
- `npm test`: Vitest, 4 files, 15 tests pass (fee breakdown, IBAN validation, chat contact filter, audit hash chain).
- `npm run build`: production build passes.

## End-to-end journeys

**Request journey (REQ-2026-00001)**
1. The owner approved the fee.
2. The entity submitted a request.
3. The auditor sent it to 2 eligible suppliers, and both sent offers.
4. The AI comparison ran in rules mode.
5. The entity selected one offer with initial approval, which created 3 stage invoices.
6. For each stage: deliverable uploaded, entity approved, payment reference sent, finance confirmed.
7. The supplier added a bank account with a sensitive OTP. Finance activated it, and the safety window was simulated.
8. Payouts went VERIFY → DUE → TRANSFERRED.
9. The entity gave final approval and the request was CLOSED. The rating forms then appeared.

**Tender journey**
1. The entity created a tender, the auditor opened it, and 2 suppliers sent sealed bids, each with a fingerprint.
2. While the tender was open, the entity could not see the amounts.
3. After the deadline, the cron job moved it to EVALUATING. The amounts then showed and the bidder names stayed hidden.
4. The award created REQ-2026-00002 (SUPPLIER_RESPONDED), and the other bid was marked NOT_AWARDED.

**AI assistant**
- Rules mode suggested only catalogue services and approved suppliers.
- "Convert to request" pre-filled the request form.

**Scheduled jobs**
- The document expiry alerts and automatic suspension were checked, and a second run created no duplicates.
- A correct cron secret returned 200, a wrong one 401.

## Permissions and isolation (24 of 24 checks pass)

- An entity cannot open another entity's request (404) or the admin pages.
- A supplier can open only requests it was invited to or selected for.
- A supplier cannot download another supplier's documents (403).
- The care role is refused the settings, finance and audit pages. The auditor can review suppliers and their documents.
- A visitor with no session gets 401 on file downloads and is sent to sign-in for portal pages.

## Layout and accessibility

- **Mobile layout:** 14 public pages × Arabic and English, plus 6 portal pages × Arabic and English, at 390px width. No horizontal overflow on either side. The header was fixed for long English labels.
- **Form ids and labels:** each form field now gets a unique id, so repeated forms no longer share ids. Bare selects got accessible labels. Admin and portal pages were checked for duplicate ids and unlabelled inputs.
- **SEO:** `sitemap.xml` lists every public page with Arabic and English alternates; `robots.txt` blocks the portals and APIs.
