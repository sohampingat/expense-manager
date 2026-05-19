import fp from 'fastify-plugin';

export default fp(async (app) => {
  app.get('/health/live', async () => ({ status: 'ok' }));

  app.get('/health/ready', async (_request, reply) => {
    try {
      await app.prisma.$queryRaw`SELECT 1`;
      await app.redis.ping();

      reply.send({
        status: 'ready',
        checks: {
          database: 'ok',
          redis: 'ok'
        }
      });
    } catch {
      reply.status(503).send({
        status: 'not_ready',
        error: 'dependency_check_failed'
      });
    }
  });
});
