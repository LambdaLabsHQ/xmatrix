-- xmatrix:online-indexes
-- Online indexes for `data.page_cursor_trail` conversation and page queries.
CREATE INDEX CONCURRENTLY page_cursor_trail_conversation_time_idx
  ON data.page_cursor_trail (space_id, conversation_id, created_at DESC, event_id);
CREATE INDEX CONCURRENTLY page_cursor_trail_page_time_idx
  ON data.page_cursor_trail (space_id, page_id, created_at DESC, event_id);
