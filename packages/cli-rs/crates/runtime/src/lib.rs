#![deny(warnings)]

pub(crate) trait MutexExt<T> {
    fn lock_unpoisoned(&self) -> std::sync::MutexGuard<'_, T>;
}

impl<T> MutexExt<T> for std::sync::Mutex<T> {
    fn lock_unpoisoned(&self) -> std::sync::MutexGuard<'_, T> {
        self.lock().unwrap_or_else(|poison| poison.into_inner())
    }
}

pub(crate) fn non_empty_trimmed(value: &str) -> Option<&str> {
    let trimmed = value.trim();
    (!trimmed.is_empty()).then_some(trimmed)
}

#[allow(dead_code)]
pub(crate) trait JsonExt {
    fn str_field(&self, key: &str) -> Option<&str>;
    fn trimmed_str(&self, key: &str) -> Option<&str>;
    fn first_str(&self, keys: &[&str]) -> Option<&str>;
    fn first_trimmed_str(&self, keys: &[&str]) -> Option<&str>;
    fn bool_field(&self, key: &str) -> Option<bool>;
    fn u64_field(&self, key: &str) -> Option<u64>;
    fn i64_field(&self, key: &str) -> Option<i64>;
    fn arr_field(&self, key: &str) -> Option<&[serde_json::Value]>;
    fn obj_field(&self, key: &str) -> Option<&serde_json::Map<String, serde_json::Value>>;
    fn str_at(&self, pointer: &str) -> Option<&str>;
}

impl JsonExt for serde_json::Value {
    fn str_field(&self, key: &str) -> Option<&str> {
        self.get(key).and_then(Self::as_str)
    }

    fn trimmed_str(&self, key: &str) -> Option<&str> {
        self.str_field(key).and_then(non_empty_trimmed)
    }

    fn first_str(&self, keys: &[&str]) -> Option<&str> {
        keys.iter().find_map(|k| self.str_field(k))
    }

    fn first_trimmed_str(&self, keys: &[&str]) -> Option<&str> {
        keys.iter().find_map(|k| self.trimmed_str(k))
    }

    fn bool_field(&self, key: &str) -> Option<bool> {
        self.get(key).and_then(Self::as_bool)
    }

    fn u64_field(&self, key: &str) -> Option<u64> {
        self.get(key).and_then(Self::as_u64)
    }

    fn i64_field(&self, key: &str) -> Option<i64> {
        self.get(key).and_then(Self::as_i64)
    }

    fn arr_field(&self, key: &str) -> Option<&[serde_json::Value]> {
        self.get(key).and_then(Self::as_array).map(Vec::as_slice)
    }

    fn obj_field(&self, key: &str) -> Option<&serde_json::Map<String, serde_json::Value>> {
        self.get(key).and_then(Self::as_object)
    }

    fn str_at(&self, pointer: &str) -> Option<&str> {
        self.pointer(pointer).and_then(Self::as_str)
    }
}

pub(crate) fn jsonrpc_request(
    id: impl Into<serde_json::Value>,
    method: &str,
    params: Option<serde_json::Value>,
) -> serde_json::Value {
    let mut msg = serde_json::json!({ "jsonrpc": "2.0", "id": id.into(), "method": method });
    if let Some(params) = params {
        msg["params"] = params;
    }
    msg
}

pub(crate) fn jsonrpc_notification(
    method: &str,
    params: Option<serde_json::Value>,
) -> serde_json::Value {
    let mut msg = serde_json::json!({ "jsonrpc": "2.0", "method": method });
    if let Some(params) = params {
        msg["params"] = params;
    }
    msg
}

/// Diagnostics this crate prints carry their time once the daemon asks for it
/// (`xmatrix_cli_core::daemon_log`); the name shadows the standard macro for
/// everything below.
macro_rules! eprintln {
    ($($arg:tt)*) => {
        xmatrix_cli_core::daemon_log::eprintln(format_args!($($arg)*))
    };
}

// Domain-oriented include sections (same module scope via include!).
// Self-contained helpers use mod; remaining include! peels still share crate-root scope.
mod runtime_entrypoint;
pub use runtime_entrypoint::entrypoint;
include!("runtime_process_utf8.rs");
mod runtime_utf8_shell;
pub use runtime_utf8_shell::maybe_run_utf8_shell;
include!("runtime_harness_cli.rs");
include!("runtime_agent_cli_admission.rs");
mod runtime_hub_command;
mod runtime_unknown_command;
pub use runtime_unknown_command::unknown_command_error;
#[cfg(all(unix, any(target_os = "macos", test)))]
mod runtime_daemon_log_rotation;
#[cfg(target_os = "macos")]
use runtime_daemon_log_rotation::spawn_macos_daemon_log_rotation_task;
#[cfg(any(windows, test))]
mod runtime_broker_proxy_reconnect;
#[cfg(windows)]
mod runtime_windows_run_adoption;
mod runtime_ws_json_reader;
use runtime_ws_json_reader::{
    ProviderInbox, provider_websocket_config, spawn_stdio_json_value_reader,
    spawn_ws_json_value_reader,
};
mod runtime_agent_connection_lifecycle;
use runtime_agent_connection_lifecycle::{
    emit_agent_connection_reconnected_lifecycle, next_agent_event_or_termination,
    try_handle_vendor_connection_lifecycle,
};
mod runtime_run_loop_input;
use runtime_run_loop_input::{
    ActiveTurnInterrupter, ChannelControlledRuntime, RunLoopEvents, RunLoopInput,
    SWITCH_CONTINUATION_FRAME, active_turn_interrupt_request, await_turn_with_live_sync,
    handle_active_turn_event, handle_busy_control_switch_event, reassert_busy_on_reconnect,
};
#[cfg(test)]
use runtime_run_loop_input::{await_turn_with_event_queue, await_turn_with_events};
mod runtime_goal_inbox;
use runtime_goal_inbox::{
    GOAL_INBOX_ENV, bind_goal_inbox_path, bound_goal_inbox_path, cmd_goal,
    goal_inbox_path_of_this_run, publish_bound_goal_state, spawn_goal_inbox_poller,
};
mod runtime_daemon_harness_action;
mod runtime_daemon_harness_native;
pub use runtime_daemon_harness_action::{apply_local, local_inventory};
mod runtime_daemon_codex_voice;
mod runtime_daemon_control;
mod runtime_daemon_harness_inventory;
mod runtime_daemon_harness_login;
mod runtime_daemon_harness_policy;
mod runtime_daemon_idle_sleep;
mod runtime_daemon_lease_retry;
mod runtime_machine_network;
use runtime_daemon_control::{
    DaemonControlServer, DaemonLifecycleState, DaemonRestartCommand, DaemonStateTracker,
};
use runtime_daemon_lease_retry::{
    DaemonAdmissionOutcome, classify_socket_command_admission,
    command_lease_renewal_falls_back_to_http, control_result_retry_delay,
    control_result_status_is_retryable, describe_error_chain, initial_renew_retry_delay,
};
mod runtime_channel_activity;
mod runtime_channel_history_bootstrap;
mod runtime_waiting;
use runtime_channel_activity::{ChannelActivityReporter, observe_codex_activity};
use runtime_channel_history_bootstrap::with_channel_history_bootstrap;
mod runtime_channel_history_cache;
mod runtime_daemon_command_results;
#[cfg(unix)]
mod runtime_daemon_fd_limit;
mod runtime_daemon_message_send;
use runtime_daemon_command_results::DaemonCommandResults;
mod runtime_daemon_log_excerpt;
mod runtime_daemon_quota_probe;
#[cfg(unix)]
mod runtime_daemon_socket;
mod runtime_daemon_text_task;
mod runtime_execution_outbox;
mod runtime_private_journal;
mod runtime_reply_recovery;
mod runtime_resume_input;
mod runtime_send_authorization;
mod runtime_send_journal;
mod runtime_send_recovery;
mod runtime_send_submission;
mod runtime_session_commands;
mod runtime_star;
#[cfg(windows)]
mod windows_acl;
include!("runtime_management_trust.rs");
include!("runtime_daemon_secret_trace.rs");
include!("runtime_git_branch.rs");
include!("runtime_daemon_command_lease.rs");
include!("runtime_daemon_broker_state.rs");
include!("runtime_daemon_spawn_lifecycle.rs");
include!("runtime_daemon_standby_pool.rs");
include!("runtime_daemon_spawn_state.rs");
include!("runtime_daemon_run_registry.rs");
include!("runtime_notion_migrate.rs");
include!("runtime_daemon_agent_runtime.rs");
include!("runtime_codex_app_session.rs");
include!("runtime_codex_capacity_retry.rs");
include!("runtime_codex_app_transport.rs");
include!("runtime_codex_typed_channel_controls.rs");
include!("runtime_codex_channel_delivery.rs");
mod runtime_agent_goal_status;
mod runtime_claude_messages;
mod runtime_claude_stream_io;
mod runtime_claude_stream_session;
mod runtime_claude_turn;
mod runtime_codex_turn_errors;
mod runtime_connector;
mod runtime_failure_detail;
mod runtime_first_doc_clients;
mod runtime_first_doc_gate;
mod runtime_handoff_context;
mod runtime_handoff_p2p;
mod runtime_harness_questions;
mod runtime_headless_runs;
mod runtime_live_output;
mod runtime_live_output_diff;
mod runtime_live_sync;
mod runtime_marked_reply;
mod runtime_page_co_write;
mod runtime_page_output;
mod runtime_page_stream_write;
mod runtime_presence_updates;
mod runtime_say_marker;
mod runtime_trusted_role_prompt;
mod runtime_turn_failure;
mod runtime_turn_timing;
mod runtime_usage_limit;
mod runtime_wake_metrics;
use runtime_agent_goal_status::{
    AcpGoalProfile, AntigravityTranscriptGoalWatcher, acp_goal_status_from_assistant_text,
    acp_goal_status_from_sentinel_markers, acp_goal_status_from_session_update,
    acp_goal_status_record, acp_goal_turn_input, goal_status_represents_absence,
    grok_goal_status_from_assistant_text, grok_goal_status_from_session_update,
};
use runtime_claude_messages::claude_is_tool_use_block;
use runtime_codex_turn_errors::{
    codex_app_error_is_https_fallback, codex_app_error_is_transient_transport,
    codex_app_error_message, codex_auth_failure_requires_exit, codex_reconnect_attempts,
    codex_reconnect_wait_timeout_error, codex_turn_error_message,
    codex_turn_error_requires_restart, codex_turn_error_retryable_before_start, goal_updated_at,
    send_codex_turn_failed_trace,
};
use runtime_headless_runs::{run_claude_print_external, run_headless_external};
use runtime_presence_updates::{TurnTrace, send_llm_trace, send_llm_trace_with_source};
use runtime_trusted_role_prompt::{
    ImageBlockShape, acp_trusted_rules_for, ensure_runtime_supports_trusted_role,
    grok_goal_turn_input, prompt_content_blocks, selected_runtime_supports_trusted_role,
    trusted_role_is_active,
};
use runtime_turn_failure::{
    AGENT_SIGNED_OUT_LIFECYCLE_REASON, HARNESS_UNREACHABLE_SERVICE, clear_pending_turn_failure,
    harness_network_failure, harness_signed_out_error, report_turn_failure,
    report_turn_failure_with_usage_limit, resend_pending_turn_failure,
};
use xmatrix_harness::fields::{first_f64, first_string};
use xmatrix_harness::quota::antigravity::read_antigravity_quota_usage;
use xmatrix_harness::quota::claude::record_claude_rate_limit_event;
use xmatrix_harness::quota::codex as codex_quota;
use xmatrix_harness::quota::deepseek::read_deepseek_balance_for_model;
use xmatrix_harness::quota::grok::{grok_billing_quota_usages, read_grok_build_billing_usage};
use xmatrix_harness::quota::windows::is_rate_limit_snapshot_map;
use xmatrix_harness::quota::zai::zai_monitor_quota_usages;
use xmatrix_harness::usage::has_llm_usage;
include!("runtime_quota_rate_limits.rs");
include!("runtime_external_cli_auth.rs");
include!("runtime_standby.rs");
include!("runtime_acp_session.rs");
