import type { FastifyReply, FastifyRequest, preHandlerHookHandler } from 'fastify';
import { AuthenticationError, AuthorizationError } from './auth-errors.js';
import type { IdentityContract } from '../../modules/identity/contracts/identity.contract.js';
import type { TenancyContract } from '../../modules/tenancy/contracts/tenancy.contract.js';
import { getConfig } from '../config/app-config.js';

export interface AuthGuardDependencies {
  identity: IdentityContract;
  tenancy: TenancyContract;
}

export interface GuardOptions {
  requiredPermission?: string;
  allowSupportModeReadOnly?: boolean;
  forbidSupportModeMutation?: boolean;
}

export function buildAuthenticatedTenantGuard(
  deps: AuthGuardDependencies,
  options?: string | GuardOptions
): preHandlerHookHandler[] {
  const resolvedOptions: GuardOptions = typeof options === 'string'
    ? { requiredPermission: options }
    : (options ?? {});

  const authenticate: preHandlerHookHandler = async (request) => {
    await request.authenticate();

    const supportMode = resolveSupportMode(request);
    const delegatedByUserId = resolveDelegatedByUserId(request);

    if (supportMode && !request.ctx.isPlatformAdmin) {
      throw new AuthorizationError('Support mode is restricted to platform admins');
    }

    if (supportMode && delegatedByUserId) {
      throw new AuthorizationError('Support mode cannot be combined with delegated access');
    }

    if (!request.ctx.principal || !request.ctx.tokenTenantId) {
      throw new AuthenticationError('Missing authenticated tenant token context');
    }

    const supportModeExpiresAt = supportMode ? resolveSupportModeExpiry(request) : null;
    const supportModeReason = supportMode ? resolveSupportModeReason(request) : null;

    const snapshot = await deps.identity.authenticateRequest({
      tokenTenantId: request.ctx.tokenTenantId,
      userId: request.ctx.principal.userId,
      sessionId: request.ctx.principal.sessionId,
      isPlatformAdmin: request.ctx.isPlatformAdmin,
      supportMode,
      supportModeExpiresAt,
      supportModeReason,
      delegatedByUserId
    });

    request.ctx.principal = {
      userId: snapshot.principal.userId,
      sessionId: snapshot.principal.sessionId,
      tokenType: 'access'
    };
    request.ctx.session = snapshot.session;
    request.ctx.authorization = snapshot.authorization;
  };

  const resolveTenant: preHandlerHookHandler = async (request) => {
    await request.resolveTenantContext();

    if (
      request.ctx.session &&
      request.ctx.session.tenantId !== request.ctx.tenantId &&
      !(request.ctx.isPlatformAdmin && request.ctx.authorization?.supportMode)
    ) {
      throw new AuthorizationError('Resolved tenant does not match authenticated session');
    }
  };

  const authorize: preHandlerHookHandler = async (request, _reply: FastifyReply) => {
    if (!resolvedOptions.requiredPermission) {
      return;
    }

    if (request.ctx.isPlatformAdmin && request.ctx.authorization?.supportMode) {
      if (resolvedOptions.forbidSupportModeMutation) {
        throw new AuthorizationError('Support mode cannot perform this mutation');
      }

      if (resolvedOptions.allowSupportModeReadOnly) {
        return;
      }
    }

    if (request.ctx.isPlatformAdmin && !request.ctx.authorization?.supportMode) {
      return;
    }

    if (!request.ctx.authorization?.permissions.includes(resolvedOptions.requiredPermission)) {
      throw new AuthorizationError(`Missing permission: ${resolvedOptions.requiredPermission}`);
    }
  };

  return [authenticate, resolveTenant, authorize];
}

export function requireTransaction(request: FastifyRequest) {
  if (!request.ctx.db.tx) {
    throw new Error('repository execution requires an active transaction');
  }

  return request.ctx.db.tx;
}

function resolveSupportMode(request: FastifyRequest): boolean {
  const header = request.headers['x-support-mode'];
  const value = Array.isArray(header) ? header[0] : header;
  return value === 'true';
}

function resolveDelegatedByUserId(request: FastifyRequest): string | null {
  const header = request.headers['x-delegator-user-id'];
  const value = Array.isArray(header) ? header[0] : header;
  return value ?? null;
}

function resolveSupportModeExpiry(request: FastifyRequest): string {
  const config = getConfig();
  const maxTtlMs = config.SUPPORT_MODE_MAX_TTL_SECONDS * 1000;
  const header = request.headers['x-support-mode-expires-at'];
  const raw = Array.isArray(header) ? header[0] : header;
  const now = Date.now();

  if (raw) {
    const expiresAt = new Date(raw);
    if (Number.isNaN(expiresAt.getTime())) {
      throw new AuthorizationError('Invalid x-support-mode-expires-at timestamp');
    }

    if (expiresAt.getTime() <= now) {
      throw new AuthorizationError('Support mode expiry must be in the future');
    }

    if (expiresAt.getTime() > now + maxTtlMs) {
      throw new AuthorizationError('Support mode expiry exceeds configured maximum TTL');
    }

    return expiresAt.toISOString();
  }

  return new Date(now + maxTtlMs).toISOString();
}

function resolveSupportModeReason(request: FastifyRequest): string | null {
  const header = request.headers['x-support-mode-reason'];
  const raw = Array.isArray(header) ? header[0] : header;
  if (!raw) {
    return null;
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  return trimmed.slice(0, 500);
}
