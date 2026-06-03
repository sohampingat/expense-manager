import type { FastifyInstance, FastifyRequest } from 'fastify';
import { buildAuthenticatedTenantGuard } from '../../../../shared/auth/request-guards.js';
import { AppError } from '../../../../shared/errors/app-error.js';
import { buildRequestHash } from '../../../../shared/idempotency/idempotency.service.js';
import type { IdentityContract } from '../../../identity/contracts/identity.contract.js';
import type { TenancyContract } from '../../../tenancy/contracts/tenancy.contract.js';
import type { VendorsService } from '../../application/vendors.service.js';
import type {
  ChangeVendorStatusCommand,
  UpdateVendorCommand,
  VendorMutationIdempotency
} from '../../contracts/vendors.contract.js';

interface RegisterVendorRoutesInput {
  app: FastifyInstance;
  identity: IdentityContract;
  tenancy: TenancyContract;
  service: VendorsService;
}

/**
 * Vendor HTTP entrypoints: `buildAuthenticatedTenantGuard` runs authenticate → tenant resolution →
 * permission checks before handlers execute. Mutations require `Idempotency-Key` and persist vendor
 * rows, audit, outbox, and business events inside `withRequestTransaction` (RLS + idempotency replay).
 */
export async function registerVendorRoutes(input: RegisterVendorRoutesInput): Promise<void> {
  const { app, identity, tenancy, service } = input;

  app.get('/api/vendors', {
    preHandler: buildAuthenticatedTenantGuard(
      { identity, tenancy },
      { requiredPermission: 'vendor.read', allowSupportModeReadOnly: true }
    )
  }, async (request) => {
    const query = request.query as { search?: string };
    const listInput = query.search === undefined ? {} : { search: query.search };
    return service.list(request.ctx, listInput);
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

    const idem = requireVendorMutationIdempotency(request);
    const created = await service.create(request.ctx, body, idem);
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

    const idem = requireVendorMutationIdempotency(request);
    const updateInput: UpdateVendorCommand = {
      id: params.id,
      version: body.version,
      displayName: body.displayName
    };
    if (body.countryCode !== undefined) {
      updateInput.countryCode = body.countryCode;
    }

    return service.update(request.ctx, updateInput, idem);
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

    const idem = requireVendorMutationIdempotency(request);
    const statusInput: ChangeVendorStatusCommand = {
      id: params.id,
      version: body.version,
      status: body.status
    };
    if (body.reason !== undefined) {
      statusInput.reason = body.reason;
    }

    return service.changeStatus(request.ctx, statusInput, idem);
  });
}

function requireVendorMutationIdempotency(request: FastifyRequest): VendorMutationIdempotency {
  const header = request.headers['idempotency-key'];
  const key = Array.isArray(header) ? header[0] : header;
  if (!key?.trim()) {
    throw new AppError(
      'IDEMPOTENCY_KEY_REQUIRED',
      400,
      'Idempotency-Key header is required for vendor mutations'
    );
  }

  const path = request.url.split('?')[0] ?? '';

  return {
    idempotencyKey: key.trim(),
    requestMethod: request.method,
    requestPath: path,
    requestHash: buildRequestHash({
      method: request.method,
      path,
      body: request.body ?? null
    })
  };
}
