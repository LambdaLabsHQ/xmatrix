-- xmatrix:online-indexes
-- Partial index for readable (non-activity, non-instruction, non-norn-ask,
-- non-deleted) channel messages ordered by `timeline_sequence DESC`.
-- Extends `messages_channel_readable_timeline_idx` (0288) to also exclude
-- `xmatrix.system.norn-end-wake` and `xmatrix.system.connector-receipt-wake`
-- so `UNREAD_MESSAGE_EXISTS_SQL` and `effectiveReadSequenceSql` keep answering
-- unread and read-cursor probes with an Index-Only Scan (`Heap Fetches: 0`)
-- while existing Hubs remain compatible with `messages_channel_readable_timeline_idx`.
CREATE INDEX CONCURRENTLY messages_channel_readable_timeline_v2_idx
  ON data.messages (space_id, channel_id, timeline_sequence DESC)
  WHERE deleted_at IS NULL
    AND message_kind NOT IN (
      'xmatrix.activity',
      'xmatrix.switch-continuation',
      'xmatrix.capacity-retry',
      'xmatrix.system.page-co-write',
      'xmatrix.system.norn-end-wake',
      'xmatrix.system.connector-receipt-wake',
      'xmatrix.system.control-switch'
    )
    AND message_id NOT LIKE 'norn-ask:%'
    AND message_id NOT LIKE 'norn-end:norn-ask:%';
