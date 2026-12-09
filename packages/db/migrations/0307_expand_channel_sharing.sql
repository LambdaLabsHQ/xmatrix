-- Flow sharing, public publication, external guests, and Agent suggest-only mode (M3B).
--
-- Mirrors `0103_expand_public_pages.sql` and `0285_expand_page_guests.sql` so Flows
-- share the same sharing, guest access, public read-only link (`/f/<space>/<channel>`),
-- and Agent suggest-only governance semantics as Memory Pages.

-- Fail fast instead of queueing Runtime traffic behind this transaction.
SET LOCAL lock_timeout = '5s';

ALTER TABLE data.channels ADD COLUMN published_at TIMESTAMPTZ;
ALTER TABLE data.channels ADD COLUMN agent_suggest_only BOOLEAN DEFAULT FALSE;

CREATE TABLE data.channel_guests (
  space_id TEXT NOT NULL CHECK (length(space_id) BETWEEN 1 AND 300),
  channel_id TEXT NOT NULL CHECK (length(channel_id) BETWEEN 1 AND 300),
  email TEXT NOT NULL CHECK (length(email) BETWEEN 3 AND 320 AND email = lower(email)),
  invited_by_user_id TEXT NOT NULL CHECK (length(invited_by_user_id) BETWEEN 1 AND 300),
  created_at TIMESTAMPTZ NOT NULL,
  opened_at TIMESTAMPTZ,
  PRIMARY KEY (space_id, channel_id, email)
);
