import type { Prisma } from '@prisma/client';

export interface AuthorizationVersionRepository {
  computeVersion(
    tx: Prisma.TransactionClient,
    input: { tenantId: string; userIds: string[] }
  ): Promise<string>;
}

export class PrismaAuthorizationVersionRepository implements AuthorizationVersionRepository {
  constructor(private readonly policyVersion: string) {}

  async computeVersion(
    tx: Prisma.TransactionClient,
    input: { tenantId: string; userIds: string[] }
  ): Promise<string> {
    const userRoleRows = await tx.userRole.findMany({
      where: {
        tenantId: input.tenantId,
        userId: { in: input.userIds },
        deletedAt: null
      },
      select: {
        id: true,
        version: true,
        updatedAt: true
      }
    });

    const delegationRows = await tx.delegation.findMany({
      where: {
        tenantId: input.tenantId,
        OR: [
          { delegateUserId: { in: input.userIds } },
          { delegatorUserId: { in: input.userIds } }
        ],
        deletedAt: null
      },
      select: {
        id: true,
        version: true,
        updatedAt: true
      }
    });

    const permissionRows = await tx.permission.findMany({
      select: { code: true },
      orderBy: { code: 'asc' }
    });

    const catalogFingerprint = permissionRows.map((row: { code: string }) => row.code).join(',');

    const pieces = [
      `policy:${this.policyVersion}`,
      `catalog:${catalogFingerprint}`,
      ...userRoleRows.map((row: { id: string; version: number; updatedAt: Date }) =>
        `ur:${row.id}:${row.version}:${row.updatedAt.toISOString()}`
      ),
      ...delegationRows.map((row: { id: string; version: number; updatedAt: Date }) =>
        `dg:${row.id}:${row.version}:${row.updatedAt.toISOString()}`
      )
    ];

    return pieces.sort().join('|') || `tenant:${input.tenantId}:base`;
  }
}
