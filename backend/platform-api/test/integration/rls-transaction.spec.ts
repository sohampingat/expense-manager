import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../src/shared/database/prisma.js';
import { redis } from '../../src/shared/database/redis.js';
import { withRequestTransaction } from '../../src/shared/database/transaction-manager.js';
import { resetRedis } from '../../src/shared/testing/test-redis.js';
import { resetTestData } from '../../src/shared/testing/test-db.js';
import { hasIntegrationEnvironment } from '../setup/test-env.js';

const maybeDescribe = hasIntegrationEnvironment() ? describe : describe.skip;

maybeDescribe('RLS transaction isolation', () => {
  const tenantA = '00000000-0000-7000-8000-000000000001';
  const tenantB = '00000000-0000-7000-8000-000000000002';
  const baseContext = {
    tokenTenantId: null,
    session: null,
    permissions: [],
    resolvedTenant: null
  };

  beforeAll(async () => {
    await redis.connect().catch(() => undefined);
    await resetRedis();
    await resetTestData();

    await withRequestTransaction(prisma, {
      correlationId: 'seed',
      requestStartTime: Date.now(),
      tenantId: tenantA,
      ...baseContext,
      principal: null,
      isPlatformAdmin: true,
      db: { prisma, tx: null }
    }, async (tx) => {
      await tx.tenant.createMany({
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

      await tx.user.createMany({
        data: [
          {
            id: '10000000-0000-7000-8000-000000000001',
            tenantId: tenantA,
            email: 'a@example.com',
            displayName: 'Tenant A User',
            status: 'active'
          },
          {
            id: '20000000-0000-7000-8000-000000000001',
            tenantId: tenantB,
            email: 'b@example.com',
            displayName: 'Tenant B User',
            status: 'active'
          }
        ]
      });
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await redis.quit().catch(() => undefined);
  });

  it('exposes only tenant A rows inside tenant A context', async () => {
    const rows = await withRequestTransaction(prisma, {
      correlationId: 'test-a',
      requestStartTime: Date.now(),
      tenantId: tenantA,
      ...baseContext,
      principal: null,
      isPlatformAdmin: false,
      db: { prisma, tx: null }
    }, async (tx) => {
      return tx.user.findMany({
        select: { tenantId: true, email: true },
        orderBy: { email: 'asc' }
      });
    });

    expect(rows).toHaveLength(1);
    expect(rows[0]?.tenantId).toBe(tenantA);
    expect(rows[0]?.email).toBe('a@example.com');
  });

  it('exposes only tenant B rows inside tenant B context', async () => {
    const rows = await withRequestTransaction(prisma, {
      correlationId: 'test-b',
      requestStartTime: Date.now(),
      tenantId: tenantB,
      ...baseContext,
      principal: null,
      isPlatformAdmin: false,
      db: { prisma, tx: null }
    }, async (tx) => {
      return tx.user.findMany({
        select: { tenantId: true, email: true },
        orderBy: { email: 'asc' }
      });
    });

    expect(rows).toHaveLength(1);
    expect(rows[0]?.tenantId).toBe(tenantB);
    expect(rows[0]?.email).toBe('b@example.com');
  });

  it('fails before opening transaction when tenant id is missing', async () => {
    await expect(
      withRequestTransaction(prisma, {
        correlationId: 'missing-tenant',
        requestStartTime: Date.now(),
        tenantId: null,
        ...baseContext,
        principal: null,
        isPlatformAdmin: false,
        db: { prisma, tx: null }
      }, async (tx) => tx.user.findMany())
    ).rejects.toThrow('tenant_id is required');
  });

  it('keeps session variables transaction-local', async () => {
    await withRequestTransaction(prisma, {
      correlationId: 'vars-a',
      requestStartTime: Date.now(),
      tenantId: tenantA,
      ...baseContext,
      principal: null,
      isPlatformAdmin: false,
      db: { prisma, tx: null }
    }, async (tx) => {
      const rows = await tx.$queryRaw<Array<{ tenant_id: string }>>`
        SELECT current_setting('app.tenant_id', true) AS tenant_id
      `;
      expect(rows[0]?.tenant_id).toBe(tenantA);
    });

    const rows = await prisma.$queryRaw<Array<{ tenant_id: string | null }>>`
      SELECT NULLIF(current_setting('app.tenant_id', true), '') AS tenant_id
    `;

    expect(rows[0]?.tenant_id ?? null).toBeNull();
  });

  it('enforces append-only audit evidence', async () => {
    const evidenceId = await withRequestTransaction(prisma, {
      correlationId: 'append-evidence',
      requestStartTime: Date.now(),
      tenantId: tenantA,
      ...baseContext,
      principal: null,
      isPlatformAdmin: false,
      db: { prisma, tx: null }
    }, async (tx) => {
      const evidence = await tx.auditEvidence.create({
        data: {
          id: '30000000-0000-7000-8000-000000000001',
          tenantId: tenantA,
          entityType: 'tenant',
          entityId: tenantA,
          actionType: 'seeded',
          actorContext: { actor: 'test' },
          sourceChannel: 'integration-test',
          evidence: { ok: true }
        }
      });

      return evidence.id;
    });

    await expect(
      withRequestTransaction(prisma, {
        correlationId: 'append-evidence-update',
        requestStartTime: Date.now(),
        tenantId: tenantA,
        ...baseContext,
        principal: null,
        isPlatformAdmin: false,
        db: { prisma, tx: null }
      }, async (tx) => tx.auditEvidence.update({
        where: { id: evidenceId },
        data: { actionType: 'mutated' }
      }))
    ).rejects.toThrow();
  });
});
