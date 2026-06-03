import { createHash } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import type { RequestContext } from '../../../shared/context/request-context.js';
import { AppError } from '../../../shared/errors/app-error.js';
import type { AuditRepository } from '../../../shared/audit/audit.repository.js';
import type { OutboxRepository } from '../../../shared/audit/outbox.repository.js';
import type { BusinessEventRepository } from '../../../shared/events/business-event.repository.js';
import type { IdempotencyService } from '../../../shared/idempotency/idempotency.service.js';
import { withRequestTransaction } from '../../../shared/database/transaction-manager.js';
import type {
  ChangeVendorStatusCommand,
  CreateVendorCommand,
  UpdateVendorCommand,
  VendorMutationIdempotency,
  VendorSummary
} from '../contracts/vendors.contract.js';
import type { VendorRepository } from '../infrastructure/repositories/vendor.repository.js';

export class VendorsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly vendors: VendorRepository,
    private readonly audit: AuditRepository,
    private readonly outbox: OutboxRepository,
    private readonly events: BusinessEventRepository,
    private readonly idempotency: IdempotencyService
  ) {}

  async list(ctx: RequestContext, input: { search?: string }): Promise<VendorSummary[]> {
    return withRequestTransaction(this.prisma, ctx, async (tx) => {
      return this.vendors.list(tx, input);
    });
  }

  async getById(ctx: RequestContext, input: { id: string }): Promise<VendorSummary | null> {
    return withRequestTransaction(this.prisma, ctx, async (tx) => {
      return this.vendors.findById(tx, input);
    });
  }

  async create(ctx: RequestContext, input: CreateVendorCommand, idem: VendorMutationIdempotency): Promise<VendorSummary> {
    return withRequestTransaction(this.prisma, ctx, async (tx) => {
      const started = await this.idempotency.begin(tx, {
        tenantId: ctx.tenantId!,
        idempotencyKey: idem.idempotencyKey,
        requestMethod: idem.requestMethod,
        requestPath: idem.requestPath,
        requestHash: idem.requestHash,
        createdBy: ctx.principal?.userId ?? null
      });

      if (started.kind === 'replay') {
        return started.record.responseBody as VendorSummary;
      }

      const idemRecord = { id: started.record.id, version: started.record.version };

      const created = await this.vendors.create(tx, {
        tenantId: ctx.tenantId!,
        canonicalName: normalizeVendorName(input.canonicalName),
        displayName: input.displayName.trim(),
        vendorCode: input.vendorCode ?? null,
        status: input.status,
        countryCode: normalizeCountryCode(input.countryCode),
        createdBy: ctx.principal?.userId ?? null
      });

      await this.vendors.appendStatusHistory(tx, {
        tenantId: ctx.tenantId!,
        vendorId: created.id,
        status: created.status,
        reason: 'vendor_created',
        changedBy: ctx.principal?.userId ?? null
      });

      await this.writeVendorSideEffects(tx, ctx, {
        actionType: 'vendor.created',
        entityId: created.id,
        before: null,
        after: created
      });

      await this.idempotency.complete(tx, {
        id: idemRecord.id,
        version: idemRecord.version,
        responseStatusCode: 201,
        responseBody: { ...created } as Record<string, unknown>,
        updatedBy: ctx.principal?.userId ?? null
      });

      return created;
    });
  }

  async update(ctx: RequestContext, input: UpdateVendorCommand, idem: VendorMutationIdempotency): Promise<VendorSummary> {
    return withRequestTransaction(this.prisma, ctx, async (tx) => {
      const current = await this.vendors.findById(tx, { id: input.id });
      if (!current) {
        throw new AppError('VENDOR_NOT_FOUND', 404, 'Vendor not found');
      }

      const started = await this.idempotency.begin(tx, {
        tenantId: ctx.tenantId!,
        idempotencyKey: idem.idempotencyKey,
        requestMethod: idem.requestMethod,
        requestPath: idem.requestPath,
        requestHash: idem.requestHash,
        createdBy: ctx.principal?.userId ?? null
      });

      if (started.kind === 'replay') {
        return started.record.responseBody as VendorSummary;
      }

      const idemRecord = { id: started.record.id, version: started.record.version };

      const updated = await this.vendors.update(tx, {
        id: input.id,
        version: input.version,
        displayName: input.displayName.trim(),
        countryCode: normalizeCountryCode(input.countryCode),
        updatedBy: ctx.principal?.userId ?? null
      });

      await this.writeVendorSideEffects(tx, ctx, {
        actionType: 'vendor.updated',
        entityId: updated.id,
        before: current,
        after: updated
      });

      await this.idempotency.complete(tx, {
        id: idemRecord.id,
        version: idemRecord.version,
        responseStatusCode: 200,
        responseBody: { ...updated } as Record<string, unknown>,
        updatedBy: ctx.principal?.userId ?? null
      });

      return updated;
    });
  }

  async changeStatus(
    ctx: RequestContext,
    input: ChangeVendorStatusCommand,
    idem: VendorMutationIdempotency
  ): Promise<VendorSummary> {
    return withRequestTransaction(this.prisma, ctx, async (tx) => {
      const current = await this.vendors.findById(tx, { id: input.id });
      if (!current) {
        throw new AppError('VENDOR_NOT_FOUND', 404, 'Vendor not found');
      }

      const started = await this.idempotency.begin(tx, {
        tenantId: ctx.tenantId!,
        idempotencyKey: idem.idempotencyKey,
        requestMethod: idem.requestMethod,
        requestPath: idem.requestPath,
        requestHash: idem.requestHash,
        createdBy: ctx.principal?.userId ?? null
      });

      if (started.kind === 'replay') {
        return started.record.responseBody as VendorSummary;
      }

      const idemRecord = { id: started.record.id, version: started.record.version };

      const updated = await this.vendors.changeStatus(tx, {
        id: input.id,
        version: input.version,
        status: input.status,
        updatedBy: ctx.principal?.userId ?? null
      });

      await this.vendors.appendStatusHistory(tx, {
        tenantId: ctx.tenantId!,
        vendorId: updated.id,
        status: updated.status,
        reason: input.reason ?? null,
        changedBy: ctx.principal?.userId ?? null
      });

      await this.writeVendorSideEffects(tx, ctx, {
        actionType: 'vendor.status_changed',
        entityId: updated.id,
        before: current,
        after: updated
      });

      await this.idempotency.complete(tx, {
        id: idemRecord.id,
        version: idemRecord.version,
        responseStatusCode: 200,
        responseBody: { ...updated } as Record<string, unknown>,
        updatedBy: ctx.principal?.userId ?? null
      });

      return updated;
    });
  }

  private async writeVendorSideEffects(
    tx: Parameters<AuditRepository['insert']>[0],
    ctx: RequestContext,
    input: {
      actionType: string;
      entityId: string;
      before: VendorSummary | null;
      after: VendorSummary;
    }
  ) {
    await this.audit.insert(tx, {
      tenantId: ctx.tenantId!,
      entityType: 'vendor',
      entityId: input.entityId,
      actionType: input.actionType,
      actorUserId: ctx.principal?.userId ?? null,
      actorContext: {
        supportMode: ctx.authorization?.supportMode ?? false,
        supportModeExpiresAt: ctx.authorization?.supportModeExpiresAt ?? null,
        supportModeReason: ctx.authorization?.supportModeReason ?? null,
        delegatedByUserId: ctx.authorization?.delegatedByUserId ?? null,
        delegationId: ctx.authorization?.delegationId ?? null,
        authzVersion: ctx.authorization?.authzVersion ?? null
      },
      sourceChannel: 'http',
      evidence: {
        before: input.before,
        after: input.after
      },
      correlationId: ctx.correlationId,
      beforeHash: input.before ? hashJson(input.before) : null,
      afterHash: hashJson(input.after)
    });

    await this.outbox.insert(tx, {
      tenantId: ctx.tenantId!,
      aggregateType: 'vendor',
      aggregateId: input.entityId,
      eventType: input.actionType,
      eventVersion: 1,
      payload: {
        vendorId: input.entityId,
        actionType: input.actionType,
        after: input.after
      },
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
      streamType: 'vendor',
      streamId: input.entityId,
      eventType: input.actionType,
      eventVersion: 1,
      payload: {
        before: input.before,
        after: input.after
      },
      payloadHash: hashJson({
        before: input.before,
        after: input.after
      }),
      actorUserId: ctx.principal?.userId ?? null,
      causationId: null,
      correlationId: ctx.correlationId
    });
  }
}

function normalizeVendorName(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

function normalizeCountryCode(value?: string | null): string | null {
  if (!value) return null;
  return value.trim().toUpperCase();
}

function hashJson(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}
