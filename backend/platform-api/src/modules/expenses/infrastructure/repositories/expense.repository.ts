import type { Prisma } from '@prisma/client';
import type {
  CreateExpenseCommand,
  ExpenseSummary,
  UpdateExpenseCommand
} from '../../contracts/expenses.contract.js';
import { StaleExpenseVersionError } from '../../domain/expense-errors.js';

function toSummary(row: {
  id: string;
  tenantId: string;
  userId: string;
  vendorName: string | null;
  vendorGstin: string | null;
  invoiceNo: string | null;
  invoiceDate: Date | null;
  totalAmount: { toString(): string };
  taxableAmount: { toString(): string };
  currency: string;
  status: string;
  category: string | null;
  description: string | null;
  expenseType: string;
  paymentMode: string | null;
  itcStatus: string;
  isRcm: boolean;
  submittedAt: Date | null;
  approvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  version: number;
}): ExpenseSummary {
  return {
    id: row.id,
    tenantId: row.tenantId,
    userId: row.userId,
    vendorName: row.vendorName,
    vendorGstin: row.vendorGstin,
    invoiceNo: row.invoiceNo,
    invoiceDate: row.invoiceDate?.toISOString().slice(0, 10) ?? null,
    totalAmount: row.totalAmount.toString(),
    taxableAmount: row.taxableAmount.toString(),
    currency: row.currency,
    status: row.status as ExpenseSummary['status'],
    category: row.category,
    description: row.description,
    expenseType: row.expenseType,
    paymentMode: row.paymentMode,
    itcStatus: row.itcStatus,
    isRcm: row.isRcm,
    submittedAt: row.submittedAt?.toISOString() ?? null,
    approvedAt: row.approvedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    version: row.version
  };
}

const SELECT_FIELDS = {
  id: true, tenantId: true, userId: true,
  vendorName: true, vendorGstin: true, invoiceNo: true, invoiceDate: true,
  totalAmount: true, taxableAmount: true, currency: true,
  status: true, category: true, description: true,
  expenseType: true, paymentMode: true, itcStatus: true, isRcm: true,
  submittedAt: true, approvedAt: true,
  createdAt: true, updatedAt: true, version: true
} as const;

export interface ExpenseRepository {
  findById(tx: Prisma.TransactionClient, id: string): Promise<ExpenseSummary | null>;
  list(tx: Prisma.TransactionClient, input: { userId?: string; status?: string }): Promise<ExpenseSummary[]>;
  create(tx: Prisma.TransactionClient, input: CreateExpenseCommand & { tenantId: string; userId: string; createdBy: string }): Promise<ExpenseSummary>;
  update(tx: Prisma.TransactionClient, input: UpdateExpenseCommand & { updatedBy: string }): Promise<ExpenseSummary>;
  updateStatus(tx: Prisma.TransactionClient, input: { id: string; version: number; status: string; submittedAt?: Date | null; approvedAt?: Date | null; submissionComment?: string | null; updatedBy: string }): Promise<ExpenseSummary>;
  checkDuplicate(tx: Prisma.TransactionClient, input: { tenantId: string; excludeId: string; vendorGstin: string | null; invoiceNo: string | null; invoiceDate: string | null }): Promise<boolean>;
  deleteApprovalSteps(tx: Prisma.TransactionClient, input: { expenseId: string }): Promise<void>;
  createApprovalSteps(tx: Prisma.TransactionClient, input: { tenantId: string; expenseId: string; steps: Array<{ stepOrder: number; approverId: string; approverRole: string }> }): Promise<void>;
  createApprovalAction(tx: Prisma.TransactionClient, input: { tenantId: string; expenseId: string; approvalStepId?: string | null; actorId: string; action: string; comments?: string | null }): Promise<void>;
  findPendingApprovalsForUser(tx: Prisma.TransactionClient, input: { tenantId: string; approverId: string; isPlatformAdmin?: boolean }): Promise<any[]>;
  findApprovalStepForActor(tx: Prisma.TransactionClient, input: { expenseId: string; actorId: string; isPlatformAdmin?: boolean }): Promise<any | null>;
  hasPriorPendingSteps(tx: Prisma.TransactionClient, input: { expenseId: string; stepOrder: number }): Promise<boolean>;
  hasNextStep(tx: Prisma.TransactionClient, input: { expenseId: string; stepOrder: number }): Promise<boolean>;
  updateApprovalStep(tx: Prisma.TransactionClient, input: { id: string; status: string; comments?: string | null }): Promise<void>;
  getDetailedExpense(tx: Prisma.TransactionClient, id: string): Promise<any | null>;
  createInvoice(tx: Prisma.TransactionClient, input: { tenantId: string; expenseId: string; storageKey: string; originalFileName: string; contentType: string; fileHash: string }): Promise<any>;
  createInvoiceExtraction(tx: Prisma.TransactionClient, input: { tenantId: string; invoiceId: string; extractedVendorName?: string | null; extractedVendorGstin?: string | null; extractedInvoiceNo?: string | null; extractedInvoiceDate?: Date | null; taxableAmount?: number | null; cgstAmount?: number | null; sgstAmount?: number | null; igstAmount?: number | null; cessAmount?: number | null; invoiceTotal?: number | null; confidenceScore?: number | null; rawPayload?: any }): Promise<void>;
  findInvoiceById(tx: Prisma.TransactionClient, id: string): Promise<any | null>;
}

export class PrismaExpenseRepository implements ExpenseRepository {
  async findById(tx: Prisma.TransactionClient, id: string): Promise<ExpenseSummary | null> {
    const row = await tx.expense.findFirst({
      where: { id, deletedAt: null },
      select: SELECT_FIELDS
    });
    return row ? toSummary(row) : null;
  }

  async list(
    tx: Prisma.TransactionClient,
    input: { userId?: string; status?: string }
  ): Promise<ExpenseSummary[]> {
    const rows = await tx.expense.findMany({
      where: {
        deletedAt: null,
        ...(input.userId ? { userId: input.userId } : {}),
        ...(input.status ? { status: input.status } : {})
      },
      select: SELECT_FIELDS,
      orderBy: { createdAt: 'desc' },
      take: 100
    });
    return rows.map(toSummary);
  }

  async create(
    tx: Prisma.TransactionClient,
    input: CreateExpenseCommand & { tenantId: string; userId: string; createdBy: string }
  ): Promise<ExpenseSummary> {
    const row = await tx.expense.create({
      data: {
        tenantId: input.tenantId,
        userId: input.userId,
        vendorName: input.vendorName ?? null,
        vendorGstin: input.vendorGstin ?? null,
        invoiceNo: input.invoiceNo ?? null,
        invoiceDate: input.invoiceDate ? new Date(input.invoiceDate) : null,
        totalAmount: input.totalAmount,
        taxableAmount: input.taxableAmount,
        currency: input.currency ?? 'INR',
        category: input.category ?? null,
        description: input.description ?? null,
        expenseType: input.expenseType ?? 'business',
        paymentMode: input.paymentMode ?? null,
        isRcm: input.isRcm ?? false,
        status: 'draft',
        createdBy: input.createdBy
      },
      select: SELECT_FIELDS
    });
    return toSummary(row);
  }

  async update(
    tx: Prisma.TransactionClient,
    input: UpdateExpenseCommand & { updatedBy: string }
  ): Promise<ExpenseSummary> {
    try {
      const row = await tx.expense.update({
        where: { id: input.id, version: input.version, deletedAt: null },
        data: {
          ...(input.vendorName !== undefined ? { vendorName: input.vendorName } : {}),
          ...(input.vendorGstin !== undefined ? { vendorGstin: input.vendorGstin } : {}),
          ...(input.invoiceNo !== undefined ? { invoiceNo: input.invoiceNo } : {}),
          ...(input.invoiceDate !== undefined ? { invoiceDate: input.invoiceDate ? new Date(input.invoiceDate) : null } : {}),
          ...(input.totalAmount !== undefined ? { totalAmount: input.totalAmount } : {}),
          ...(input.taxableAmount !== undefined ? { taxableAmount: input.taxableAmount } : {}),
          ...(input.category !== undefined ? { category: input.category } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.paymentMode !== undefined ? { paymentMode: input.paymentMode } : {}),
          updatedBy: input.updatedBy,
          version: { increment: 1 }
        },
        select: SELECT_FIELDS
      });
      return toSummary(row);
    } catch (err: unknown) {
      if ((err as { code?: string }).code === 'P2025') throw new StaleExpenseVersionError();
      throw err;
    }
  }

  async updateStatus(
    tx: Prisma.TransactionClient,
    input: {
      id: string;
      version: number;
      status: string;
      submittedAt?: Date | null;
      approvedAt?: Date | null;
      submissionComment?: string | null;
      updatedBy: string;
    }
  ): Promise<ExpenseSummary> {
    try {
      const row = await tx.expense.update({
        where: { id: input.id, version: input.version, deletedAt: null },
        data: {
          status: input.status,
          ...(input.submittedAt !== undefined ? { submittedAt: input.submittedAt } : {}),
          ...(input.approvedAt !== undefined ? { approvedAt: input.approvedAt } : {}),
          ...(input.submissionComment !== undefined ? { submissionComment: input.submissionComment } : {}),
          updatedBy: input.updatedBy,
          version: { increment: 1 }
        },
        select: SELECT_FIELDS
      });
      return toSummary(row);
    } catch (err: unknown) {
      if ((err as { code?: string }).code === 'P2025') throw new StaleExpenseVersionError();
      throw err;
    }
  }

  async checkDuplicate(
    tx: Prisma.TransactionClient,
    input: { tenantId: string; excludeId: string; vendorGstin: string | null; invoiceNo: string | null; invoiceDate: string | null }
  ): Promise<boolean> {
    if (!input.vendorGstin && !input.invoiceNo) return false;

    const where: any = {
      tenantId: input.tenantId,
      id: { not: input.excludeId },
      deletedAt: null
    };
    if (input.vendorGstin !== null && input.vendorGstin !== undefined) {
      where.vendorGstin = input.vendorGstin;
    }
    if (input.invoiceNo !== null && input.invoiceNo !== undefined) {
      where.invoiceNo = input.invoiceNo;
    }
    if (input.invoiceDate !== null && input.invoiceDate !== undefined) {
      where.invoiceDate = new Date(input.invoiceDate);
    }

    const existing = await tx.expense.findFirst({
      where,
      select: { id: true }
    });
    return existing !== null;
  }

  async deleteApprovalSteps(tx: Prisma.TransactionClient, input: { expenseId: string }): Promise<void> {
    await tx.approvalStep.deleteMany({
      where: { expenseId: input.expenseId }
    });
  }

  async createApprovalSteps(
    tx: Prisma.TransactionClient,
    input: {
      tenantId: string;
      expenseId: string;
      steps: Array<{ stepOrder: number; approverId: string; approverRole: string }>;
    }
  ): Promise<void> {
    await tx.approvalStep.createMany({
      data: input.steps.map((s) => ({
        tenantId: input.tenantId,
        expenseId: input.expenseId,
        stepOrder: s.stepOrder,
        approverId: s.approverId,
        approverRole: s.approverRole,
        status: 'pending'
      }))
    });
  }

  async createApprovalAction(
    tx: Prisma.TransactionClient,
    input: {
      tenantId: string;
      expenseId: string;
      approvalStepId?: string | null;
      actorId: string;
      action: string;
      comments?: string | null;
    }
  ): Promise<void> {
    await tx.approvalAction.create({
      data: {
        tenantId: input.tenantId,
        expenseId: input.expenseId,
        approvalStepId: input.approvalStepId ?? null,
        actorId: input.actorId,
        action: input.action,
        comments: input.comments ?? null
      }
    });
  }

  async findPendingApprovalsForUser(
    tx: Prisma.TransactionClient,
    input: { tenantId: string; approverId: string; isPlatformAdmin?: boolean }
  ): Promise<any[]> {
    if (input.isPlatformAdmin) {
      return tx.approvalStep.findMany({
        where: {
          tenantId: input.tenantId,
          status: 'pending',
          expense: {
            status: { in: ['submitted', 'manager_approved'] },
            deletedAt: null
          }
        },
        include: { expense: true }
      });
    }

    return tx.approvalStep.findMany({
      where: {
        tenantId: input.tenantId,
        approverId: input.approverId,
        status: 'pending',
        expense: {
          status: { in: ['submitted', 'manager_approved'] },
          deletedAt: null
        }
      },
      include: { expense: true }
    });
  }

  async findApprovalStepForActor(
    tx: Prisma.TransactionClient,
    input: { expenseId: string; actorId: string; isPlatformAdmin?: boolean }
  ): Promise<any | null> {
    if (input.isPlatformAdmin) {
      return tx.approvalStep.findFirst({
        where: {
          expenseId: input.expenseId,
          status: 'pending'
        },
        orderBy: { stepOrder: 'asc' }
      });
    }

    return tx.approvalStep.findFirst({
      where: {
        expenseId: input.expenseId,
        approverId: input.actorId,
        status: 'pending'
      },
      orderBy: { stepOrder: 'asc' }
    });
  }

  async hasPriorPendingSteps(tx: Prisma.TransactionClient, input: { expenseId: string; stepOrder: number }): Promise<boolean> {
    const prior = await tx.approvalStep.findFirst({
      where: {
        expenseId: input.expenseId,
        stepOrder: { lt: input.stepOrder },
        status: 'pending'
      },
      select: { id: true }
    });
    return prior !== null;
  }

  async hasNextStep(tx: Prisma.TransactionClient, input: { expenseId: string; stepOrder: number }): Promise<boolean> {
    const next = await tx.approvalStep.findFirst({
      where: {
        expenseId: input.expenseId,
        stepOrder: { gt: input.stepOrder }
      },
      select: { id: true }
    });
    return next !== null;
  }

  async updateApprovalStep(
    tx: Prisma.TransactionClient,
    input: { id: string; status: string; comments?: string | null }
  ): Promise<void> {
    await tx.approvalStep.update({
      where: { id: input.id },
      data: {
        status: input.status,
        comments: input.comments ?? null,
        actionedAt: new Date()
      }
    });
  }

  async getDetailedExpense(
    tx: Prisma.TransactionClient,
    id: string
  ): Promise<any | null> {
    const expense = await tx.expense.findFirst({
      where: { id, deletedAt: null },
      include: {
        approvalSteps: {
          orderBy: { stepOrder: 'asc' }
        },
        approvalActions: {
          orderBy: { createdAt: 'asc' }
        },
        invoices: {
          include: { invoiceExtractions: true },
          orderBy: { createdAt: 'desc' }
        }
      }
    });
    if (!expense) return null;

    return {
      expense: toSummary(expense),
      approvalSteps: expense.approvalSteps.map((s) => ({
        id: s.id,
        stepOrder: s.stepOrder,
        approverId: s.approverId,
        approverRole: s.approverRole,
        status: s.status,
        comments: s.comments,
        actionedAt: s.actionedAt ? s.actionedAt.toISOString() : null,
        createdAt: s.createdAt.toISOString()
      })),
      approvalActions: expense.approvalActions.map((a) => ({
        id: a.id,
        approvalStepId: a.approvalStepId,
        actorId: a.actorId,
        action: a.action,
        comments: a.comments,
        createdAt: a.createdAt.toISOString()
      })),
      invoices: expense.invoices.map((i) => ({
        id: i.id,
        storageKey: i.storageKey,
        originalFileName: i.originalFileName,
        contentType: i.contentType,
        fileHash: i.fileHash,
        ocrStatus: i.ocrStatus,
        extractedAt: i.extractedAt ? i.extractedAt.toISOString() : null,
        reviewedAt: i.reviewedAt ? i.reviewedAt.toISOString() : null,
        createdAt: i.createdAt.toISOString(),
        extractions: i.invoiceExtractions.map((e) => ({
          extractedVendorName: e.extractedVendorName,
          extractedVendorGstin: e.extractedVendorGstin,
          extractedInvoiceNo: e.extractedInvoiceNo,
          extractedInvoiceDate: e.extractedInvoiceDate ? e.extractedInvoiceDate.toISOString().slice(0, 10) : null,
          taxableAmount: e.taxableAmount ? Number(e.taxableAmount) : null,
          cgstAmount: e.cgstAmount ? Number(e.cgstAmount) : 0,
          sgstAmount: e.sgstAmount ? Number(e.sgstAmount) : 0,
          igstAmount: e.igstAmount ? Number(e.igstAmount) : 0,
          cessAmount: e.cessAmount ? Number(e.cessAmount) : 0,
          invoiceTotal: e.invoiceTotal ? Number(e.invoiceTotal) : null,
          confidenceScore: e.confidenceScore ? Number(e.confidenceScore) : null
        }))
      }))
    };
  }

  async createInvoice(
    tx: Prisma.TransactionClient,
    input: {
      tenantId: string;
      expenseId: string;
      storageKey: string;
      originalFileName: string;
      contentType: string;
      fileHash: string;
    }
  ) {
    return tx.invoice.create({
      data: {
        tenantId: input.tenantId,
        expenseId: input.expenseId,
        storageKey: input.storageKey,
        originalFileName: input.originalFileName,
        contentType: input.contentType,
        fileHash: input.fileHash,
        ocrStatus: 'review_required',
        extractedAt: new Date()
      }
    });
  }

  async createInvoiceExtraction(
    tx: Prisma.TransactionClient,
    input: {
      tenantId: string;
      invoiceId: string;
      extractedVendorName?: string | null;
      extractedVendorGstin?: string | null;
      extractedInvoiceNo?: string | null;
      extractedInvoiceDate?: Date | null;
      taxableAmount?: number | null;
      cgstAmount?: number | null;
      sgstAmount?: number | null;
      igstAmount?: number | null;
      cessAmount?: number | null;
      invoiceTotal?: number | null;
      confidenceScore?: number | null;
      rawPayload?: any;
    }
  ) {
    const data: any = {
      tenantId: input.tenantId,
      invoiceId: input.invoiceId
    };
    if (input.extractedVendorName !== undefined) data.extractedVendorName = input.extractedVendorName;
    if (input.extractedVendorGstin !== undefined) data.extractedVendorGstin = input.extractedVendorGstin;
    if (input.extractedInvoiceNo !== undefined) data.extractedInvoiceNo = input.extractedInvoiceNo;
    if (input.extractedInvoiceDate !== undefined) data.extractedInvoiceDate = input.extractedInvoiceDate;
    if (input.taxableAmount !== undefined) data.taxableAmount = input.taxableAmount;
    if (input.cgstAmount !== undefined) data.cgstAmount = input.cgstAmount;
    if (input.sgstAmount !== undefined) data.sgstAmount = input.sgstAmount;
    if (input.igstAmount !== undefined) data.igstAmount = input.igstAmount;
    if (input.cessAmount !== undefined) data.cessAmount = input.cessAmount;
    if (input.invoiceTotal !== undefined) data.invoiceTotal = input.invoiceTotal;
    if (input.confidenceScore !== undefined) data.confidenceScore = input.confidenceScore;
    if (input.rawPayload !== undefined) data.rawPayload = input.rawPayload;

    await tx.invoiceExtraction.create({ data });
  }

  async findInvoiceById(
    tx: Prisma.TransactionClient,
    id: string
  ) {
    return tx.invoice.findFirst({
      where: { id, deletedAt: null }
    });
  }
}
