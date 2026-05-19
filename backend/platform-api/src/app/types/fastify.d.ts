import type { PrismaClient } from '@prisma/client';
import type Redis from 'ioredis';
import type pino from 'pino';
import type { RequestContext } from '../../shared/context/request-context.js';

declare module 'fastify' {
  interface FastifyInstance {
    prisma: PrismaClient;
    redis: Redis;
    appLogger: pino.Logger;
  }

  interface FastifyRequest {
    ctx: RequestContext;
    authenticate: () => Promise<void>;
    resolveTenantContext: () => Promise<void>;
  }
}
