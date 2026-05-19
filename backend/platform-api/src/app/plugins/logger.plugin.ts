import fp from 'fastify-plugin';

export default fp(async (app) => {
  app.decorate('appLogger', app.log);
});
