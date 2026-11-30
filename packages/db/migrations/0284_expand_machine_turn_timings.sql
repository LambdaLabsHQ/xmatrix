-- How long a Machine's Runs take per turn. A Run wrapper reports each finished
-- turn's durations and counts: when the first model output arrived, how long
-- the turn and its tool calls took, how many model requests and output tokens.
-- Routing compares Machines running the same harness, model and effort, so
-- those three name the row; no message, Channel, Space or Run is recorded.
-- Rows are kept for 30 days; Hub maintenance prunes them.

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '25s';

CREATE TABLE data.machine_turn_timings (
  owner_user_id TEXT NOT NULL,
  machine_id TEXT NOT NULL,
  harness TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL,
  model TEXT NOT NULL DEFAULT '',
  effort TEXT NOT NULL DEFAULT '',
  turn_ms INTEGER NOT NULL CHECK (turn_ms >= 0),
  first_output_ms INTEGER CHECK (first_output_ms BETWEEN 0 AND turn_ms),
  tool_ms INTEGER CHECK (tool_ms BETWEEN 0 AND turn_ms),
  api_ms INTEGER CHECK (api_ms >= 0),
  model_requests INTEGER CHECK (model_requests >= 1),
  output_tokens BIGINT CHECK (output_tokens >= 0),
  PRIMARY KEY (owner_user_id, machine_id, harness, started_at),
  CHECK (length(owner_user_id) BETWEEN 1 AND 300),
  CHECK (length(machine_id) BETWEEN 1 AND 160),
  CHECK (length(harness) BETWEEN 1 AND 80),
  CHECK (length(model) <= 200),
  CHECK (length(effort) <= 40)
);

-- Retention deletes by age across all Machines.
CREATE INDEX machine_turn_timings_started_idx
  ON data.machine_turn_timings (started_at);

CREATE TRIGGER account_fence BEFORE INSERT ON data.machine_turn_timings FOR EACH ROW
  EXECUTE FUNCTION data.fence_deleted_account_insert('owner_user_id','committed-only');
