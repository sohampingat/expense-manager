import type { OutboxDispatchContext } from '../../../workers/outbox/outbox-handler-registry.js';
import { VendorProjectionService } from '../application/vendor-projection.service.js';

const projection = new VendorProjectionService();

/**
 * Async vendor status propagation hook. Writes an idempotent inbox row keyed by outbox message id
 * so `inbox-consumer` can treat internal bridge events like external replays.
 */
export async function handleVendorStatusSync(ctx: OutboxDispatchContext): Promise<void> {
  if (ctx.message.eventType !== 'vendor.status.changed') {
    return;
  }

  await projection.recordStatusSyncIntent(ctx);
}
