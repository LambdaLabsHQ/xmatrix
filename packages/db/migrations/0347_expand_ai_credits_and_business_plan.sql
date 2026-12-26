-- Notion-aligned dual-pool AI Credits ledger & Business plan support (strict expand-only):
-- 1. Add nullable `plan_tier` column to `data.space_billing_subscriptions` and
--    `data.space_billing_checkout_intents` allowing `'pro'` or `'business'` while
--    preserving legacy `plan = 'pro'` for zero-downtime rolling-deploy compatibility.
-- 2. Account-level lifetime one-time Auto trial credits (`data.account_ai_trial_state`)
--    keyed by `owner_user_id` so recreating Free/Pro Spaces never resets trial allowance.
-- 3. Space-level Business dual-pool state (`data.space_ai_credit_state`):
--    monthly UTC Standard (Auto) & Select usage, monthly-reset shared pack balance
--    ($10/1k), and non-expiring shared pack balance ($13/1k).
-- 4. Atomic idempotent per-task reservations (`data.space_ai_credit_reservations`)
--    recording exact pool debit split for formally verified reverse-waterfall refunds.
-- 5. Space-shared AI credit pack purchases & permanent receipts
--    (`data.space_ai_credit_pack_purchases`) supporting both monthly and permanent packs.
SET LOCAL lock_timeout = '5s';

ALTER TABLE data.space_billing_subscriptions
  ADD COLUMN IF NOT EXISTS plan_tier TEXT;

ALTER TABLE data.space_billing_subscriptions
  ADD CONSTRAINT space_billing_subscriptions_plan_tier_check
    CHECK (plan_tier IS NULL OR plan_tier IN ('pro', 'business')) NOT VALID;

ALTER TABLE data.space_billing_subscriptions
  VALIDATE CONSTRAINT space_billing_subscriptions_plan_tier_check;

ALTER TABLE data.space_billing_checkout_intents
  ADD COLUMN IF NOT EXISTS plan_tier TEXT;

ALTER TABLE data.space_billing_checkout_intents
  ADD CONSTRAINT space_billing_checkout_intents_plan_tier_check
    CHECK (plan_tier IS NULL OR plan_tier IN ('pro', 'business')) NOT VALID;

ALTER TABLE data.space_billing_checkout_intents
  VALIDATE CONSTRAINT space_billing_checkout_intents_plan_tier_check;

CREATE TABLE data.account_ai_trial_state (
  owner_user_id TEXT PRIMARY KEY CHECK (length(owner_user_id) BETWEEN 1 AND 300),
  trial_limit BIGINT NOT NULL DEFAULT 50 CHECK (trial_limit >= 0),
  credits_used BIGINT NOT NULL DEFAULT 0 CHECK (credits_used >= 0),
  version BIGINT NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  CHECK (updated_at >= created_at)
);

CREATE TABLE data.space_ai_credit_state (
  space_id TEXT PRIMARY KEY CHECK (length(space_id) BETWEEN 1 AND 300),
  period_start DATE NOT NULL,
  standard_used BIGINT NOT NULL DEFAULT 0 CHECK (standard_used >= 0),
  select_used BIGINT NOT NULL DEFAULT 0 CHECK (select_used >= 0),
  monthly_pack_balance BIGINT NOT NULL DEFAULT 0 CHECK (monthly_pack_balance >= 0),
  monthly_pack_used BIGINT NOT NULL DEFAULT 0 CHECK (monthly_pack_used >= 0),
  permanent_pack_balance BIGINT NOT NULL DEFAULT 0 CHECK (permanent_pack_balance >= 0),
  permanent_pack_used BIGINT NOT NULL DEFAULT 0 CHECK (permanent_pack_used >= 0),
  version BIGINT NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  CHECK (updated_at >= created_at)
);

CREATE TABLE data.space_ai_credit_reservations (
  reservation_id TEXT PRIMARY KEY CHECK (length(reservation_id) BETWEEN 1 AND 300),
  space_id TEXT NOT NULL CHECK (length(space_id) BETWEEN 1 AND 300),
  command_id TEXT NOT NULL CHECK (length(command_id) BETWEEN 1 AND 300),
  request_id TEXT NOT NULL CHECK (length(request_id) BETWEEN 1 AND 300),
  owner_user_id TEXT NOT NULL CHECK (length(owner_user_id) BETWEEN 1 AND 300),
  actor_user_id TEXT NOT NULL CHECK (length(actor_user_id) BETWEEN 1 AND 300),
  plan TEXT NOT NULL CHECK (plan IN ('free', 'pro', 'business')),
  tier TEXT NOT NULL CHECK (tier IN ('auto', 'select')),
  pool TEXT NOT NULL CHECK (pool IN ('trial', 'standard', 'select', 'space_shared')),
  period_start DATE NOT NULL,
  reserved_credits BIGINT NOT NULL CHECK (reserved_credits > 0),
  max_task_cap_credits BIGINT NOT NULL CHECK (max_task_cap_credits > 0 AND reserved_credits <= max_task_cap_credits),
  from_trial BIGINT NOT NULL DEFAULT 0 CHECK (from_trial >= 0),
  from_included BIGINT NOT NULL DEFAULT 0 CHECK (from_included >= 0),
  from_monthly_pack BIGINT NOT NULL DEFAULT 0 CHECK (from_monthly_pack >= 0),
  from_permanent_pack BIGINT NOT NULL DEFAULT 0 CHECK (from_permanent_pack >= 0),
  status TEXT NOT NULL CHECK (status IN ('reserved', 'settled')),
  outcome TEXT CHECK (outcome IS NULL OR outcome IN ('completed', 'failed_refundable', 'aborted_ambiguous')),
  settled_credits BIGINT CHECK (settled_credits IS NULL OR settled_credits >= 0),
  refunded_credits BIGINT CHECK (refunded_credits IS NULL OR refunded_credits >= 0),
  expired_forfeited_refund BIGINT NOT NULL DEFAULT 0 CHECK (expired_forfeited_refund >= 0),
  created_at TIMESTAMPTZ NOT NULL,
  settled_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL,
  UNIQUE (space_id, command_id),
  CHECK (from_trial + from_included + from_monthly_pack + from_permanent_pack = reserved_credits),
  CHECK (updated_at >= created_at)
);

CREATE TABLE data.space_ai_credit_pack_purchases (
  purchase_id TEXT PRIMARY KEY CHECK (length(purchase_id) BETWEEN 1 AND 300),
  space_id TEXT NOT NULL CHECK (length(space_id) BETWEEN 1 AND 300),
  owner_user_id TEXT NOT NULL CHECK (length(owner_user_id) BETWEEN 1 AND 300),
  command_id TEXT NOT NULL CHECK (length(command_id) BETWEEN 1 AND 300),
  pack_kind TEXT NOT NULL CHECK (pack_kind IN ('monthly', 'permanent')),
  credits BIGINT NOT NULL CHECK (credits > 0),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  currency TEXT NOT NULL CHECK (currency = 'usd'),
  status TEXT NOT NULL CHECK (status IN ('pending', 'created', 'completed', 'expired')),
  provider_session_id TEXT UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  UNIQUE (space_id, command_id),
  CHECK (expires_at > created_at),
  CHECK (updated_at >= created_at)
);
