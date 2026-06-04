import type { FastifyInstance } from 'fastify';
import { prisma } from '../../src/shared/database/prisma.js';
import { withTenantScopeTransaction } from '../../src/shared/database/transaction-helpers.js';
import { resetTestData } from '../../src/shared/testing/test-db.js';

export const tenantA = '00000000-0000-7000-8000-000000000001';
export const tenantB = '00000000-0000-7000-8000-000000000002';
export const userA = '10000000-0000-7000-8000-000000000001';
export const userB = '20000000-0000-7000-8000-000000000001';
export const sessionA = '30000000-0000-7000-8000-000000000001';
export const sessionB = '40000000-0000-7000-8000-000000000001';
export const adminSession = '30000000-0000-7000-8000-000000000099';
export const delegateUser = '10000000-0000-7000-8000-000000000002';
export const permissionMeRead = 'system.me.read';
export const permissionUserRead = 'identity.user.read';
export const permissionProbe = 'system.transaction.probe';
export const permissionVendorRead = 'vendor.read';
export const permissionVendorCreate = 'vendor.create';
export const permissionVendorUpdate = 'vendor.update';
export const permissionVendorStatusChange = 'vendor.status.change';
export const permissionDelegationManage = 'identity.delegation.manage';
export const permissionExpenseRead = 'expense.read';
export const permissionExpenseCreate = 'expense.create';
export const permissionExpenseUpdate = 'expense.update';
export const permissionExpenseSubmit = 'expense.submit';
export const permissionExpenseApprove = 'expense.approve';

export async function seedAuthFoundation() {
  await resetTestData();

  await prisma.tenant.createMany({
    data: [
      {
        id: tenantA,
        slug: 'tenant-a',
        legalName: 'Tenant A Private Limited',
        displayName: 'Tenant A',
        status: 'active'
      },
      {
        id: tenantB,
        slug: 'tenant-b',
        legalName: 'Tenant B Private Limited',
        displayName: 'Tenant B',
        status: 'active'
      }
    ]
  });

  await prisma.permission.createMany({
    data: [
      { id: '50000000-0000-7000-8000-000000000001', code: permissionMeRead, description: 'Read own request context' },
      { id: '50000000-0000-7000-8000-000000000002', code: permissionUserRead, description: 'Read tenant-scoped users' },
      { id: '50000000-0000-7000-8000-000000000003', code: permissionProbe, description: 'Run transaction probe' },
      { id: '50000000-0000-7000-8000-000000000004', code: permissionVendorRead, description: 'Read vendors' },
      { id: '50000000-0000-7000-8000-000000000005', code: permissionVendorCreate, description: 'Create vendors' },
      { id: '50000000-0000-7000-8000-000000000006', code: permissionVendorUpdate, description: 'Update vendors' },
      { id: '50000000-0000-7000-8000-000000000007', code: permissionVendorStatusChange, description: 'Change vendor status' },
      { id: '50000000-0000-7000-8000-000000000008', code: permissionDelegationManage, description: 'Create and revoke delegations' },
      { id: '50000000-0000-7000-8000-000000000009', code: permissionExpenseRead, description: 'Read expenses' },
      { id: '50000000-0000-7000-8000-000000000010', code: permissionExpenseCreate, description: 'Create expenses' },
      { id: '50000000-0000-7000-8000-000000000011', code: permissionExpenseUpdate, description: 'Update expenses' },
      { id: '50000000-0000-7000-8000-000000000012', code: permissionExpenseSubmit, description: 'Submit expenses' },
      { id: '50000000-0000-7000-8000-000000000013', code: permissionExpenseApprove, description: 'Approve expenses' }
    ]
  });

  await withTenantScopeTransaction(prisma, {
    tenantId: tenantA,
    userId: null,
    isPlatformAdmin: true
  }, async (tx) => {
    await tx.role.create({
      data: {
        id: '60000000-0000-7000-8000-000000000001',
        tenantId: null,
        name: 'system_viewer',
        scope: 'system',
        isSystem: true
      }
    });
  });

  await prisma.rolePermission.createMany({
    data: [
      {
        id: '70000000-0000-7000-8000-000000000001',
        roleId: '60000000-0000-7000-8000-000000000001',
        permissionId: '50000000-0000-7000-8000-000000000001'
      },
      {
        id: '70000000-0000-7000-8000-000000000002',
        roleId: '60000000-0000-7000-8000-000000000001',
        permissionId: '50000000-0000-7000-8000-000000000002'
      },
      {
        id: '70000000-0000-7000-8000-000000000003',
        roleId: '60000000-0000-7000-8000-000000000001',
        permissionId: '50000000-0000-7000-8000-000000000003'
      },
      {
        id: '70000000-0000-7000-8000-000000000004',
        roleId: '60000000-0000-7000-8000-000000000001',
        permissionId: '50000000-0000-7000-8000-000000000004'
      },
      {
        id: '70000000-0000-7000-8000-000000000005',
        roleId: '60000000-0000-7000-8000-000000000001',
        permissionId: '50000000-0000-7000-8000-000000000005'
      },
      {
        id: '70000000-0000-7000-8000-000000000006',
        roleId: '60000000-0000-7000-8000-000000000001',
        permissionId: '50000000-0000-7000-8000-000000000006'
      },
      {
        id: '70000000-0000-7000-8000-000000000007',
        roleId: '60000000-0000-7000-8000-000000000001',
        permissionId: '50000000-0000-7000-8000-000000000007'
      },
      {
        id: '70000000-0000-7000-8000-000000000008',
        roleId: '60000000-0000-7000-8000-000000000001',
        permissionId: '50000000-0000-7000-8000-000000000008'
      },
      {
        id: '70000000-0000-7000-8000-000000000009',
        roleId: '60000000-0000-7000-8000-000000000001',
        permissionId: '50000000-0000-7000-8000-000000000009'
      },
      {
        id: '70000000-0000-7000-8000-000000000010',
        roleId: '60000000-0000-7000-8000-000000000001',
        permissionId: '50000000-0000-7000-8000-000000000010'
      },
      {
        id: '70000000-0000-7000-8000-000000000011',
        roleId: '60000000-0000-7000-8000-000000000001',
        permissionId: '50000000-0000-7000-8000-000000000011'
      },
      {
        id: '70000000-0000-7000-8000-000000000012',
        roleId: '60000000-0000-7000-8000-000000000001',
        permissionId: '50000000-0000-7000-8000-000000000012'
      },
      {
        id: '70000000-0000-7000-8000-000000000013',
        roleId: '60000000-0000-7000-8000-000000000001',
        permissionId: '50000000-0000-7000-8000-000000000013'
      }
    ]
  });

  await withTenantScopeTransaction(prisma, {
    tenantId: tenantA,
    userId: null,
    isPlatformAdmin: true
  }, async (tx) => {
    await tx.user.create({
      data: {
        id: userA,
        tenantId: tenantA,
        email: 'a@example.com',
        displayName: 'Tenant A User',
        status: 'active'
      }
    });

    await tx.user.create({
      data: {
        id: delegateUser,
        tenantId: tenantA,
        email: 'delegate@example.com',
        displayName: 'Delegated User',
        status: 'active'
      }
    });

    await tx.userRole.create({
      data: {
        id: '80000000-0000-7000-8000-000000000001',
        tenantId: tenantA,
        userId: userA,
        roleId: '60000000-0000-7000-8000-000000000001'
      }
    });

    await tx.userSession.create({
      data: {
        id: sessionA,
        tenantId: tenantA,
        userId: userA,
        sessionTokenHash: 'hash-a',
        expiresAt: new Date(Date.now() + 60 * 60 * 1000)
      }
    });

    await tx.userSession.create({
      data: {
        id: adminSession,
        tenantId: tenantA,
        userId: userA,
        sessionTokenHash: 'hash-admin',
        expiresAt: new Date(Date.now() + 60 * 60 * 1000)
      }
    });

    await tx.userSession.create({
      data: {
        id: '30000000-0000-7000-8000-000000000002',
        tenantId: tenantA,
        userId: delegateUser,
        sessionTokenHash: 'hash-delegate',
        expiresAt: new Date(Date.now() + 60 * 60 * 1000)
      }
    });

    await tx.delegation.create({
      data: {
        id: '90000000-0000-7000-8000-000000000001',
        tenantId: tenantA,
        delegatorUserId: userA,
        delegateUserId: delegateUser,
        scope: {
          permissions: [permissionVendorCreate, permissionVendorRead, permissionVendorUpdate]
        },
        startsAt: new Date(Date.now() - 60 * 1000),
        endsAt: new Date(Date.now() + 60 * 60 * 1000),
        status: 'active'
      }
    });
  });

  await withTenantScopeTransaction(prisma, {
    tenantId: tenantB,
    userId: null,
    isPlatformAdmin: true
  }, async (tx) => {
    await tx.user.create({
      data: {
        id: userB,
        tenantId: tenantB,
        email: 'b@example.com',
        displayName: 'Tenant B User',
        status: 'active'
      }
    });

    await tx.userRole.create({
      data: {
        id: '80000000-0000-7000-8000-000000000002',
        tenantId: tenantB,
        userId: userB,
        roleId: '60000000-0000-7000-8000-000000000001'
      }
    });

    await tx.userSession.create({
      data: {
        id: sessionB,
        tenantId: tenantB,
        userId: userB,
        sessionTokenHash: 'hash-b',
        expiresAt: new Date(Date.now() + 60 * 60 * 1000)
      }
    });
  });
}

export async function signTenantToken(app: FastifyInstance, input: {
  userId: string;
  sessionId: string;
  tenantId: string;
  isPlatformAdmin?: boolean;
}) {
  return app.jwt.sign({
    sub: input.userId,
    sid: input.sessionId,
    tenantId: input.tenantId,
    adm: input.isPlatformAdmin === true
  });
}
