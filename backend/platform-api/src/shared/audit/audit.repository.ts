import type { Prisma } from '@prisma/client';

export interface AuditRepository {
  insert(
    tx: Prisma.TransactionClient,
    input: {
      tenantId: string;
      entityType: string;
      entityId: string;
      actionType: string;
      actorUserId: string | null;
      actorContext: Record<string, unknown>;
      sourceChannel: string;
      evidence: Record<string, unknown>;
      correlationId: string;
      beforeHash?: string | null;
      afterHash?: string | null;
    }
  ): Promise<void>;
}

export class PrismaAuditRepository implements AuditRepository {
  async insert(tx: Prisma.TransactionClient, input: {
    tenantId: string;
    entityType: string;
    entityId: string;
    actionType: string;
    actorUserId: string | null;
    actorContext: Record<string, unknown>;
    sourceChannel: string;
    evidence: Record<string, unknown>;
    correlationId: string;
    beforeHash?: string | null;
    afterHash?: string | null;
  }) {
    await tx.auditEvidence.create({
      data: {
        tenantId: input.tenantId,
        entityType: input.entityType,
        entityId: input.entityId,
        actionType: input.actionType,
        actorUserId: input.actorUserId ?? null,
        actorContext: input.actorContext as Prisma.InputJsonValue,
        sourceChannel: input.sourceChannel,
        evidence: input.evidence as Prisma.InputJsonValue,
        correlationId: input.correlationId,
        beforeHash: input.beforeHash ?? null,
        afterHash: input.afterHash ?? null
      }
    });
  }
}
