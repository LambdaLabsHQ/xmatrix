// Domain-oriented include sections (same module scope via include!).
use super::agent_instance_connection::{
    AgentInstanceConnectionClient, AgentInstanceConnectionEvent,
};
#[cfg(unix)]
use super::config;
use super::error::CliError;
use super::protocol::{
    AgentInstanceServerMessage, ChannelAttachment, ChannelMessage, ChannelReplyContext,
    MessageSender, SerializedAgent,
};
use super::*;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

pub(crate) use xmatrix_test_support::crate_manifest_dir as test_manifest_dir;
pub(crate) use xmatrix_test_support::process_env_lock as test_process_env_lock;

include!("tests_daemon_session.rs");
include!("tests_secret_request_wait.rs");
include!("tests_daemon_request.rs");
include!("tests_run_loop_resume.rs");
include!("tests_channel_history_cache.rs");
include!("tests_codex_typed_channel_controls.rs");
include!("tests_codex_runtime.rs");
include!("tests_codex_thread_instructions.rs");
include!("tests_codex_capacity_retry.rs");
include!("tests_trace_history_hub.rs");
include!("tests_acp_resume.rs");
include!("tests_acp_waiting.rs");
include!("tests_harness_parameters.rs");
include!("tests_harness_command_matrix.rs");
// The fake Claude is a POSIX shell script.
#[cfg(unix)]
include!("tests_claude_stream_cli_turns.rs");
#[cfg(unix)]
include!("tests_claude_stream_subagents.rs");
#[cfg(unix)]
include!("tests_claude_stream_context_exhausted.rs");

fn test_daemon_status_marker() -> super::DaemonRunStatusMarker {
    super::DaemonRunStatusMarker::default()
}

fn test_agent_record() -> SerializedAgent {
    SerializedAgent {
        id: String::new(),
        instance_id: None,
        user_id: "user-1".to_string(),
        name: String::new(),
        agent_type: String::new(),
        lifetime: None,
        email: String::new(),
        metadata: serde_json::json!({}),
        connected_at: "2026-01-01T00:00:00.000Z".to_string(),
        last_seen_at: "2026-01-01T00:00:00.000Z".to_string(),
        status: "online".to_string(),
        avatar_url: None,
        runtime_state: None,
        model: None,
        usage: None,
        instances: None,
    }
}

#[cfg(unix)]
fn test_daemon_auth_broker() -> super::DaemonAuthBroker {
    super::DaemonAuthBroker {
        url: "http://127.0.0.1:1".to_string(),
        session_reload_capability: "reload-test".to_string(),
        capabilities: Arc::new(std::sync::Mutex::new(HashMap::new())),
        git_credentials: Arc::new(std::sync::Mutex::new(HashMap::new())),
    }
}

async fn collect_finished_test_children(
    registry: &DaemonRunRegistry,
    timeout: Duration,
    interval: Duration,
) -> Vec<super::DaemonRunExit> {
    let deadline = tokio::time::Instant::now() + timeout;
    loop {
        let exits = collect_finished_daemon_children(registry).await;
        if !exits.is_empty() || tokio::time::Instant::now() >= deadline {
            return exits;
        }
        tokio::time::sleep(interval).await;
    }
}

fn test_event_after(
    delay: Duration,
    event: AgentInstanceConnectionEvent,
    failure: &'static str,
) -> tokio::sync::mpsc::UnboundedReceiver<AgentInstanceConnectionEvent> {
    let (event_tx, event_rx) = tokio::sync::mpsc::unbounded_channel();
    tokio::spawn(async move {
        tokio::time::sleep(delay).await;
        event_tx.send(event).expect(failure);
    });
    event_rx
}

fn test_empty_daemon_run_child() -> super::DaemonRunChild {
    super::DaemonRunChild::default()
}

pub(crate) fn test_inbound_message(
    message_id: &str,
    channel_id: &str,
    body: &str,
) -> super::InboundChannelMessage {
    super::InboundChannelMessage {
        hub_prompt: None,
        entity_version: None,
        body_hash: None,
        message_id: message_id.to_string(),
        channel_id: channel_id.to_string(),
        sequence: Some(1),
        from: test_sender("Yiming Hu"),
        body: body.to_string(),
        previous_body: None,
        reply_to_message_id: None,
        after_message_id: None,
        parent_message_id: None,
        reply_to: None,
        attachments: None,
        metadata: None,
    }
}

pub(crate) fn test_empty_persisted_daemon_run() -> super::PersistedDaemonRun {
    let mut run = super::persisted_daemon_run_from_child(&test_empty_daemon_run_child());
    run.updated_at = "1".to_string();
    run
}

fn test_relay_client(url: String, name: &str, kind: &str) -> AgentInstanceConnectionClient {
    AgentInstanceConnectionClient::new(url, "token".into(), name.into(), kind.into(), None)
}

fn test_message_source(
    channel_id: &str,
    message_id: &str,
    sequence: u64,
    entity_version: u64,
    hash_char: &str,
) -> super::protocol::AgentRuntimeMessageSource {
    super::protocol::AgentRuntimeMessageSource {
        channel_id: channel_id.into(),
        message_id: message_id.into(),
        sequence,
        entity_version,
        body_hash: hash_char.repeat(64),
    }
}

fn test_spawn_wire(overrides: serde_json::Value) -> serde_json::Value {
    let mut base = serde_json::json!({
        "type": "machine_spawn_agent",
        "requestId": "command",
        "spaceId": "space",
        "channelId": "channel",
        "runId": "run",
        "instanceId": "instance",
        "identityId": "instance",
        "runtime": "codex",
        "agentName": "Agent",
        "prompt": "task",
        "workspace": {
            "ownerUserId": "owner",
            "machineId": "machine",
            "hostId": "host",
            "canonicalCwd": "/repo",
            "displayName": "Repo",
            "visibility": "private",
            "createdAt": "now",
            "updatedAt": "now",
            "lastSeenAt": "now",
        },
    });
    if let (Some(dst), Some(src)) = (base.as_object_mut(), overrides.as_object()) {
        for (k, v) in src {
            dst.insert(k.clone(), v.clone());
        }
    }
    base
}

fn test_registration_wire(
    harness: &str,
    workspaces: serde_json::Value,
    models: serde_json::Value,
) -> serde_json::Value {
    serde_json::json!({
        "schemaVersion": 1,
        "key": {
            "spaceId": "space",
            "ownerUserId": "owner",
            "machineId": "machine",
            "harness": harness,
        },
        "runId": "run",
        "instanceId": "instance",
        "allocationId": "allocation",
        "authorizationDigest": "a".repeat(64),
        "environmentVersion": 1,
        "resources": {
            "workspaces": workspaces,
            "models": models,
            "secrets": [],
            "capabilities": [],
        },
    })
}

fn assert_pending_message_front(
    pending: &VecDeque<AgentInstanceConnectionEvent>,
    expected_id: &str,
) {
    assert!(
        matches!(
            pending.front(),
            Some(AgentInstanceConnectionEvent::Server(
                AgentInstanceServerMessage::ChannelMessageReceived { message, .. }
            )) if message.message_id == expected_id
        ),
        "expected front pending message {expected_id}, got {pending:?}"
    );
}

#[path = "../../../core/tests/support/channel_fixtures.rs"]
mod channel_fixtures;
