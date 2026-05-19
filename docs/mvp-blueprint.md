# Indian GST-Compliant Expense Manager MVP Blueprint

## Objective

This document turns the current monorepo into a concrete MVP plan for a Dockerized, multi-tenant expense management SaaS for Indian SMEs. It is intentionally optimized for a solo founder: fast to build, operationally simple, and structured so it can evolve into true microservices later.

## Recommended Repo Shape

```text
backend/
  auth-service/
  expense-service/
  gst-engine/
  ocr-service/               # add next
  reporting-service/         # add next
frontend/
db/
  init.sql
docs/
  mvp-blueprint.md
docker-compose.yml
```

For existing local databases, use an explicit migration script instead of relying on `init.sql` alone:
- `db/migrations/001_workflow_upgrade.sql`

## MVP Service Boundaries

### `auth-service`

Responsibilities:
- organization onboarding
- user registration and login
- invite acceptance
- JWT/session issuance
- role checks

Owns:
- `organizations`
- `users`
- `organization_users`

### `expense-service`

Responsibilities:
- expense draft and submission lifecycle
- invoice metadata
- approval workflow
- audit logging
- duplicate invoice checks

Owns:
- `expenses`
- `expense_lines`
- `invoices`
- `approval_steps`
- `approval_actions`
- `audit_log`

### `gst-engine`

Responsibilities:
- GSTIN format validation
- state-code extraction
- supply-type determination
- tax calculation
- ITC and RCM rule evaluation

Owns:
- business logic, not primary persisted records

### `ocr-service` (next service to add)

Responsibilities:
- file ingestion
- PDF to image conversion
- image cleanup
- OCR extraction
- field confidence scoring

Suggested stack:
- Python + FastAPI
- Tesseract
- Poppler
- OpenCV

### `reporting-service` (next service to add)

Responsibilities:
- GST monthly summaries
- ITC reports
- blocked ITC reports
- export generation
- materialized view refresh orchestration

## Development Phases

### Phase 1: Make The Monorepo Runnable

Goals:
- `auth-service` runs
- `expense-service` runs
- `gst-engine` runs
- `frontend` serves a placeholder UI
- PostgreSQL initializes correctly

Definition of done:
- `docker-compose up --build` succeeds
- health endpoints are reachable

### Phase 2: Core Expense Workflow

Goals:
- create draft expense
- submit expense
- manager approval
- finance approval
- immutable audit entries

Definition of done:
- one employee can create and submit an expense
- one approver can approve it

### Phase 3: GST-Aware Invoice Intake

Goals:
- upload invoice metadata
- call OCR service
- review extracted fields
- validate GST breakdown
- flag duplicates

Definition of done:
- invoice lands in `REVIEW_REQUIRED` or `VALIDATED`

### Phase 4: Reporting

Goals:
- monthly GST summary
- ITC eligible report
- blocked ITC report
- category spend report
- CSV export

## Canonical Workflow

### Manual Expense Entry

1. Employee creates a draft expense.
2. Frontend validates required fields.
3. Backend stores record as `DRAFT`.
4. User submits expense.
5. Expense service calls GST engine.
6. If validation passes, workflow starts at manager approval.
7. Finance approval posts GST ledger entries and marks the expense reportable.

### Invoice Upload

1. User uploads PDF, JPEG, or PNG.
2. File is stored in object storage.
3. OCR job is queued.
4. OCR output is mapped to structured fields.
5. User reviews low-confidence fields.
6. Finalized invoice is linked to expense and sent for GST validation.

## Suggested Status Model

### Expense status

- `DRAFT`
- `SUBMITTED`
- `MANAGER_APPROVED`
- `FINANCE_APPROVED`
- `POSTED`
- `REJECTED`
- `NEEDS_CORRECTION`

### Invoice status

- `UPLOADED`
- `OCR_IN_PROGRESS`
- `REVIEW_REQUIRED`
- `VALIDATED`
- `FAILED_VALIDATION`

### ITC status

- `ELIGIBLE`
- `BLOCKED`
- `PROVISIONAL`
- `INELIGIBLE`

## API Contract Draft

### Auth service

`POST /api/auth/register`
- creates org and first admin

`POST /api/auth/login`
- returns JWT and user context

`GET /api/auth/verify`
- validates token for internal services

### Expense service

`GET /health`

`POST /api/expenses`
- create draft expense

`GET /api/expenses`
- list expenses for org

`GET /api/expenses/:id`
- fetch single expense

`POST /api/expenses/:id/submit`
- trigger validation and approvals

`POST /api/expenses/:id/approvals`
- approve or reject current step

### GST engine

`POST /api/gst/validate/gstin`
- validates GSTIN shape and returns state code

`POST /api/gst/determine-supply`
- returns `INTRA_STATE` or `INTER_STATE`

`POST /api/gst/calculate`
- computes CGST, SGST, IGST, cess and validates totals

## PostgreSQL Schema Direction

The current schema is a reasonable start, but it should move toward UUIDs, explicit tenancy, and auditability.

### Must-have tables

- `organizations`
- `users`
- `organization_users`
- `expenses`
- `expense_lines`
- `invoices`
- `invoice_extractions`
- `approval_steps`
- `approval_actions`
- `gst_ledger_entries`
- `audit_log`

### Key columns

#### `organizations`
- `id`
- `name`
- `pan`
- `gstin`
- `registered_state_code`
- `base_currency`
- `created_at`

#### `users`
- `id`
- `email`
- `name`
- `password_hash`
- `is_active`
- `created_at`

#### `organization_users`
- `organization_id`
- `user_id`
- `role`
- `manager_user_id`

#### `expenses`
- `id`
- `org_id`
- `employee_user_id`
- `vendor_name`
- `vendor_gstin`
- `invoice_number`
- `invoice_date`
- `expense_category`
- `expense_type`
- `payment_mode`
- `taxable_amount`
- `total_amount`
- `status`
- `itc_status`
- `is_rcm`
- `submitted_at`
- `created_at`

#### `expense_lines`
- `id`
- `expense_id`
- `description`
- `quantity`
- `taxable_amount`
- `gst_rate`
- `cgst_amount`
- `sgst_amount`
- `igst_amount`
- `cess_amount`

#### `invoices`
- `id`
- `org_id`
- `expense_id`
- `storage_key`
- `file_hash`
- `ocr_status`
- `extracted_at`
- `reviewed_at`

#### `audit_log`
- `id`
- `org_id`
- `entity_type`
- `entity_id`
- `actor_id`
- `action`
- `before_json`
- `after_json`
- `comment`
- `created_at`

## Indexing Strategy

- `expenses (org_id, status, created_at desc)`
- `expenses (org_id, invoice_date)`
- `expenses (org_id, vendor_gstin, invoice_number, invoice_date)`
- `approval_steps (org_id, approver_user_id, status)`
- `invoices (org_id, file_hash)`
- `gst_ledger_entries (org_id, tax_period, itc_status)`

Use a unique or near-unique duplicate detection index on:

`(org_id, vendor_gstin, invoice_number, invoice_date)`

If business rules require override, enforce duplicate detection in application logic and store override justification separately.

## Partitioning Strategy

Do not partition immediately for the MVP. Add `financial_year` and `tax_period` columns now so you can partition later with minimal churn.

When data volume grows:
- partition `expenses` by `financial_year`
- partition `invoices` by `financial_year`
- partition `gst_ledger_entries` by `financial_year`

## Materialized Views To Add Later

- `mv_monthly_gst_summary`
- `mv_itc_summary`
- `mv_blocked_itc_summary`
- `mv_expense_category_summary`

Refresh them asynchronously after posting or nightly.

## Docker Plan

### Local development stack

- `postgres`
- `auth-service`
- `expense-service`
- `gst-engine`
- `frontend`

### Add next

- `redis`
- `minio`
- `ocr-service`
- `reporting-service`

### Container-to-container URLs

- auth service: `http://auth-service:4001`
- expense service: `http://expense-service:4002`
- gst engine: `http://gst-engine:4003`

## Security Baseline

- backend-enforced RBAC
- org scoping in every query
- masked GSTIN display for non-finance users
- append-only audit trail
- object storage encryption in cloud
- India-region deployment for production

## Immediate Build Order

1. Keep current services running with health checks and placeholder APIs.
2. Replace shared `users.org_id` shortcut with membership table when approvals expand.
3. Add expense create/list/submit endpoints.
4. Add GST engine validation and calculation endpoints.
5. Add invoice storage metadata table.
6. Add OCR worker as a separate service.
7. Add reporting APIs and exports.

## Practical Recommendation

Treat this as a modular monolith across multiple containers for the first release. That keeps code understandable, Docker-native, and deployable by one founder while still preserving clean domain boundaries.
