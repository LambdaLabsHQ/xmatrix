-- Expand-only table for in-place Page comments (`data.page_comments`),
-- allowing readers and editors to annotate passages directly on a Page
-- without secretly creating a Channel. Promoting a comment into a Channel
-- is an explicit user action recorded in `promoted_conversation_id`.
CREATE TABLE data.page_comments (
  space_id TEXT NOT NULL,
  page_id TEXT NOT NULL,
  comment_id TEXT NOT NULL,
  block_id TEXT NOT NULL DEFAULT '',
  anchor_json JSONB,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolving', 'resolved')),
  author_kind TEXT NOT NULL DEFAULT 'user' CHECK (author_kind IN ('user', 'agent')),
  author_id TEXT NOT NULL,
  author_label TEXT NOT NULL,
  replies_json JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(replies_json) = 'array'),
  promoted_conversation_id TEXT,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  resolved_at TIMESTAMPTZ,
  resolved_by TEXT,
  PRIMARY KEY (space_id, page_id, comment_id),
  CHECK (length(space_id) BETWEEN 1 AND 300),
  CHECK (length(page_id) BETWEEN 1 AND 300),
  CHECK (length(comment_id) BETWEEN 1 AND 300),
  CHECK (length(block_id) <= 200),
  CHECK (length(body) BETWEEN 1 AND 16000),
  CHECK (length(author_id) BETWEEN 1 AND 300),
  CHECK (length(author_label) BETWEEN 1 AND 200),
  CHECK (promoted_conversation_id IS NULL OR length(promoted_conversation_id) BETWEEN 1 AND 300),
  CHECK (pg_column_size(replies_json) <= 262144),
  CHECK (updated_at >= created_at)
);
