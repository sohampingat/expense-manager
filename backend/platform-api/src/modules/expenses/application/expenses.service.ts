import { createHash, randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { PrismaClient } from '@prisma/client';
import type { RequestContext } from '../../../shared/context/request-context.js';
import type { AuditRepository } from '../../../shared/audit/audit.repository.js';
import type { OutboxRepository } from '../../../shared/audit/outbox.repository.js';
import type { BusinessEventRepository } from '../../../shared/events/business-event.repository.js';
import { withRequestTransaction } from '../../../shared/database/transaction-manager.js';
import { AppError } from '../../../shared/errors/app-error.js';
import {
  DuplicateInvoiceError,
  ExpenseNotFoundError,
  ExpenseStatusTransitionError,
  ManagerNotFoundError,
  FinanceApproverNotFoundError,
  SelfApprovalError,
  NoPendingApprovalStepError,
  PriorPendingStepError
} from '../domain/expense-errors.js';
import type { ExpenseRepository } from '../infrastructure/repositories/expense.repository.js';
import type {
  CreateExpenseCommand,
  ExpenseSummary,
  SubmitExpenseCommand,
  UpdateExpenseCommand
} from '../contracts/expenses.contract.js';

/** Statuses that allow editing */
const EDITABLE_STATUSES = new Set(['draft', 'needs_correction']);
/** Statuses that allow submission */
const SUBMITTABLE_STATUSES = new Set(['draft', 'needs_correction']);

export class ExpensesService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly expenses: ExpenseRepository,
    private readonly audit: AuditRepository,
    private readonly outbox: OutboxRepository,
    private readonly events: BusinessEventRepository
  ) {}

  async list(ctx: RequestContext, input: { status?: string } = {}): Promise<ExpenseSummary[]> {
    return withRequestTransaction(this.prisma, ctx, async (tx) => {
      const filter: { userId?: string; status?: string } = {};
      if (!ctx.authorization?.permissions.includes('expense.admin.read') && ctx.principal?.userId) {
        filter.userId = ctx.principal.userId;
      }
      if (input.status !== undefined) {
        filter.status = input.status;
      }
      return this.expenses.list(tx, filter);
    });
  }

  async getById(ctx: RequestContext, id: string): Promise<ExpenseSummary | null> {
    return withRequestTransaction(this.prisma, ctx, async (tx) => {
      return this.expenses.findById(tx, id);
    });
  }

  async getDetailed(ctx: RequestContext, id: string): Promise<any> {
    return withRequestTransaction(this.prisma, ctx, async (tx) => {
      return this.expenses.getDetailedExpense(tx, id);
    });
  }

  async create(ctx: RequestContext, input: CreateExpenseCommand): Promise<ExpenseSummary> {
    return withRequestTransaction(this.prisma, ctx, async (tx) => {
      const created = await this.expenses.create(tx, {
        ...input,
        tenantId: ctx.tenantId!,
        userId: ctx.principal!.userId,
        createdBy: ctx.principal!.userId
      });

      await this.writeSideEffects(tx, ctx, {
        actionType: 'expense.created',
        entityId: created.id,
        before: null,
        after: created
      });

      return created;
    });
  }

  async update(ctx: RequestContext, input: UpdateExpenseCommand): Promise<ExpenseSummary> {
    return withRequestTransaction(this.prisma, ctx, async (tx) => {
      const current = await this.expenses.findById(tx, input.id);
      if (!current) throw new ExpenseNotFoundError();

      if (!EDITABLE_STATUSES.has(current.status)) {
        throw new ExpenseStatusTransitionError(current.status, 'edited');
      }

      const updated = await this.expenses.update(tx, {
        ...input,
        updatedBy: ctx.principal!.userId
      });

      await this.writeSideEffects(tx, ctx, {
        actionType: 'expense.updated',
        entityId: updated.id,
        before: current,
        after: updated
      });

      return updated;
    });
  }

  async submit(ctx: RequestContext, input: SubmitExpenseCommand): Promise<ExpenseSummary> {
    return withRequestTransaction(this.prisma, ctx, async (tx) => {
      const current = await this.expenses.findById(tx, input.id);
      if (!current) throw new ExpenseNotFoundError();

      if (!SUBMITTABLE_STATUSES.has(current.status)) {
        throw new ExpenseStatusTransitionError(current.status, 'submitted');
      }

      // Duplicate invoice detection
      const isDuplicate = await this.expenses.checkDuplicate(tx, {
        tenantId: ctx.tenantId!,
        excludeId: input.id,
        vendorGstin: current.vendorGstin,
        invoiceNo: current.invoiceNo,
        invoiceDate: current.invoiceDate
      });

      if (isDuplicate) throw new DuplicateInvoiceError();

      // Resolve manager and accountant
      const manager = await tx.userRole.findFirst({
        where: {
          tenantId: ctx.tenantId!,
          role: { name: 'manager' },
          user: { status: 'active', deletedAt: null }
        },
        select: { userId: true }
      });

      const accountant = await tx.userRole.findFirst({
        where: {
          tenantId: ctx.tenantId!,
          role: { name: { in: ['accountant', 'admin'] } },
          user: { status: 'active', deletedAt: null }
        },
        orderBy: [
          { role: { name: 'asc' } }
        ],
        select: { userId: true }
      });

      if (!manager) throw new ManagerNotFoundError();
      if (!accountant) throw new FinanceApproverNotFoundError();

      const approvalChain = [
        { stepOrder: 1, approverId: manager.userId, approverRole: 'manager' },
        { stepOrder: 2, approverId: accountant.userId, approverRole: 'accountant' }
      ];

      // Set up approval steps
      await this.expenses.deleteApprovalSteps(tx, { expenseId: current.id });
      await this.expenses.createApprovalSteps(tx, {
        tenantId: ctx.tenantId!,
        expenseId: current.id,
        steps: approvalChain
      });

      // Update status
      const submitted = await this.expenses.updateStatus(tx, {
        id: input.id,
        version: input.version,
        status: 'submitted',
        submittedAt: new Date(),
        submissionComment: input.comment ?? null,
        updatedBy: ctx.principal!.userId
      });

      // Log submit action
      await this.expenses.createApprovalAction(tx, {
        tenantId: ctx.tenantId!,
        expenseId: current.id,
        actorId: ctx.principal!.userId,
        action: 'submit',
        comments: input.comment ?? null
      });

      await this.writeSideEffects(tx, ctx, {
        actionType: 'expense.submitted',
        entityId: submitted.id,
        before: current,
        after: submitted
      });

      return submitted;
    });
  }

  async getPendingApprovals(ctx: RequestContext) {
    return withRequestTransaction(this.prisma, ctx, async (tx) => {
      const stepRows = await this.expenses.findPendingApprovalsForUser(tx, {
        tenantId: ctx.tenantId!,
        approverId: ctx.principal!.userId,
        isPlatformAdmin: ctx.isPlatformAdmin
      });

      // For admin / platform-admin, we must filter out steps where a prior step is still pending.
      const filtered = [];
      for (const step of stepRows) {
        const hasPrior = await this.expenses.hasPriorPendingSteps(tx, {
          expenseId: step.expenseId,
          stepOrder: step.stepOrder
        });
        if (!hasPrior) {
          filtered.push(step);
        }
      }

      return filtered.map((s) => ({
        id: s.id,
        expenseId: s.expenseId,
        stepOrder: s.stepOrder,
        approverRole: s.approverRole,
        approverId: s.approverId,
        status: s.status,
        vendorName: s.expense.vendorName,
        totalAmount: Number(s.expense.totalAmount),
        invoiceNo: s.expense.invoiceNo,
        invoiceDate: s.expense.invoiceDate ? s.expense.invoiceDate.toISOString().slice(0, 10) : null,
        category: s.expense.category,
        orgId: s.expense.tenantId
      }));
    });
  }

  async actionApproval(
    ctx: RequestContext,
    input: {
      id: string;
      action: 'approve' | 'reject';
      comments?: string | null;
    }
  ): Promise<ExpenseSummary> {
    return withRequestTransaction(this.prisma, ctx, async (tx) => {
      const current = await this.expenses.findById(tx, input.id);
      if (!current) throw new ExpenseNotFoundError();

      const step = await this.expenses.findApprovalStepForActor(tx, {
        expenseId: current.id,
        actorId: ctx.principal!.userId,
        isPlatformAdmin: ctx.isPlatformAdmin
      });

      if (!step) throw new NoPendingApprovalStepError();

      // Self-approval guard
      if (current.userId === ctx.principal!.userId) {
        throw new SelfApprovalError();
      }

      // Check if previous steps are still pending
      const hasPrior = await this.expenses.hasPriorPendingSteps(tx, {
        expenseId: current.id,
        stepOrder: step.stepOrder
      });
      if (hasPrior) throw new PriorPendingStepError();

      const isApprove = input.action === 'approve';
      const hasNext = await this.expenses.hasNextStep(tx, {
        expenseId: current.id,
        stepOrder: step.stepOrder
      });

      const nextStatus = !isApprove
        ? 'rejected'
        : !hasNext
          ? 'finance_approved'
          : step.approverRole === 'manager'
            ? 'manager_approved'
            : 'submitted';

      // Update current step status
      const stepUpdate: { id: string; status: string; comments?: string | null } = {
        id: step.id,
        status: isApprove ? 'approved' : 'rejected'
      };
      if (input.comments !== undefined) {
        stepUpdate.comments = input.comments;
      }
      await this.expenses.updateApprovalStep(tx, stepUpdate);

      // Update parent expense status
      const statusInput: { id: string; version: number; status: string; approvedAt?: Date | null; updatedBy: string } = {
        id: current.id,
        version: current.version,
        status: nextStatus,
        updatedBy: ctx.principal!.userId
      };
      if (nextStatus === 'finance_approved') {
        statusInput.approvedAt = new Date();
      }
      await this.expenses.updateStatus(tx, statusInput);

      // Log action
      const actionInput: { tenantId: string; expenseId: string; approvalStepId?: string | null; actorId: string; action: string; comments?: string | null } = {
        tenantId: ctx.tenantId!,
        expenseId: current.id,
        approvalStepId: step.id,
        actorId: ctx.principal!.userId,
        action: input.action
      };
      if (input.comments !== undefined) {
        actionInput.comments = input.comments;
      }
      await this.expenses.createApprovalAction(tx, actionInput);

      const updated = (await this.expenses.findById(tx, current.id))!;

      await this.writeSideEffects(tx, ctx, {
        actionType: isApprove ? 'expense.approved' : 'expense.rejected',
        entityId: updated.id,
        before: current,
        after: updated
      });

      return updated;
    });
  }

  async uploadInvoice(
    ctx: RequestContext,
    input: {
      expenseId: string;
      filename: string;
      mimetype: string;
      buffer: Buffer;
    }
  ): Promise<any> {
    return withRequestTransaction(this.prisma, ctx, async (tx) => {
      const expense = await this.expenses.findById(tx, input.expenseId);
      if (!expense) throw new ExpenseNotFoundError();

      // Tenant isolation
      if (expense.tenantId !== ctx.tenantId) {
        throw new AppError('FORBIDDEN', 403, 'Forbidden');
      }

      // Generate simulated OCR extraction
      const inferredInvoiceNo = expense.invoiceNo || parseInvoiceNumberFromName(input.filename);
      const inferredDate = expense.invoiceDate || new Date().toISOString().slice(0, 10);
      const taxableAmount = Number(expense.taxableAmount || 0);
      const totalAmount = Number(expense.totalAmount || taxableAmount);
      const totalTax = Math.max(totalAmount - taxableAmount, 0);
      const cgstAmount = Number((totalTax / 2).toFixed(2));
      const sgstAmount = Number((totalTax / 2).toFixed(2));

      // Save file locally to process.env.UPLOAD_DIR or 'uploads'
      const uploadDir = process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads');
      const uniqueFilename = `${randomUUID()}${path.extname(input.filename)}`;
      const filePath = path.join(uploadDir, uniqueFilename);
      
      fs.mkdirSync(uploadDir, { recursive: true });
      fs.writeFileSync(filePath, input.buffer);

      const fileHash = `${input.buffer.length}-${uniqueFilename}`;

      const invoice = await this.expenses.createInvoice(tx, {
        tenantId: ctx.tenantId!,
        expenseId: expense.id,
        storageKey: uniqueFilename,
        originalFileName: input.filename,
        contentType: input.mimetype,
        fileHash
      });

      await this.expenses.createInvoiceExtraction(tx, {
        tenantId: ctx.tenantId!,
        invoiceId: invoice.id,
        extractedVendorName: expense.vendorName || path.basename(input.filename, path.extname(input.filename)),
        extractedVendorGstin: expense.vendorGstin,
        extractedInvoiceNo: inferredInvoiceNo,
        extractedInvoiceDate: new Date(inferredDate),
        taxableAmount,
        cgstAmount,
        sgstAmount,
        igstAmount: 0,
        cessAmount: 0,
        invoiceTotal: totalAmount,
        confidenceScore: 0.78,
        rawPayload: {
          pipeline: 'prototype-simulated-ocr',
          filename: input.filename,
          notes: 'This platform-api endpoint stores the invoice file and generates OCR structured metadata.'
        }
      });

      // Write audit log / outbox / business events
      await this.writeSideEffects(tx, ctx, {
        actionType: 'invoice.uploaded',
        entityId: invoice.id,
        before: null,
        after: {
          id: invoice.id,
          tenantId: invoice.tenantId,
          expenseId: invoice.expenseId,
          storageKey: invoice.storageKey,
          originalFileName: invoice.originalFileName,
          contentType: invoice.contentType,
          ocrStatus: invoice.ocrStatus,
          createdAt: invoice.createdAt.toISOString()
        } as any
      });

      return {
        invoice,
        extraction: {
          vendorName: expense.vendorName || path.basename(input.filename, path.extname(input.filename)),
          vendorGstin: expense.vendorGstin,
          invoiceNo: inferredInvoiceNo,
          invoiceDate: inferredDate,
          taxableAmount,
          cgstAmount,
          sgstAmount,
          igstAmount: 0,
          cessAmount: 0,
          invoiceTotal: totalAmount,
          confidenceScore: 0.78
        }
      };
    });
  }

  async getInvoiceFile(ctx: RequestContext, invoiceId: string) {
    return withRequestTransaction(this.prisma, ctx, async (tx) => {
      const invoice = await this.expenses.findInvoiceById(tx, invoiceId);
      if (!invoice) throw new AppError('INVOICE_NOT_FOUND', 404, 'Invoice not found');
      
      // Tenant isolation
      if (invoice.tenantId !== ctx.tenantId) {
        throw new AppError('FORBIDDEN', 403, 'Forbidden');
      }

      const uploadDir = process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads');
      const filePath = path.join(uploadDir, invoice.storageKey);

      if (!fs.existsSync(filePath)) {
        throw new AppError('INVOICE_FILE_MISSING', 404, 'Invoice file missing from storage');
      }

      return {
        filePath,
        contentType: invoice.contentType,
        originalFileName: invoice.originalFileName
      };
    });
  }

  private async writeSideEffects(
    tx: Parameters<AuditRepository['insert']>[0],
    ctx: RequestContext,
    input: {
      actionType: string;
      entityId: string;
      before: ExpenseSummary | null;
      after: ExpenseSummary;
    }
  ) {
    await this.audit.insert(tx, {
      tenantId: ctx.tenantId!,
      entityType: 'expense',
      entityId: input.entityId,
      actionType: input.actionType,
      actorUserId: ctx.principal?.userId ?? null,
      actorContext: {
        authzVersion: ctx.authorization?.authzVersion ?? null,
        delegatedByUserId: ctx.authorization?.delegatedByUserId ?? null,
        delegationId: ctx.authorization?.delegationId ?? null,
        supportMode: ctx.authorization?.supportMode ?? false
      },
      sourceChannel: 'http',
      evidence: { before: input.before, after: input.after },
      correlationId: ctx.correlationId,
      beforeHash: input.before ? hashJson(input.before) : null,
      afterHash: hashJson(input.after)
    });

    await this.outbox.insert(tx, {
      tenantId: ctx.tenantId!,
      aggregateType: 'expense',
      aggregateId: input.entityId,
      eventType: input.actionType,
      eventVersion: 1,
      payload: { expenseId: input.entityId, actionType: input.actionType, after: input.after },
      createdBy: ctx.principal?.userId ?? null,
      metadata: {
        actorUserId: ctx.principal?.userId ?? null,
        supportMode: ctx.authorization?.supportMode ?? false,
        supportModeExpiresAt: ctx.authorization?.supportModeExpiresAt ?? null,
        supportModeReason: ctx.authorization?.supportModeReason ?? null,
        authzVersion: ctx.authorization?.authzVersion ?? null,
        correlationId: ctx.correlationId
      },
      correlationId: ctx.correlationId
    });

    await this.events.append(tx, {
      tenantId: ctx.tenantId!,
      streamType: 'expense',
      streamId: input.entityId,
      eventType: input.actionType,
      eventVersion: 1,
      payload: { before: input.before, after: input.after },
      payloadHash: hashJson({ before: input.before, after: input.after }),
      actorUserId: ctx.principal?.userId ?? null,
      causationId: null,
      correlationId: ctx.correlationId
    });
  }
}

function parseInvoiceNumberFromName(filename: string): string {
  const match = filename.match(/([A-Z]{2,}-?\d{2,}|\d{4,})/i);
  const found = match?.[1];
  return found ? found.toUpperCase() : `OCR-${Date.now()}`;
}

function hashJson(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}
