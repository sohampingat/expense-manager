#!/usr/bin/env node
/**
 * seed-platform-api.js
 *
 * Provisions the platform-api's Prisma/Postgres schema with dev data that
 * mirrors the legacy auth-service's org/user records (orgId=1, userId=1).
 *
 * Run ONCE after `pnpm prisma migrate deploy` (or prisma db push):
 *   node scripts/seed-platform-api.js
 *
 * Or via:
 *   DATABASE_URL=postgresql://expense_admin:secretpassword@localhost:5432/expense_manager \
 *   node scripts/seed-platform-api.js
 */
import pg from 'pg';
import { randomUUID } from 'crypto';

const { Client } = pg;

const DATABASE_URL =
  process.env.DATABASE_URL ||
  'postgresql://expense_admin:secretpassword@localhost:5432/expense_manager';

const client = new Client({ connectionString: DATABASE_URL });

// Fixed UUIDs so the script is idempotent
const TENANT_ID  = '00000000-0000-7000-8000-000000000001';
const USER_ID    = '00000000-0000-7000-8000-000000000002';
const SESSION_ID = '00000000-0000-7000-8000-000000000003';
const ROLE_ID    = '00000000-0000-7000-8000-000000000004';
const PERM_VENDOR_READ_ID   = '00000000-0000-7000-8000-000000000010';
const PERM_VENDOR_CREATE_ID = '00000000-0000-7000-8000-000000000011';
const PERM_VENDOR_UPDATE_ID = '00000000-0000-7000-8000-000000000012';
const PERM_VENDOR_STATUS_ID = '00000000-0000-7000-8000-000000000013';

async function main() {
  await client.connect();
  console.log('Connected to database');

  try {
    await client.query('BEGIN');

    // 1. Tenant
    await client.query(`
      INSERT INTO tenants (id, slug, legal_name, display_name, status, created_at, updated_at)
      VALUES ($1, 'testorg', 'Test Organisation', 'Test Organisation', 'active', now(), now())
      ON CONFLICT (id) DO NOTHING
    `, [TENANT_ID]);
    console.log('✓ Tenant provisioned');

    // 2. User (matches legacy user id=1, org_id=1)
    await client.query(`
      INSERT INTO users (id, tenant_id, email, display_name, status, created_at, updated_at)
      VALUES ($1, $2, 'admin@testorg.com', 'Test Admin', 'active', now(), now())
      ON CONFLICT (id) DO NOTHING
    `, [USER_ID, TENANT_ID]);
    console.log('✓ User provisioned');

    // 3. Active session for this user (SESSION_ID = our synthetic sid)
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    await client.query(`
      INSERT INTO user_sessions (id, tenant_id, user_id, session_token_hash, expires_at, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, now(), now())
      ON CONFLICT (id) DO NOTHING
    `, [SESSION_ID, TENANT_ID, USER_ID, 'dev-legacy-session-hash-admin', expiresAt]);
    console.log('✓ Session provisioned');

    // 4. Permissions
    const perms = [
      [PERM_VENDOR_READ_ID,   'vendor.read',         'Read vendors'],
      [PERM_VENDOR_CREATE_ID, 'vendor.create',       'Create vendors'],
      [PERM_VENDOR_UPDATE_ID, 'vendor.update',       'Update vendors'],
      [PERM_VENDOR_STATUS_ID, 'vendor.status.change','Change vendor status'],
    ];
    for (const [id, code, desc] of perms) {
      await client.query(`
        INSERT INTO permissions (id, code, description, created_at)
        VALUES ($1, $2, $3, now())
        ON CONFLICT (code) DO NOTHING
      `, [id, code, desc]);
    }
    console.log('✓ Permissions provisioned');

    // 5. Role
    await client.query(`
      INSERT INTO roles (id, tenant_id, name, scope, is_system, created_at)
      VALUES ($1, $2, 'admin', 'tenant', false, now())
      ON CONFLICT (id) DO NOTHING
    `, [ROLE_ID, TENANT_ID]);
    console.log('✓ Role provisioned');

    // 6. Role-Permission assignments
    for (const [permId] of perms) {
      await client.query(`
        INSERT INTO role_permissions (id, role_id, permission_id, created_at)
        VALUES ($1, $2, $3, now())
        ON CONFLICT (role_id, permission_id) DO NOTHING
      `, [randomUUID(), ROLE_ID, permId]);
    }
    console.log('✓ Role permissions provisioned');

    // 7. User-Role assignment
    await client.query(`
      INSERT INTO user_roles (id, tenant_id, user_id, role_id, created_at, updated_at)
      SELECT $1, $2, $3, $4, now(), now()
      WHERE NOT EXISTS (
        SELECT 1 FROM user_roles
        WHERE tenant_id = $2 AND user_id = $3 AND role_id = $4 AND revoked_at IS NULL AND deleted_at IS NULL
      )
    `, [randomUUID(), TENANT_ID, USER_ID, ROLE_ID]);
    console.log('✓ UserRole provisioned');

    await client.query('COMMIT');
    console.log('\n✅ Platform-API seed complete!');
    console.log(`   Tenant ID  : ${TENANT_ID}`);
    console.log(`   User ID    : ${USER_ID}`);
    console.log(`   Session ID : ${SESSION_ID}`);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ Seed failed:', err.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

main();
