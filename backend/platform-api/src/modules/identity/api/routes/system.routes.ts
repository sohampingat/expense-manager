import type { FastifyInstance } from 'fastify';
import { buildAuthenticatedTenantGuard, requireTransaction } from '../../../../shared/auth/request-guards.js';
import { withRequestTransaction } from '../../../../shared/database/transaction-manager.js';
import type { IdentityContract } from '../../contracts/identity.contract.js';
import type { TenancyContract } from '../../../tenancy/contracts/tenancy.contract.js';
import type { AuthenticatedUserReadRepository } from '../../infrastructure/repositories/authenticated-user.repository.js';
import type { AuditRepository } from '../../../../shared/audit/audit.repository.js';
import type { OutboxRepository } from '../../../../shared/audit/outbox.repository.js';
import { buildRequestHash, IdempotencyService } from '../../../../shared/idempotency/idempotency.service.js';

interface RegisterSystemRoutesInput {
  app: FastifyInstance;
  identity: IdentityContract;
  tenancy: TenancyContract;
  users: AuthenticatedUserReadRepository;
  audit: AuditRepository;
  outbox: OutboxRepository;
  idempotency: IdempotencyService;
}

export async function registerSystemRoutes(input: RegisterSystemRoutesInput): Promise<void> {
  const { app, identity, tenancy, users, audit, outbox, idempotency } = input;

  app.get('/api/system/me', {
    preHandler: buildAuthenticatedTenantGuard({ identity, tenancy }, 'system.me.read')
  }, async (request) => {
    return withRequestTransaction(app.prisma, request.ctx, async () => {
      return {
        correlationId: request.ctx.correlationId,
        tenant: request.ctx.resolvedTenant,
        principal: request.ctx.principal,
        session: request.ctx.session,
        authorization: request.ctx.authorization
      };
    });
  });

  app.get('/api/system/users/:userId', {
    preHandler: buildAuthenticatedTenantGuard({ identity, tenancy }, 'identity.user.read')
  }, async (request, reply) => {
    const params = request.params as { userId: string };

    return withRequestTransaction(app.prisma, request.ctx, async () => {
      const tx = requireTransaction(request);
      const user = await users.findByIdUnsafe(tx, {
        userId: params.userId
      });

      if (!user) {
        return reply.status(404).send({
          error: {
            code: 'USER_NOT_FOUND',
            message: 'User not found',
            correlationId: request.ctx.correlationId
          }
        });
      }

      return {
        id: user.id,
        tenantId: user.tenantId,
        email: user.email,
        displayName: user.displayName,
        status: user.status
      };
    });
  });

  app.post('/api/system/transaction-probe', {
    preHandler: buildAuthenticatedTenantGuard({ identity, tenancy }, 'system.transaction.probe')
  }, async (request) => {
    const idempotencyKey = request.headers['idempotency-key'];
    const normalizedKey = Array.isArray(idempotencyKey) ? idempotencyKey[0] : idempotencyKey;

    return withRequestTransaction(app.prisma, request.ctx, async () => {
      const tx = requireTransaction(request);
      let createdIdempotency:
        | { id: string; version: number }
        | null = null;

      if (normalizedKey) {
        const started = await idempotency.begin(tx, {
          tenantId: request.ctx.tenantId!,
          idempotencyKey: normalizedKey,
          requestMethod: request.method,
          requestPath: request.url,
          requestHash: buildRequestHash({
            method: request.method,
            path: request.url,
            body: request.body ?? null
          }),
          createdBy: request.ctx.principal?.userId ?? null
        });

        if (started.kind === 'replay') {
          return {
            replayed: true,
            response: started.record.responseBody
          };
        }

        createdIdempotency = {
          id: started.record.id,
          version: started.record.version
        };
      }

      const entityId = request.ctx.correlationId;

      await audit.insert(tx, {
        tenantId: request.ctx.tenantId!,
        entityType: 'system_probe',
        entityId,
        actionType: 'system.transaction.probe.executed',
        actorUserId: request.ctx.principal?.userId ?? null,
        actorContext: {
          sessionId: request.ctx.session?.sessionId ?? null,
          supportMode: request.ctx.authorization?.supportMode ?? false,
          supportModeExpiresAt: request.ctx.authorization?.supportModeExpiresAt ?? null,
          supportModeReason: request.ctx.authorization?.supportModeReason ?? null,
          delegatedByUserId: request.ctx.authorization?.delegatedByUserId ?? null,
          delegationId: request.ctx.authorization?.delegationId ?? null,
          authzVersion: request.ctx.authorization?.authzVersion ?? null
        },
        sourceChannel: 'http',
        evidence: {
          route: '/api/system/transaction-probe'
        },
        correlationId: request.ctx.correlationId
      });

      await outbox.insert(tx, {
        tenantId: request.ctx.tenantId!,
        aggregateType: 'system_probe',
        aggregateId: entityId,
        eventType: 'system.transaction.probe.executed',
        eventVersion: 1,
        payload: {
          tenantId: request.ctx.tenantId,
          correlationId: request.ctx.correlationId
        },
        createdBy: request.ctx.principal?.userId ?? null,
        metadata: {
          actorUserId: request.ctx.principal?.userId ?? null,
          supportMode: request.ctx.authorization?.supportMode ?? false,
          supportModeExpiresAt: request.ctx.authorization?.supportModeExpiresAt ?? null,
          supportModeReason: request.ctx.authorization?.supportModeReason ?? null,
          authzVersion: request.ctx.authorization?.authzVersion ?? null,
          correlationId: request.ctx.correlationId
        },
        correlationId: request.ctx.correlationId
      });

      const response = {
        ok: true,
        tenantId: request.ctx.tenantId,
        correlationId: request.ctx.correlationId
      };

      if (createdIdempotency) {
        await idempotency.complete(tx, {
          id: createdIdempotency.id,
          version: createdIdempotency.version,
          responseStatusCode: 200,
          responseBody: response,
          updatedBy: request.ctx.principal?.userId ?? null
        });
      }

      return response;
    });
  });
}
