-- xmatrix:online-indexes
-- Partial index for readable (non-activity, non-instruction, non-norn-ask,
-- non-deleted) channel messages ordered by `timeline_sequence DESC`.
-- Matches `UNREAD_MESSAGE_EXISTS_SQL` (`channel_catalog_counts_v15`,
-- `channel_catalog_page_*_unread_*`) and `effectiveReadSequenceSql`
-- (`channel_catalog_page_*`, `channel_catalog_resolve_*`) verbatim so
-- PostgreSQL answers unread and read-cursor checks with an Index-Only Scan
-- (`Heap Fetches: 0`) instead of fetching historical `xmatrix.activity` /
-- instruction rows from the `data.messages` heap (XMATRIX-HUB-F5,
-- XMATRIX-HUB-F8).
CREATE INDEX CONCURRENTLY messages_channel_readable_timeline_idx
  ON data.messages (space_id, channel_id, timeline_sequence DESC)
  WHERE deleted_at IS NULL
    AND message_kind NOT IN (
      'xmatrix.activity',
      'xmatrix.switch-continuation',
      'xmatrix.capacity-retry',
      'xmatrix.system.page-co-write',
      'xmatrix.system.control-switch'
    )
    AND message_id NOT LIKE 'norn-ask:%'
    AND message_id NOT LIKE 'norn-end:norn-ask:%';
