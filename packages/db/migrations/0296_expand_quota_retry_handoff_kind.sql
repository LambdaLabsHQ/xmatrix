-- Extend data.agent_quota_retries to support kind='handoff' so a handoff
-- refused on a stale exhausted quota reading enters the same 60-second fresh
-- verification and auto-replay loop as an ordinary summon, without stopping
-- the source Instance prematurely.
--
-- Fail fast instead of queueing quota retry writes behind this transaction.
SET LOCAL lock_timeout = '5s';

ALTER TABLE data.agent_quota_retries
  DROP CONSTRAINT agent_quota_retries_kind_check,
  ADD CONSTRAINT agent_quota_retries_kind_check
    CHECK (kind IN ('launch','continuation','handoff')) NOT VALID,
  DROP CONSTRAINT agent_quota_retries_check,
  ADD CONSTRAINT agent_quota_retries_check
    CHECK ((kind IN ('continuation','handoff'))=(source_instance_id IS NOT NULL AND source_run_id IS NOT NULL)) NOT VALID;
