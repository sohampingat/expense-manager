import Fastify, { type FastifyInstance } from 'fastify';
import { prisma } from '../../shared/database/prisma.js';
import { redis } from '../../shared/database/redis.js';
import { createLogger } from '../../shared/logging/logger.js';
import { registerPlugins } from './register-plugins.js';
import { registerRoutes } from './register-routes.js';

export async function buildApp() {
  const logger = createLogger();

  const app = Fastify({
    loggerInstance: logger,
    disableRequestLogging: true
  }) as unknown as FastifyInstance;

  app.decorate('prisma', prisma);
  app.decorate('redis', redis);

  await registerPlugins(app);
  await registerRoutes(app);

  return app;
}
