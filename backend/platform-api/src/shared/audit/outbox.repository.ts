import type { Prisma } from '@prisma/client';

export interface OutboxInsertMetadata {
  actorUserId: string | null;
  supportMode: boolean;
  supportModeExpiresAt: string | null;
  supportModeReason: string | null;
  authzVersion: string | null;
  correlationId: string;
}

export interface OutboxRepository {
  insert(
    tx: Prisma.TransactionClient,
    input: {
      tenantId: string;
      aggregateType: string;
      aggregateId: string;
      eventType: string;
      eventVersion: number;
      payload: Record<string, unknown>;
      createdBy: string | null;
      metadata: OutboxInsertMetadata;
      correlationId: string;
      causationId?: string | null;
    }
  ): Promise<void>;
}

export class PrismaOutboxRepository implements OutboxRepository {
  async insert(tx: Prisma.TransactionClient, input: {
    tenantId: string;
    aggregateType: string;
    aggregateId: string;
    eventType: string;
    eventVersion: number;
    payload: Record<string, unknown>;
    createdBy: string | null;
    metadata: OutboxInsertMetadata;
    correlationId: string;
    causationId?: string | null;
  }) {
    await tx.outboxMessage.create({
      data: {
        tenantId: input.tenantId,
        aggregateType: input.aggregateType,
        aggregateId: input.aggregateId,
        eventType: input.eventType,
        eventVersion: input.eventVersion,
        payload: input.payload as Prisma.InputJsonValue,
        createdBy: input.createdBy ?? null,
        metadata: {
          ...input.metadata,
          correlationId: input.metadata.correlationId
        },
        correlationId: input.correlationId,
        causationId: input.causationId ?? null,
        status: 'pending'
      }
    });
  }
}
