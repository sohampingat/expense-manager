import fp from 'fastify-plugin';
import { resolveCorrelationId } from '../../shared/context/correlation-id.js';

export default fp(async (app) => {
  app.addHook('onRequest', async (request, reply) => {
    const correlationId = resolveCorrelationId(request.headers['x-correlation-id'] as string | undefined);

    request.ctx = {
      correlationId,
      requestStartTime: Date.now(),
      tenantId: null,
      tokenTenantId: null,
      principal: null,
      session: null,
      authorization: null,
      resolvedTenant: null,
      isPlatformAdmin: false,
      db: {
        prisma: app.prisma,
        tx: null
      }
    };

    reply.header('x-correlation-id', correlationId);
  });
});
