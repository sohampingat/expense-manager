CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS uq_user_roles_active
ON user_roles (tenant_id, user_id, role_id)
WHERE revoked_at IS NULL AND deleted_at IS NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_users_active_by_tenant
ON users (tenant_id, status, created_at DESC)
WHERE deleted_at IS NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_user_sessions_active
ON user_sessions (tenant_id, user_id, expires_at)
WHERE revoked_at IS NULL AND deleted_at IS NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_tenant_domains_active
ON tenant_domains (tenant_id, domain)
WHERE verified_at IS NOT NULL AND deleted_at IS NULL;

CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS uq_tenant_domains_primary
ON tenant_domains (tenant_id)
WHERE is_primary = true AND deleted_at IS NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_employee_profiles_active
ON employee_profiles (tenant_id, employment_status)
WHERE deleted_at IS NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_vendors_active_by_tenant
ON vendors (tenant_id, canonical_name)
WHERE deleted_at IS NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_outbox_messages_unpublished
ON outbox_messages (created_at ASC)
WHERE published_at IS NULL AND deleted_at IS NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_idempotency_keys_active
ON idempotency_keys (tenant_id, idempotency_key, status)
WHERE deleted_at IS NULL;
