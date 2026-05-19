import type { Prisma } from '@prisma/client';

export interface ActiveDelegationRecord {
  id: string;
  tenantId: string;
  delegatorUserId: string;
  delegateUserId: string;
  scope: Record<string, unknown>;
  status: string;
}

export interface DelegationRepository {
  findActiveDelegation(
    tx: Prisma.TransactionClient,
    input: { delegatorUserId: string; delegateUserId: string }
  ): Promise<ActiveDelegationRecord | null>;
}

export class PrismaDelegationRepository implements DelegationRepository {
  async findActiveDelegation(
    tx: Prisma.TransactionClient,
    input: { delegatorUserId: string; delegateUserId: string }
  ) {
    return tx.delegation.findFirst({
      where: {
        delegatorUserId: input.delegatorUserId,
        delegateUserId: input.delegateUserId,
        status: 'active',
        deletedAt: null,
        startsAt: { lte: new Date() },
        endsAt: { gt: new Date() }
      },
      select: {
        id: true,
        tenantId: true,
        delegatorUserId: true,
        delegateUserId: true,
        scope: true,
        status: true
      }
    }) as Promise<ActiveDelegationRecord | null>;
  }
}
