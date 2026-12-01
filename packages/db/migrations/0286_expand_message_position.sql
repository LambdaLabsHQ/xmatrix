-- Block positioning for channel messages (docs/design: document-order blocks).
-- Both columns are nullable so this expand migration is metadata-only: zero
-- table rewrite, zero existing row updates, and legacy clients see the exact
-- same sequence order. A NULL position represents an unpositioned tail append
-- whose effective sort key is `lpad(timeline_sequence::text, 19, '0')`.
ALTER TABLE data.messages
  ADD COLUMN position TEXT COLLATE "C",
  ADD COLUMN parent_message_id TEXT;

ALTER TABLE data.messages
  ADD CONSTRAINT messages_position_bounded
    CHECK (position IS NULL OR length(position) BETWEEN 1 AND 512) NOT VALID,
  ADD CONSTRAINT messages_parent_message_id_bounded
    CHECK (parent_message_id IS NULL OR length(parent_message_id) BETWEEN 1 AND 300) NOT VALID,
  ADD CONSTRAINT messages_parent_not_self
    CHECK (parent_message_id IS DISTINCT FROM message_id) NOT VALID;
