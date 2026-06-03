import type { OutboxDispatchContext } from '../../../workers/outbox/outbox-handler-registry.js';

/**
 * Placeholder for read-model / integration projections driven by outbox workers.
 */
export class VendorProjectionService {
  async recordStatusSyncIntent(ctx: OutboxDispatchContext): Promise<void> {
    const externalId = `outbox:${ctx.message.id}`;
    await ctx.tx.inboxMessage.upsert({
      where: {
        tenantId_source_externalEventId: {
          tenantId: ctx.message.tenantId,
          source: 'vendor-status-sync',
          externalEventId: externalId
        }
      },
      create: {
        tenantId: ctx.message.tenantId,
        source: 'vendor-status-sync',
        externalEventId: externalId,
        payload: ctx.message.payload as object,
        status: 'pending',
        correlationId: ctx.message.correlationId ?? undefined,
        metadata: {
          outboxEventType: ctx.message.eventType,
          aggregateId: ctx.message.aggregateId
        }
      },
      update: {
        metadata: {
          outboxEventType: ctx.message.eventType,
          aggregateId: ctx.message.aggregateId,
          bump: new Date().toISOString()
        }
      }
    });
  }
}
