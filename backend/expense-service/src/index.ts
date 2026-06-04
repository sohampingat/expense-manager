import axios from 'axios';
import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import morgan from 'morgan';
import multer from 'multer';
import path from 'path';
import { Pool, PoolClient } from 'pg';
import { requireAuth } from './middleware/auth';
import type { AuthenticatedRequest } from './middleware/auth';

dotenv.config();

const app = express();
app.use(express.json());
app.use(cors());
app.use(morgan('dev'));

const PORT = Number(process.env.PORT || 4002);
const GST_ENGINE_URL = process.env.GST_ENGINE_URL || 'http://gst-engine:4003';
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const extension = path.extname(file.originalname) || '.bin';
    const safeBase = path.basename(file.originalname, extension).replace(/[^a-zA-Z0-9_-]/g, '-');
    cb(null, `${Date.now()}-${safeBase}${extension}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024,
  },
});

const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: 5432,
});

type AuditLogPayload = {
  orgId: number;
  entityType: string;
  entityId: number;
  actorId?: number | null;
  action: string;
  beforeJson?: unknown;
  afterJson?: unknown;
  comment?: string | null;
};

type ApprovalStep = {
  stepOrder: number;
  approverId: number;
  approverRole: string;
};

type ActorContext = {
  id: number;
  orgId: number;
  role: string;
};

const writeAuditLog = async (client: PoolClient | Pool, payload: AuditLogPayload) => {
  await client.query(
    `INSERT INTO audit_log (
        org_id, entity_type, entity_id, actor_id, action, before_json, after_json, comment
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      payload.orgId,
      payload.entityType,
      payload.entityId,
      payload.actorId ?? null,
      payload.action,
      payload.beforeJson ? JSON.stringify(payload.beforeJson) : null,
      payload.afterJson ? JSON.stringify(payload.afterJson) : null,
      payload.comment ?? null,
    ]
  );
};

const ensureExpenseSchema = async () => {
  await pool.query(`
    ALTER TABLE users
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
  `);

  await pool.query(`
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
  `);

  await pool.query(`
    ALTER TABLE expenses
      ADD COLUMN IF NOT EXISTS expense_type VARCHAR(50) DEFAULT 'business',
      ADD COLUMN IF NOT EXISTS payment_mode VARCHAR(50),
      ADD COLUMN IF NOT EXISTS itc_status VARCHAR(50) DEFAULT 'provisional',
      ADD COLUMN IF NOT EXISTS is_rcm BOOLEAN NOT NULL DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS submission_comment TEXT,
      ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMP,
      ADD COLUMN IF NOT EXISTS approved_at TIMESTAMP,
      ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
  `);

  await pool.query(`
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
  `);

  await pool.query(`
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
  `);

  await pool.query(`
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
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS approval_actions (
      id SERIAL PRIMARY KEY,
      expense_id INTEGER NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
      approval_step_id INTEGER REFERENCES approval_steps(id) ON DELETE SET NULL,
      actor_id INTEGER NOT NULL REFERENCES users(id),
      action VARCHAR(50) NOT NULL,
      comments TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);
};

const getApprovalChain = async (client: PoolClient, orgId: number): Promise<ApprovalStep[]> => {
  const managerResult = await client.query(
    `SELECT id, role
     FROM users
     WHERE org_id = $1 AND is_active = TRUE AND role = 'manager'
     ORDER BY id
     LIMIT 1`,
    [orgId]
  );

  const financeResult = await client.query(
    `SELECT id, role
     FROM users
     WHERE org_id = $1 AND is_active = TRUE AND role IN ('accountant', 'admin')
     ORDER BY CASE WHEN role = 'accountant' THEN 0 ELSE 1 END, id
     LIMIT 1`,
    [orgId]
  );

  if (managerResult.rows.length === 0) {
    throw new Error('No manager configured for this organization');
  }

  if (financeResult.rows.length === 0) {
    throw new Error('No finance approver configured for this organization');
  }

  return [
    {
      stepOrder: 1,
      approverId: managerResult.rows[0].id,
      approverRole: managerResult.rows[0].role,
    },
    {
      stepOrder: 2,
      approverId: financeResult.rows[0].id,
      approverRole: financeResult.rows[0].role,
    },
  ];
};

const getActorContext = async (client: PoolClient | Pool, actorId: number): Promise<ActorContext> => {
  const actorResult = await client.query(
    `SELECT id, org_id, role
     FROM users
     WHERE id = $1 AND is_active = TRUE
     LIMIT 1`,
    [actorId]
  );

  if (actorResult.rows.length === 0) {
    throw new Error('Actor not found');
  }

  return {
    id: actorResult.rows[0].id,
    orgId: actorResult.rows[0].org_id,
    role: actorResult.rows[0].role,
  };
};

const parseInvoiceNumberFromName = (filename: string) => {
  const match = filename.match(/([A-Z]{2,}-?\d{2,}|\d{4,})/i);
  return match ? match[1].toUpperCase() : `OCR-${Date.now()}`;
};

const buildSimulatedExtraction = async (client: PoolClient, expenseId: number, originalName: string) => {
  const expenseResult = await client.query(
    `SELECT vendor_name, vendor_gstin, invoice_no, invoice_date, taxable_amount, total_amount
     FROM expenses
     WHERE id = $1`,
    [expenseId]
  );

  const expense = expenseResult.rows[0];
  const inferredInvoiceNo = expense?.invoice_no || parseInvoiceNumberFromName(originalName);
  const inferredDate = expense?.invoice_date || new Date().toISOString().slice(0, 10);
  const taxableAmount = Number(expense?.taxable_amount || 0);
  const totalAmount = Number(expense?.total_amount || taxableAmount);
  const totalTax = Math.max(totalAmount - taxableAmount, 0);
  const cgstAmount = Number((totalTax / 2).toFixed(2));
  const sgstAmount = Number((totalTax / 2).toFixed(2));

  return {
    extractedVendorName: expense?.vendor_name || path.basename(originalName, path.extname(originalName)),
    extractedVendorGstin: expense?.vendor_gstin || null,
    extractedInvoiceNo: inferredInvoiceNo,
    extractedInvoiceDate: inferredDate,
    taxableAmount,
    cgstAmount,
    sgstAmount,
    igstAmount: 0,
    cessAmount: 0,
    invoiceTotal: totalAmount,
    confidenceScore: 0.78,
    rawPayload: {
      pipeline: 'prototype-simulated-ocr',
      filename: originalName,
      notes: 'This MVP stores the invoice file and generates OCR-ready structured metadata for review.',
    },
  };
};

app.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'OK', service: 'expense-service' });
  } catch (_error) {
    res.status(500).json({ status: 'ERROR', service: 'expense-service', error: 'Database unavailable' });
  }
});

app.get('/api/expenses', requireAuth, async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const orgId = authReq.user.orgId;

  try {
    const result = await pool.query(
      `SELECT id, org_id, user_id, vendor_name, vendor_gstin, invoice_no, invoice_date,
              total_amount, taxable_amount, status, category, description, expense_type,
              payment_mode, itc_status, is_rcm, submitted_at, approved_at, created_at
       FROM expenses
       WHERE org_id = $1
       ORDER BY created_at DESC
       LIMIT 100`,
      [orgId]
    );

    res.json({ expenses: result.rows });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/expenses/:id', requireAuth, async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const expenseId = Number(req.params.id);

  if (Number.isNaN(expenseId)) {
    return res.status(400).json({ error: 'Invalid expense id' });
  }

  try {
    const expenseResult = await pool.query(
      `SELECT id, org_id, user_id, vendor_name, vendor_gstin, invoice_no, invoice_date,
              total_amount, taxable_amount, status, category, description, expense_type,
              payment_mode, itc_status, is_rcm, submission_comment, submitted_at,
              approved_at, created_at, updated_at
       FROM expenses
       WHERE id = $1`,
      [expenseId]
    );

    if (expenseResult.rows.length === 0) {
      return res.status(404).json({ error: 'Expense not found' });
    }

    // Tenant isolation: verified user may only see their own org's expenses.
    if (expenseResult.rows[0].org_id !== authReq.user.orgId) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const approvalStepsResult = await pool.query(
      `SELECT id, step_order, approver_id, approver_role, status, comments, actioned_at, created_at
       FROM approval_steps
       WHERE expense_id = $1
       ORDER BY step_order`,
      [expenseId]
    );

    const approvalActionsResult = await pool.query(
      `SELECT id, approval_step_id, actor_id, action, comments, created_at
       FROM approval_actions
       WHERE expense_id = $1
       ORDER BY created_at`,
      [expenseId]
    );

    const invoiceResult = await pool.query(
      `SELECT invoices.id, invoices.storage_key, invoices.original_file_name, invoices.content_type, invoices.file_hash,
              invoices.ocr_status, invoices.extracted_at, invoices.reviewed_at, invoices.created_at,
              invoice_extractions.extracted_vendor_name, invoice_extractions.extracted_vendor_gstin,
              invoice_extractions.extracted_invoice_no, invoice_extractions.extracted_invoice_date,
              invoice_extractions.taxable_amount, invoice_extractions.cgst_amount, invoice_extractions.sgst_amount,
              invoice_extractions.igst_amount, invoice_extractions.cess_amount, invoice_extractions.invoice_total,
              invoice_extractions.confidence_score
       FROM invoices
       LEFT JOIN invoice_extractions ON invoice_extractions.invoice_id = invoices.id
       WHERE invoices.expense_id = $1
       ORDER BY invoices.created_at DESC`,
      [expenseId]
    );

    res.json({
      expense: expenseResult.rows[0],
      approvalSteps: approvalStepsResult.rows,
      approvalActions: approvalActionsResult.rows,
      invoices: invoiceResult.rows,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/expenses', requireAuth, async (req, res) => {
  const authReq = req as AuthenticatedRequest;

  // userId and orgId come from the verified JWT — never trust the request body.
  const userId = authReq.user.id;
  const orgId = authReq.user.orgId;

  const {
    vendorName,
    vendorGstin,
    invoiceNo,
    invoiceDate,
    totalAmount,
    taxableAmount,
    category,
    description,
    expenseType,
    paymentMode,
    isRcm,
  } = req.body;

  if (!totalAmount || !taxableAmount) {
    return res.status(400).json({ error: 'totalAmount and taxableAmount are required' });
  }

  try {
    const result = await pool.query(
      `INSERT INTO expenses (
          user_id, org_id, vendor_name, vendor_gstin, invoice_no, invoice_date,
          total_amount, taxable_amount, category, description, expense_type, payment_mode, is_rcm, status
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'draft')
       RETURNING id, org_id, user_id, status, created_at`,
      [
        userId,
        orgId,
        vendorName ?? null,
        vendorGstin ?? null,
        invoiceNo ?? null,
        invoiceDate ?? null,
        totalAmount,
        taxableAmount,
        category ?? null,
        description ?? null,
        expenseType ?? 'business',
        paymentMode ?? null,
        isRcm ?? false,
      ]
    );

    await writeAuditLog(pool, {
      orgId,
      entityType: 'expense',
      entityId: result.rows[0].id,
      actorId: userId,
      action: 'expense_created',
      afterJson: result.rows[0],
      comment: 'Draft expense created',
    });

    res.status(201).json({ expense: result.rows[0] });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/invoices/upload', requireAuth, upload.single('invoice'), async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const expenseId = Number(req.body.expenseId);
  // actorId and orgId from JWT — never from request body
  const orgId = authReq.user.orgId;
  const actorId = authReq.user.id;

  if (!req.file) {
    return res.status(400).json({ error: 'Invoice file is required' });
  }

  if (Number.isNaN(expenseId)) {
    return res.status(400).json({ error: 'expenseId is required' });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const expenseResult = await client.query(
      `SELECT id, org_id
       FROM expenses
       WHERE id = $1`,
      [expenseId]
    );

    if (expenseResult.rows.length === 0) {
      await client.query('ROLLBACK');
      fs.unlinkSync(req.file.path);
      return res.status(404).json({ error: 'Expense not found' });
    }

    if (expenseResult.rows[0].org_id !== orgId) {
      await client.query('ROLLBACK');
      fs.unlinkSync(req.file.path);
      return res.status(403).json({ error: 'Expense does not belong to this organization' });
    }

    const invoiceInsert = await client.query(
      `INSERT INTO invoices (
          expense_id, org_id, storage_key, original_file_name, content_type, file_hash, ocr_status, extracted_at
       ) VALUES ($1, $2, $3, $4, $5, $6, 'review_required', CURRENT_TIMESTAMP)
       RETURNING id, expense_id, org_id, storage_key, original_file_name, content_type, ocr_status, extracted_at, created_at`,
      [
        expenseId,
        orgId,
        req.file.filename,
        req.file.originalname,
        req.file.mimetype,
        `${req.file.size}-${req.file.filename}`,
      ]
    );

    const extraction = await buildSimulatedExtraction(client, expenseId, req.file.originalname);

    await client.query(
      `INSERT INTO invoice_extractions (
          invoice_id, extracted_vendor_name, extracted_vendor_gstin, extracted_invoice_no, extracted_invoice_date,
          taxable_amount, cgst_amount, sgst_amount, igst_amount, cess_amount, invoice_total,
          confidence_score, raw_payload
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [
        invoiceInsert.rows[0].id,
        extraction.extractedVendorName,
        extraction.extractedVendorGstin,
        extraction.extractedInvoiceNo,
        extraction.extractedInvoiceDate,
        extraction.taxableAmount,
        extraction.cgstAmount,
        extraction.sgstAmount,
        extraction.igstAmount,
        extraction.cessAmount,
        extraction.invoiceTotal,
        extraction.confidenceScore,
        JSON.stringify(extraction.rawPayload),
      ]
    );

    await writeAuditLog(client, {
      orgId,
      entityType: 'invoice',
      entityId: invoiceInsert.rows[0].id,
      actorId,
      action: 'invoice_uploaded',
      afterJson: invoiceInsert.rows[0],
      comment: `Invoice uploaded: ${req.file.originalname}`,
    });

    await client.query('COMMIT');

    res.status(201).json({
      invoice: invoiceInsert.rows[0],
      extraction: {
        vendorName: extraction.extractedVendorName,
        vendorGstin: extraction.extractedVendorGstin,
        invoiceNo: extraction.extractedInvoiceNo,
        invoiceDate: extraction.extractedInvoiceDate,
        taxableAmount: extraction.taxableAmount,
        cgstAmount: extraction.cgstAmount,
        sgstAmount: extraction.sgstAmount,
        igstAmount: extraction.igstAmount,
        cessAmount: extraction.cessAmount,
        invoiceTotal: extraction.invoiceTotal,
        confidenceScore: extraction.confidenceScore,
      },
    });
  } catch (error: any) {
    await client.query('ROLLBACK');
    if (req.file?.path && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    res.status(400).json({ error: error.message });
  } finally {
    client.release();
  }
});

app.get('/api/invoices/:id/file', requireAuth, async (req, res) => {
  const invoiceId = Number(req.params.id);

  if (Number.isNaN(invoiceId)) {
    return res.status(400).json({ error: 'Invalid invoice id' });
  }

  try {
    const invoiceResult = await pool.query(
      `SELECT storage_key, original_file_name, content_type
       FROM invoices
       WHERE id = $1`,
      [invoiceId]
    );

    if (invoiceResult.rows.length === 0) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    const invoice = invoiceResult.rows[0];
    const filePath = path.join(UPLOAD_DIR, invoice.storage_key);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Invoice file missing from storage' });
    }

    if (invoice.content_type) {
      res.type(invoice.content_type);
    }

    res.sendFile(filePath);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/expenses/:id/submit', requireAuth, async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const expenseId = Number(req.params.id);
  // actorId from JWT — never from request body
  const actorId = authReq.user.id;
  const submissionComment =
    typeof req.body.comment === 'string' && req.body.comment.trim().length > 0
      ? req.body.comment.trim()
      : null;

  if (Number.isNaN(expenseId)) {
    return res.status(400).json({ error: 'Invalid expense id' });
  }

  // actorId is derived from JWT, always valid at this point

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const expenseResult = await client.query(
      `SELECT id, org_id, user_id, vendor_gstin, invoice_no, invoice_date, taxable_amount, total_amount, status
       FROM expenses
       WHERE id = $1
       FOR UPDATE`,
      [expenseId]
    );

    if (expenseResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Expense not found' });
    }

    const expense = expenseResult.rows[0];

    // Tenant isolation: caller may only submit expenses belonging to their org.
    if (expense.org_id !== (req as AuthenticatedRequest).user.orgId) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'Forbidden' });
    }

    if (expense.status !== 'draft' && expense.status !== 'needs_correction') {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Only draft expenses can be submitted' });
    }

    const duplicateResult = await client.query(
      `SELECT id
       FROM expenses
       WHERE org_id = $1
         AND id <> $2
         AND vendor_gstin IS NOT DISTINCT FROM $3
         AND invoice_no IS NOT DISTINCT FROM $4
         AND invoice_date IS NOT DISTINCT FROM $5
       LIMIT 1`,
      [expense.org_id, expenseId, expense.vendor_gstin, expense.invoice_no, expense.invoice_date]
    );

    if (duplicateResult.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Duplicate invoice detected' });
    }

    const gstValidation = await axios.post(`${GST_ENGINE_URL}/api/gst/validate/gstin`, {
      gstin: expense.vendor_gstin,
    });

    const approvalChain = await getApprovalChain(client, expense.org_id);

    await client.query(`DELETE FROM approval_steps WHERE expense_id = $1`, [expenseId]);

    for (const step of approvalChain) {
      await client.query(
        `INSERT INTO approval_steps (expense_id, org_id, step_order, approver_id, approver_role, status)
         VALUES ($1, $2, $3, $4, $5, 'pending')`,
        [expenseId, expense.org_id, step.stepOrder, step.approverId, step.approverRole]
      );
    }

    await client.query(
      `UPDATE expenses
       SET status = 'submitted',
           submitted_at = CURRENT_TIMESTAMP,
           submission_comment = $2,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [expenseId, submissionComment]
    );

    await client.query(
      `INSERT INTO approval_actions (expense_id, actor_id, action, comments)
       VALUES ($1, $2, 'submit', $3)`,
      [expenseId, actorId, submissionComment]
    );

    await writeAuditLog(client, {
      orgId: expense.org_id,
      entityType: 'expense',
      entityId: expenseId,
      actorId,
      action: 'expense_submitted',
      beforeJson: { status: expense.status },
      afterJson: { status: 'submitted', approvalChain },
      comment: submissionComment,
    });

    await client.query('COMMIT');

    res.json({
      message: 'Expense submitted for approval',
      expenseId,
      gstValidation: gstValidation.data,
      approvalChain,
      nextStatus: 'submitted',
    });
  } catch (error: any) {
    await client.query('ROLLBACK');
    const upstreamMessage =
      error.response?.data?.error || error.message || 'Unable to submit expense';

    res.status(400).json({ error: upstreamMessage });
  } finally {
    client.release();
  }
});

app.get('/api/approvals/pending', requireAuth, async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  // approverId from JWT — not from query param (prevents impersonation)
  const approverId = authReq.user.id;

  try {
    const actor = await getActorContext(pool, approverId);
    const query =
      actor.role === 'admin'
        ? `SELECT approval_steps.id, approval_steps.expense_id, approval_steps.step_order, approval_steps.approver_role,
                  approval_steps.approver_id, approval_steps.status, expenses.vendor_name, expenses.total_amount,
                  expenses.invoice_no, expenses.invoice_date, expenses.category, expenses.org_id
           FROM approval_steps
           INNER JOIN expenses ON expenses.id = approval_steps.expense_id
           WHERE approval_steps.status = 'pending'
             AND expenses.org_id = $1
             AND expenses.status IN ('submitted', 'manager_approved')
             AND NOT EXISTS (
               SELECT 1
               FROM approval_steps previous_steps
               WHERE previous_steps.expense_id = approval_steps.expense_id
                 AND previous_steps.step_order < approval_steps.step_order
                 AND previous_steps.status = 'pending'
             )
           ORDER BY expenses.created_at ASC`
        : `SELECT approval_steps.id, approval_steps.expense_id, approval_steps.step_order, approval_steps.approver_role,
                  approval_steps.approver_id, approval_steps.status, expenses.vendor_name, expenses.total_amount,
                  expenses.invoice_no, expenses.invoice_date, expenses.category, expenses.org_id
           FROM approval_steps
           INNER JOIN expenses ON expenses.id = approval_steps.expense_id
           WHERE approval_steps.approver_id = $1
             AND approval_steps.status = 'pending'
             AND expenses.status IN ('submitted', 'manager_approved')
           ORDER BY expenses.created_at ASC`;

    const result = await pool.query(query, [actor.role === 'admin' ? actor.orgId : approverId]);

    res.json({ approvals: result.rows });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/expenses/:id/approvals', requireAuth, async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const expenseId = Number(req.params.id);
  // actorId from JWT — prevents caller from impersonating another user
  const actorId = authReq.user.id;
  const action = String(req.body.action || '').toLowerCase();
  const comments =
    typeof req.body.comments === 'string' && req.body.comments.trim().length > 0
      ? req.body.comments.trim()
      : null;

  if (Number.isNaN(expenseId)) {
    return res.status(400).json({ error: 'expense id is required' });
  }

  if (!['approve', 'reject'].includes(action)) {
    return res.status(400).json({ error: 'action must be approve or reject' });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const actor = await getActorContext(client, actorId);

    const expenseResult = await client.query(
      `SELECT id, org_id, status
       FROM expenses
       WHERE id = $1
       FOR UPDATE`,
      [expenseId]
    );

    if (expenseResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Expense not found' });
    }

    const expense = expenseResult.rows[0];
    if (expense.org_id !== actor.orgId) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'Actor does not belong to this organization' });
    }

    const stepResult =
      actor.role === 'admin'
        ? await client.query(
            `SELECT id, step_order, approver_id, approver_role, status
             FROM approval_steps
             WHERE expense_id = $1
               AND status = 'pending'
             ORDER BY step_order
             LIMIT 1
             FOR UPDATE`,
            [expenseId]
          )
        : await client.query(
            `SELECT id, step_order, approver_id, approver_role, status
             FROM approval_steps
             WHERE expense_id = $1 AND approver_id = $2 AND status = 'pending'
             ORDER BY step_order
             LIMIT 1
             FOR UPDATE`,
            [expenseId, actorId]
          );

    if (stepResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res
        .status(404)
        .json({ error: actor.role === 'admin' ? 'No pending approval step for this expense' : 'No pending approval step for this actor' });
    }

    const step = stepResult.rows[0];

    // Self-approval guard: the user who created the expense cannot approve their own step.
    const expenseOwnerResult = await client.query(
      `SELECT user_id FROM expenses WHERE id = $1`,
      [expenseId]
    );
    if (expenseOwnerResult.rows[0]?.user_id === actorId) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'You cannot approve your own expense' });
    }

    const priorPendingResult = await client.query(
      `SELECT 1
       FROM approval_steps
       WHERE expense_id = $1
         AND step_order < $2
         AND status = 'pending'
       LIMIT 1`,
      [expenseId, step.step_order]
    );

    if (priorPendingResult.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'A previous approval step is still pending' });
    }

    const nextStepResult = await client.query(
      `SELECT id
       FROM approval_steps
       WHERE expense_id = $1
         AND step_order > $2
       ORDER BY step_order
       LIMIT 1`,
      [expenseId, step.step_order]
    );

    const nextExpenseStatus =
      action === 'reject'
        ? 'rejected'
        : nextStepResult.rows.length === 0
          ? 'finance_approved'
          : step.approver_role === 'manager'
            ? 'manager_approved'
            : 'submitted';

    await client.query(
      `UPDATE approval_steps
       SET status = $2, comments = $3, actioned_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [step.id, action === 'approve' ? 'approved' : 'rejected', comments]
    );

    await client.query(
      `UPDATE expenses
       SET status = $2::VARCHAR(50),
           approved_at = CASE WHEN $2::VARCHAR(50) = 'finance_approved' THEN CURRENT_TIMESTAMP ELSE approved_at END,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [expenseId, nextExpenseStatus]
    );

    await client.query(
      `INSERT INTO approval_actions (expense_id, approval_step_id, actor_id, action, comments)
       VALUES ($1, $2, $3, $4, $5)`,
      [expenseId, step.id, actorId, action, comments]
    );

    await writeAuditLog(client, {
      orgId: expense.org_id,
      entityType: 'expense',
      entityId: expenseId,
      actorId,
      action: action === 'approve' ? 'approval_approved' : 'approval_rejected',
      beforeJson: { status: expense.status, approvalStepId: step.id, actedByRole: actor.role },
      afterJson: { status: nextExpenseStatus, approvalStepId: step.id, actedByRole: actor.role },
      comment: comments,
    });

    await client.query('COMMIT');

    res.json({
      message: action === 'approve' ? 'Approval recorded' : 'Expense rejected',
      expenseId,
      approvalStepId: step.id,
      expenseStatus: nextExpenseStatus,
    });
  } catch (error: any) {
    await client.query('ROLLBACK');
    res.status(400).json({ error: error.response?.data?.error || error.message });
  } finally {
    client.release();
  }
});

const start = async () => {
  try {
    await ensureExpenseSchema();
    app.listen(PORT, () => {
      console.log(`Expense service running on port ${PORT}`);
    });
  } catch (error) {
    console.error('Failed to initialize expense-service schema', error);
    process.exit(1);
  }
};

void start();
