-- Expand-only schema for canonical short public share links (`/p/<slug>-<publicId>` and `/f/<slug>-<publicId>`).
--
-- `data.pages` and `data.channels` remain the authoritative Space-shard facts for publication,
-- `public_id`, and optional custom `public_slug`. `control.public_share_routes` is the global
-- cross-shard routing table mapping opaque 12-char base36 `public_id` to `(kind, space_id, target_id)`.

SET LOCAL lock_timeout = '5s';

ALTER TABLE data.pages
  ADD COLUMN public_id TEXT CHECK (public_id IS NULL OR public_id ~ '^[a-z0-9]{12}$');

ALTER TABLE data.pages
  ADD COLUMN public_slug TEXT CHECK (
    public_slug IS NULL OR (length(public_slug) BETWEEN 1 AND 64 AND public_slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$')
  );

ALTER TABLE data.channels
  ADD COLUMN public_id TEXT CHECK (public_id IS NULL OR public_id ~ '^[a-z0-9]{12}$');

ALTER TABLE data.channels
  ADD COLUMN public_slug TEXT CHECK (
    public_slug IS NULL OR (length(public_slug) BETWEEN 1 AND 64 AND public_slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$')
  );

CREATE TABLE control.public_share_routes (
  public_id TEXT PRIMARY KEY CHECK (public_id ~ '^[a-z0-9]{12}$'),
  kind TEXT NOT NULL CHECK (kind IN ('page', 'channel')),
  space_id TEXT NOT NULL CHECK (length(space_id) BETWEEN 1 AND 300),
  target_id TEXT NOT NULL CHECK (length(target_id) BETWEEN 1 AND 300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (kind, space_id, target_id)
);
