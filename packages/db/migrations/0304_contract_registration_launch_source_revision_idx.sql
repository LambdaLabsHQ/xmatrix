-- Scope `data.registration_launch_intents` source uniqueness to
-- `(channel_id, source_message_id, selection_index, source_revision)` so
-- editing an existing live-document block to add or replace a summon (which
-- legitimately lands at a reused `selection_index`, e.g. index 0 after an
-- earlier summon bound `:N`) no longer collides on `registration_launch_source_idx`
-- and fails with `registration_launch_changed` (409).
--
-- Running Hubs already serialize and check claims by `(channel_id,
-- source_message_id, selection_index, source_revision)` (PR #2611, HUB-FG) and
-- never reference `registration_launch_source_idx` by name. Creating the
-- revision-scoped unique index before dropping the legacy index keeps
-- per-revision uniqueness enforced continuously with zero unguarded window.
-- Bounded and idempotent.

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE UNIQUE INDEX IF NOT EXISTS registration_launch_source_revision_idx
  ON data.registration_launch_intents (channel_id, source_message_id, selection_index, source_revision)
  WHERE state <> 'aborted';

DROP INDEX IF EXISTS data.registration_launch_source_idx;
