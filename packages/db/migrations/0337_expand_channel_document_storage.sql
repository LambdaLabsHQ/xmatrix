-- Expand-only unified document storage tables for Channel/Flow documents:
--   1. data.channel_documents: authoritative per-channel document head metadata
--   2. data.channel_document_blocks: document-first content blocks mirrored atomically
--      from unified document writes (zero bulk backfill; legacy rows read seamlessly)
--   3. data.document_comments: first-class single-source & cross-source (Flow <-> Page)
--      comments isolated from data.messages.annotations_json so restricted Page excerpts
--      can never leak to unauthorized Channel readers.

SET LOCAL lock_timeout = '5s';

CREATE TABLE data.channel_documents (
  space_id TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  content_revision BIGINT NOT NULL DEFAULT 0 CHECK (content_revision >= 0),
  storage_mode TEXT NOT NULL DEFAULT 'hybrid' CHECK (storage_mode IN ('hybrid', 'document')),
  cutover_revision BIGINT CHECK (cutover_revision IS NULL OR cutover_revision >= 0),
  cutover_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (space_id, channel_id),
  CHECK (length(space_id) BETWEEN 1 AND 300),
  CHECK (length(channel_id) BETWEEN 1 AND 300)
);

CREATE TABLE data.channel_document_blocks (
  space_id TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  block_id TEXT NOT NULL,
  position TEXT NOT NULL,
  legacy_sequence BIGINT CHECK (legacy_sequence IS NULL OR legacy_sequence >= 1),
  block_kind TEXT NOT NULL DEFAULT 'prose',
  body TEXT NOT NULL DEFAULT '',
  entity_version BIGINT NOT NULL CHECK (entity_version >= 1),
  author_kind TEXT NOT NULL CHECK (author_kind IN ('user', 'agent', 'app', 'system')),
  author_id TEXT NOT NULL,
  attachments_json JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(attachments_json) = 'array'),
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata_json) = 'object'),
  media_refs_json JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(media_refs_json) = 'array'),
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (space_id, channel_id, block_id),
  CHECK (length(space_id) BETWEEN 1 AND 300),
  CHECK (length(channel_id) BETWEEN 1 AND 300),
  CHECK (length(block_id) BETWEEN 1 AND 300),
  CHECK (length(position) BETWEEN 1 AND 256),
  CHECK (length(block_kind) BETWEEN 1 AND 80),
  CHECK (length(author_id) BETWEEN 1 AND 300),
  CHECK (updated_at >= created_at)
);

CREATE TABLE data.document_comments (
  space_id TEXT NOT NULL,
  comment_id TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  anchor_block_id TEXT,
  end_block_id TEXT,
  cross_source BOOLEAN NOT NULL DEFAULT FALSE,
  source_spans_json JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(source_spans_json) = 'array'),
  restricted_page_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  payload_json JSONB NOT NULL CHECK (jsonb_typeof(payload_json) = 'object'),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolving', 'resolved')),
  author_user_id TEXT NOT NULL,
  author_label TEXT NOT NULL,
  version BIGINT NOT NULL CHECK (version >= 1),
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (space_id, comment_id),
  CHECK (length(space_id) BETWEEN 1 AND 300),
  CHECK (length(comment_id) BETWEEN 1 AND 300),
  CHECK (length(channel_id) BETWEEN 1 AND 300),
  CHECK (anchor_block_id IS NULL OR length(anchor_block_id) BETWEEN 1 AND 300),
  CHECK (end_block_id IS NULL OR length(end_block_id) BETWEEN 1 AND 300),
  CHECK (length(author_user_id) BETWEEN 1 AND 300),
  CHECK (length(author_label) BETWEEN 1 AND 300),
  CHECK (pg_column_size(payload_json) <= 262144),
  CHECK (updated_at >= created_at)
);
