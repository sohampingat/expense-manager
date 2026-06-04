-- Migration: 017_business_event_seq.sql
-- Purpose: Replace application-level seqNo assignment with a DB-backed per-stream sequence.
--
-- Problem: PrismaBusinessEventRepository computes seqNo as:
--   findFirst(orderBy: seqNo desc) + 1
-- Under concurrent writes to the same stream this produces duplicate seqNos,
-- breaking the tamper-evidence model (duplicate seqNos make the event log non-monotonic).
--
-- Solution: A PostgreSQL function that lazily creates per-stream sequences and returns
-- the next value atomically. The function is SECURITY DEFINER so it can create sequences
-- in the public schema regardless of RLS context.

CREATE OR REPLACE FUNCTION next_business_event_seq(p_stream_type TEXT, p_stream_id TEXT)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seq_name TEXT;
  v_next_val BIGINT;
BEGIN
  -- Build a deterministic, safe sequence name from the stream composite key.
  -- md5() produces a 32-char hex string — prefix + 32 chars = 43 chars, well under 63-char limit.
  v_seq_name := 'bev_' || md5(p_stream_type || ':' || p_stream_id);

  -- Idempotent: CREATE SEQUENCE IF NOT EXISTS means concurrent callers are safe.
  EXECUTE format(
    'CREATE SEQUENCE IF NOT EXISTS %I START WITH 1 INCREMENT BY 1 NO CYCLE',
    v_seq_name
  );

  EXECUTE format('SELECT nextval(%L)', v_seq_name) INTO v_next_val;

  RETURN v_next_val;
END;
$$;

COMMENT ON FUNCTION next_business_event_seq(TEXT, TEXT) IS
  'Returns the next monotonically increasing sequence number for a (streamType, streamId) pair.
   Sequences are created lazily on first use. Safe under concurrent writes — no race condition.';
