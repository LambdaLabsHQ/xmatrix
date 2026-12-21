-- xmatrix:online-indexes
CREATE INDEX CONCURRENTLY document_comments_cross_source_pages_idx
  ON data.document_comments USING gin (restricted_page_ids) WHERE cross_source;
