import type { Prisma } from '@prisma/client';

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
  }) {
    await tx.outboxMessage.create({
      data: {
        tenantId: input.tenantId,
        aggregateType: input.aggregateType,
        aggregateId: input.aggregateId,
        eventType: input.eventType,
        eventVersion: input.eventVersion,
        payload: input.payload,
        createdBy: input.createdBy ?? undefined
      }
    });
  }
}
