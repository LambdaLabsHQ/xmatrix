-- Only an approval made on a verified card while its Run is resting may
-- follow the next automatic wake. Existing grants remain Run-local.
SET LOCAL lock_timeout = '5s';
ALTER TABLE data.run_secret_approvals
  ADD COLUMN IF NOT EXISTS pending_wake BOOLEAN;
