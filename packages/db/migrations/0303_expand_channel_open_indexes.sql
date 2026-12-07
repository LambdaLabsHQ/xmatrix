-- xmatrix:online-indexes
-- Online indexes for hot channel-open, instance presence, agent launch stop-receipt,
-- Norn holder/page, and page-link/comment read paths.
CREATE INDEX CONCURRENTLY instances_live_channel_idx
  ON data.instances (channel_id, channel_instance_id, instance_id)
  WHERE status IN ('online', 'busy', 'idle');
CREATE INDEX CONCURRENTLY instances_resting_v2_channel_idx
  ON data.instances (channel_id, updated_at DESC, instance_id)
  WHERE status = 'offline' AND rest_state IN ('sleeping', 'interrupted', 'wake_failed');
CREATE INDEX CONCURRENTLY agent_launches_in_flight_instance_idx
  ON data.agent_launches (instance_id)
  WHERE state IN ('prepared', 'queued', 'admitted', 'spawned') AND instance_id IS NOT NULL;
CREATE INDEX CONCURRENTLY runs_channel_stop_request_idx
  ON data.runs (channel_id, (metadata_json->'stopRequest'->>'sourceMessageId'), updated_at, run_id)
  WHERE metadata_json ? 'stopRequest';
CREATE INDEX CONCURRENTLY norn_requests_holder_open_idx
  ON data.norn_requests (space_id, holder_user_id, delivered_at DESC, request_id DESC)
  WHERE settled_at IS NULL AND delivered_at IS NOT NULL;
CREATE INDEX CONCURRENTLY norn_programs_space_page_idx
  ON data.norn_programs (space_id, page_id, page_name, created_at DESC)
  WHERE page_id IS NOT NULL;
CREATE INDEX CONCURRENTLY page_links_conversation_seen_idx
  ON data.page_links (space_id, conversation_id, last_seen_at DESC, link_id)
  WHERE conversation_id IS NOT NULL;
CREATE INDEX CONCURRENTLY page_comments_page_open_created_idx
  ON data.page_comments (space_id, page_id, created_at ASC, comment_id)
  WHERE status <> 'resolved';
