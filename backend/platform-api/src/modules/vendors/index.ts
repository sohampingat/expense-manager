import type { BackendModule } from '../_registry/module.interface.js';
import type { FastifyInstance } from 'fastify';
import type { IdentityContract } from '../identity/contracts/identity.contract.js';
import type { TenancyContract } from '../tenancy/contracts/tenancy.contract.js';
import { PrismaAuditRepository } from '../../shared/audit/audit.repository.js';
import { PrismaOutboxRepository } from '../../shared/audit/outbox.repository.js';
import { PrismaBusinessEventRepository } from '../../shared/events/business-event.repository.js';
import { PrismaIdempotencyRepository } from '../../shared/idempotency/idempotency.repository.js';
import { IdempotencyService } from '../../shared/idempotency/idempotency.service.js';
import { registerVendorRoutes } from './api/routes/vendors.routes.js';
import { VendorsService } from './application/vendors.service.js';
import { PrismaVendorRepository } from './infrastructure/repositories/vendor.repository.js';

export function createVendorsModule(
  app: FastifyInstance,
  identity: IdentityContract,
  tenancy: TenancyContract
): BackendModule {
  return {
    name: 'vendors',
    async register(instance) {
      const service = new VendorsService(
        app.prisma,
        new PrismaVendorRepository(),
        new PrismaAuditRepository(),
        new PrismaOutboxRepository(),
        new PrismaBusinessEventRepository(),
        new IdempotencyService(new PrismaIdempotencyRepository())
      );

      await registerVendorRoutes({
        app: instance,
        identity,
        tenancy,
        service
      });
    }
  };
}
