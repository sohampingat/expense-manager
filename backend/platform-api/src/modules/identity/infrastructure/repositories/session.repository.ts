import type { Prisma } from '@prisma/client';

export interface SessionRepository {
  findActiveSession(
    tx: Prisma.TransactionClient,
    input: { sessionId: string; userId: string }
  ): Promise<{
    id: string;
    tenantId: string;
    userId: string;
    expiresAt: Date;
    revokedAt: Date | null;
    deletedAt: Date | null;
  } | null>;
}

export class PrismaSessionRepository implements SessionRepository {
  async findActiveSession(tx: Prisma.TransactionClient, input: { sessionId: string; userId: string }) {
    return tx.userSession.findFirst({
      where: {
        id: input.sessionId,
        userId: input.userId,
        revokedAt: null,
        deletedAt: null,
        expiresAt: {
          gt: new Date()
        }
      },
      select: {
        id: true,
        tenantId: true,
        userId: true,
        expiresAt: true,
        revokedAt: true,
        deletedAt: true
      }
    });
  }
}
