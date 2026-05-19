import fp from 'fastify-plugin';
import { getConfig } from '../../shared/config/app-config.js';

export default fp(async (app) => {
  const config = getConfig();
  app.log.info({ nodeEnv: config.NODE_ENV }, 'configuration loaded');
});
