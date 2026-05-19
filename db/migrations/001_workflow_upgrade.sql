-- Idempotent migration for existing Expense Manager databases.
-- Safe to run against databases created from the older init.sql.

ALTER TABLE organizations
    ADD COLUMN IF NOT EXISTS pan VARCHAR(10);

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE IF NOT EXISTS organization_users (
    id SERIAL PRIMARY KEY,
    org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(50) NOT NULL,
    manager_user_id INTEGER REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (org_id, user_id)
);

INSERT INTO organization_users (org_id, user_id, role)
SELECT u.org_id, u.id, u.role
FROM users u
WHERE u.org_id IS NOT NULL
ON CONFLICT (org_id, user_id) DO NOTHING;

ALTER TABLE expenses
    ADD COLUMN IF NOT EXISTS expense_type VARCHAR(50) DEFAULT 'business',
    ADD COLUMN IF NOT EXISTS payment_mode VARCHAR(50),
    ADD COLUMN IF NOT EXISTS itc_status VARCHAR(50) DEFAULT 'provisional',
    ADD COLUMN IF NOT EXISTS is_rcm BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS submission_comment TEXT,
    ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS approved_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;

CREATE TABLE IF NOT EXISTS invoices (
    id SERIAL PRIMARY KEY,
    expense_id INTEGER NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
    org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    storage_key TEXT,
    original_file_name TEXT,
    content_type VARCHAR(100),
    file_hash VARCHAR(128),
    ocr_status VARCHAR(50) NOT NULL DEFAULT 'uploaded',
    extracted_at TIMESTAMP,
    reviewed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS invoice_extractions (
    id SERIAL PRIMARY KEY,
    invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    extracted_vendor_name VARCHAR(255),
    extracted_vendor_gstin VARCHAR(15),
    extracted_invoice_no VARCHAR(100),
    extracted_invoice_date DATE,
    taxable_amount DECIMAL(15, 2),
    cgst_amount DECIMAL(15, 2) DEFAULT 0,
    sgst_amount DECIMAL(15, 2) DEFAULT 0,
    igst_amount DECIMAL(15, 2) DEFAULT 0,
    cess_amount DECIMAL(15, 2) DEFAULT 0,
    invoice_total DECIMAL(15, 2),
    confidence_score DECIMAL(5, 2),
    raw_payload JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS gst_ledger_entries (
    id SERIAL PRIMARY KEY,
    expense_id INTEGER NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
    org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    tax_type VARCHAR(10) NOT NULL,
    rate DECIMAL(5, 2) NOT NULL,
    amount DECIMAL(15, 2) NOT NULL,
    itc_status VARCHAR(50) NOT NULL DEFAULT 'provisional',
    is_rcm BOOLEAN NOT NULL DEFAULT FALSE,
    tax_period VARCHAR(7),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS approval_steps (
    id SERIAL PRIMARY KEY,
    expense_id INTEGER NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
    org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    step_order INTEGER NOT NULL,
    approver_id INTEGER NOT NULL REFERENCES users(id),
    approver_role VARCHAR(50) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'pending',
    comments TEXT,
    actioned_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (expense_id, step_order)
);

CREATE TABLE IF NOT EXISTS approval_actions (
    id SERIAL PRIMARY KEY,
    expense_id INTEGER NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
    approval_step_id INTEGER REFERENCES approval_steps(id) ON DELETE SET NULL,
    actor_id INTEGER NOT NULL REFERENCES users(id),
    action VARCHAR(50) NOT NULL,
    comments TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS audit_log (
    id SERIAL PRIMARY KEY,
    org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    entity_type VARCHAR(50) NOT NULL,
    entity_id INTEGER NOT NULL,
    actor_id INTEGER REFERENCES users(id),
    action VARCHAR(100) NOT NULL,
    before_json JSONB,
    after_json JSONB,
    comment TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_org_users_org_user ON organization_users(org_id, user_id);
CREATE INDEX IF NOT EXISTS idx_expenses_org_status ON expenses(org_id, status);
CREATE INDEX IF NOT EXISTS idx_expenses_created_at ON expenses(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_invoice_lookup ON expenses(org_id, vendor_gstin, invoice_no, invoice_date);
CREATE INDEX IF NOT EXISTS idx_invoices_org_expense ON invoices(org_id, expense_id);
CREATE INDEX IF NOT EXISTS idx_invoice_extractions_invoice_id ON invoice_extractions(invoice_id);
CREATE INDEX IF NOT EXISTS idx_gst_ledger_entries_expense ON gst_ledger_entries(expense_id);
CREATE INDEX IF NOT EXISTS idx_gst_ledger_entries_period ON gst_ledger_entries(org_id, tax_period);
CREATE INDEX IF NOT EXISTS idx_approval_steps_approver_status ON approval_steps(org_id, approver_id, status);
CREATE INDEX IF NOT EXISTS idx_approval_actions_expense ON approval_actions(expense_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_entity ON audit_log(org_id, entity_type, entity_id, created_at DESC);
