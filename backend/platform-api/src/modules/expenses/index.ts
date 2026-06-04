import type { BackendModule } from '../_registry/module.interface.js';
import type { FastifyInstance } from 'fastify';
import type { IdentityContract } from '../identity/contracts/identity.contract.js';
import type { TenancyContract } from '../tenancy/contracts/tenancy.contract.js';
import { PrismaAuditRepository } from '../../shared/audit/audit.repository.js';
import { PrismaOutboxRepository } from '../../shared/audit/outbox.repository.js';
import { PrismaBusinessEventRepository } from '../../shared/events/business-event.repository.js';
import { registerExpenseRoutes } from './api/routes/expenses.routes.js';
import { ExpensesService } from './application/expenses.service.js';
import { PrismaExpenseRepository } from './infrastructure/repositories/expense.repository.js';

export function createExpensesModule(
  app: FastifyInstance,
  identity: IdentityContract,
  tenancy: TenancyContract
): BackendModule {
  return {
    name: 'expenses',
    async register(instance) {
      const service = new ExpensesService(
        app.prisma,
        new PrismaExpenseRepository(),
        new PrismaAuditRepository(),
        new PrismaOutboxRepository(),
        new PrismaBusinessEventRepository()
      );

      await registerExpenseRoutes({
        app: instance,
        identity,
        tenancy,
        service
      });
    }
  };
}
