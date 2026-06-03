import fp from 'fastify-plugin';
import type pino from 'pino';

export default fp(async (app) => {
  app.decorate('appLogger', app.log as unknown as pino.Logger);
});
