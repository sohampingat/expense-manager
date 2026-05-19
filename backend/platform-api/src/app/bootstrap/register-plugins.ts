import type { FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import sensible from '@fastify/sensible';

import { getConfig } from '../../shared/config/app-config.js';
import authPlugin from '../plugins/auth.plugin.js';
import configPlugin from '../plugins/config.plugin.js';
import errorHandlerPlugin from '../plugins/error-handler.plugin.js';
import healthPlugin from '../plugins/health.plugin.js';
import loggerPlugin from '../plugins/logger.plugin.js';
import requestContextPlugin from '../plugins/request-context.plugin.js';
import telemetryPlugin from '../plugins/telemetry.plugin.js';
import tenantResolutionPlugin from '../plugins/tenant-resolution.plugin.js';
import transactionPlugin from '../plugins/transaction.plugin.js';

export async function registerPlugins(app: FastifyInstance): Promise<void> {
  const config = getConfig();

  await app.register(configPlugin);
  await app.register(loggerPlugin);
  await app.register(telemetryPlugin);
  await app.register(requestContextPlugin);
  await app.register(helmet);
  await app.register(cors, { origin: true });
  await app.register(sensible);
  await app.register(rateLimit, {
    max: config.RATE_LIMIT_MAX,
    timeWindow: config.RATE_LIMIT_WINDOW_MS
  });
  await app.register(authPlugin);
  await app.register(tenantResolutionPlugin);
  await app.register(transactionPlugin);
  await app.register(healthPlugin);
  await app.register(errorHandlerPlugin);
}
