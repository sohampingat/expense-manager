import type { Prisma, PrismaClient } from '@prisma/client';
import { setRlsContext } from './rls.js';

export interface TransactionScopeInput {
  tenantId: string;
  userId: string | null;
  isPlatformAdmin: boolean;
}

export async function withTenantScopeTransaction<T>(
  prisma: PrismaClient,
  input: TransactionScopeInput,
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await setRlsContext(tx, input);
    return fn(tx);
  });
}
