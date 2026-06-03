import type { Prisma } from '@prisma/client';
import type { Logger } from 'pino';
import type { ClaimedOutboxMessage } from './outbox-processor.js';
import { handleVendorDomainOutbox } from '../../modules/vendors/workers/vendor-events.handler.js';
import { handleVendorStatusSync } from '../../modules/vendors/workers/vendor-status-sync.handler.js';

export interface OutboxDispatchContext {
  tx: Prisma.TransactionClient;
  message: ClaimedOutboxMessage;
  log: Logger;
}

/**
 * Outbox handlers run inside `runWorkerTransaction` (RLS + tenant binding).
 * Inbox consumer (`inbox-consumer.worker`) processes externally-shaped rows; handlers here may
 * insert `inbox_messages` rows when bridging outbound vendor lifecycle to async integrations.
 */
export async function dispatchRegisteredOutboxEvent(ctx: OutboxDispatchContext): Promise<void> {
  const { eventType } = ctx.message;

  if (eventType.startsWith('vendor.')) {
    await handleVendorDomainOutbox(ctx);
    await handleVendorStatusSync(ctx);
    return;
  }

  ctx.log.warn({ eventType }, 'no outbox handler registered');
}
