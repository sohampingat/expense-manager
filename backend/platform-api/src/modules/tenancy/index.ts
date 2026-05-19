import type { FastifyInstance } from 'fastify';
import type { BackendModule } from '../_registry/module.interface.js';
import { TenancyService } from './application/tenancy.service.js';
import { PrismaTenancyRepository } from './infrastructure/repositories/tenancy.repository.js';

export function createTenancyModule(app: FastifyInstance): {
  module: BackendModule;
  contract: TenancyService;
} {
  const service = new TenancyService(app.prisma, new PrismaTenancyRepository());

  return {
    contract: service,
    module: {
      name: 'tenancy',
      async register() {
        // No public tenancy routes in Phase 3.
      }
    }
  };
}
