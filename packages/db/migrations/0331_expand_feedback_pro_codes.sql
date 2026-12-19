-- Existing grants are already applied. Pending codes share the same unique
-- recipient, feedback reference and daily issue limit, without a Space yet.
SET LOCAL lock_timeout = '5s';
ALTER TABLE control.billing_grants
  ADD COLUMN code_digest TEXT,
  ADD COLUMN code_issued_at TIMESTAMPTZ,
  ADD COLUMN code_sent_at TIMESTAMPTZ,
  ADD COLUMN claim_attempt UUID;
ALTER TABLE control.billing_grants ALTER COLUMN space_id DROP NOT NULL;
ALTER TABLE control.billing_grants ALTER COLUMN period_end DROP NOT NULL;
ALTER TABLE control.billing_grants ALTER COLUMN seat_quantity DROP NOT NULL;
ALTER TABLE control.billing_grants ADD CONSTRAINT billing_grants_code_state CHECK (
  (space_id IS NULL) = (period_end IS NULL)
  AND (space_id IS NOT NULL OR seat_quantity IS NULL)
  AND (seat_quantity IS NOT NULL OR (code_digest IS NOT NULL AND code_issued_at IS NOT NULL))
  AND (code_digest IS NULL OR code_digest ~ '^[0-9a-f]{64}$')
  AND (claim_attempt IS NOT NULL) = (space_id IS NOT NULL AND seat_quantity IS NULL)
) NOT VALID;
ALTER TABLE control.billing_grants VALIDATE CONSTRAINT billing_grants_code_state;
