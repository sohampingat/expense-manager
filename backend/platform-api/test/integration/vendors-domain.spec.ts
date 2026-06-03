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

maybeDescribe('vendors domain', () => {
  let app: Awaited<ReturnType<typeof createTestApp>>;
  let tenantToken: string;

  beforeAll(async () => {
    await redis.connect().catch(() => undefined);
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetRedis();
    await seedAuthFoundation();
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

  it('creates a vendor and records history, audit, outbox, and business event entries', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/vendors',
      headers: {
        authorization: `Bearer ${tenantToken}`,
        'x-tenant-slug': 'tenant-a',
        'idempotency-key': 'vendor-int-create-1'
      },
      payload: {
        canonicalName: 'Acme Supplies',
        displayName: 'Acme Supplies',
        status: 'active',
        countryCode: 'IN'
      }
    });

    expect(res.statusCode).toBe(201);
    const vendor = res.json();

    const counts = await withTenantScopeTransaction(prisma, {
      tenantId: tenantA,
      userId: userA,
      isPlatformAdmin: false
    }, async (tx) => {
      const statusHistory = await tx.vendorStatusHistory.count({
        where: { vendorId: vendor.id }
      });
      const audit = await tx.auditEvidence.count({
        where: { entityType: 'vendor', entityId: vendor.id }
      });
      const outbox = await tx.outboxMessage.count({
        where: { aggregateType: 'vendor', aggregateId: vendor.id }
      });
      const events = await tx.businessEvent.count({
        where: { streamType: 'vendor', streamId: vendor.id }
      });

      return { statusHistory, audit, outbox, events };
    });

    expect(counts.statusHistory).toBe(1);
    expect(counts.audit).toBe(1);
    expect(counts.outbox).toBe(1);
    expect(counts.events).toBe(1);
  });

  it('rejects stale vendor updates through optimistic concurrency', async () => {
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/vendors',
      headers: {
        authorization: `Bearer ${tenantToken}`,
        'x-tenant-slug': 'tenant-a',
        'idempotency-key': 'vendor-int-version-1'
      },
      payload: {
        canonicalName: 'Versioned Vendor',
        displayName: 'Versioned Vendor',
        status: 'active'
      }
    });

    const vendor = createRes.json();

    const firstUpdate = await app.inject({
      method: 'PATCH',
      url: `/api/vendors/${vendor.id}`,
      headers: {
        authorization: `Bearer ${tenantToken}`,
        'x-tenant-slug': 'tenant-a',
        'idempotency-key': 'vendor-int-version-patch-1'
      },
      payload: {
        version: vendor.version,
        displayName: 'Versioned Vendor Updated',
        countryCode: 'IN'
      }
    });

    expect(firstUpdate.statusCode).toBe(200);

    const staleUpdate = await app.inject({
      method: 'PATCH',
      url: `/api/vendors/${vendor.id}`,
      headers: {
        authorization: `Bearer ${tenantToken}`,
        'x-tenant-slug': 'tenant-a',
        'idempotency-key': 'vendor-int-version-patch-2'
      },
      payload: {
        version: vendor.version,
        displayName: 'Stale Update Attempt',
        countryCode: 'US'
      }
    });

    expect(staleUpdate.statusCode).toBe(409);
  });

  it('replays identical vendor create requests for the same idempotency key', async () => {
    const headers = {
      authorization: `Bearer ${tenantToken}`,
      'x-tenant-slug': 'tenant-a',
      'idempotency-key': 'vendor-replay-same'
    };
    const payload = {
      canonicalName: 'Replay Co',
      displayName: 'Replay Co',
      status: 'active' as const
    };

    const first = await app.inject({
      method: 'POST',
      url: '/api/vendors',
      headers,
      payload
    });
    const second = await app.inject({
      method: 'POST',
      url: '/api/vendors',
      headers,
      payload
    });

    expect(first.statusCode).toBe(201);
    expect(second.statusCode).toBe(201);
    expect(first.json().id).toBe(second.json().id);
  });

  it('rejects idempotency key reuse with a different payload', async () => {
    const headers = {
      authorization: `Bearer ${tenantToken}`,
      'x-tenant-slug': 'tenant-a',
      'idempotency-key': 'vendor-conflict-key'
    };
    const first = await app.inject({
      method: 'POST',
      url: '/api/vendors',
      headers,
      payload: {
        canonicalName: 'Conflict A',
        displayName: 'Conflict A',
        status: 'active'
      }
    });
    const second = await app.inject({
      method: 'POST',
      url: '/api/vendors',
      headers,
      payload: {
        canonicalName: 'Conflict B',
        displayName: 'Conflict B',
        status: 'active'
      }
    });

    expect(first.statusCode).toBe(201);
    expect(second.statusCode).toBe(409);
    expect(second.json().error.code).toBe('IDEMPOTENCY_CONFLICT');
  });

  it('rejects vendor mutations without an idempotency key', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/vendors',
      headers: {
        authorization: `Bearer ${tenantToken}`,
        'x-tenant-slug': 'tenant-a'
      },
      payload: {
        canonicalName: 'No Idempotency',
        displayName: 'No Idempotency',
        status: 'active'
      }
    });

    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('IDEMPOTENCY_KEY_REQUIRED');
  });
});
