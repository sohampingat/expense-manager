import { startServer } from './app/bootstrap/server.js';
import { registerShutdown } from './app/bootstrap/shutdown.js';
import { redis } from './shared/database/redis.js';
import { startTelemetry } from './shared/observability/telemetry.js';
import { startOutboxRunner } from './workers/outbox/outbox-runner.js';
import { prisma } from './shared/database/prisma.js';

async function main() {
  await startTelemetry();
  await redis.connect();

  const app = await startServer();

  // Wire the outbox processor — must start after the server so the logger is available.
  // The runner polls every 5 s, claims up to 50 messages per tick, and resets stale
  // 'processing' records that were orphaned by a prior crash.
  const outboxRunner = startOutboxRunner(prisma, app.log, {
    batchSize: 50,
    intervalMs: 5_000,
    staleLockWindowMs: 60_000
  });

  registerShutdown(app, outboxRunner);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
