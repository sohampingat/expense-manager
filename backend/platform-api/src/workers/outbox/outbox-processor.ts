import type { Prisma, PrismaClient } from '@prisma/client';
import type { Logger } from 'pino';
import { trace } from '@opentelemetry/api';
import { backoffAfterFailedAttempt, classifyOutboxError, shouldDeadLetterAfterFailure } from './outbox-retry-policy.js';
import { recordOutboxLagMs } from './outbox-metrics.js';
import { runWorkerTransaction } from '../shared/worker-transaction.js';
import type { WorkerExecutionContext } from '../shared/worker-context.js';
import { childWorkerLogger } from '../shared/worker-logger.js';
import { dispatchRegisteredOutboxEvent } from './outbox-handler-registry.js';

export interface ClaimedOutboxMessage {
  id: string;
  tenantId: string;
  aggregateType: string;
  aggregateId: string;
  eventType: string;
  eventVersion: number;
  payload: unknown;
  metadata: unknown;
  correlationId: string | null;
  causationId: string | null;
  attemptCount: number;
  createdAt: Date;
}

export async function claimOutboxBatch(
  tx: Prisma.TransactionClient,
  batchSize: number
): Promise<ClaimedOutboxMessage[]> {
  return tx.$queryRaw<ClaimedOutboxMessage[]>`
    WITH picked AS (
      SELECT id
      FROM outbox_messages
      WHERE deleted_at IS NULL
        AND (
          status = 'pending'
          OR (status = 'failed' AND next_attempt_at IS NOT NULL AND next_attempt_at <= NOW())
        )
      ORDER BY created_at ASC, id ASC
      FOR UPDATE SKIP LOCKED
      LIMIT ${batchSize}
    )
    UPDATE outbox_messages o
    SET
      status = 'processing',
      attempt_count = o.attempt_count + 1,
      updated_at = NOW(),
      version = o.version + 1
    FROM picked
    WHERE o.id = picked.id
    RETURNING
      o.id,
      o.tenant_id AS "tenantId",
      o.aggregate_type AS "aggregateType",
      o.aggregate_id AS "aggregateId",
      o.event_type AS "eventType",
      o.event_version AS "eventVersion",
      o.payload,
      o.metadata,
      o.correlation_id AS "correlationId",
      o.causation_id AS "causationId",
      o.attempt_count AS "attemptCount",
      o.created_at AS "createdAt"
  `;
}

export async function recoverStaleProcessing(tx: Prisma.TransactionClient, staleBefore: Date): Promise<number> {
  const res = await tx.$executeRaw`
    UPDATE outbox_messages
    SET
      status = 'failed',
      last_error = 'stale_processing_reset',
      next_attempt_at = NOW()
    WHERE deleted_at IS NULL
      AND status = 'processing'
      AND updated_at < ${staleBefore}
  `;
  return Number(res);
}

function buildActorFromOutbox(row: ClaimedOutboxMessage): WorkerExecutionContext {
  const meta = (row.metadata ?? {}) as Record<string, unknown>;
  const userId = typeof meta.actorUserId === 'string' ? meta.actorUserId : null;
  return {
    kind: 'replay',
    tenantId: row.tenantId,
    userId,
    isPlatformAdmin: false
  };
}

export async function processOutboxMessage(
  prisma: PrismaClient,
  row: ClaimedOutboxMessage,
  log: Logger
): Promise<void> {
  const correlationId = row.correlationId ?? row.id;
  const lagMs = Date.now() - new Date(row.createdAt).getTime();
  recordOutboxLagMs(lagMs);

  const logger = childWorkerLogger(log, {
    tenantId: row.tenantId,
    correlationId,
    causationId: row.causationId,
    outboxMessageId: row.id,
    attempt: row.attemptCount,
    eventType: row.eventType
  });

  const tracer = trace.getTracer('platform-outbox');
  await tracer.startActiveSpan('outbox.process', {
    attributes: {
      'outbox.id': row.id,
      'outbox.tenant_id': row.tenantId,
      'outbox.event_type': row.eventType,
      'outbox.attempt': row.attemptCount
    }
  }, async (span) => {
    try {
      const actor = buildActorFromOutbox(row);
      await runWorkerTransaction(prisma, {
        tenantId: row.tenantId,
        asyncActor: {
          kind: 'replay',
          originalOutboxMessageId: row.id,
          actorUserId: actor.userId
        },
        rls: {
          userId: actor.userId,
          isPlatformAdmin: actor.isPlatformAdmin
        },
        correlationId
      }, async (workerCtx) => {
        await dispatchRegisteredOutboxEvent({
          tx: workerCtx.tx,
          message: row,
          log: logger
        });

        await workerCtx.tx.outboxMessage.update({
          where: { id: row.id },
          data: {
            status: 'processed',
            processedAt: new Date(),
            nextAttemptAt: null,
            lastError: null,
            publishedAt: new Date()
          }
        });
      });
      span.setStatus({ code: 1 });
    } catch (err) {
      span.recordException(err as Error);
      span.setStatus({ code: 2, message: (err as Error).message });

      const retryable = classifyOutboxError(err) === 'retryable';
      const dead = !retryable || shouldDeadLetterAfterFailure(row.attemptCount);

      const nextDelay = !dead ? backoffAfterFailedAttempt(row.attemptCount) : null;

      await runWorkerTransaction(prisma, {
        tenantId: row.tenantId,
        asyncActor: {
          kind: 'system'
        },
        rls: {
          userId: null,
          isPlatformAdmin: true
        },
        correlationId
      }, async (workerCtx) => {
        if (dead || nextDelay === null) {
          await workerCtx.tx.outboxMessage.update({
            where: { id: row.id },
            data: {
              status: 'dead_letter',
              lastError: String((err as Error)?.message ?? err).slice(0, 8000),
              deadLetteredAt: new Date(),
              nextAttemptAt: null
            }
          });
        } else {
          await workerCtx.tx.outboxMessage.update({
            where: { id: row.id },
            data: {
              status: 'failed',
              lastError: String((err as Error)?.message ?? err).slice(0, 8000),
              nextAttemptAt: new Date(Date.now() + nextDelay)
            }
          });
        }
      });

      throw err;
    }
  });
}
