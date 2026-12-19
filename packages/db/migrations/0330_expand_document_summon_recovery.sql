-- Keep the routing result across a worker exit before publication. An
-- offline preview has no execution authority and a bounded retry window.
SET LOCAL lock_timeout = '5s';
ALTER TABLE data.first_message_launch_choices
  ADD COLUMN routed_declaration TEXT,
  ADD COLUMN preview_until TIMESTAMPTZ,
  ADD COLUMN preview_machines JSONB;
