-- xmatrix:online-indexes
-- Online index for listing in-place comments on a Page ordered by creation time.
CREATE INDEX CONCURRENTLY page_comments_page_created_idx
  ON data.page_comments (space_id, page_id, created_at ASC, comment_id);
