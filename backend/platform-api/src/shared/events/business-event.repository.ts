import type { Prisma } from '@prisma/client';

export interface BusinessEventRepository {
  append(
    tx: Prisma.TransactionClient,
    input: {
      tenantId: string;
      streamType: string;
      streamId: string;
      eventType: string;
      eventVersion: number;
      payload: Record<string, unknown>;
      payloadHash: string;
      actorUserId: string | null;
      causationId: string | null;
      correlationId: string;
    }
  ): Promise<void>;
}

export class PrismaBusinessEventRepository implements BusinessEventRepository {
  async append(tx: Prisma.TransactionClient, input: {
    tenantId: string;
    streamType: string;
    streamId: string;
    eventType: string;
    eventVersion: number;
    payload: Record<string, unknown>;
    payloadHash: string;
    actorUserId: string | null;
    causationId: string | null;
    correlationId: string;
  }) {
    /**
     * FIX (BUG-001): Use DB-backed per-stream sequence instead of application-level
     * findFirst+1 which was prone to race conditions under concurrent writes.
     * `next_business_event_seq` lazily creates a PostgreSQL sequence per (streamType, streamId)
     * pair and returns nextval() atomically — no duplicates under concurrency.
     */
    const [seqResult] = await tx.$queryRaw<[{ next_business_event_seq: bigint }]>`
      SELECT next_business_event_seq(${input.streamType}::text, ${input.streamId}::text)
    `;

    const seqNo = seqResult.next_business_event_seq;

    await tx.businessEvent.create({
      data: {
        tenantId: input.tenantId,
        streamType: input.streamType,
        streamId: input.streamId,
        eventType: input.eventType,
        eventVersion: input.eventVersion,
        payload: input.payload as Prisma.InputJsonValue,
        payloadHash: input.payloadHash,
        actorUserId: input.actorUserId ?? null,
        causationId: input.causationId ?? null,
        correlationId: input.correlationId,
        seqNo
      }
    });
  }
}
