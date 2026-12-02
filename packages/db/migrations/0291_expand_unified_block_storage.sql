-- Phase 1 expand-only schema for unified block storage (page:bdc4bf6c, r32).
-- Zero table rewrites, zero backfill writes, and zero reads/writes from
-- production paths in this phase.
--
-- 1. Metadata-only columns on data.messages and data.pages (zero table rewrite,
--    zero backfill). PostgreSQL 11+ fast defaults make existing rows read
--    container_kind = 'channel' and storage_mode = 'legacy' without rewriting
--    existing pages; block_kind and home_container_id remain NULL on existing
--    rows. NOT VALID checks retain `IS NULL OR ...` so explicit NULLs stay safe.
ALTER TABLE data.messages
  ADD COLUMN container_kind TEXT DEFAULT 'channel',
  ADD COLUMN block_kind TEXT,
  ADD COLUMN home_container_id TEXT;

ALTER TABLE data.messages
  ADD CONSTRAINT messages_container_kind_valid
    CHECK (container_kind IS NULL OR container_kind IN ('channel', 'page')) NOT VALID,
  ADD CONSTRAINT messages_block_kind_valid
    CHECK (block_kind IS NULL OR block_kind IN ('prose', 'heading', 'turn', 'fact', 'ask', 'command', 'program')) NOT VALID,
  ADD CONSTRAINT messages_home_container_id_bounded
    CHECK (home_container_id IS NULL OR length(home_container_id) BETWEEN 1 AND 300) NOT VALID;

ALTER TABLE data.pages
  ADD COLUMN storage_mode TEXT DEFAULT 'legacy';

ALTER TABLE data.pages
  ADD CONSTRAINT pages_storage_mode_valid
    CHECK (storage_mode IS NULL OR storage_mode IN ('legacy', 'blocks')) NOT VALID;

-- 2. Per-block content revisions (replaces digest-only message mutations and
--    whole-page revision duplication in Phase 2/3). Committed revisions are
--    immutable except when same-author edits within the same
--    source_execution_id (or 60s coalesce window, design §2.5) fold in place
--    into that execution's active revision row, which is the only case that
--    advances updated_at.
CREATE TABLE data.block_revisions (
  space_id TEXT NOT NULL,
  block_id TEXT NOT NULL,
  revision BIGINT NOT NULL CHECK (revision >= 1),
  kind TEXT NOT NULL CHECK (kind IN (
    'create', 'edit', 'suggestion', 'accepted', 'restore', 'recall', 'delete', 'purge'
  )),
  body TEXT,
  payload_bundle_base64 TEXT,
  content_hash TEXT NOT NULL,
  based_on_revision BIGINT CHECK (based_on_revision IS NULL OR based_on_revision >= 1),
  authors_json JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(authors_json) = 'array'),
  source_container_id TEXT,
  source_execution_id TEXT,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (space_id, block_id, revision),
  CHECK (length(space_id) BETWEEN 1 AND 300),
  CHECK (length(block_id) BETWEEN 1 AND 300),
  CHECK (length(content_hash) BETWEEN 1 AND 300),
  CHECK (body IS NULL OR octet_length(body) <= 262144),
  CHECK (source_container_id IS NULL OR length(source_container_id) BETWEEN 1 AND 300),
  CHECK (source_execution_id IS NULL OR length(source_execution_id) BETWEEN 1 AND 300),
  CHECK (updated_at >= created_at)
);

-- 3. Container-scoped block placements (one block entity may appear in multiple
--    containers without duplicating content, each with its own order & sequence).
CREATE TABLE data.container_blocks (
  space_id TEXT NOT NULL,
  container_id TEXT NOT NULL,
  block_id TEXT NOT NULL,
  container_kind TEXT NOT NULL CHECK (container_kind IN ('channel', 'page')),
  home_container_id TEXT NOT NULL,
  position TEXT COLLATE "C" NOT NULL,
  parent_block_id TEXT,
  role TEXT NOT NULL DEFAULT 'stream' CHECK (role IN ('body', 'stream', 'pinned')),
  local_sequence BIGINT NOT NULL CHECK (local_sequence >= 1),
  heading_slug TEXT,
  placed_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  removed_at TIMESTAMPTZ,
  PRIMARY KEY (space_id, container_id, block_id),
  UNIQUE (space_id, container_id, local_sequence),
  CHECK (length(space_id) BETWEEN 1 AND 300),
  CHECK (length(container_id) BETWEEN 1 AND 300),
  CHECK (length(block_id) BETWEEN 1 AND 300),
  CHECK (length(home_container_id) BETWEEN 1 AND 300),
  CHECK (length(position) BETWEEN 1 AND 512),
  CHECK (parent_block_id IS NULL OR (length(parent_block_id) BETWEEN 1 AND 300 AND parent_block_id IS DISTINCT FROM block_id)),
  CHECK (heading_slug IS NULL OR length(heading_slug) <= 200),
  CHECK (updated_at >= placed_at)
);

-- 4. Lightweight container revision manifests (preserves integer revision rN,
--    whole-document restore, and Git views without duplicating full page bodies).
CREATE TABLE data.container_revisions (
  space_id TEXT NOT NULL,
  container_id TEXT NOT NULL,
  revision BIGINT NOT NULL CHECK (revision >= 1),
  container_kind TEXT NOT NULL CHECK (container_kind IN ('channel', 'page')),
  kind TEXT NOT NULL CHECK (kind IN ('edit', 'suggestion', 'accepted', 'restore', 'purge', 'upgrade')),
  based_on_revision BIGINT CHECK (based_on_revision IS NULL OR based_on_revision >= 1),
  authors_json JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(authors_json) = 'array'),
  changed_block_ids TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(changed_block_ids) <= 2000),
  block_revisions_json JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(block_revisions_json) = 'object'),
  order_checkpoint_json JSONB CHECK (order_checkpoint_json IS NULL OR jsonb_typeof(order_checkpoint_json) = 'array'),
  created_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (space_id, container_id, revision),
  CHECK (length(space_id) BETWEEN 1 AND 300),
  CHECK (length(container_id) BETWEEN 1 AND 300)
);

-- 5. Container-scoped placement and move provenance (generalizes message_moves).
CREATE TABLE data.container_block_events (
  space_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  container_id TEXT NOT NULL,
  container_kind TEXT NOT NULL CHECK (container_kind IN ('channel', 'page')),
  block_id TEXT NOT NULL,
  event_kind TEXT NOT NULL CHECK (event_kind IN ('place', 'move', 'remove', 'revert', 'container_restore')),
  actor_kind TEXT NOT NULL CHECK (actor_kind IN ('user', 'agent', 'system')),
  actor_id TEXT NOT NULL,
  from_position TEXT,
  from_parent_block_id TEXT,
  to_position TEXT,
  to_parent_block_id TEXT,
  target_kind TEXT CHECK (target_kind IS NULL OR target_kind IN ('after', 'under', 'revert')),
  target_block_id TEXT,
  reverted_event_id TEXT,
  moved_children_json JSONB CHECK (moved_children_json IS NULL OR jsonb_typeof(moved_children_json) = 'array'),
  occurred_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (space_id, event_id),
  CHECK (length(space_id) BETWEEN 1 AND 300),
  CHECK (length(event_id) BETWEEN 1 AND 300),
  CHECK (length(container_id) BETWEEN 1 AND 300),
  CHECK (length(block_id) BETWEEN 1 AND 300),
  CHECK (length(actor_id) BETWEEN 1 AND 300),
  CHECK (from_position IS NULL OR length(from_position) BETWEEN 1 AND 512),
  CHECK (to_position IS NULL OR length(to_position) BETWEEN 1 AND 512),
  CHECK (from_parent_block_id IS NULL OR length(from_parent_block_id) BETWEEN 1 AND 300),
  CHECK (to_parent_block_id IS NULL OR length(to_parent_block_id) BETWEEN 1 AND 300),
  CHECK (target_block_id IS NULL OR length(target_block_id) BETWEEN 1 AND 300),
  CHECK (reverted_event_id IS NULL OR length(reverted_event_id) BETWEEN 1 AND 300)
);
