-- Expand-only nullable commit-time Agent Channel cursor anchor on `data.page_revisions`.
--
-- Records `{ blockId, charOffset?, paragraphExcerpt? }` when an Agent commits a page edit
-- from a Flow so unreferenced `PageEditCards` can attach beneath the paragraph where the
-- Agent's cursor rested instead of falling back to the message footer.
--
-- PostgreSQL 11+ nullable column + NOT VALID check: zero table rewrite, zero backfill.

SET LOCAL lock_timeout = '5s';

ALTER TABLE data.page_revisions
  ADD COLUMN IF NOT EXISTS cursor_anchor_json JSONB;

ALTER TABLE data.page_revisions
  ADD CONSTRAINT page_revisions_cursor_anchor_object
    CHECK (cursor_anchor_json IS NULL OR jsonb_typeof(cursor_anchor_json) = 'object') NOT VALID;
