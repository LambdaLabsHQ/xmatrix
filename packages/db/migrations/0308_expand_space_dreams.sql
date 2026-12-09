-- Expand-only table for Space-level Memory Dream consolidation runs and reports.
-- Records periodic and manual Memory -> Memory tree consolidation snapshots,
-- deterministic entropy metrics, structured findings, actionable proposals,
-- and per-proposal resolution receipts.
SET LOCAL lock_timeout = '5s';

CREATE TABLE data.space_dreams (
  space_id TEXT NOT NULL CHECK (length(space_id) BETWEEN 1 AND 300),
  dream_id TEXT NOT NULL CHECK (length(dream_id) BETWEEN 1 AND 120),
  scope TEXT NOT NULL CHECK (length(scope) BETWEEN 1 AND 320),
  state TEXT NOT NULL CHECK (state IN ('running', 'done', 'failed')),
  trigger_kind TEXT NOT NULL CHECK (trigger_kind IN ('scheduled', 'manual')),
  requested_by_user_id TEXT NOT NULL CHECK (length(requested_by_user_id) BETWEEN 1 AND 300),
  tree_hash TEXT NOT NULL CHECK (tree_hash ~ '^[0-9a-f]{64}$'),
  page_count INTEGER NOT NULL DEFAULT 0 CHECK (page_count >= 0),
  metrics_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  report_json JSONB,
  proposal_states_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  error_text TEXT CHECK (error_text IS NULL OR length(error_text) <= 500),
  started_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (space_id, dream_id),
  CHECK ((state = 'done') = (report_json IS NOT NULL))
);
