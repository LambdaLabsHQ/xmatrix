-- xmatrix:online-indexes
-- Online indexes for public page/flow reader Q&A listing and per-visitor rate limiting.
CREATE INDEX CONCURRENTLY public_page_comments_target_created_idx
  ON control.public_page_comments (kind, public_id, created_at DESC, comment_id DESC)
  WHERE deleted_at IS NULL;
CREATE INDEX CONCURRENTLY public_page_comments_rate_idx
  ON control.public_page_comments (kind, public_id, viewer_hash, created_at DESC);
