import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../../src/shared/testing/test-app.js';
import { prisma } from '../../src/shared/database/prisma.js';
import { redis } from '../../src/shared/database/redis.js';
import { withTenantScopeTransaction } from '../../src/shared/database/transaction-helpers.js';
import { resetRedis } from '../../src/shared/testing/test-redis.js';
import { hasIntegrationEnvironment } from '../setup/test-env.js';
import {
  seedAuthFoundation,
  sessionA,
  signTenantToken,
  tenantA,
  userA
} from '../setup/seed-auth-foundation.js';

const maybeDescribe = hasIntegrationEnvironment() ? describe : describe.skip;

maybeDescribe('expenses domain', () => {
  let app: Awaited<ReturnType<typeof createTestApp>>;
  let tenantToken: string;
  const managerUserId = '10000000-0000-7000-8000-000000000003';
  const accountantUserId = '10000000-0000-7000-8000-000000000004';

  beforeAll(async () => {
    await redis.connect().catch(() => undefined);
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetRedis();
    await seedAuthFoundation();

    // Seed Manager and Accountant users for approval chain tests
    await withTenantScopeTransaction(prisma, {
      tenantId: tenantA,
      userId: null,
      isPlatformAdmin: true
    }, async (tx) => {
      const mgrRole = await tx.role.create({
        data: {
          id: '60000000-0000-7000-8000-000000000002',
          tenantId: tenantA,
          name: 'manager',
          scope: 'tenant',
          isSystem: false
        }
      });
      const actRole = await tx.role.create({
        data: {
          id: '60000000-0000-7000-8000-000000000003',
          tenantId: tenantA,
          name: 'accountant',
          scope: 'tenant',
          isSystem: false
        }
      });

      const mgrUser = await tx.user.create({
        data: {
          id: managerUserId,
          tenantId: tenantA,
          email: 'manager@example.com',
          displayName: 'Manager User',
          status: 'active'
        }
      });
      const actUser = await tx.user.create({
        data: {
          id: accountantUserId,
          tenantId: tenantA,
          email: 'accountant@example.com',
          displayName: 'Accountant User',
          status: 'active'
        }
      });

      await tx.userRole.create({
        data: {
          id: '80000000-0000-7000-8000-000000000003',
          tenantId: tenantA,
          userId: mgrUser.id,
          roleId: mgrRole.id
        }
      });
      await tx.userRole.create({
        data: {
          id: '80000000-0000-7000-8000-000000000004',
          tenantId: tenantA,
          userId: actUser.id,
          roleId: actRole.id
        }
      });
    });

    tenantToken = await signTenantToken(app, {
      userId: userA,
      sessionId: sessionA,
      tenantId: tenantA
    });
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
    await redis.quit().catch(() => undefined);
  });

  it('creates, updates, submits, and approves an expense workflow', async () => {
    // 1. Create draft expense
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/expenses',
      headers: {
        authorization: `Bearer ${tenantToken}`,
        'x-tenant-slug': 'tenant-a',
        'idempotency-key': 'exp-int-create-1'
      },
      payload: {
        vendorName: 'Acme Invoices',
        vendorGstin: '27AAAAA1111A1Z1',
        invoiceNo: 'INV-100',
        invoiceDate: '2026-06-01',
        totalAmount: 1180,
        taxableAmount: 1000,
        category: 'Travel'
      }
    });

    expect(createRes.statusCode).toBe(201);
    const expense = createRes.json();
    expect(expense.status).toBe('draft');

    // 2. Update draft expense
    const updateRes = await app.inject({
      method: 'PATCH',
      url: `/api/expenses/${expense.id}`,
      headers: {
        authorization: `Bearer ${tenantToken}`,
        'x-tenant-slug': 'tenant-a',
        'idempotency-key': 'exp-int-update-1'
      },
      payload: {
        version: expense.version,
        totalAmount: 1200,
        description: 'Updated travel cost'
      }
    });

    expect(updateRes.statusCode).toBe(200);
    const updatedExpense = updateRes.json();
    expect(updatedExpense.totalAmount).toBe(1200);

    // 3. Submit expense (triggers duplicate check & approval chain setup)
    const submitRes = await app.inject({
      method: 'POST',
      url: `/api/expenses/${expense.id}/submit`,
      headers: {
        authorization: `Bearer ${tenantToken}`,
        'x-tenant-slug': 'tenant-a',
        'idempotency-key': 'exp-int-submit-1'
      },
      payload: {
        comment: 'Please review and approve'
      }
    });

    expect(submitRes.statusCode).toBe(200);
    const submitted = submitRes.json();
    expect(submitted.status).toBe('submitted');

    // 4. Test duplicate invoice block
    const dupCreateRes = await app.inject({
      method: 'POST',
      url: '/api/expenses',
      headers: {
        authorization: `Bearer ${tenantToken}`,
        'x-tenant-slug': 'tenant-a',
        'idempotency-key': 'exp-int-dup-create'
      },
      payload: {
        vendorName: 'Acme Invoices',
        vendorGstin: '27AAAAA1111A1Z1',
        invoiceNo: 'INV-100',
        invoiceDate: '2026-06-01',
        totalAmount: 1180,
        taxableAmount: 1000,
        category: 'Travel'
      }
    });

    expect(dupCreateRes.statusCode).toBe(201);
    const dupExpense = dupCreateRes.json();

    const dupSubmitRes = await app.inject({
      method: 'POST',
      url: `/api/expenses/${dupExpense.id}/submit`,
      headers: {
        authorization: `Bearer ${tenantToken}`,
        'x-tenant-slug': 'tenant-a',
        'idempotency-key': 'exp-int-dup-submit'
      }
    });

    expect(dupSubmitRes.statusCode).toBe(409); // DUPLICATE_INVOICE conflict

    // 5. Approve as Manager
    const managerToken = await signTenantToken(app, {
      userId: managerUserId,
      sessionId: '30000000-0000-7000-8000-000000000003',
      tenantId: tenantA
    });

    const mgrApproveRes = await app.inject({
      method: 'POST',
      url: `/api/expenses/${expense.id}/approvals`,
      headers: {
        authorization: `Bearer ${managerToken}`,
        'x-tenant-slug': 'tenant-a',
        'idempotency-key': 'exp-int-mgr-approve'
      },
      payload: {
        action: 'approve',
        comments: 'Looks good to me'
      }
    });

    expect(mgrApproveRes.statusCode).toBe(200);
    expect(mgrApproveRes.json().status).toBe('manager_approved');

    // 6. Approve as Accountant (Finance approval)
    const accountantToken = await signTenantToken(app, {
      userId: accountantUserId,
      sessionId: '30000000-0000-7000-8000-000000000004',
      tenantId: tenantA
    });

    const actApproveRes = await app.inject({
      method: 'POST',
      url: `/api/expenses/${expense.id}/approvals`,
      headers: {
        authorization: `Bearer ${accountantToken}`,
        'x-tenant-slug': 'tenant-a',
        'idempotency-key': 'exp-int-act-approve'
      },
      payload: {
        action: 'approve',
        comments: 'Finance review complete'
      }
    });

    expect(actApproveRes.statusCode).toBe(200);
    expect(actApproveRes.json().status).toBe('finance_approved');

    // Verify side effects
    const counts = await withTenantScopeTransaction(prisma, {
      tenantId: tenantA,
      userId: userA,
      isPlatformAdmin: false
    }, async (tx) => {
      const audit = await tx.auditEvidence.count({
        where: { entityType: 'expense', entityId: expense.id }
      });
      const outbox = await tx.outboxMessage.count({
        where: { aggregateType: 'expense', aggregateId: expense.id }
      });
      const events = await tx.businessEvent.count({
        where: { streamType: 'expense', streamId: expense.id }
      });

      return { audit, outbox, events };
    });

    expect(counts.audit).toBeGreaterThanOrEqual(4); // created, updated, submitted, approved
    expect(counts.outbox).toBeGreaterThanOrEqual(4);
    expect(counts.events).toBeGreaterThanOrEqual(4);
  });
});
