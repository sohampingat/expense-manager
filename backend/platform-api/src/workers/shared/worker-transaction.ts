import type { PrismaClient } from '@prisma/client';
import { setRlsContext } from '../../shared/database/rls.js';
import type { AsyncActorContext } from './async-contracts.js';
import type { WorkerContext } from './async-contracts.js';

export interface RunWorkerTransactionInput {
  tenantId: string;
  correlationId: string;
  causationId?: string | null;
  asyncActor: AsyncActorContext;
  /**
   * RLS session variables (`app.user_id`, `app.is_platform_admin`) — must match how HTTP requests scope data.
   * Keep explicit per call site; do not infer from `asyncActor` alone.
   */
  rls: {
    userId: string | null;
    isPlatformAdmin: boolean;
  };
}

/**
 * Opens an interactive Prisma transaction, applies tenant RLS like HTTP `withRequestTransaction`,
 * and exposes a single `WorkerContext` for tenant mutations (outbox/inbox/domain writes).
 */
export async function runWorkerTransaction<T>(
  prisma: PrismaClient,
  input: RunWorkerTransactionInput,
  fn: (ctx: WorkerContext) => Promise<T>
): Promise<T> {
  const causationId = input.causationId ?? null;

  return prisma.$transaction(async (tx) => {
    await setRlsContext(tx, {
      tenantId: input.tenantId,
      userId: input.rls.userId,
      isPlatformAdmin: input.rls.isPlatformAdmin
    });

    const ctx: WorkerContext = {
      tenantId: input.tenantId,
      correlationId: input.correlationId,
      causationId,
      asyncActor: input.asyncActor,
      prisma,
      tx
    };

    return fn(ctx);
  });
}
