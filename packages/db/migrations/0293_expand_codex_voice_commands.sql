-- Full-duplex live voice over the signed-in owner's own online Machine running
-- Codex (`codex app-server` `thread/realtime/start` with WebRTC transport).
-- Old daemons do not advertise `machine_codex_voice_v1` or claim this command type.

-- Fail fast instead of queueing machine command writes behind this transaction.
SET LOCAL lock_timeout = '5s';

ALTER TABLE data.machine_daemon_commands
  DROP CONSTRAINT machine_daemon_commands_command_type_check,
  ADD CONSTRAINT machine_daemon_commands_command_type_check
    CHECK (command_type IN ('spawn','stop','cleanup','request_resolve','recover_reply','quota_probe','harness_action','worktree_action','text_task','sleep','log_excerpt','codex_voice')) NOT VALID;
