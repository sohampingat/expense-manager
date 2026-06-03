import type { OutboxDispatchContext } from '../../../workers/outbox/outbox-handler-registry.js';

/**
 * Handles vendor domain outbox fan-out. Extend with side effects that must obey RLS on `ctx.tx`.
 */
export async function handleVendorDomainOutbox(ctx: OutboxDispatchContext): Promise<void> {
  ctx.log.info(
    { handler: 'vendor-events', eventType: ctx.message.eventType },
    'processed vendor outbox event'
  );
}
