-- Expand-only table for durable Memory cursor trail events.
-- Records every authorized Agent (and inline Human) read/edit cursor visit to a Page
-- or section from a Flow conversation so Flow Memory windows project directly from
-- cursor semantics instead of heuristic link/timestamp guesses.
CREATE TABLE data.page_cursor_trail (
  space_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  page_id TEXT NOT NULL,
  block_id TEXT NOT NULL DEFAULT '',
  actor_kind TEXT NOT NULL CHECK (actor_kind IN ('agent', 'user')),
  actor_id TEXT NOT NULL,
  actor_name TEXT NOT NULL DEFAULT '',
  verb TEXT NOT NULL CHECK (verb IN ('reading', 'editing')),
  scope TEXT NOT NULL CHECK (scope IN ('section', 'full', 'outline', 'changes', 'search', 'block', 'injected')),
  revision BIGINT,
  base_revision BIGINT,
  char_offset INTEGER,
  char_end INTEGER,
  focus_text TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (space_id, event_id),
  CHECK (length(space_id) BETWEEN 1 AND 300),
  CHECK (length(event_id) BETWEEN 1 AND 300),
  CHECK (length(conversation_id) BETWEEN 1 AND 300),
  CHECK (length(page_id) BETWEEN 1 AND 300),
  CHECK (length(block_id) <= 300),
  CHECK (length(actor_id) BETWEEN 1 AND 300),
  CHECK (length(actor_name) <= 200),
  CHECK (revision IS NULL OR revision >= 1),
  CHECK (base_revision IS NULL OR base_revision >= 0),
  CHECK (char_offset IS NULL OR (char_offset >= 0 AND char_offset <= 10000000)),
  CHECK (char_end IS NULL OR (char_end >= 0 AND char_end <= 10000000 AND (char_offset IS NULL OR char_end >= char_offset))),
  CHECK (focus_text IS NULL OR length(focus_text) <= 500)
);
