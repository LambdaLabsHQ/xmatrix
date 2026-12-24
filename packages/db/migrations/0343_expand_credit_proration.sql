-- Expand-only migration: store per-month mid-cycle seat-increase proration
-- withholdings on `data.space_credit_state` so adding seats mid-month grants
-- credits proportional to the remaining UTC calendar month and automatically
-- restores the full seat allowance on the next UTC month rollover.
SET LOCAL lock_timeout = '5s';

ALTER TABLE data.space_credit_state
  ADD COLUMN IF NOT EXISTS included_proration_withheld BIGINT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS grace_proration_withheld BIGINT DEFAULT 0;

ALTER TABLE data.space_credit_state
  ADD CONSTRAINT space_credit_state_included_proration_withheld_check
    CHECK (included_proration_withheld IS NULL OR included_proration_withheld >= 0) NOT VALID;

ALTER TABLE data.space_credit_state
  ADD CONSTRAINT space_credit_state_grace_proration_withheld_check
    CHECK (grace_proration_withheld IS NULL OR grace_proration_withheld >= 0) NOT VALID;

ALTER TABLE data.space_credit_state
  VALIDATE CONSTRAINT space_credit_state_included_proration_withheld_check;

ALTER TABLE data.space_credit_state
  VALIDATE CONSTRAINT space_credit_state_grace_proration_withheld_check;
