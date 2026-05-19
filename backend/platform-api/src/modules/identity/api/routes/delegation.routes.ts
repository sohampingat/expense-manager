import type { FastifyInstance } from 'fastify';
import { buildAuthenticatedTenantGuard, requireTransaction } from '../../../../shared/auth/request-guards.js';
import { withRequestTransaction } from '../../../../shared/database/transaction-manager.js';
import { AppError } from '../../../../shared/errors/app-error.js';
import type { AuditRepository } from '../../../../shared/audit/audit.repository.js';
import type { OutboxRepository } from '../../../../shared/audit/outbox.repository.js';
import type { IdentityContract } from '../../contracts/identity.contract.js';
import type { TenancyContract } from '../../../tenancy/contracts/tenancy.contract.js';

interface RegisterDelegationRoutesInput {
  app: FastifyInstance;
  identity: IdentityContract;
  tenancy: TenancyContract;
  audit: AuditRepository;
  outbox: OutboxRepository;
}

/**
 * Delegation HTTP surface: time-bound grants from the authenticated user (delegator) to a peer user
 * in the same tenant. Permissions are intersected with the delegator's effective permission set at
 * creation time — no shadow grants beyond what the delegator already holds (wildcard `*` expands to
 * that set only through the delegator's roles at authentication time; stored scope still uses `*` or
 * explicit codes). Revocation is auditable and immediate (status `revoked`).
 */
export async function registerDelegationRoutes(input: RegisterDelegationRoutesInput): Promise<void> {
  const { app, identity, tenancy, audit, outbox } = input;

  app.post('/api/identity/delegations', {
    preHandler: buildAuthenticatedTenantGuard(
      { identity, tenancy },
      { requiredPermission: 'identity.delegation.manage', forbidSupportModeMutation: true }
    )
  }, async (request, reply) => {
    const body = request.body as {
      delegateUserId: string;
      permissions: string[];
      startsAt: string;
      endsAt: string;
    };

    if (!Array.isArray(body.permissions) || body.permissions.length === 0) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_DELEGATION_SCOPE',
          message: 'permissions must be a non-empty string array',
          correlationId: request.ctx.correlationId
        }
      });
    }

    if (body.permissions.some((p) => typeof p !== 'string' || !p.trim())) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_DELEGATION_SCOPE',
          message: 'permissions must contain only non-empty strings',
          correlationId: request.ctx.correlationId
        }
      });
    }

    const delegatorUserId = request.ctx.principal!.userId;
    if (delegatorUserId === body.delegateUserId) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_DELEGATION_TARGET',
          message: 'Cannot delegate to yourself',
          correlationId: request.ctx.correlationId
        }
      });
    }

    const startsAt = new Date(body.startsAt);
    const endsAt = new Date(body.endsAt);
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_DELEGATION_WINDOW',
          message: 'startsAt and endsAt must be valid ISO-8601 timestamps',
          correlationId: request.ctx.correlationId
        }
      });
    }

    if (endsAt.getTime() <= startsAt.getTime()) {
      return reply.status(400).send({
        error: {
          code: 'INVALID_DELEGATION_WINDOW',
          message: 'endsAt must be after startsAt',
          correlationId: request.ctx.correlationId
        }
      });
    }

    const delegatorPermissions = new Set(request.ctx.authorization?.permissions ?? []);
    const hasWildcard = body.permissions.includes('*');
    if (!hasWildcard) {
      const denied = body.permissions.filter((code) => !delegatorPermissions.has(code));
      if (denied.length > 0) {
        return reply.status(400).send({
          error: {
            code: 'DELEGATION_SCOPE_INVALID',
            message: 'Cannot delegate permissions that are not on the delegator effective set',
            correlationId: request.ctx.correlationId,
            details: { denied }
          }
        });
      }
    }

    return withRequestTransaction(app.prisma, request.ctx, async () => {
      const tx = requireTransaction(request);

      const delegate = await tx.user.findFirst({
        where: {
          id: body.delegateUserId,
          deletedAt: null
        },
        select: { id: true, tenantId: true }
      });

      if (!delegate || delegate.tenantId !== request.ctx.tenantId) {
        return reply.status(404).send({
          error: {
            code: 'USER_NOT_FOUND',
            message: 'Delegate user not found in tenant',
            correlationId: request.ctx.correlationId
          }
        });
      }

      const delegation = await tx.delegation.create({
        data: {
          tenantId: request.ctx.tenantId!,
          delegatorUserId,
          delegateUserId: body.delegateUserId,
          scope: { permissions: body.permissions },
          startsAt,
          endsAt,
          status: 'active',
          createdBy: delegatorUserId,
          updatedBy: delegatorUserId
        },
        select: {
          id: true,
          tenantId: true,
          delegatorUserId: true,
          delegateUserId: true,
          scope: true,
          startsAt: true,
          endsAt: true,
          status: true,
          version: true
        }
      });

      await audit.insert(tx, {
        tenantId: request.ctx.tenantId!,
        entityType: 'delegation',
        entityId: delegation.id,
        actionType: 'identity.delegation.created',
        actorUserId: delegatorUserId,
        actorContext: {
          authzVersion: request.ctx.authorization?.authzVersion ?? null,
          delegateUserId: body.delegateUserId
        },
        sourceChannel: 'http',
        evidence: { delegation },
        correlationId: request.ctx.correlationId,
        beforeHash: null,
        afterHash: null
      });

      await outbox.insert(tx, {
        tenantId: request.ctx.tenantId!,
        aggregateType: 'delegation',
        aggregateId: delegation.id,
        eventType: 'identity.delegation.created',
        eventVersion: 1,
        payload: { delegation },
        createdBy: delegatorUserId
      });

      return reply.status(201).send(delegation);
    });
  });

  app.post('/api/identity/delegations/:id/revoke', {
    preHandler: buildAuthenticatedTenantGuard(
      { identity, tenancy },
      { requiredPermission: 'identity.delegation.manage', forbidSupportModeMutation: true }
    )
  }, async (request, reply) => {
    const params = request.params as { id: string };
    const delegatorUserId = request.ctx.principal!.userId;

    return withRequestTransaction(app.prisma, request.ctx, async () => {
      const tx = requireTransaction(request);

      const existing = await tx.delegation.findFirst({
        where: {
          id: params.id,
          tenantId: request.ctx.tenantId!,
          deletedAt: null
        },
        select: {
          id: true,
          tenantId: true,
          delegatorUserId: true,
          delegateUserId: true,
          scope: true,
          startsAt: true,
          endsAt: true,
          status: true,
          version: true
        }
      });

      if (!existing) {
        return reply.status(404).send({
          error: {
            code: 'DELEGATION_NOT_FOUND',
            message: 'Delegation not found',
            correlationId: request.ctx.correlationId
          }
        });
      }

      if (existing.delegatorUserId !== delegatorUserId) {
        throw new AppError('DELEGATION_NOT_OWNED', 403, 'Only the delegator may revoke this delegation');
      }

      if (existing.status !== 'active') {
        return reply.status(409).send({
          error: {
            code: 'DELEGATION_NOT_ACTIVE',
            message: 'Delegation is not active',
            correlationId: request.ctx.correlationId
          }
        });
      }

      const updated = await tx.delegation.update({
        where: { id: existing.id },
        data: {
          status: 'revoked',
          updatedBy: delegatorUserId,
          version: { increment: 1 }
        },
        select: {
          id: true,
          tenantId: true,
          delegatorUserId: true,
          delegateUserId: true,
          scope: true,
          startsAt: true,
          endsAt: true,
          status: true,
          version: true
        }
      });

      await audit.insert(tx, {
        tenantId: request.ctx.tenantId!,
        entityType: 'delegation',
        entityId: updated.id,
        actionType: 'identity.delegation.revoked',
        actorUserId: delegatorUserId,
        actorContext: {
          authzVersion: request.ctx.authorization?.authzVersion ?? null
        },
        sourceChannel: 'http',
        evidence: { before: existing, after: updated },
        correlationId: request.ctx.correlationId,
        beforeHash: null,
        afterHash: null
      });

      await outbox.insert(tx, {
        tenantId: request.ctx.tenantId!,
        aggregateType: 'delegation',
        aggregateId: updated.id,
        eventType: 'identity.delegation.revoked',
        eventVersion: 1,
        payload: { delegation: updated },
        createdBy: delegatorUserId
      });

      return updated;
    });
  });
}
