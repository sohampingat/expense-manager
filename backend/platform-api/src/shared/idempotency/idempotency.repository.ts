import type { Prisma } from '@prisma/client';

export interface IdempotencyRecord {
  id: string;
  tenantId: string;
  idempotencyKey: string;
  requestHash: string;
  status: string;
  version: number;
  responseStatusCode: number | null;
  responseBody: unknown;
}

export interface IdempotencyRepository {
  findByKey(
    tx: Prisma.TransactionClient,
    input: { tenantId: string; idempotencyKey: string }
  ): Promise<IdempotencyRecord | null>;
  createInProgress(
    tx: Prisma.TransactionClient,
    input: {
      tenantId: string;
      idempotencyKey: string;
      requestMethod: string;
      requestPath: string;
      requestHash: string;
      createdBy: string | null;
    }
  ): Promise<IdempotencyRecord>;
  markCompleted(
    tx: Prisma.TransactionClient,
    input: {
      id: string;
      version: number;
      responseStatusCode: number;
      responseBody: Record<string, unknown>;
      updatedBy: string | null;
    }
  ): Promise<void>;
}

export class PrismaIdempotencyRepository implements IdempotencyRepository {
  async findByKey(tx: Prisma.TransactionClient, input: { tenantId: string; idempotencyKey: string }) {
    return tx.idempotencyKey.findFirst({
      where: {
        tenantId: input.tenantId,
        idempotencyKey: input.idempotencyKey,
        deletedAt: null
      }
    });
  }

  async createInProgress(tx: Prisma.TransactionClient, input: {
    tenantId: string;
    idempotencyKey: string;
    requestMethod: string;
    requestPath: string;
    requestHash: string;
    createdBy: string | null;
  }) {
    return tx.idempotencyKey.create({
      data: {
        tenantId: input.tenantId,
        idempotencyKey: input.idempotencyKey,
        requestMethod: input.requestMethod,
        requestPath: input.requestPath,
        requestHash: input.requestHash,
        status: 'in_progress',
        createdBy: input.createdBy ?? null
      }
    });
  }

  async markCompleted(tx: Prisma.TransactionClient, input: {
    id: string;
    version: number;
    responseStatusCode: number;
    responseBody: Record<string, unknown>;
    updatedBy: string | null;
  }) {
    const updated = await tx.idempotencyKey.updateMany({
      where: {
        id: input.id,
        version: input.version
      },
      data: {
        status: 'completed',
        responseStatusCode: input.responseStatusCode,
        responseBody: input.responseBody as Prisma.InputJsonValue,
        updatedBy: input.updatedBy ?? null,
        version: { increment: 1 }
      }
    });

    if (updated.count !== 1) {
      throw new Error('idempotency record update conflict');
    }
  }
}
