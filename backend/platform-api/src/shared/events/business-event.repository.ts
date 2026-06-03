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
    const latest = await tx.businessEvent.findFirst({
      where: {
        tenantId: input.tenantId,
        streamType: input.streamType,
        streamId: input.streamId
      },
      orderBy: {
        seqNo: 'desc'
      },
      select: {
        seqNo: true
      }
    });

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
        seqNo: BigInt((latest?.seqNo ?? 0n) + 1n)
      }
    });
  }
}
