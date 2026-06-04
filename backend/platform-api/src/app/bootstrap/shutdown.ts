import type { FastifyInstance } from 'fastify';
import { stopTelemetry } from '../../shared/observability/telemetry.js';
import type { OutboxRunner } from '../../workers/outbox/outbox-runner.js';

export function registerShutdown(app: FastifyInstance, outboxRunner?: OutboxRunner): void {
  const shutdown = async (signal: string) => {
    app.appLogger.info({ signal }, 'shutdown signal received');

    try {
      // Stop outbox first — let in-flight messages finish before closing DB connections
      outboxRunner?.stop();

      await app.close();
      await app.prisma.$disconnect();
      await app.redis.quit();
      await stopTelemetry();
      process.exit(0);
    } catch (error) {
      app.appLogger.error({ err: error }, 'graceful shutdown failed');
      process.exit(1);
    }
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}
