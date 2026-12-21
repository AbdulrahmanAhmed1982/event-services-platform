# Database structure

PostgreSQL, managed by Prisma migrations in `prisma/migrations`. The schema is in `prisma/schema.prisma`.

Conventions:
- Every table has a `cuid` id plus `createdAt`/`updatedAt`.
- Money is stored as `Decimal(14,2)` in AED.
- Statuses are enums or documented string values.

## Model groups

| Group | Models | Notes |
|---|---|---|
| Identity | `User`, `Session`, `OtpCode` | `User.kind` is ENTITY, SUPPLIER or PLATFORM, and `roles[]` drive permissions. Failed logins lock the account for 15 minutes after 5 attempts. OTPs are hashed and throttled. |
| Organisations | `Entity`, `Supplier`, `SupplierBankAccount`, `Sequence` | Codes `ENT-YYYY-NNNNN` / `SUP-YYYY-NNNNN` come from `Sequence`. IBANs are encrypted with AES-256-GCM (`DATA_ENCRYPTION_KEY`). |
| Catalogue | `TaxonomyNode`, `ServiceCard`, `ServiceCardVersion`, `CheckpointTemplate`, `SupplierService`, `Pricing`, `ServiceProposal` | Seeded from the report. A card's status is PROPOSED, APPROVED or SUSPENDED. Supplier pricing needs platform approval before it is shown. |
| Documents & agreements | `StoredFile`, `Document`, `Agreement`, `AgreementAcceptance` | `StoredFile` holds the storage key, SHA-256 and the type sniffed from magic bytes. `scanStatus` = TYPE_CHECKED until an antivirus is wired in. Documents carry expiry dates and alert stages. |
| Requests | `ServiceRequest`, `RequestEvent`, `Clarification`, `Offer`, `RequestCheckpoint`, `Deliverable`, `DeliverableVersion`, `Comment`, `Approval`, `Objection` | `RequestEvent` is the timeline. The fee snapshot is stored on the request. |
| Money | `Invoice`, `Payment`, `Payout` | Stage invoices are PENDING until their stage is approved, then DUE, then PAID. Payouts go PENDING_VERIFICATION, then DUE, then TRANSFERRED (or HELD). |
| Tenders | `Tender`, `TenderInvite`, `TenderBid`, `TenderClarification` | Each bid is SHA-256 fingerprinted (`hash`). One bid per supplier per tender. |
| Quality | `Rating` | Ratings can be submitted only after the request is closed. They have edit and reply windows and can be moderated. |
| Communication | `Notification`, `NotificationPreference`, `EmailOutbox`, `Conversation`, `Message`, `MessageRead`, `CustomerCase`, `CaseMessage` | Request chat runs through the contact filter. Customer care cases have SLAs by priority. |
| Supplier growth | `CoreRecord`, `SupplierSearchCase`, `SearchCandidate`, `MissingServiceRequest`, `SavedSearch`, `SearchLog` | Each candidate supplier must be approved by the owner before anyone contacts it. |
| Governance | `AuditLog`, `AiDecision`, `Setting` | `AuditLog` rows are hash-chained (`prevHash` → `hash`), so tampering is detectable. `Setting` holds the platform settings JSON. |

## Main lifecycles

**ServiceRequest** (`RequestStatus`)

```
DRAFT → SUBMITTED → (NEEDS_COMPLETION ↺) → [PENDING_OWNER_APPROVAL if sensitive] → SENT_TO_SUPPLIER
      → SUPPLIER_RESPONDED → AWAITING_INITIAL_APPROVAL → IN_PROGRESS → FINAL_APPROVED → CLOSED
NO_SUPPLIER: no approved supplier covers it, so a supplier search case is opened. CANCELLED from any open state.
```

**Supplier** (`SupplierStatus`)

```
PROPOSED → APPROVED_FOR_CONTACT (owner) → CONTACTED → UNDER_REVIEW ⇄ INCOMPLETE_DOCS → APPROVED
APPROVED → SUSPENDED (manual, or automatic on an expired essential document) → APPROVED
Also EXCLUDED, REJECTED
```

**Entity:** PENDING → APPROVED, INCOMPLETE, SUSPENDED or REJECTED.

**Offer:** SUBMITTED → SELECTED, NOT_SELECTED, WITHDRAWN or EXPIRED.

**Tender:** DRAFT → UNDER_AUDIT → (NEEDS_COMPLETION) → OPEN → EVALUATING → AWARDED (this creates a ServiceRequest). It can also end as CANCELLED or CLOSED_NO_BIDS.

## Migrations

| Migration | Change |
|---|---|
| `20261220210715_init` | Full schema |
| `20261220212843_fee_snapshot` | Fee snapshot columns on requests |
| `20261221030000_file_scan_status` | Honest `TYPE_CHECKED` scan status |

Apply in production with `npm run db:migrate`. Never run `prisma migrate dev` against production.

## Backups

Back up three things together:
- the PostgreSQL database;
- the `STORAGE_DIR` volume;
- the `DATA_ENCRYPTION_KEY`, kept separately and securely.

Encrypted IBANs cannot be recovered without the key.
