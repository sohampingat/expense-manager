-- Phase 5A: processed external event registry + inbox retry columns (after inbox_messages from 011).

DO $$
BEGIN
  IF to_regclass('public.inbox_messages') IS NOT NULL THEN
    ALTER TABLE inbox_messages
      ADD COLUMN IF NOT EXISTS failure_reason text,
      ADD COLUMN IF NOT EXISTS causation_id uuid,
      ADD COLUMN IF NOT EXISTS attempt_count int NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS next_attempt_at timestamptz;
  END IF;
END
$$;

DO $$
BEGIN
  ALTER TABLE inbox_messages
    ADD CONSTRAINT chk_inbox_messages_attempt_count_nonnegative
    CHECK (attempt_count >= 0);
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

CREATE TABLE IF NOT EXISTS processed_external_events (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v7(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  source text NOT NULL,
  external_event_id text NOT NULL,
  outcome text NOT NULL,
  correlation_id uuid,
  causation_id uuid,
  inbox_message_id uuid REFERENCES inbox_messages(id) ON DELETE SET NULL ON UPDATE CASCADE,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

DO $$
BEGIN
  ALTER TABLE processed_external_events
    ADD CONSTRAINT chk_processed_external_events_outcome_valid
    CHECK (outcome IN ('applied', 'skipped_duplicate', 'no_op', 'failed'));
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_processed_external_events_external
  ON processed_external_events (tenant_id, source, external_event_id)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_processed_external_events_tenant_processed
  ON processed_external_events (tenant_id, processed_at DESC)
  WHERE deleted_at IS NULL;

SELECT app_private.apply_standard_tenant_rls('processed_external_events');

DROP TRIGGER IF EXISTS trg_processed_external_events_touch_updated_at ON processed_external_events;
CREATE TRIGGER trg_processed_external_events_touch_updated_at
BEFORE UPDATE ON processed_external_events
FOR EACH ROW
EXECUTE FUNCTION app_private.touch_updated_at();

DROP TRIGGER IF EXISTS trg_processed_external_events_enforce_version_increment ON processed_external_events;
CREATE TRIGGER trg_processed_external_events_enforce_version_increment
BEFORE UPDATE ON processed_external_events
FOR EACH ROW
EXECUTE FUNCTION app_private.enforce_version_increment();

DO $$
DECLARE
  has_rls boolean;
  has_force_rls boolean;
BEGIN
  SELECT c.relrowsecurity, c.relforcerowsecurity
  INTO has_rls, has_force_rls
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE c.relname = 'processed_external_events'
    AND n.nspname = 'public';

  IF has_rls IS DISTINCT FROM true OR has_force_rls IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'RLS hardening failed for table processed_external_events';
  END IF;
END
$$;
