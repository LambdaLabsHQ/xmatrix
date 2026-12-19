-- Campaign tags and paid-click ad network on a new account's signup source
-- (packages/protocol/src/signup-source.ts). Expand-only and nullable:
-- never stores raw per-click IDs (`twclid` / `gclid`), only the ad network.
SET LOCAL lock_timeout = '5s';
ALTER TABLE control.auth_users
  ADD COLUMN signup_source_utm_source TEXT,
  ADD COLUMN signup_source_utm_medium TEXT,
  ADD COLUMN signup_source_utm_campaign TEXT,
  ADD COLUMN signup_source_utm_content TEXT,
  ADD COLUMN signup_source_paid_click TEXT;

ALTER TABLE control.auth_users ADD CONSTRAINT auth_users_signup_source_campaign_check CHECK (
  (signup_source_utm_source IS NULL OR signup_source_utm_source ~ '^[a-z0-9._-]{1,64}$')
  AND (signup_source_utm_medium IS NULL OR signup_source_utm_medium ~ '^[a-z0-9._-]{1,64}$')
  AND (signup_source_utm_campaign IS NULL OR signup_source_utm_campaign ~ '^[a-z0-9._-]{1,64}$')
  AND (signup_source_utm_content IS NULL OR signup_source_utm_content ~ '^[a-z0-9._-]{1,64}$')
  AND (signup_source_paid_click IS NULL OR signup_source_paid_click IN ('x', 'google'))
) NOT VALID;
ALTER TABLE control.auth_users VALIDATE CONSTRAINT auth_users_signup_source_campaign_check;
