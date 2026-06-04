-- Migration: 016_user_password_hash.sql
-- Purpose: Add password_hash column to users table for platform-api native authentication.
--
-- Notes:
--   * Column is nullable — users may authenticate via SSO/identity-provider only (no local password).
--   * Passwords should be stored as bcrypt hashes (cost factor >= 10).
--   * The RLS policy on `users` already protects this column from cross-tenant reads
--     because force row level security is enabled on the table.
--   * Never return this column in API responses — it is read only during login.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS password_hash TEXT;

-- Partial index: speed up login lookups (email + tenant — already covered by @@unique,
-- but we add a separate index on password_hash IS NOT NULL for local-auth user queries).
CREATE INDEX IF NOT EXISTS idx_users_local_auth
  ON users (tenant_id, email)
  WHERE password_hash IS NOT NULL AND deleted_at IS NULL;

COMMENT ON COLUMN users.password_hash IS
  'bcrypt hash of the user''s local password. NULL for SSO-only users.';
