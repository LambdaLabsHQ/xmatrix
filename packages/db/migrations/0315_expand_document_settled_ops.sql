-- Expand-only authoritative ledger of client recovery/authored operations
-- settled atomically alongside document body + entity_version commits.
--
-- Used by Hub/Web unidirectional recovery reconciliation so a client reopening
-- a block after a dropped HTTP/CRDT receipt can authoritatively distinguish
-- already-persisted recovery ops (safe to drop from local preserved drafts)
-- from unpersisted ops (safe to unlock for re-insertion without duplication).
SET LOCAL lock_timeout = '5s';

CREATE TABLE data.document_settled_ops (
  space_id TEXT NOT NULL CHECK (length(space_id) BETWEEN 1 AND 300),
  doc_id TEXT NOT NULL CHECK (length(doc_id) BETWEEN 1 AND 300),
  op_id TEXT NOT NULL CHECK (length(op_id) BETWEEN 1 AND 200),
  outcome TEXT NOT NULL DEFAULT 'applied' CHECK (outcome IN ('applied')),
  applied_version BIGINT NOT NULL CHECK (applied_version >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (space_id, doc_id, op_id)
);
