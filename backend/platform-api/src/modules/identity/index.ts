import type { BackendModule } from '../_registry/module.interface.js';
import type { FastifyInstance } from 'fastify';
import { PrismaAuditRepository } from '../../shared/audit/audit.repository.js';
import { PrismaOutboxRepository } from '../../shared/audit/outbox.repository.js';
import { getConfig } from '../../shared/config/app-config.js';
import { PrismaIdempotencyRepository } from '../../shared/idempotency/idempotency.repository.js';
import { IdempotencyService } from '../../shared/idempotency/idempotency.service.js';
import { registerDelegationRoutes } from './api/routes/delegation.routes.js';
import { registerSystemRoutes } from './api/routes/system.routes.js';
import { registerLoginRoutes } from './api/routes/login.routes.js';
import { IdentityAuthService } from './application/identity-auth.service.js';
import { LoginService } from './application/login.service.js';
import { PrismaAuthorizationVersionRepository } from './infrastructure/repositories/authz-version.repository.js';
import { PrismaDelegationRepository } from './infrastructure/repositories/delegation.repository.js';
import { PrismaPermissionRepository } from './infrastructure/repositories/permission.repository.js';
import { PrismaAuthenticatedUserReadRepository } from './infrastructure/repositories/authenticated-user.repository.js';
import { PrismaSessionRepository } from './infrastructure/repositories/session.repository.js';
import { PrismaIdentityUserRepository } from './infrastructure/repositories/user.repository.js';
import { PrismaLoginRepository } from './infrastructure/repositories/login.repository.js';
import type { IdentityContract } from './contracts/identity.contract.js';
import type { TenancyContract } from '../tenancy/contracts/tenancy.contract.js';

export function createIdentityModule(app: FastifyInstance, tenancy: TenancyContract): {
  contract: IdentityContract;
  module: BackendModule;
} {
  const identity = new IdentityAuthService(
    app.prisma,
    new PrismaSessionRepository(),
    new PrismaIdentityUserRepository(),
    new PrismaPermissionRepository(),
    new PrismaDelegationRepository(),
    new PrismaAuthorizationVersionRepository(getConfig().AUTHZ_POLICY_VERSION)
  );

  const loginService = new LoginService(
    app.prisma,
    new PrismaLoginRepository(),
    tenancy,
    new PrismaAuditRepository()
  );

  return {
    contract: identity,
    module: {
      name: 'identity',
      async register(instance) {
        const audit = new PrismaAuditRepository();
        const outbox = new PrismaOutboxRepository();
        const idempotency = new IdempotencyService(new PrismaIdempotencyRepository());

        // Public route — no auth guard
        await registerLoginRoutes({
          app: instance,
          loginService
        });

        await registerSystemRoutes({
          app: instance,
          identity,
          tenancy,
          users: new PrismaAuthenticatedUserReadRepository(),
          audit,
          outbox,
          idempotency
        });

        await registerDelegationRoutes({
          app: instance,
          identity,
          tenancy,
          audit,
          outbox
        });
      }
    }
  };
}
