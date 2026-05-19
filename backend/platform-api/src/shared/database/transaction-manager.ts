import type { Prisma, PrismaClient } from '@prisma/client';
import type { RequestContext } from '../context/request-context.js';
import { withTenantScopeTransaction } from './transaction-helpers.js';

export async function withRequestTransaction<T>(
  prisma: PrismaClient,
  ctx: RequestContext,
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  if (!ctx.tenantId) {
    throw new Error('tenant_id is required before opening an RLS transaction');
  }

  return withTenantScopeTransaction(prisma, {
    tenantId: ctx.tenantId,
    userId: ctx.principal?.userId ?? null,
    isPlatformAdmin: ctx.isPlatformAdmin
  }, async (tx) => {
    ctx.db.tx = tx;

    try {
      return await fn(tx);
    } finally {
      ctx.db.tx = null;
    }
  });
}
