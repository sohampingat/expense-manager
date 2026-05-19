-- Expense Manager schema for GST-aware expense workflows

-- Organizations
CREATE TABLE IF NOT EXISTS organizations (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    pan VARCHAR(10),
    gstin VARCHAR(15) UNIQUE,
    state_code VARCHAR(2) NOT NULL,
    address TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Users
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    org_id INTEGER REFERENCES organizations(id),
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'employee', -- employee, manager, accountant, admin
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Membership table for future multi-org support while keeping current auth flow compatible
CREATE TABLE IF NOT EXISTS organization_users (
    id SERIAL PRIMARY KEY,
    org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(50) NOT NULL,
    manager_user_id INTEGER REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (org_id, user_id)
);

-- Core expenses
CREATE TABLE IF NOT EXISTS expenses (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    org_id INTEGER NOT NULL REFERENCES organizations(id),
    vendor_name VARCHAR(255),
    vendor_gstin VARCHAR(15),
    invoice_no VARCHAR(100),
    invoice_date DATE,
    total_amount DECIMAL(15, 2) NOT NULL,
    taxable_amount DECIMAL(15, 2) NOT NULL,
    currency VARCHAR(3) NOT NULL DEFAULT 'INR',
    status VARCHAR(50) NOT NULL DEFAULT 'draft', -- draft, submitted, manager_approved, finance_approved, posted, rejected, needs_correction
    category VARCHAR(100),
    description TEXT,
    receipt_url TEXT,
    expense_type VARCHAR(50) DEFAULT 'business', -- business, non_business, capital_goods
    payment_mode VARCHAR(50),
    itc_status VARCHAR(50) DEFAULT 'provisional', -- eligible, blocked, provisional, ineligible
    is_rcm BOOLEAN NOT NULL DEFAULT FALSE,
    submission_comment TEXT,
    submitted_at TIMESTAMP,
    approved_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Invoice metadata
CREATE TABLE IF NOT EXISTS invoices (
    id SERIAL PRIMARY KEY,
    expense_id INTEGER NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
    org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    storage_key TEXT,
    original_file_name TEXT,
    content_type VARCHAR(100),
    file_hash VARCHAR(128),
    ocr_status VARCHAR(50) NOT NULL DEFAULT 'uploaded', -- uploaded, ocr_in_progress, review_required, validated, failed_validation
    extracted_at TIMESTAMP,
    reviewed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- OCR extraction snapshot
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

-- GST ledger entries
CREATE TABLE IF NOT EXISTS gst_ledger_entries (
    id SERIAL PRIMARY KEY,
    expense_id INTEGER NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
    org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    tax_type VARCHAR(10) NOT NULL, -- CGST, SGST, IGST, CESS
    rate DECIMAL(5, 2) NOT NULL,
    amount DECIMAL(15, 2) NOT NULL,
    itc_status VARCHAR(50) NOT NULL DEFAULT 'provisional',
    is_rcm BOOLEAN NOT NULL DEFAULT FALSE,
    tax_period VARCHAR(7), -- YYYY-MM
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Pending and completed approval steps
CREATE TABLE IF NOT EXISTS approval_steps (
    id SERIAL PRIMARY KEY,
    expense_id INTEGER NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
    org_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    step_order INTEGER NOT NULL,
    approver_id INTEGER NOT NULL REFERENCES users(id),
    approver_role VARCHAR(50) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'pending', -- pending, approved, rejected, skipped
    comments TEXT,
    actioned_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (expense_id, step_order)
);

-- Immutable approval action history
CREATE TABLE IF NOT EXISTS approval_actions (
    id SERIAL PRIMARY KEY,
    expense_id INTEGER NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
    approval_step_id INTEGER REFERENCES approval_steps(id) ON DELETE SET NULL,
    actor_id INTEGER NOT NULL REFERENCES users(id),
    action VARCHAR(50) NOT NULL, -- submit, approve, reject, reassign, override
    comments TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Immutable audit log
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

-- Compatibility table for older experiments
CREATE TABLE IF NOT EXISTS gst_ledger (
    id SERIAL PRIMARY KEY,
    expense_id INTEGER REFERENCES expenses(id) ON DELETE CASCADE,
    tax_type VARCHAR(10) NOT NULL,
    rate DECIMAL(5, 2) NOT NULL,
    amount DECIMAL(15, 2) NOT NULL,
    itc_eligibility BOOLEAN DEFAULT TRUE,
    is_rcm BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_org_users_org_user ON organization_users(org_id, user_id);
CREATE INDEX IF NOT EXISTS idx_expenses_org_status ON expenses(org_id, status);
CREATE INDEX IF NOT EXISTS idx_expenses_user ON expenses(user_id);
CREATE INDEX IF NOT EXISTS idx_expenses_created_at ON expenses(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_invoice_lookup ON expenses(org_id, vendor_gstin, invoice_no, invoice_date);
CREATE INDEX IF NOT EXISTS idx_invoices_org_expense ON invoices(org_id, expense_id);
CREATE INDEX IF NOT EXISTS idx_invoice_extractions_invoice_id ON invoice_extractions(invoice_id);
CREATE INDEX IF NOT EXISTS idx_gst_ledger_entries_expense ON gst_ledger_entries(expense_id);
CREATE INDEX IF NOT EXISTS idx_gst_ledger_entries_period ON gst_ledger_entries(org_id, tax_period);
CREATE INDEX IF NOT EXISTS idx_approval_steps_approver_status ON approval_steps(org_id, approver_id, status);
CREATE INDEX IF NOT EXISTS idx_approval_actions_expense ON approval_actions(expense_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_entity ON audit_log(org_id, entity_type, entity_id, created_at DESC);
