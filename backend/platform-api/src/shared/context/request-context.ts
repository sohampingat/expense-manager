import type { Prisma, PrismaClient } from '@prisma/client';

export interface AuthPrincipal {
  userId: string;
  sessionId: string;
  tokenType: 'access';
}

export interface AuthenticatedSession {
  sessionId: string;
  tenantId: string;
  userId: string;
  expiresAt: Date;
}

export interface ResolvedTenant {
  tenantId: string;
  slug: string;
  status: string;
}

export interface AuthorizationSnapshot {
  permissions: string[];
  authzVersion: string;
  supportMode: boolean;
  /** ISO-8601 upper bound for support-mode header contract; null when not in support mode. */
  supportModeExpiresAt: string | null;
  /** Optional operator-provided justification for break-glass reads (audit enrichment). */
  supportModeReason: string | null;
  delegatedByUserId: string | null;
  delegationId: string | null;
}

export interface RequestContext {
  correlationId: string;
  requestStartTime: number;
  tenantId: string | null;
  tokenTenantId: string | null;
  principal: AuthPrincipal | null;
  session: AuthenticatedSession | null;
  authorization: AuthorizationSnapshot | null;
  resolvedTenant: ResolvedTenant | null;
  isPlatformAdmin: boolean;
  db: {
    prisma: PrismaClient;
    tx: Prisma.TransactionClient | null;
  };
}
