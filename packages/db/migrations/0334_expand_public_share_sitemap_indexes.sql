-- xmatrix:online-indexes
-- Online partial index for `/api/public/sitemap` listing published public share routes.
CREATE INDEX CONCURRENTLY public_share_routes_sitemap_idx
  ON control.public_share_routes (content_updated_at DESC, public_id ASC)
  WHERE published_at IS NOT NULL AND canonical_segment IS NOT NULL;
