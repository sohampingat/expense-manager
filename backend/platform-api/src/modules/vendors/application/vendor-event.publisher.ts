import { createHash } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import type { RequestContext } from '../../../shared/context/request-context.js';
import type { AuditRepository } from '../../../shared/audit/audit.repository.js';
import type { OutboxInsertMetadata, OutboxRepository } from '../../../shared/audit/outbox.repository.js';
import type { BusinessEventRepository } from '../../../shared/events/business-event.repository.js';
import type { VendorSummary } from '../contracts/vendors.contract.js';
import type { VendorDomainEventType } from '../domain/vendor.events.js';

function hashJson(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

export class VendorEventPublisher {
  constructor(
    private readonly audit: AuditRepository,
    private readonly outbox: OutboxRepository,
    private readonly events: BusinessEventRepository
  ) {}

  async publish(
    tx: Prisma.TransactionClient,
    ctx: RequestContext,
    input: {
      eventType: VendorDomainEventType;
      entityId: string;
      before: VendorSummary | null;
      after: VendorSummary;
      causationId?: string | null;
    }
  ): Promise<void> {
    const metadata: OutboxInsertMetadata = {
      actorUserId: ctx.principal?.userId ?? null,
      supportMode: ctx.authorization?.supportMode ?? false,
      supportModeExpiresAt: ctx.authorization?.supportModeExpiresAt ?? null,
      supportModeReason: ctx.authorization?.supportModeReason ?? null,
      authzVersion: ctx.authorization?.authzVersion ?? null,
      correlationId: ctx.correlationId
    };

    await this.audit.insert(tx, {
      tenantId: ctx.tenantId!,
      entityType: 'vendor',
      entityId: input.entityId,
      actionType: input.eventType,
      actorUserId: ctx.principal?.userId ?? null,
      actorContext: {
        supportMode: metadata.supportMode,
        supportModeExpiresAt: metadata.supportModeExpiresAt,
        supportModeReason: metadata.supportModeReason,
        delegatedByUserId: ctx.authorization?.delegatedByUserId ?? null,
        delegationId: ctx.authorization?.delegationId ?? null,
        authzVersion: metadata.authzVersion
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
      eventType: input.eventType,
      eventVersion: 1,
      payload: {
        vendorId: input.entityId,
        eventType: input.eventType,
        after: input.after,
        before: input.before
      },
      createdBy: ctx.principal?.userId ?? null,
      metadata,
      correlationId: ctx.correlationId,
      causationId: input.causationId ?? null
    });

    await this.events.append(tx, {
      tenantId: ctx.tenantId!,
      streamType: 'vendor',
      streamId: input.entityId,
      eventType: input.eventType,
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
      causationId: input.causationId ?? null,
      correlationId: ctx.correlationId
    });
  }
}
