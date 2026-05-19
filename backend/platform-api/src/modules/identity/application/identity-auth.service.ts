import type { PrismaClient } from '@prisma/client';
import { AuthenticationError, AuthorizationError } from '../../../shared/auth/auth-errors.js';
import { withTenantScopeTransaction } from '../../../shared/database/transaction-helpers.js';
import type { IdentityContract } from '../contracts/identity.contract.js';
import type { AuthorizationVersionRepository } from '../infrastructure/repositories/authz-version.repository.js';
import type { DelegationRepository } from '../infrastructure/repositories/delegation.repository.js';
import type { PermissionRepository } from '../infrastructure/repositories/permission.repository.js';
import type { SessionRepository } from '../infrastructure/repositories/session.repository.js';
import type { IdentityUserRepository } from '../infrastructure/repositories/user.repository.js';

export class IdentityAuthService implements IdentityContract {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly sessions: SessionRepository,
    private readonly users: IdentityUserRepository,
    private readonly permissions: PermissionRepository,
    private readonly delegations: DelegationRepository,
    private readonly authzVersions: AuthorizationVersionRepository
  ) {}

  async authenticateRequest(input: {
    tokenTenantId: string;
    userId: string;
    sessionId: string;
    isPlatformAdmin: boolean;
    supportMode: boolean;
    supportModeExpiresAt: string | null;
    supportModeReason: string | null;
    delegatedByUserId: string | null;
  }) {
    return withTenantScopeTransaction(this.prisma, {
      tenantId: input.tokenTenantId,
      userId: input.userId,
      isPlatformAdmin: input.isPlatformAdmin
    }, async (tx) => {
      const session = await this.sessions.findActiveSession(tx, {
        sessionId: input.sessionId,
        userId: input.userId
      });

      if (!session) {
        throw new AuthenticationError('Session is not active');
      }

      const user = await this.users.findActiveUserById(tx, {
        userId: input.userId
      });

      if (!user) {
        throw new AuthenticationError('User is not active');
      }

      if (user.tenantId !== input.tokenTenantId || session.tenantId !== input.tokenTenantId) {
        throw new AuthenticationError('Tenant-scoped session mismatch');
      }

      let effectivePermissionUserIds = [input.userId];
      let delegatedByUserId: string | null = null;
      let delegationId: string | null = null;

      if (input.delegatedByUserId) {
        const delegation = await this.delegations.findActiveDelegation(tx, {
          delegatorUserId: input.delegatedByUserId,
          delegateUserId: input.userId
        });

        if (!delegation) {
          throw new AuthorizationError('Delegation is not active');
        }

        if (delegation.tenantId !== input.tokenTenantId) {
          throw new AuthorizationError('Delegation tenant mismatch');
        }

        const scopedPermissions = parseDelegationPermissions(delegation.scope);
        if (scopedPermissions.length === 0) {
          throw new AuthorizationError('Delegation scope does not allow any permissions');
        }

        effectivePermissionUserIds = [input.userId, input.delegatedByUserId];
        delegatedByUserId = input.delegatedByUserId;
        delegationId = delegation.id;

        const effectivePermissions = await this.permissions.listPermissionCodesForUsers(tx, {
          tenantId: input.tokenTenantId,
          userIds: effectivePermissionUserIds
        });

        const delegatedPermissions = effectivePermissions.filter((permission) =>
          scopedPermissions.includes('*') || scopedPermissions.includes(permission)
        );

        const authzVersion = await this.authzVersions.computeVersion(tx, {
          tenantId: input.tokenTenantId,
          userIds: effectivePermissionUserIds
        });

        return {
          principal: {
            userId: user.id,
            sessionId: session.id
          },
          session: {
            sessionId: session.id,
            tenantId: session.tenantId,
            userId: session.userId,
            expiresAt: session.expiresAt
          },
          authorization: {
            permissions: [...new Set(delegatedPermissions)],
            authzVersion,
            supportMode: input.supportMode,
            supportModeExpiresAt: input.supportModeExpiresAt,
            supportModeReason: input.supportModeReason,
            delegatedByUserId,
            delegationId
          }
        };
      }

      const permissions = await this.permissions.listPermissionCodesForUsers(tx, {
        tenantId: input.tokenTenantId,
        userIds: effectivePermissionUserIds
      });

      const authzVersion = await this.authzVersions.computeVersion(tx, {
        tenantId: input.tokenTenantId,
        userIds: effectivePermissionUserIds
      });

      return {
        principal: {
          userId: user.id,
          sessionId: session.id
        },
        session: {
          sessionId: session.id,
          tenantId: session.tenantId,
          userId: session.userId,
          expiresAt: session.expiresAt
        },
        authorization: {
          permissions,
          authzVersion,
          supportMode: input.supportMode,
          supportModeExpiresAt: input.supportModeExpiresAt,
          supportModeReason: input.supportModeReason,
          delegatedByUserId,
          delegationId
        }
      };
    });
  }
}

function parseDelegationPermissions(scope: Record<string, unknown>): string[] {
  const permissions = scope.permissions;
  if (!Array.isArray(permissions)) {
    return [];
  }

  return permissions.filter((item): item is string => typeof item === 'string');
}
