import * as fs from 'node:fs';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { buildAuthenticatedTenantGuard } from '../../../../shared/auth/request-guards.js';
import { AppError } from '../../../../shared/errors/app-error.js';
import type { IdentityContract } from '../../../identity/contracts/identity.contract.js';
import type { TenancyContract } from '../../../tenancy/contracts/tenancy.contract.js';
import type { ExpensesService } from '../../application/expenses.service.js';
import { parseMultipart } from '../../../../shared/utils/multipart.js';

interface RegisterExpenseRoutesInput {
  app: FastifyInstance;
  identity: IdentityContract;
  tenancy: TenancyContract;
  service: ExpensesService;
}

/**
 * Expense HTTP entrypoints.
 *
 * All routes are tenant-scoped via `buildAuthenticatedTenantGuard`.
 * Mutations (create, update, submit) run inside `withRequestTransaction` (in the service)
 * so RLS is active during all DB operations.
 *
 * Permissions:
 *   expense.read    — list and get
 *   expense.create  — create draft
 *   expense.update  — edit draft/needs_correction
 *   expense.submit  — submit for approval
 */
export async function registerExpenseRoutes(input: RegisterExpenseRoutesInput): Promise<void> {
  const { app, identity, tenancy, service } = input;

  app.get('/api/expenses', {
    preHandler: buildAuthenticatedTenantGuard(
      { identity, tenancy },
      { requiredPermission: 'expense.read', allowSupportModeReadOnly: true }
    )
  }, async (request) => {
    const query = request.query as { status?: string };
    const filter: { status?: string } = {};
    if (query.status !== undefined) {
      filter.status = query.status;
    }
    return service.list(request.ctx, filter);
  });

  app.get('/api/expenses/:id', {
    preHandler: buildAuthenticatedTenantGuard(
      { identity, tenancy },
      { requiredPermission: 'expense.read', allowSupportModeReadOnly: true }
    )
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const expense = await service.getById(request.ctx, id);

    if (!expense) {
      return reply.status(404).send({
        error: {
          code: 'EXPENSE_NOT_FOUND',
          message: 'Expense not found',
          correlationId: request.ctx.correlationId
        }
      });
    }

    return expense;
  });

  app.post('/api/expenses', {
    preHandler: buildAuthenticatedTenantGuard(
      { identity, tenancy },
      { requiredPermission: 'expense.create', forbidSupportModeMutation: true }
    )
  }, async (request, reply) => {
    const body = request.body as {
      vendorName?: string | null;
      vendorGstin?: string | null;
      invoiceNo?: string | null;
      invoiceDate?: string | null;
      totalAmount: number;
      taxableAmount: number;
      currency?: string;
      category?: string | null;
      description?: string | null;
      expenseType?: string;
      paymentMode?: string | null;
      isRcm?: boolean;
    };

    if (!body.totalAmount || !body.taxableAmount) {
      return reply.status(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'totalAmount and taxableAmount are required',
          correlationId: request.ctx.correlationId
        }
      });
    }

    const created = await service.create(request.ctx, body);
    return reply.status(201).send(created);
  });

  app.patch('/api/expenses/:id', {
    preHandler: buildAuthenticatedTenantGuard(
      { identity, tenancy },
      { requiredPermission: 'expense.update', forbidSupportModeMutation: true }
    )
  }, async (request) => {
    const { id } = request.params as { id: string };
    const body = request.body as {
      version: number;
      vendorName?: string | null;
      vendorGstin?: string | null;
      invoiceNo?: string | null;
      invoiceDate?: string | null;
      totalAmount?: number;
      taxableAmount?: number;
      category?: string | null;
      description?: string | null;
      paymentMode?: string | null;
    };

    return service.update(request.ctx, { id, ...body });
  });

  app.post('/api/expenses/:id/submit', {
    preHandler: buildAuthenticatedTenantGuard(
      { identity, tenancy },
      { requiredPermission: 'expense.submit', forbidSupportModeMutation: true }
    )
  }, async (request) => {
    const { id } = request.params as { id: string };
    const body = request.body as { version: number; comment?: string | null };

    return service.submit(request.ctx, {
      id,
      version: body.version,
      comment: body.comment ?? null
    });
  });

  app.get('/api/approvals/pending', {
    preHandler: buildAuthenticatedTenantGuard(
      { identity, tenancy },
      { requiredPermission: 'expense.approve', allowSupportModeReadOnly: true }
    )
  }, async (request) => {
    const approvals = await service.getPendingApprovals(request.ctx);
    return { approvals };
  });

  app.post('/api/expenses/:id/approvals', {
    preHandler: buildAuthenticatedTenantGuard(
      { identity, tenancy },
      { requiredPermission: 'expense.approve', forbidSupportModeMutation: true }
    )
  }, async (request) => {
    const { id } = request.params as { id: string };
    const body = request.body as { action: 'approve' | 'reject'; comments?: string | null };

    const actionInput: { id: string; action: 'approve' | 'reject'; comments?: string | null } = {
      id,
      action: body.action
    };
    if (body.comments !== undefined) {
      actionInput.comments = body.comments;
    }

    return service.actionApproval(request.ctx, actionInput);
  });

  // Register raw body parser for multipart content type
  app.addContentTypeParser('multipart/form-data', (request, payload, done) => {
    let chunks: Buffer[] = [];
    payload.on('data', (chunk) => {
      chunks.push(chunk);
    });
    payload.on('end', () => {
      done(null, Buffer.concat(chunks));
    });
    payload.on('error', (err) => {
      done(err);
    });
  });

  app.post('/api/invoices/upload', {
    preHandler: buildAuthenticatedTenantGuard(
      { identity, tenancy },
      { requiredPermission: 'expense.create', forbidSupportModeMutation: true }
    )
  }, async (request, reply) => {
    const contentType = request.headers['content-type'] || '';
    const body = request.body as Buffer;

    const parsed = parseMultipart(body, contentType);

    const expenseId = parsed.expenseId;
    const file = parsed.invoice;

    if (!file) {
      return reply.status(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invoice file is required',
          correlationId: request.ctx.correlationId
        }
      });
    }

    if (!expenseId) {
      return reply.status(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'expenseId is required',
          correlationId: request.ctx.correlationId
        }
      });
    }

    const result = await service.uploadInvoice(request.ctx, {
      expenseId,
      filename: file.filename,
      mimetype: file.mimetype,
      buffer: file.data
    });

    return reply.status(201).send(result);
  });

  app.get('/api/invoices/:id/file', {
    preHandler: buildAuthenticatedTenantGuard(
      { identity, tenancy },
      { requiredPermission: 'expense.read', allowSupportModeReadOnly: true }
    )
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const fileResult = await service.getInvoiceFile(request.ctx, id);

    reply.type(fileResult.contentType);
    const stream = fs.createReadStream(fileResult.filePath);
    return reply.send(stream);
  });
}
