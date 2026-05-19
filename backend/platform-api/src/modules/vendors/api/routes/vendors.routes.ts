import type { FastifyInstance } from 'fastify';
import { buildAuthenticatedTenantGuard } from '../../../../shared/auth/request-guards.js';
import type { IdentityContract } from '../../../identity/contracts/identity.contract.js';
import type { TenancyContract } from '../../../tenancy/contracts/tenancy.contract.js';
import type { VendorsService } from '../../application/vendors.service.js';

interface RegisterVendorRoutesInput {
  app: FastifyInstance;
  identity: IdentityContract;
  tenancy: TenancyContract;
  service: VendorsService;
}

export async function registerVendorRoutes(input: RegisterVendorRoutesInput): Promise<void> {
  const { app, identity, tenancy, service } = input;

  app.get('/api/vendors', {
    preHandler: buildAuthenticatedTenantGuard(
      { identity, tenancy },
      { requiredPermission: 'vendor.read', allowSupportModeReadOnly: true }
    )
  }, async (request) => {
    const query = request.query as { search?: string };
    return service.list(request.ctx, { search: query.search });
  });

  app.get('/api/vendors/:id', {
    preHandler: buildAuthenticatedTenantGuard(
      { identity, tenancy },
      { requiredPermission: 'vendor.read', allowSupportModeReadOnly: true }
    )
  }, async (request, reply) => {
    const params = request.params as { id: string };
    const vendor = await service.getById(request.ctx, { id: params.id });

    if (!vendor) {
      return reply.status(404).send({
        error: {
          code: 'VENDOR_NOT_FOUND',
          message: 'Vendor not found',
          correlationId: request.ctx.correlationId
        }
      });
    }

    return vendor;
  });

  app.post('/api/vendors', {
    preHandler: buildAuthenticatedTenantGuard(
      { identity, tenancy },
      { requiredPermission: 'vendor.create', forbidSupportModeMutation: true }
    )
  }, async (request, reply) => {
    const body = request.body as {
      canonicalName: string;
      displayName: string;
      vendorCode?: string | null;
      status: 'active' | 'inactive' | 'suspended';
      countryCode?: string | null;
    };

    const created = await service.create(request.ctx, body);
    return reply.status(201).send(created);
  });

  app.patch('/api/vendors/:id', {
    preHandler: buildAuthenticatedTenantGuard(
      { identity, tenancy },
      { requiredPermission: 'vendor.update', forbidSupportModeMutation: true }
    )
  }, async (request) => {
    const params = request.params as { id: string };
    const body = request.body as {
      version: number;
      displayName: string;
      countryCode?: string | null;
    };

    return service.update(request.ctx, {
      id: params.id,
      version: body.version,
      displayName: body.displayName,
      countryCode: body.countryCode
    });
  });

  app.post('/api/vendors/:id/status', {
    preHandler: buildAuthenticatedTenantGuard(
      { identity, tenancy },
      { requiredPermission: 'vendor.status.change', forbidSupportModeMutation: true }
    )
  }, async (request) => {
    const params = request.params as { id: string };
    const body = request.body as {
      version: number;
      status: 'active' | 'inactive' | 'suspended';
      reason?: string | null;
    };

    return service.changeStatus(request.ctx, {
      id: params.id,
      version: body.version,
      status: body.status,
      reason: body.reason
    });
  });
}
