import type { Prisma } from '@prisma/client';

export interface PermissionRepository {
  listPermissionCodesForUsers(
    tx: Prisma.TransactionClient,
    input: { tenantId: string; userIds: string[] }
  ): Promise<string[]>;
}

export class PrismaPermissionRepository implements PermissionRepository {
  async listPermissionCodesForUsers(
    tx: Prisma.TransactionClient,
    input: { tenantId: string; userIds: string[] }
  ): Promise<string[]> {
    const rows = await tx.userRole.findMany({
      where: {
        tenantId: input.tenantId,
        userId: { in: input.userIds },
        revokedAt: null,
        deletedAt: null,
        OR: [
          { expiresAt: null },
          { expiresAt: { gt: new Date() } }
        ]
      },
      select: {
        role: {
          select: {
            rolePermissions: {
              select: {
                permission: {
                  select: {
                    code: true
                  }
                }
              }
            }
          }
        }
      }
    }) as Array<{
      role: { rolePermissions: Array<{ permission: { code: string } }> };
    }>;

    return [...new Set(rows.flatMap((row) => row.role.rolePermissions.map((rp) => rp.permission.code)))];
  }
}
