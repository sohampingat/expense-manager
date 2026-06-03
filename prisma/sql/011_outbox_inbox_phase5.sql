-- Phase 5: durable outbox dispatch fields, inbox foundation, vendor lifecycle statuses.

-- Outbox: metadata, correlation, dispatch state
ALTER TABLE outbox_messages
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS correlation_id uuid,
  ADD COLUMN IF NOT EXISTS causation_id uuid,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS next_attempt_at timestamptz,
  ADD COLUMN IF NOT EXISTS processed_at timestamptz,
  ADD COLUMN IF NOT EXISTS dead_lettered_at timestamptz;

UPDATE outbox_messages
SET
  status = 'processed',
  processed_at = COALESCE(processed_at, published_at)
WHERE published_at IS NOT NULL
  AND (status IS DISTINCT FROM 'processed');

UPDATE outbox_messages
SET status = 'pending'
WHERE published_at IS NULL
  AND status = 'pending';

DO $$
BEGIN
  ALTER TABLE outbox_messages
    ADD CONSTRAINT chk_outbox_messages_status_valid
    CHECK (status IN ('pending', 'processing', 'processed', 'failed', 'dead_letter'));
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

-- Inbox: idempotent external / bridge events per tenant
CREATE TABLE IF NOT EXISTS inbox_messages (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v7(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  source text NOT NULL,
  external_event_id text NOT NULL,
  payload jsonb,
  status text NOT NULL DEFAULT 'pending',
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  result jsonb,
  failure_reason text,
  last_error text,
  correlation_id uuid,
  causation_id uuid,
  attempt_count int NOT NULL DEFAULT 0,
  next_attempt_at timestamptz,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

DO $$
BEGIN
  ALTER TABLE inbox_messages
    ADD CONSTRAINT chk_inbox_messages_status_valid
    CHECK (status IN ('pending', 'processing', 'processed', 'failed'));
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_inbox_messages_external
  ON inbox_messages (tenant_id, source, external_event_id)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_inbox_messages_dispatch
  ON inbox_messages (tenant_id, status, received_at)
  WHERE deleted_at IS NULL;

SELECT app_private.apply_standard_tenant_rls('inbox_messages');

DROP TRIGGER IF EXISTS trg_inbox_messages_touch_updated_at ON inbox_messages;
CREATE TRIGGER trg_inbox_messages_touch_updated_at
BEFORE UPDATE ON inbox_messages
FOR EACH ROW
EXECUTE FUNCTION app_private.touch_updated_at();

DROP TRIGGER IF EXISTS trg_inbox_messages_enforce_version_increment ON inbox_messages;
CREATE TRIGGER trg_inbox_messages_enforce_version_increment
BEFORE UPDATE ON inbox_messages
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_version_increment();

-- Vendor lifecycle statuses (migrate legacy inactive → archived)
ALTER TABLE vendors DROP CONSTRAINT IF EXISTS chk_vendors_status_valid;

UPDATE vendors
SET status = 'archived'
WHERE status = 'inactive';

ALTER TABLE vendors
  ADD CONSTRAINT chk_vendors_status_valid
  CHECK (status IN ('draft', 'pending_review', 'active', 'suspended', 'archived'));

-- Outbox worker index (avoid now() in predicate — filter at query time)
DROP INDEX CONCURRENTLY IF EXISTS idx_outbox_messages_unpublished;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_outbox_messages_dispatch
  ON outbox_messages (created_at ASC, next_attempt_at ASC)
  WHERE deleted_at IS NULL
    AND status IN ('pending', 'failed');
