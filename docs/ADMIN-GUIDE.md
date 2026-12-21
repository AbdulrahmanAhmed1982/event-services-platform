# Admin guide

Platform staff sign in at `/ar/login` (or `/en/login`) without an organisation code.
Each role sees only its own menu items.

| Role | Main areas |
|---|---|
| Owner (`OWNER`) | Everything, including settings, fee approval, sensitive approvals, users, the audit log and the AI log |
| Auditor (`AUDITOR`) | Auditing requests and tenders, reviewing suppliers and entities, catalogue edits, supplier search |
| Finance (`FINANCE`) | Invoices, payment confirmation, bank account activation, payouts |
| Customer care (`CARE`) | Customer cases, request chat support |
| Growth (`GROWTH`) | Core records, supplier search, supplier review |

Full permission matrix: `src/lib/permissions.ts`.

## First-time setup (Owner)

1. **Settings → General.** Set the brand name (Arabic and English) and the legal entity. Set "commercial permit issued" once the licence exists.
2. **Settings → Fee.**
   - Choose percent or fixed, the value, VAT % and who pays.
   - **Approve the fee.** Until then no request can get initial approval, and clients see that the fee is pending.
3. **Settings → Visibility.** Choose whether visitors see prices, ratings and supplier codes, the missing-service form and the AI assistant.
4. **Settings → Deadlines.** Set the supplier response hours, review and objection days, rating windows, case SLAs and the bank safety window.
5. **Users.** Create staff accounts by role, disable the ones you don't use, and change the seeded passwords.

## Daily work

**Suppliers** (Admin → Suppliers)
1. Review registrations and check the documents (trade licence, insurance and so on).
2. Set the status to APPROVED, INCOMPLETE_DOCS, SUSPENDED or REJECTED.
3. Approve service links and pricing.
4. Only APPROVED suppliers are visible and orderable.

**Entities** (Admin → Entities)
- Approve entity registrations and check the authorisation documents.

**Requests** (Admin → Requests)
1. The auditor checks each submitted request.
2. Then they do one of three things:
   - **Send** it to one or more eligible suppliers.
   - **Ask for completion.**
   - Mark it **No supplier**. This opens a supplier search case.
3. Sensitive requests (large audiences, per settings) wait for owner approval.

**Tenders** (Admin → Tenders)
1. Audit the tender and open it.
2. Bids are sealed until the deadline.
3. The cron job closes the tender to EVALUATING.
4. The entity awards, and the award creates a normal request.

**Finance** (Admin → Finance)
1. Match bank transfers by invoice reference and confirm the payments.
2. Activate new supplier bank accounts after checking the proof.
3. Move payouts from VERIFY to DUE to TRANSFERRED, with the bank reference.
4. HELD stops a payout, for example during an objection.

**Customer care** (Admin → Care)
- Answer cases within their SLA (NORMAL 72h, URGENT 24h, SAFETY 4h by default).
- Escalate decisions to the owner.

**Catalogue** (Admin → Catalogue, Proposals)
- Edit service cards. Each edit creates a version.
- Approve or suspend cards.
- Review service proposals from suppliers.

**Supplier growth** (Admin → Core records, Search, Missing services)
- Track candidate suppliers.
- **The owner must approve a candidate before anyone contacts it.**

**Ratings** (Admin → Ratings)
- Moderate ratings (hide them with a reason). Ratings exist only for completed requests.

**Oversight**
- **Audit log:** the hash-chained record of every action.
- **Outbox:** every email and whether it was SENT, LOGGED or FAILED.
- **AI log:** every assistant and comparison run.
- **Settings → Run jobs now:** triggers the scheduled jobs by hand.

## Rules to keep in mind

- Never enter prices or ratings that were not approved or earned. The UI shows the pending texts instead.
- Don't share staff personal names with clients or suppliers. The UI shows team names.
- The platform does not promise permits. Clients get the permit and document checklist only.
- Chat messages containing contact details are blocked to prevent circumvention.
