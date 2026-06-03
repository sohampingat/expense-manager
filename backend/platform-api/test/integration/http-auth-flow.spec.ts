import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../../src/shared/testing/test-app.js';
import { prisma } from '../../src/shared/database/prisma.js';
import { redis } from '../../src/shared/database/redis.js';
import { withTenantScopeTransaction } from '../../src/shared/database/transaction-helpers.js';
import { resetRedis } from '../../src/shared/testing/test-redis.js';
import { hasIntegrationEnvironment } from '../setup/test-env.js';
import {
  adminSession,
  delegateUser,
  seedAuthFoundation,
  sessionA,
  sessionB,
  signTenantToken,
  tenantA,
  tenantB,
  userA,
  userB
} from '../setup/seed-auth-foundation.js';

const maybeDescribe = hasIntegrationEnvironment() ? describe : describe.skip;

maybeDescribe('authenticated tenant HTTP flow', () => {
  let app: Awaited<ReturnType<typeof createTestApp>>;
  let tenantAToken: string;
  let tenantBToken: string;
  let delegateToken: string;
  let supportAdminToken: string;

  beforeAll(async () => {
    await redis.connect().catch(() => undefined);
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetRedis();
    await seedAuthFoundation();
    tenantAToken = await signTenantToken(app, {
      userId: userA,
      sessionId: sessionA,
      tenantId: tenantA
    });
    tenantBToken = await signTenantToken(app, {
      userId: userB,
      sessionId: sessionB,
      tenantId: tenantB
    });
    delegateToken = await signTenantToken(app, {
      userId: delegateUser,
      sessionId: '30000000-0000-7000-8000-000000000002',
      tenantId: tenantA
    });
    supportAdminToken = await signTenantToken(app, {
      userId: userA,
      sessionId: adminSession,
      tenantId: tenantA,
      isPlatformAdmin: true
    });
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
    await redis.quit().catch(() => undefined);
  });

  it('rejects authenticated tenant routes without tenant context header', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/system/me',
      headers: {
        authorization: `Bearer ${tenantAToken}`
      }
    });

    expect(res.statusCode).toBe(400);
  });

  it('returns authenticated request context for a valid tenant-scoped session', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/system/me',
      headers: {
        authorization: `Bearer ${tenantAToken}`,
        'x-tenant-slug': 'tenant-a'
      }
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.tenant.tenantId).toBe(tenantA);
    expect(body.principal.userId).toBe(userA);
    expect(body.authorization.permissions).toContain('system.me.read');
    expect(body.authorization.authzVersion).toBeTruthy();
    expect(body.authorization.supportModeExpiresAt).toBeNull();
    expect(body.authorization.supportModeReason).toBeNull();
  });

  it('rejects revoked sessions even with a valid JWT', async () => {
    await withTenantScopeTransaction(prisma, {
      tenantId: tenantA,
      userId: userA,
      isPlatformAdmin: true
    }, async (tx) => {
      await tx.userSession.update({
        where: { id: sessionA },
        data: { revokedAt: new Date(), version: { increment: 1 } }
      });
    });

    const res = await app.inject({
      method: 'GET',
      url: '/api/system/me',
      headers: {
        authorization: `Bearer ${tenantAToken}`,
        'x-tenant-slug': 'tenant-a'
      }
    });

    expect(res.statusCode).toBe(401);
  });

  it('blocks cross-tenant reads even when repository code omits tenant filters', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/system/users/${userB}`,
      headers: {
        authorization: `Bearer ${tenantAToken}`,
        'x-tenant-slug': 'tenant-a'
      }
    });

    expect(res.statusCode).toBe(404);
  });

  it('rejects tenant slug mismatches against the authenticated session', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/system/me',
      headers: {
        authorization: `Bearer ${tenantAToken}`,
        'x-tenant-slug': 'tenant-b'
      }
    });

    expect(res.statusCode).toBe(403);
  });

  it('persists audit and outbox records through the authenticated transaction probe', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/system/transaction-probe',
      headers: {
        authorization: `Bearer ${tenantAToken}`,
        'x-tenant-slug': 'tenant-a',
        'idempotency-key': 'probe-key-1'
      },
      payload: {}
    });

    expect(res.statusCode).toBe(200);

    const { auditCount, outboxCount } = await withTenantScopeTransaction(prisma, {
      tenantId: tenantA,
      userId: userA,
      isPlatformAdmin: false
    }, async (tx) => {
      const auditRows = await tx.$queryRaw<Array<{ count: bigint }>>`
        SELECT COUNT(*)::bigint AS count
        FROM audit_evidence
        WHERE tenant_id = ${tenantA}::uuid
      `;
      const outboxRows = await tx.$queryRaw<Array<{ count: bigint }>>`
        SELECT COUNT(*)::bigint AS count
        FROM outbox_messages
        WHERE tenant_id = ${tenantA}::uuid
      `;

      return {
        auditCount: auditRows,
        outboxCount: outboxRows
      };
    });

    expect(Number(auditCount[0]?.count ?? 0n)).toBe(1);
    expect(Number(outboxCount[0]?.count ?? 0n)).toBe(1);
  });

  it('replays idempotent probe requests instead of duplicating work', async () => {
    const headers = {
      authorization: `Bearer ${tenantAToken}`,
      'x-tenant-slug': 'tenant-a',
      'idempotency-key': 'probe-key-2'
    };

    const first = await app.inject({
      method: 'POST',
      url: '/api/system/transaction-probe',
      headers,
      payload: {}
    });

    const second = await app.inject({
      method: 'POST',
      url: '/api/system/transaction-probe',
      headers,
      payload: {}
    });

    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(200);
    expect(second.json().replayed).toBe(true);
  });

  it('verifies FORCE RLS is enabled on users and audit_evidence', async () => {
    const rows = await prisma.$queryRaw<Array<{ relname: string; relforcerowsecurity: boolean }>>`
      SELECT relname, relforcerowsecurity
      FROM pg_class
      WHERE relname IN ('users', 'audit_evidence')
      ORDER BY relname ASC
    `;

    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.relforcerowsecurity)).toBe(true);
  });

  it('allows delegated access within scoped permissions', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/vendors',
      headers: {
        authorization: `Bearer ${delegateToken}`,
        'x-tenant-slug': 'tenant-a',
        'x-delegator-user-id': userA,
        'idempotency-key': 'delegated-vendor-create-1'
      },
      payload: {
        canonicalName: 'Delegated Vendor',
        displayName: 'Delegated Vendor',
        status: 'active'
      }
    });

    expect(res.statusCode).toBe(201);
  });

  it('allows support mode cross-tenant reads but forbids support-mode mutations', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/vendors',
      headers: {
        authorization: `Bearer ${tenantBToken}`,
        'x-tenant-slug': 'tenant-b',
        'idempotency-key': 'tenant-b-vendor-1'
      },
      payload: {
        canonicalName: 'Tenant B Vendor',
        displayName: 'Tenant B Vendor',
        status: 'active'
      }
    });

    const vendorId = created.json().id as string;

    const readRes = await app.inject({
      method: 'GET',
      url: `/api/vendors/${vendorId}`,
      headers: {
        authorization: `Bearer ${supportAdminToken}`,
        'x-tenant-slug': 'tenant-b',
        'x-support-mode': 'true'
      }
    });

    expect(readRes.statusCode).toBe(200);

    const writeRes = await app.inject({
      method: 'PATCH',
      url: `/api/vendors/${vendorId}`,
      headers: {
        authorization: `Bearer ${supportAdminToken}`,
        'x-tenant-slug': 'tenant-b',
        'x-support-mode': 'true'
      },
      payload: {
        version: readRes.json().version,
        displayName: 'Mutated By Support',
        countryCode: 'IN'
      }
    });

    expect(writeRes.statusCode).toBe(403);
  });

  it('rejects support mode when expiry exceeds configured maximum TTL', async () => {
    const farFuture = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
    const res = await app.inject({
      method: 'GET',
      url: '/api/system/me',
      headers: {
        authorization: `Bearer ${supportAdminToken}`,
        'x-tenant-slug': 'tenant-a',
        'x-support-mode': 'true',
        'x-support-mode-expires-at': farFuture
      }
    });

    expect(res.statusCode).toBe(403);
  });

  it('revokes a seeded delegation and creates a replacement with audit/outbox side effects', async () => {
    const revoke = await app.inject({
      method: 'POST',
      url: '/api/identity/delegations/90000000-0000-7000-8000-000000000001/revoke',
      headers: {
        authorization: `Bearer ${tenantAToken}`,
        'x-tenant-slug': 'tenant-a'
      }
    });

    expect(revoke.statusCode).toBe(200);

    const starts = new Date(Date.now() - 60 * 1000).toISOString();
    const ends = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

    const create = await app.inject({
      method: 'POST',
      url: '/api/identity/delegations',
      headers: {
        authorization: `Bearer ${tenantAToken}`,
        'x-tenant-slug': 'tenant-a'
      },
      payload: {
        delegateUserId: delegateUser,
        permissions: ['vendor.read'],
        startsAt: starts,
        endsAt: ends
      }
    });

    expect(create.statusCode).toBe(201);
    const delegationId = create.json().id as string;

    const { auditCount, outboxCount } = await withTenantScopeTransaction(prisma, {
      tenantId: tenantA,
      userId: userA,
      isPlatformAdmin: false
    }, async (tx) => {
      const auditRows = await tx.auditEvidence.count({
        where: { entityType: 'delegation', entityId: delegationId }
      });
      const outboxRows = await tx.outboxMessage.count({
        where: { aggregateType: 'delegation', aggregateId: delegationId }
      });
      return { auditCount: auditRows, outboxCount: outboxRows };
    });

    expect(auditCount).toBeGreaterThanOrEqual(1);
    expect(outboxCount).toBeGreaterThanOrEqual(1);
  });
});
