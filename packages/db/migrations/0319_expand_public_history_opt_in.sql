-- Expand-only schema for explicit author opt-in public version history on Pages and Flows.
-- Default is FALSE (and NULL is treated identically as FALSE): public readers only see the live
-- current document unless the author explicitly opts in after confirming the disclosure risk.
-- Any publication interruption (unpublishing, restricting the Page/Flow, restricting an ancestor
-- Page, or moving under a restricted parent) resets `public_history_enabled` to FALSE.

SET LOCAL lock_timeout = '5s';

ALTER TABLE data.pages
  ADD COLUMN IF NOT EXISTS public_history_enabled BOOLEAN DEFAULT FALSE;

ALTER TABLE data.channels
  ADD COLUMN IF NOT EXISTS public_history_enabled BOOLEAN DEFAULT FALSE;
