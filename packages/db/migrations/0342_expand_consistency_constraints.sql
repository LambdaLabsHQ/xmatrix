-- Validate historical NOT VALID constraints from 0286 & 0291 online
-- (SHARE UPDATE EXCLUSIVE — does not block reads or writes in PostgreSQL 17),
-- and add additive metadata-only columns for unified block hierarchy and
-- monotonic page_links edit provenance.

ALTER TABLE data.messages VALIDATE CONSTRAINT messages_position_bounded;
ALTER TABLE data.messages VALIDATE CONSTRAINT messages_parent_message_id_bounded;
ALTER TABLE data.messages VALIDATE CONSTRAINT messages_parent_not_self;
ALTER TABLE data.messages VALIDATE CONSTRAINT messages_container_kind_valid;
ALTER TABLE data.messages VALIDATE CONSTRAINT messages_block_kind_valid;
ALTER TABLE data.messages VALIDATE CONSTRAINT messages_home_container_id_bounded;
ALTER TABLE data.pages VALIDATE CONSTRAINT pages_storage_mode_valid;

ALTER TABLE data.channel_document_blocks
  ADD COLUMN IF NOT EXISTS parent_block_id TEXT;

ALTER TABLE data.page_links
  ADD COLUMN IF NOT EXISTS last_edited_at TIMESTAMPTZ;
