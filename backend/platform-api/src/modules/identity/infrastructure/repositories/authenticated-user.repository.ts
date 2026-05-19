import type { Prisma } from '@prisma/client';

export interface AuthenticatedUserReadRepository {
  findByIdUnsafe(tx: Prisma.TransactionClient, input: { userId: string }): Promise<{
    id: string;
    tenantId: string;
    email: string;
    displayName: string;
    status: string;
  } | null>;
}

export class PrismaAuthenticatedUserReadRepository implements AuthenticatedUserReadRepository {
  async findByIdUnsafe(tx: Prisma.TransactionClient, input: { userId: string }) {
    return tx.user.findUnique({
      where: { id: input.userId },
      select: {
        id: true,
        tenantId: true,
        email: true,
        displayName: true,
        status: true
      }
    });
  }
}
