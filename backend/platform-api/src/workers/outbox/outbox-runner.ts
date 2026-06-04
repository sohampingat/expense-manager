import type { PrismaClient } from '@prisma/client';
import type { Logger } from 'pino';
import { claimOutboxBatch, processOutboxMessage, recoverStaleProcessing } from './outbox-processor.js';

export interface OutboxRunnerOptions {
  /** How many messages to claim and process per tick. Default: 50 */
  batchSize?: number;
  /** Polling interval in milliseconds. Default: 5000 */
  intervalMs?: number;
  /** Messages stuck in 'processing' for longer than this are reset to 'failed'. Default: 60000 */
  staleLockWindowMs?: number;
}

export interface OutboxRunner {
  stop(): void;
}

/**
 * Starts the outbox processor loop.
 *
 * On each tick:
 *  1. Reset stale 'processing' records (crashed prior worker run).
 *  2. Claim a batch of pending/retryable messages with FOR UPDATE SKIP LOCKED.
 *  3. Process each message; update to 'processed' on success, 'failed'/'dead_letter' on error.
 *
 * Returns a handle with a `stop()` method for graceful shutdown.
 */
export function startOutboxRunner(
  prisma: PrismaClient,
  log: any,
  options: OutboxRunnerOptions = {}
): OutboxRunner {
  const batchSize = options.batchSize ?? 50;
  const intervalMs = options.intervalMs ?? 5_000;
  const staleLockWindowMs = options.staleLockWindowMs ?? 60_000;

  let running = true;
  let timeout: ReturnType<typeof setTimeout> | null = null;

  const tick = async () => {
    if (!running) return;

    try {
      // 1. Recover stale processing messages
      const staleBefore = new Date(Date.now() - staleLockWindowMs);
      const recovered = await prisma.$transaction(async (tx) => {
        return recoverStaleProcessing(tx, staleBefore);
      });

      if (recovered > 0) {
        log.warn({ recovered }, 'outbox: recovered stale processing messages');
      }

      // 2. Claim a batch
      const batch = await prisma.$transaction(async (tx) => {
        return claimOutboxBatch(tx, batchSize);
      });

      if (batch.length === 0) {
        // Nothing to process — schedule next tick quietly
        scheduleNext();
        return;
      }

      log.debug({ count: batch.length }, 'outbox: processing batch');

      // 3. Process each message (each message handles its own transaction internally)
      const results = await Promise.allSettled(
        batch.map((msg) => processOutboxMessage(prisma, msg, log))
      );

      const failures = results.filter((r) => r.status === 'rejected').length;
      const successes = results.length - failures;

      if (failures > 0) {
        log.error({ successes, failures }, 'outbox: batch completed with errors');
      } else {
        log.debug({ successes }, 'outbox: batch completed successfully');
      }
    } catch (err) {
      log.error({ err }, 'outbox: tick error (scheduler will retry)');
    }

    scheduleNext();
  };

  const scheduleNext = () => {
    if (running) {
      timeout = setTimeout(() => void tick(), intervalMs);
    }
  };

  // Start immediately on first call
  timeout = setTimeout(() => void tick(), 0);

  log.info({ batchSize, intervalMs, staleLockWindowMs }, 'outbox-runner: started');

  return {
    stop() {
      running = false;
      if (timeout !== null) {
        clearTimeout(timeout);
        timeout = null;
      }
      log.info('outbox-runner: stopped');
    }
  };
}
