-- Expand-only server-authoritative Fresh Ink read watermark on `data.delivery_cursors`.
--
-- Tracks per-(user, channel) multi-device Fresh Ink read state:
-- - `fresh_ink_seen_at`: monotonic server TIMESTAMPTZ of the newest Fresh Ink
--   update acknowledged across any device (NULL on pre-existing rows falls back
--   to `updated_at`, so existing users never see false-positive history flags).
-- - `fresh_ink_seen_blocks`: bounded JSONB map `{ [blockId]: changeAtIso }` for
--   out-of-order single-block "已读" acknowledgements ahead of `fresh_ink_seen_at`,
--   automatically pruned whenever entries fall at or below `fresh_ink_seen_at`.
--
-- PostgreSQL 11+ nullable fast-default + NOT VALID check: zero table rewrite,
-- zero backfill writes, fully compatible with rolling Hub deploys.

SET LOCAL lock_timeout = '5s';

ALTER TABLE data.delivery_cursors
  ADD COLUMN fresh_ink_seen_at TIMESTAMPTZ,
  ADD COLUMN fresh_ink_seen_blocks JSONB DEFAULT '{}'::jsonb;

ALTER TABLE data.delivery_cursors
  ADD CONSTRAINT delivery_cursors_fresh_ink_seen_blocks_object
    CHECK (fresh_ink_seen_blocks IS NULL OR jsonb_typeof(fresh_ink_seen_blocks) = 'object') NOT VALID;
