import { startServer } from './app/bootstrap/server.js';
import { registerShutdown } from './app/bootstrap/shutdown.js';
import { redis } from './shared/database/redis.js';
import { startTelemetry } from './shared/observability/telemetry.js';

async function main() {
  await startTelemetry();
  await redis.connect();

  const app = await startServer();
  registerShutdown(app);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
