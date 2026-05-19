import fp from 'fastify-plugin';

export default fp(async (app) => {
  app.addHook('preHandler', async (request) => {
    request.ctx.db.prisma = app.prisma;
  });
});
