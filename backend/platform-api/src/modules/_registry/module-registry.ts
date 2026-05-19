import type { FastifyInstance } from 'fastify';
import type { BackendModule } from './module.interface.js';

export async function registerModules(app: FastifyInstance, modules: BackendModule[]): Promise<void> {
  for (const mod of modules) {
    await mod.register(app);
    app.appLogger.info({ module: mod.name }, 'module registered');
  }
}
