-- An account's preselected Codex live voice name (optional; NULL uses Codex's default voice).
-- Expand only and nullable: readers before or without a choice pass no voice override.
-- Erased with the account row.
SET LOCAL lock_timeout = '5s';

ALTER TABLE control.auth_users ADD COLUMN codex_voice_preference TEXT
  CHECK (codex_voice_preference IS NULL OR codex_voice_preference ~ '^[a-z][a-z0-9_-]{0,31}$');
