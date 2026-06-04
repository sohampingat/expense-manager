import type { FastifyInstance } from 'fastify';
import { createIdentityModule } from '../../modules/identity/index.js';
import { registerModules } from '../../modules/_registry/module-registry.js';
import { createTenancyModule } from '../../modules/tenancy/index.js';
import { createVendorsModule } from '../../modules/vendors/index.js';
import { createExpensesModule } from '../../modules/expenses/index.js';

export async function registerRoutes(app: FastifyInstance): Promise<void> {
  const tenancy = createTenancyModule(app);
  const identity = createIdentityModule(app, tenancy.contract);
  const vendors = createVendorsModule(app, identity.contract, tenancy.contract);
  const expenses = createExpensesModule(app, identity.contract, tenancy.contract);

  await registerModules(app, [tenancy.module, identity.module, vendors, expenses]);
}
