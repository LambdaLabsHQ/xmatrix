-- Per-account monthly Free Collaboration Credits (docs/design/agent-credits.md):
-- Every account receives a monthly UTC allowance shared across all Free Spaces
-- owned by that account (`owner_user_id`). Deleting or creating a Free Space
-- never resets or replenishes the owner's monthly usage. A write in a new UTC
-- month resets `credits_used` atomically in the admission upsert.
--
-- Page edits by the same author on the same page within a 10-minute window in
-- the same UTC month coalesce into a single Collaboration Credit via
-- `data.free_page_edit_sessions`.
--
-- Existing `data.space_billing_usage` stays untouched so older Hubs continue
-- serving cleanly during zero-downtime rolling deploys.

CREATE TABLE data.account_free_credit_state (
  owner_user_id TEXT PRIMARY KEY CHECK (length(owner_user_id) BETWEEN 1 AND 300),
  period_start DATE NOT NULL,
  credits_used BIGINT NOT NULL DEFAULT 0 CHECK (credits_used >= 0),
  version BIGINT NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  CHECK (updated_at >= created_at)
);

CREATE TABLE data.free_page_edit_sessions (
  space_id TEXT NOT NULL CHECK (length(space_id) BETWEEN 1 AND 300),
  page_id TEXT NOT NULL CHECK (length(page_id) BETWEEN 1 AND 300),
  author_kind TEXT NOT NULL CHECK (author_kind IN ('user','agent')),
  owner_user_id TEXT NOT NULL CHECK (length(owner_user_id) <= 300),
  author_name TEXT NOT NULL CHECK (length(author_name) <= 200),
  period_start DATE NOT NULL,
  session_started_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (space_id, page_id, author_kind, owner_user_id, author_name),
  CHECK (updated_at >= session_started_at)
);
