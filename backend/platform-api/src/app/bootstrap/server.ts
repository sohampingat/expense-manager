import { getConfig } from '../../shared/config/app-config.js';
import { buildApp } from './app.js';

export async function startServer() {
  const app = await buildApp();
  const config = getConfig();

  await app.listen({
    host: config.HOST,
    port: config.PORT
  });

  app.appLogger.info({ host: config.HOST, port: config.PORT }, 'server started');

  return app;
}
