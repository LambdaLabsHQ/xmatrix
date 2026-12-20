-- Expand-only sitemap metadata on `control.public_share_routes`.
-- Tracks only currently published, open public share routes so `/api/public/sitemap`
-- can enumerate public Pages and Flows across shards in one bounded control-plane query
-- while failing closed whenever a document is unpublished, restricted, or deleted.

SET LOCAL lock_timeout = '5s';

ALTER TABLE control.public_share_routes
  ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS canonical_segment TEXT,
  ADD COLUMN IF NOT EXISTS content_updated_at TIMESTAMPTZ;

ALTER TABLE control.public_share_routes
  ADD CONSTRAINT public_share_routes_canonical_segment_check CHECK (
    canonical_segment IS NULL
    OR (
      length(canonical_segment) BETWEEN 12 AND 80
      AND canonical_segment ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
    )
  ) NOT VALID;

ALTER TABLE control.public_share_routes
  VALIDATE CONSTRAINT public_share_routes_canonical_segment_check;
