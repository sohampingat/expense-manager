import type { Prisma } from '@prisma/client';

export interface IdentityUserRepository {
  findActiveUserById(
    tx: Prisma.TransactionClient,
    input: { userId: string }
  ): Promise<{
    id: string;
    tenantId: string;
    email: string;
    displayName: string;
    status: string;
  } | null>;
}

export class PrismaIdentityUserRepository implements IdentityUserRepository {
  async findActiveUserById(tx: Prisma.TransactionClient, input: { userId: string }) {
    return tx.user.findFirst({
      where: {
        id: input.userId,
        status: 'active',
        deletedAt: null
      },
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
