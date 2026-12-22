//! Full-duplex Codex live voice bridge (`machine_codex_voice`): negotiates a
//! WebRTC realtime call via this Machine's local `codex app-server` using the
//! owner's signed-in ChatGPT/Codex subscription, keeps the ephemeral sideband
//! process alive for bounded context appends, and cleans it up cleanly on stop
//! or timeout.
//!
//! No credentials ever leave this machine; audio flows directly between the
//! browser and OpenAI over WebRTC.

use crate::MutexExt;
use std::collections::{HashMap, VecDeque};
use std::path::PathBuf;
use std::process::Stdio;
use std::sync::{Arc, LazyLock, Mutex};
use std::time::{Duration, Instant};

use serde_json::{Value, json};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::sync::{Notify, mpsc, oneshot};
use xmatrix_cli_core::machine_daemon_connection::{
    MachineCodexVoiceDynamicTool, MachineCodexVoiceEvent, MachineCodexVoiceInitialItem,
    MachineCodexVoiceOutcome,
};

use crate::runtime_daemon_harness_action::registry_preset;
use crate::runtime_daemon_harness_inventory::{harness_command, resolve_launcher};

const HANDSHAKE_TIMEOUT: Duration = Duration::from_secs(20);
const CONTROL_TIMEOUT: Duration = Duration::from_secs(5);
const MAX_SESSION_LIFETIME: Duration = Duration::from_secs(60 * 60);
const MAX_ERROR_CHARS: usize = 1_000;
const MAX_EVENT_TEXT_CHARS: usize = 8_000;
const MAX_EVENT_BUFFER_LEN: usize = 64;
const MAX_EVENTS_PER_POLL: usize = 32;
const MAX_PENDING_TOOL_CALLS: usize = 32;
const MAX_PENDING_SPEECH_RPCS: usize = 16;
const MAX_VOICE_CATALOG_ENTRIES: usize = 64;
const VOICE_CATALOG_CACHE_TTL: Duration = Duration::from_secs(5 * 60);
const DEFAULT_POLL_WAIT_MS: u64 = 8_000;
const MAX_POLL_WAIT_MS: u64 = 10_000;

struct CachedVoiceCatalog {
    program: PathBuf,
    fetched_at: Instant,
    voices: Vec<String>,
    default_voice: Option<String>,
}

static VOICE_CATALOG_CACHE: LazyLock<Mutex<Option<CachedVoiceCatalog>>> =
    LazyLock::new(Default::default);

pub(crate) struct CodexVoiceExecuteInput {
    pub session_id: String,
    pub action: String,
    pub sdp_offer: Option<String>,
    pub voice: Option<String>,
    pub instructions: Option<String>,
    pub brain_instructions: Option<String>,
    pub initial_items: Option<Vec<MachineCodexVoiceInitialItem>>,
    pub dynamic_tools: Option<Vec<MachineCodexVoiceDynamicTool>>,
    pub role: Option<String>,
    pub text: Option<String>,
    pub call_id: Option<String>,
    pub success: Option<bool>,
    pub after_seq: Option<u64>,
    pub wait_ms: Option<u64>,
}

enum SessionControl {
    AppendText {
        role: String,
        text: String,
        reply: oneshot::Sender<Result<(), String>>,
    },
    AppendSpeech {
        text: String,
        reply: oneshot::Sender<Result<(), String>>,
    },
    ToolResult {
        call_id: String,
        success: bool,
        text: String,
        reply: oneshot::Sender<Result<(), String>>,
    },
    Stop {
        reply: oneshot::Sender<()>,
    },
}

#[derive(Default)]
struct VoiceEventBuffer {
    next_seq: u64,
    items: VecDeque<MachineCodexVoiceEvent>,
    closed: bool,
}

impl VoiceEventBuffer {
    fn push(&mut self, kind: &str, text: String, item_id: Option<String>, tool: Option<String>) {
        let trimmed = text.trim();
        if trimmed.is_empty() {
            return;
        }
        self.next_seq = self.next_seq.saturating_add(1);
        let bounded: String = trimmed.chars().take(MAX_EVENT_TEXT_CHARS).collect();
        self.items.push_back(MachineCodexVoiceEvent {
            seq: self.next_seq,
            kind: kind.to_string(),
            text: bounded,
            item_id: item_id.and_then(|id| {
                let t = id.trim();
                (!t.is_empty()).then(|| t.chars().take(128).collect())
            }),
            tool: tool.and_then(|name| {
                let t = name.trim();
                (!t.is_empty()).then(|| t.chars().take(64).collect())
            }),
        });
        while self.items.len() > MAX_EVENT_BUFFER_LEN {
            self.items.pop_front();
        }
    }

    fn take_after(&self, after_seq: u64) -> (Vec<MachineCodexVoiceEvent>, u64, bool) {
        let batch: Vec<MachineCodexVoiceEvent> = self
            .items
            .iter()
            .filter(|ev| ev.seq > after_seq)
            .take(MAX_EVENTS_PER_POLL)
            .cloned()
            .collect();
        let next_seq = batch.last().map(|ev| ev.seq).unwrap_or(self.next_seq);
        (batch, next_seq, self.closed)
    }
}

struct ActiveVoiceSession {
    epoch: u64,
    control: mpsc::Sender<SessionControl>,
    events: Arc<Mutex<VoiceEventBuffer>>,
    notify: Arc<Notify>,
}

#[derive(Default)]
struct VoiceSessionRegistry {
    latest_start_epoch: u64,
    in_flight: HashMap<String, (u64, Arc<Notify>)>,
    active: HashMap<String, ActiveVoiceSession>,
}

impl VoiceSessionRegistry {
    /// Atomically claims the single live voice slot on this machine, cancelling
    /// any in-flight handshake and evicting any active session so two live voice
    /// connections can never coexist.
    fn begin_start(
        &mut self,
        session_id: &str,
    ) -> (u64, Arc<Notify>, Vec<Arc<Notify>>, Vec<ActiveVoiceSession>) {
        self.latest_start_epoch = self.latest_start_epoch.saturating_add(1);
        let epoch = self.latest_start_epoch;
        let to_cancel: Vec<Arc<Notify>> = self
            .in_flight
            .drain()
            .map(|(_, (_, notify))| notify)
            .collect();
        let to_stop: Vec<ActiveVoiceSession> = self.active.drain().map(|(_, entry)| entry).collect();
        for entry in &to_stop {
            {
                let mut guard = entry.events.lock_unpoisoned();
                if !guard.closed {
                    guard.closed = true;
                    guard.push(
                        "closed",
                        "Superseded by a newer Codex voice session".to_string(),
                        None,
                        None,
                    );
                }
            }
            entry.notify.notify_waiters();
        }
        let my_cancel = Arc::new(Notify::new());
        self.in_flight
            .insert(session_id.to_string(), (epoch, Arc::clone(&my_cancel)));
        (epoch, my_cancel, to_cancel, to_stop)
    }

    fn is_start_current(&self, session_id: &str, epoch: u64) -> bool {
        self.latest_start_epoch == epoch
            && self
                .in_flight
                .get(session_id)
                .is_some_and(|(stored, _)| *stored == epoch)
    }

    fn abort_start(&mut self, session_id: &str, epoch: u64) {
        if self
            .in_flight
            .get(session_id)
            .is_some_and(|(stored, _)| *stored == epoch)
        {
            self.in_flight.remove(session_id);
        }
    }

    fn commit_start(
        &mut self,
        session_id: String,
        epoch: u64,
        entry: ActiveVoiceSession,
    ) -> bool {
        if !self.is_start_current(&session_id, epoch) {
            return false;
        }
        self.in_flight.remove(&session_id);
        self.active.insert(session_id, entry);
        true
    }

    fn cancel_or_remove(
        &mut self,
        session_id: &str,
    ) -> (Option<Arc<Notify>>, Option<ActiveVoiceSession>) {
        let cancel = self.in_flight.remove(session_id).map(|(_, notify)| notify);
        let active = self.active.remove(session_id);
        if let Some(entry) = &active {
            {
                let mut guard = entry.events.lock_unpoisoned();
                if !guard.closed {
                    guard.closed = true;
                    guard.push("closed", "closed".to_string(), None, None);
                }
            }
            entry.notify.notify_waiters();
        }
        (cancel, active)
    }

    fn remove_active_if_epoch(&mut self, session_id: &str, epoch: u64) {
        if self
            .active
            .get(session_id)
            .is_some_and(|entry| entry.epoch == epoch)
        {
            self.active.remove(session_id);
        }
    }
}

static VOICE_SESSIONS: LazyLock<Mutex<VoiceSessionRegistry>> = LazyLock::new(Default::default);

fn bounded_error(message: impl AsRef<str>) -> String {
    let trimmed = message.as_ref().trim();
    if trimmed.is_empty() {
        return "Codex voice failed".to_string();
    }
    trimmed.chars().take(MAX_ERROR_CHARS).collect()
}

fn failed(session_id: &str, action: &str, message: impl AsRef<str>) -> MachineCodexVoiceOutcome {
    MachineCodexVoiceOutcome {
        session_id: session_id.to_string(),
        action: action.to_string(),
        status: "failed".to_string(),
        sdp_answer: None,
        thread_id: None,
        realtime_session_id: None,
        events: None,
        next_seq: None,
        voices: None,
        default_voice: None,
        error: Some(bounded_error(message)),
    }
}

fn is_valid_voice_name(value: &str) -> bool {
    let bytes = value.as_bytes();
    if bytes.is_empty() || bytes.len() > 32 || !bytes[0].is_ascii_lowercase() {
        return false;
    }
    bytes
        .iter()
        .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || *b == b'_' || *b == b'-')
}

/// Extracts the authoritative voice catalog for the `v3` realtime session
/// negotiated by `start_session`. Prefers explicit `v3`/`defaultV3` fields if
/// Codex adds them, and otherwise uses `v1`/`defaultV1` (the exact catalog
/// `codex app-server` validates for `version: "v3"`).
fn parse_list_voices_result(value: &Value) -> Result<(Vec<String>, Option<String>), String> {
    let voices_obj = value
        .get("voices")
        .and_then(Value::as_object)
        .ok_or_else(|| "codex app-server returned an unexpected listVoices payload".to_string())?;
    let (list_key, default_key) = if voices_obj.contains_key("v3") {
        ("v3", "defaultV3")
    } else {
        ("v1", "defaultV1")
    };
    let raw_list = voices_obj
        .get(list_key)
        .and_then(Value::as_array)
        .ok_or_else(|| "codex app-server did not return a realtime voice list".to_string())?;
    let mut voices = Vec::new();
    for entry in raw_list {
        if let Some(name) = entry.as_str()
            && is_valid_voice_name(name)
            && !voices.iter().any(|seen| seen == name)
        {
            voices.push(name.to_string());
            if voices.len() >= MAX_VOICE_CATALOG_ENTRIES {
                break;
            }
        }
    }
    let default_voice = voices_obj
        .get(default_key)
        .and_then(Value::as_str)
        .filter(|name| is_valid_voice_name(name) && voices.iter().any(|seen| seen == name))
        .or_else(|| {
            (list_key == "v3")
                .then(|| {
                    ["defaultV1", "defaultV2"]
                        .into_iter()
                        .find_map(|fallback_key| {
                            voices_obj
                                .get(fallback_key)
                                .and_then(Value::as_str)
                                .filter(|name| {
                                    is_valid_voice_name(name)
                                        && voices.iter().any(|seen| seen == name)
                                })
                        })
                })
                .flatten()
        })
        .map(str::to_string);
    Ok((voices, default_voice))
}

#[derive(Debug, PartialEq)]
enum AppServerInbound {
    Notification {
        kind: &'static str,
        text: String,
        item_id: Option<String>,
    },
    ToolCall {
        rpc_id: Value,
        call_id: String,
        tool: String,
        arguments_json: String,
    },
    UnsupportedServerRequest {
        rpc_id: Value,
    },
}

fn parse_failed_rpc_id(raw: &str) -> Option<(u64, bool)> {
    let value: Value = serde_json::from_str(raw).ok()?;
    if value.get("method").is_some() {
        return None;
    }
    let id = value.get("id")?.as_u64()?;
    let is_error = value.get("error").is_some_and(|err| !err.is_null());
    Some((id, is_error))
}

fn parse_app_server_inbound(raw: &str, dual_brain: bool) -> Option<AppServerInbound> {
    let value: Value = serde_json::from_str(raw).ok()?;
    let method = value.get("method").and_then(Value::as_str)?;

    if let Some(rpc_id) = value.get("id")
        && !rpc_id.is_null()
    {
        if method == "item/tool/call" {
            let params = value.get("params")?;
            let call_id = params.get("callId").and_then(Value::as_str)?.trim();
            let tool = params.get("tool").and_then(Value::as_str)?.trim();
            if call_id.is_empty() || tool.is_empty() {
                return Some(AppServerInbound::UnsupportedServerRequest {
                    rpc_id: rpc_id.clone(),
                });
            }
            let arguments_json = params
                .get("arguments")
                .map(|v| serde_json::to_string(v).unwrap_or_else(|_| "{}".to_string()))
                .unwrap_or_else(|| "{}".to_string());
            return Some(AppServerInbound::ToolCall {
                rpc_id: rpc_id.clone(),
                call_id: call_id.to_string(),
                tool: tool.to_string(),
                arguments_json,
            });
        }
        return Some(AppServerInbound::UnsupportedServerRequest {
            rpc_id: rpc_id.clone(),
        });
    }

    let (kind, text, item_id) = parse_app_server_notification_value(method, value.get("params")?, dual_brain)?;
    Some(AppServerInbound::Notification { kind, text, item_id })
}

/// Parses sideband realtime notifications emitted on `codex app-server` stdout
/// into normalized `(kind, text, item_id)` tuples for the browser client.
#[cfg(test)]
fn parse_app_server_notification(raw: &str) -> Option<(&'static str, String, Option<String>)> {
    let value: Value = serde_json::from_str(raw).ok()?;
    let method = value.get("method").and_then(Value::as_str)?;
    parse_app_server_notification_value(method, value.get("params")?, false)
}

fn parse_app_server_notification_value(
    method: &str,
    params: &Value,
    dual_brain: bool,
) -> Option<(&'static str, String, Option<String>)> {
    match method {
        "thread/realtime/itemAdded" => {
            let item = params.get("item")?.as_object()?;
            if item.get("type").and_then(Value::as_str) != Some("handoff_request") {
                return None;
            }
            let item_id = item
                .get("item_id")
                .or_else(|| item.get("handoff_id"))
                .and_then(Value::as_str)
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(str::to_string);
            let direct = item
                .get("input_transcript")
                .and_then(Value::as_str)
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(str::to_string);
            let text = direct.or_else(|| {
                item.get("active_transcript")
                    .and_then(Value::as_array)
                    .and_then(|entries| {
                        entries.iter().rev().find_map(|entry| {
                            entry
                                .get("text")
                                .and_then(Value::as_str)
                                .map(str::trim)
                                .filter(|s| !s.is_empty())
                                .map(str::to_string)
                        })
                    })
            })?;
            // In dual-brain mode Codex itself handles the handoff natively; emit
            // a quiet status event so the UI can show background thinking progress
            // without double-running legacy browser delegation handlers.
            let kind = if dual_brain { "reasoning" } else { "delegation" };
            Some((kind, text, item_id))
        }
        "thread/realtime/transcript/done" => {
            let role = params.get("role").and_then(Value::as_str)?;
            let text = params
                .get("text")
                .and_then(Value::as_str)
                .map(str::trim)
                .filter(|s| !s.is_empty())?
                .to_string();
            match role {
                "user" => Some(("user_done", text, None)),
                "assistant" => Some(("assistant_done", text, None)),
                _ => None,
            }
        }
        "thread/realtime/error" => {
            let msg = params
                .get("message")
                .or_else(|| params.get("error"))
                .and_then(Value::as_str)
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("Codex realtime error")
                .to_string();
            Some(("error", msg, None))
        }
        "thread/realtime/closed" => {
            let reason = params
                .get("reason")
                .and_then(Value::as_str)
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("closed")
                .to_string();
            Some(("closed", reason, None))
        }
        _ => None,
    }
}

fn private_directory(session_id: &str) -> PathBuf {
    let digest = xmatrix_cli_core::hex::sha256_hex(format!("codex-voice\0{session_id}").as_bytes());
    std::env::temp_dir().join(format!("xmatrix-codex-voice-{}", &digest[..24]))
}

struct AppServerProcess {
    directory: PathBuf,
    child: tokio::process::Child,
    tree: Option<crate::process_tree::ProcessTreeGuard>,
    stdin: tokio::process::ChildStdin,
    lines: tokio::io::Lines<BufReader<tokio::process::ChildStdout>>,
}

fn resolve_codex_program() -> Result<PathBuf, &'static str> {
    let preset = registry_preset("codex").ok_or("Codex preset is not registered on this machine")?;
    resolve_launcher(preset).ok_or("Codex CLI is not installed on this machine")
}

async fn spawn_app_server(program: &std::path::Path, dir_key: &str) -> Result<AppServerProcess, String> {
    let directory = private_directory(dir_key);
    if tokio::fs::create_dir_all(&directory).await.is_err() {
        return Err("Could not create a private directory for Codex voice".to_string());
    }

    let mut command = harness_command(
        program,
        &[
            "app-server",
            "--stdio",
            "-c",
            "features.realtime_conversation=true",
        ],
    );
    command
        .current_dir(&directory)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());

    let mut child = match command.spawn() {
        Ok(child) => child,
        Err(err) => {
            let _ = tokio::fs::remove_dir_all(&directory).await;
            return Err(format!("Could not launch codex app-server: {err}"));
        }
    };
    let tree = crate::process_tree::ProcessTreeGuard::bind_tokio_child(&child).ok();
    let Some(stdin) = child.stdin.take() else {
        let _ = child.kill().await;
        drop(tree);
        let _ = tokio::fs::remove_dir_all(&directory).await;
        return Err("Codex app-server stdin unavailable".to_string());
    };
    let Some(stdout) = child.stdout.take() else {
        let _ = child.kill().await;
        drop(tree);
        let _ = tokio::fs::remove_dir_all(&directory).await;
        return Err("Codex app-server stdout unavailable".to_string());
    };
    Ok(AppServerProcess {
        directory,
        child,
        tree,
        stdin,
        lines: BufReader::new(stdout).lines(),
    })
}

async fn initialize_app_server(
    stdin: &mut tokio::process::ChildStdin,
    lines: &mut tokio::io::Lines<BufReader<tokio::process::ChildStdout>>,
) -> Result<(), String> {
    write_json_line(
        stdin,
        &json!({
            "jsonrpc": "2.0",
            "id": 1,
            "method": "initialize",
            "params": {
                "clientInfo": {
                    "name": "xmatrix-codex-voice",
                    "version": env!("CARGO_PKG_VERSION"),
                },
                "capabilities": {
                    "experimentalApi": true
                }
            }
        }),
    )
    .await?;
    read_rpc_response(lines, 1).await?;

    write_json_line(
        stdin,
        &json!({
            "jsonrpc": "2.0",
            "method": "initialized",
            "params": {}
        }),
    )
    .await
}

fn voices_outcome(
    session_id: String,
    voices: Vec<String>,
    default_voice: Option<String>,
) -> MachineCodexVoiceOutcome {
    MachineCodexVoiceOutcome {
        session_id,
        action: "list_voices".to_string(),
        status: "voices".to_string(),
        sdp_answer: None,
        thread_id: None,
        realtime_session_id: None,
        events: None,
        next_seq: None,
        voices: Some(voices),
        default_voice,
        error: None,
    }
}

async fn write_json_line(stdin: &mut tokio::process::ChildStdin, value: &Value) -> Result<(), String> {
    let mut line = serde_json::to_string(value).map_err(|e| format!("encode rpc: {e}"))?;
    line.push('\n');
    stdin
        .write_all(line.as_bytes())
        .await
        .map_err(|e| format!("write codex app-server: {e}"))?;
    stdin
        .flush()
        .await
        .map_err(|e| format!("flush codex app-server: {e}"))
}

async fn read_rpc_response(
    lines: &mut tokio::io::Lines<BufReader<tokio::process::ChildStdout>>,
    expected_id: u64,
) -> Result<Value, String> {
    loop {
        let Some(raw) = lines
            .next_line()
            .await
            .map_err(|e| format!("read codex app-server: {e}"))?
        else {
            return Err("codex app-server exited before responding".to_string());
        };
        let Ok(value) = serde_json::from_str::<Value>(&raw) else {
            continue;
        };
        if value.get("id").and_then(Value::as_u64) == Some(expected_id) {
            if let Some(error) = value.get("error") {
                let msg = error
                    .get("message")
                    .and_then(Value::as_str)
                    .unwrap_or("codex app-server returned an error");
                return Err(msg.to_string());
            }
            return Ok(value.get("result").cloned().unwrap_or(Value::Null));
        }
    }
}

async fn wait_for_realtime_sdp(
    lines: &mut tokio::io::Lines<BufReader<tokio::process::ChildStdout>>,
    start_request_id: u64,
    thread_id: &str,
) -> Result<(String, Option<String>), String> {
    let mut realtime_session_id: Option<String> = None;
    loop {
        let Some(raw) = lines
            .next_line()
            .await
            .map_err(|e| format!("read codex realtime output: {e}"))?
        else {
            return Err("codex app-server closed before returning WebRTC SDP answer".to_string());
        };
        let Ok(value) = serde_json::from_str::<Value>(&raw) else {
            continue;
        };
        if value.get("id").and_then(Value::as_u64) == Some(start_request_id) {
            if let Some(error) = value.get("error") {
                let msg = error
                    .get("message")
                    .and_then(Value::as_str)
                    .unwrap_or("codex refused realtime start");
                return Err(msg.to_string());
            }
            continue;
        }
        let Some(method) = value.get("method").and_then(Value::as_str) else {
            continue;
        };
        let params = value.get("params");
        if let Some(tid) = params
            .and_then(|p| p.get("threadId"))
            .and_then(Value::as_str)
            && tid != thread_id
        {
            continue;
        }
        match method {
            "thread/realtime/started" => {
                realtime_session_id = params
                    .and_then(|p| p.get("realtimeSessionId"))
                    .and_then(Value::as_str)
                    .map(str::to_string);
            }
            "thread/realtime/sdp" => {
                if let Some(sdp) = params.and_then(|p| p.get("sdp")).and_then(Value::as_str)
                    && !sdp.trim().is_empty()
                {
                    return Ok((sdp.to_string(), realtime_session_id));
                }
                return Err("codex returned an empty WebRTC SDP answer".to_string());
            }
            "thread/realtime/error" => {
                let msg = params
                    .and_then(|p| p.get("message"))
                    .and_then(Value::as_str)
                    .unwrap_or("codex realtime session error");
                return Err(msg.to_string());
            }
            "thread/realtime/closed" => {
                let reason = params
                    .and_then(|p| p.get("reason"))
                    .and_then(Value::as_str)
                    .unwrap_or("codex realtime session closed during setup");
                return Err(reason.to_string());
            }
            _ => {}
        }
    }
}

async fn cleanup_app_server_process(
    child: &mut tokio::process::Child,
    tree: Option<crate::process_tree::ProcessTreeGuard>,
    directory: &std::path::Path,
) {
    let _ = child.kill().await;
    let _ = child.wait().await;
    drop(tree);
    let _ = tokio::fs::remove_dir_all(directory).await;
}

async fn stop_evicted_sessions(sessions: Vec<ActiveVoiceSession>, timeout: Duration) {
    for entry in sessions {
        let (tx, rx) = oneshot::channel();
        if entry.control.send(SessionControl::Stop { reply: tx }).await.is_ok() {
            let _ = tokio::time::timeout(timeout, rx).await;
        }
    }
}

pub(crate) async fn execute(input: CodexVoiceExecuteInput) -> MachineCodexVoiceOutcome {
    match input.action.as_str() {
        "start" => {
            start_session(
                input.session_id,
                input.sdp_offer,
                input.voice,
                input.instructions,
                input.brain_instructions,
                input.initial_items,
                input.dynamic_tools,
            )
            .await
        }
        "append_context" => append_context(input.session_id, input.role, input.text).await,
        "append_speech" => append_speech(input.session_id, input.text).await,
        "tool_result" => {
            submit_tool_result(input.session_id, input.call_id, input.success, input.text).await
        }
        "poll_events" => poll_events(input.session_id, input.after_seq.unwrap_or(0), input.wait_ms).await,
        "list_voices" => list_voices(input.session_id).await,
        "stop" => stop_session(input.session_id).await,
        _ => failed(&input.session_id, &input.action, "Unsupported Codex voice action"),
    }
}

async fn start_session(
    session_id: String,
    sdp_offer: Option<String>,
    voice: Option<String>,
    instructions: Option<String>,
    brain_instructions: Option<String>,
    initial_items: Option<Vec<MachineCodexVoiceInitialItem>>,
    dynamic_tools: Option<Vec<MachineCodexVoiceDynamicTool>>,
) -> MachineCodexVoiceOutcome {
    let Some(sdp_offer) = sdp_offer.filter(|s| !s.trim().is_empty()) else {
        return failed(&session_id, "start", "Missing WebRTC SDP offer");
    };
    let program = match resolve_codex_program() {
        Ok(program) => program,
        Err(message) => return failed(&session_id, "start", message),
    };

    let (my_epoch, my_cancel, to_cancel, to_stop) = {
        VOICE_SESSIONS.lock_unpoisoned().begin_start(&session_id)
    };
    for cancel in to_cancel {
        cancel.notify_waiters();
    }
    stop_evicted_sessions(to_stop, Duration::from_secs(2)).await;

    let cancelled = my_cancel.notified();
    tokio::pin!(cancelled);
    cancelled.as_mut().enable();
    if !VOICE_SESSIONS
        .lock_unpoisoned()
        .is_start_current(&session_id, my_epoch)
    {
        return failed(&session_id, "start", "Codex voice session was superseded or stopped");
    }

    let AppServerProcess {
        directory,
        mut child,
        tree,
        mut stdin,
        mut lines,
    } = match spawn_app_server(&program, &session_id).await {
        Ok(proc) => proc,
        Err(message) => {
            VOICE_SESSIONS
                .lock_unpoisoned()
                .abort_start(&session_id, my_epoch);
            return failed(&session_id, "start", message);
        }
    };

    let handshake = async {
        // 1. initialize
        initialize_app_server(&mut stdin, &mut lines).await?;

        // 2. Verify signed-in account before attempting WebRTC negotiation
        write_json_line(
            &mut stdin,
            &json!({
                "jsonrpc": "2.0",
                "id": 2,
                "method": "account/read",
                "params": { "refreshToken": false }
            }),
        )
        .await?;
        let account_res = read_rpc_response(&mut lines, 2).await?;
        if account_res.get("account").is_none_or(Value::is_null) {
            return Err("Codex is not signed in on this machine. Run `codex login` first.".to_string());
        }

        // 3. Start ephemeral thread (with Space dynamicTools & read-only sandbox for dual-brain mode)
        let has_dynamic_tools = dynamic_tools.as_ref().is_some_and(|tools| !tools.is_empty());
        let mut thread_params = serde_json::Map::new();
        thread_params.insert("ephemeral".to_string(), Value::Bool(true));
        if has_dynamic_tools {
            thread_params.insert("sandbox".to_string(), Value::String("read-only".to_string()));
            thread_params.insert("approvalPolicy".to_string(), Value::String("never".to_string()));
            if let Some(dev_prompt) = brain_instructions.as_ref() {
                thread_params.insert(
                    "developerInstructions".to_string(),
                    Value::String(dev_prompt.clone()),
                );
            }
            if let Some(tools) = dynamic_tools {
                thread_params.insert(
                    "dynamicTools".to_string(),
                    Value::Array(
                        tools
                            .into_iter()
                            .map(|tool| {
                                json!({
                                    "type": "function",
                                    "name": tool.name,
                                    "description": tool.description,
                                    "inputSchema": tool.input_schema,
                                })
                            })
                            .collect(),
                    ),
                );
            }
        }
        write_json_line(
            &mut stdin,
            &json!({
                "jsonrpc": "2.0",
                "id": 3,
                "method": "thread/start",
                "params": Value::Object(thread_params)
            }),
        )
        .await?;
        let thread_res = read_rpc_response(&mut lines, 3).await?;
        let thread_id = thread_res
            .get("thread")
            .and_then(|t| t.get("id"))
            .and_then(Value::as_str)
            .or_else(|| thread_res.get("threadId").and_then(Value::as_str))
            .map(str::to_string)
            .ok_or_else(|| "codex app-server did not return a threadId".to_string())?;

        // 4. Start WebRTC realtime session (v3 Frameless Bidi / GPT-Live)
        let mut start_params = serde_json::Map::new();
        start_params.insert("threadId".to_string(), Value::String(thread_id.clone()));
        start_params.insert("outputModality".to_string(), Value::String("audio".to_string()));
        start_params.insert("version".to_string(), Value::String("v3".to_string()));
        start_params.insert(
            "transport".to_string(),
            json!({ "type": "webrtc", "sdp": sdp_offer }),
        );
        start_params.insert("clientManagedHandoffs".to_string(), Value::Bool(!has_dynamic_tools));
        if has_dynamic_tools {
            start_params.insert("backendReasoningStatus".to_string(), Value::Bool(true));
            if let Some(start_note) = brain_instructions {
                start_params.insert(
                    "realtimeStartInstructions".to_string(),
                    Value::String(start_note),
                );
            }
        }
        if let Some(voice_name) = voice {
            start_params.insert("voice".to_string(), Value::String(voice_name));
        }
        if let Some(prompt_text) = instructions {
            start_params.insert("prompt".to_string(), Value::String(prompt_text));
        }
        if let Some(items) = initial_items
            && !items.is_empty()
        {
            start_params.insert(
                "initialItems".to_string(),
                Value::Array(
                    items
                        .into_iter()
                        .map(|item| json!({ "role": item.role, "text": item.text }))
                        .collect(),
                ),
            );
        }

        write_json_line(
            &mut stdin,
            &json!({
                "jsonrpc": "2.0",
                "id": 4,
                "method": "thread/realtime/start",
                "params": Value::Object(start_params)
            }),
        )
        .await?;

        let (sdp_answer, realtime_session_id) = wait_for_realtime_sdp(&mut lines, 4, &thread_id).await?;
        Ok::<(String, String, Option<String>, bool), String>((
            thread_id,
            sdp_answer,
            realtime_session_id,
            has_dynamic_tools,
        ))
    };

    let outcome = tokio::select! {
        biased;
        _ = &mut cancelled => Err("Codex voice session was superseded or stopped".to_string()),
        result = tokio::time::timeout(HANDSHAKE_TIMEOUT, handshake) => match result {
            Ok(Ok(ready)) => Ok(ready),
            Ok(Err(message)) => Err(message),
            Err(_) => Err(
                "Timed out waiting for Codex WebRTC answer (ensure Codex CLI is up to date and signed in)"
                    .to_string(),
            ),
        }
    };

    let (thread_id, sdp_answer, realtime_session_id, dual_brain) = match outcome {
        Ok(ready) => ready,
        Err(message) => {
            VOICE_SESSIONS
                .lock_unpoisoned()
                .abort_start(&session_id, my_epoch);
            cleanup_app_server_process(&mut child, tree, &directory).await;
            return failed(&session_id, "start", message);
        }
    };

    let (control_tx, mut control_rx) = mpsc::channel::<SessionControl>(32);
    let event_buf = Arc::new(Mutex::new(VoiceEventBuffer::default()));
    let event_notify = Arc::new(Notify::new());
    let committed = VOICE_SESSIONS.lock_unpoisoned().commit_start(
        session_id.clone(),
        my_epoch,
        ActiveVoiceSession {
            epoch: my_epoch,
            control: control_tx,
            events: Arc::clone(&event_buf),
            notify: Arc::clone(&event_notify),
        },
    );
    if !committed {
        let _ = write_json_line(
            &mut stdin,
            &json!({
                "jsonrpc": "2.0",
                "id": 5,
                "method": "thread/realtime/stop",
                "params": { "threadId": thread_id }
            }),
        )
        .await;
        cleanup_app_server_process(&mut child, tree, &directory).await;
        return failed(&session_id, "start", "Codex voice session was superseded or stopped");
    }

    let bg_session_id = session_id.clone();
    let bg_thread_id = thread_id.clone();
    let bg_events = Arc::clone(&event_buf);
    let bg_notify = Arc::clone(&event_notify);
    tokio::spawn(async move {
        let _tree = tree;
        let mut next_rpc_id: u64 = 10;
        let mut pending_tool_calls: HashMap<String, Value> = HashMap::new();
        let mut pending_speech_rpcs: HashMap<u64, String> = HashMap::new();
        let deadline = tokio::time::sleep(MAX_SESSION_LIFETIME);
        tokio::pin!(deadline);
        loop {
            tokio::select! {
                _ = &mut deadline => {
                    break;
                }
                line = lines.next_line() => {
                    match line {
                        Ok(Some(raw)) => {
                            if let Some((rpc_id, is_error)) = parse_failed_rpc_id(&raw)
                                && let Some(fallback_text) = pending_speech_rpcs.remove(&rpc_id)
                            {
                                if is_error {
                                    // Older Codex CLI builds may not expose `thread/realtime/appendSpeech`;
                                    // gracefully degrade to `thread/realtime/appendText` with role `user`.
                                    let fallback_id = next_rpc_id;
                                    next_rpc_id += 1;
                                    let _ = write_json_line(
                                        &mut stdin,
                                        &json!({
                                            "jsonrpc": "2.0",
                                            "id": fallback_id,
                                            "method": "thread/realtime/appendText",
                                            "params": {
                                                "threadId": bg_thread_id,
                                                "role": "user",
                                                "text": fallback_text,
                                            }
                                        }),
                                    )
                                    .await;
                                }
                                continue;
                            }
                            match parse_app_server_inbound(&raw, dual_brain) {
                                Some(AppServerInbound::Notification { kind, text, item_id }) => {
                                    let is_closed = kind == "closed";
                                    {
                                        let mut guard = bg_events.lock_unpoisoned();
                                        guard.push(kind, text, item_id, None);
                                        if is_closed {
                                            guard.closed = true;
                                        }
                                    }
                                    bg_notify.notify_waiters();
                                    if is_closed {
                                        break;
                                    }
                                }
                                Some(AppServerInbound::ToolCall {
                                    rpc_id,
                                    call_id,
                                    tool,
                                    arguments_json,
                                }) => {
                                    if pending_tool_calls.len() >= MAX_PENDING_TOOL_CALLS {
                                        let _ = write_json_line(
                                            &mut stdin,
                                            &json!({
                                                "jsonrpc": "2.0",
                                                "id": rpc_id,
                                                "result": {
                                                    "success": false,
                                                    "errorMessage": "Too many concurrent voice tool calls",
                                                }
                                            }),
                                        )
                                        .await;
                                        continue;
                                    }
                                    pending_tool_calls.insert(call_id.clone(), rpc_id);
                                    {
                                        let mut guard = bg_events.lock_unpoisoned();
                                        guard.push("tool_call", arguments_json, Some(call_id), Some(tool));
                                    }
                                    bg_notify.notify_waiters();
                                }
                                Some(AppServerInbound::UnsupportedServerRequest { rpc_id }) => {
                                    let _ = write_json_line(
                                        &mut stdin,
                                        &json!({
                                            "jsonrpc": "2.0",
                                            "id": rpc_id,
                                            "error": {
                                                "code": -32601,
                                                "message": "Interactive host approvals are unavailable in voice mode; use registered Space tools instead.",
                                            }
                                        }),
                                    )
                                    .await;
                                }
                                None => {}
                            }
                        }
                        _ => break,
                    }
                }
                cmd = control_rx.recv() => {
                    let Some(cmd) = cmd else {
                        break;
                    };
                    match cmd {
                        SessionControl::AppendText { role, text, reply } => {
                            let id = next_rpc_id;
                            next_rpc_id += 1;
                            let res = write_json_line(
                                &mut stdin,
                                &json!({
                                    "jsonrpc": "2.0",
                                    "id": id,
                                    "method": "thread/realtime/appendText",
                                    "params": {
                                        "threadId": bg_thread_id,
                                        "role": role,
                                        "text": text,
                                    }
                                }),
                            )
                            .await;
                            let _ = reply.send(res);
                        }
                        SessionControl::AppendSpeech { text, reply } => {
                            let id = next_rpc_id;
                            next_rpc_id += 1;
                            if pending_speech_rpcs.len() >= MAX_PENDING_SPEECH_RPCS
                                && let Some(&oldest_id) = pending_speech_rpcs.keys().min()
                            {
                                pending_speech_rpcs.remove(&oldest_id);
                            }
                            pending_speech_rpcs.insert(id, text.clone());
                            let res = write_json_line(
                                &mut stdin,
                                &json!({
                                    "jsonrpc": "2.0",
                                    "id": id,
                                    "method": "thread/realtime/appendSpeech",
                                    "params": {
                                        "threadId": bg_thread_id,
                                        "text": text,
                                    }
                                }),
                            )
                            .await;
                            if res.is_err() {
                                pending_speech_rpcs.remove(&id);
                            }
                            let _ = reply.send(res);
                        }
                        SessionControl::ToolResult {
                            call_id,
                            success,
                            text,
                            reply,
                        } => {
                            let Some(rpc_id) = pending_tool_calls.remove(&call_id) else {
                                let _ = reply.send(Err("Unknown or already completed voice tool call".to_string()));
                                continue;
                            };
                            let result_payload = if success {
                                json!({
                                    "success": true,
                                    "contentItems": [{ "type": "inputText", "text": text }],
                                })
                            } else {
                                json!({
                                    "success": false,
                                    "errorMessage": text,
                                })
                            };
                            let res = write_json_line(
                                &mut stdin,
                                &json!({
                                    "jsonrpc": "2.0",
                                    "id": rpc_id,
                                    "result": result_payload,
                                }),
                            )
                            .await;
                            let _ = reply.send(res);
                        }
                        SessionControl::Stop { reply } => {
                            let id = next_rpc_id;
                            let _ = write_json_line(
                                &mut stdin,
                                &json!({
                                    "jsonrpc": "2.0",
                                    "id": id,
                                    "method": "thread/realtime/stop",
                                    "params": { "threadId": bg_thread_id }
                                }),
                            )
                            .await;
                            let _ = reply.send(());
                            break;
                        }
                    }
                }
            }
        }
        {
            let mut guard = bg_events.lock_unpoisoned();
            if !guard.closed {
                guard.closed = true;
                guard.push("closed", "closed".to_string(), None, None);
            }
        }
        bg_notify.notify_waiters();
        VOICE_SESSIONS
            .lock_unpoisoned()
            .remove_active_if_epoch(&bg_session_id, my_epoch);
        let _ = child.kill().await;
        let _ = child.wait().await;
        let _ = tokio::fs::remove_dir_all(&directory).await;
    });

    MachineCodexVoiceOutcome {
        session_id,
        action: "start".to_string(),
        status: "ready".to_string(),
        sdp_answer: Some(sdp_answer),
        thread_id: Some(thread_id),
        realtime_session_id,
        events: None,
        next_seq: None,
        voices: None,
        default_voice: None,
        error: None,
    }
}

async fn list_voices(session_id: String) -> MachineCodexVoiceOutcome {
    let program = match resolve_codex_program() {
        Ok(program) => program,
        Err(message) => return failed(&session_id, "list_voices", message),
    };

    if let Some((voices, default_voice)) = {
        let guard = VOICE_CATALOG_CACHE.lock_unpoisoned();
        guard.as_ref().and_then(|cached| {
            (cached.program == program && cached.fetched_at.elapsed() < VOICE_CATALOG_CACHE_TTL)
                .then(|| (cached.voices.clone(), cached.default_voice.clone()))
        })
    } {
        return voices_outcome(session_id, voices, default_voice);
    }

    let dir_key = format!("voices-{session_id}");
    let AppServerProcess {
        directory,
        mut child,
        tree,
        mut stdin,
        mut lines,
    } = match spawn_app_server(&program, &dir_key).await {
        Ok(proc) => proc,
        Err(message) => return failed(&session_id, "list_voices", message),
    };

    let query = async {
        initialize_app_server(&mut stdin, &mut lines).await?;

        write_json_line(
            &mut stdin,
            &json!({
                "jsonrpc": "2.0",
                "id": 2,
                "method": "thread/realtime/listVoices",
                "params": {}
            }),
        )
        .await?;
        let res = read_rpc_response(&mut lines, 2).await?;
        parse_list_voices_result(&res)
    };

    let outcome = tokio::time::timeout(HANDSHAKE_TIMEOUT, query).await;
    let _ = child.kill().await;
    let _ = child.wait().await;
    drop(tree);
    let _ = tokio::fs::remove_dir_all(&directory).await;

    let (voices, default_voice) = match outcome {
        Ok(Ok(catalog)) => catalog,
        Ok(Err(message)) => return failed(&session_id, "list_voices", message),
        Err(_) => {
            return failed(
                &session_id,
                "list_voices",
                "Timed out listing Codex voices (ensure Codex CLI is up to date)",
            );
        }
    };

    *VOICE_CATALOG_CACHE.lock_unpoisoned() = Some(CachedVoiceCatalog {
        program,
        fetched_at: Instant::now(),
        voices: voices.clone(),
        default_voice: default_voice.clone(),
    });

    voices_outcome(session_id, voices, default_voice)
}

fn events_outcome(
    session_id: String,
    batch: Vec<MachineCodexVoiceEvent>,
    next_seq: u64,
) -> MachineCodexVoiceOutcome {
    MachineCodexVoiceOutcome {
        session_id,
        action: "poll_events".to_string(),
        status: "events".to_string(),
        sdp_answer: None,
        thread_id: None,
        realtime_session_id: None,
        events: Some(batch),
        next_seq: Some(next_seq),
        voices: None,
        default_voice: None,
        error: None,
    }
}

async fn poll_events(
    session_id: String,
    after_seq: u64,
    wait_ms: Option<u64>,
) -> MachineCodexVoiceOutcome {
    let target = VOICE_SESSIONS
        .lock_unpoisoned()
        .active
        .get(&session_id)
        .map(|entry| (Arc::clone(&entry.events), Arc::clone(&entry.notify)));
    let Some((events, notify)) = target else {
        return failed(&session_id, "poll_events", "Codex voice session is no longer active");
    };
    let wait_duration = Duration::from_millis(wait_ms.unwrap_or(DEFAULT_POLL_WAIT_MS).min(MAX_POLL_WAIT_MS));
    let deadline = tokio::time::Instant::now() + wait_duration;
    loop {
        let notified = notify.notified();
        tokio::pin!(notified);
        notified.as_mut().enable();
        let (batch, next_seq, closed) = events.lock_unpoisoned().take_after(after_seq);
        if !batch.is_empty() || closed || tokio::time::Instant::now() >= deadline {
            return events_outcome(session_id, batch, next_seq);
        }
        let remaining = deadline.saturating_duration_since(tokio::time::Instant::now());
        if remaining.is_zero() {
            let (batch, next_seq, _) = events.lock_unpoisoned().take_after(after_seq);
            return events_outcome(session_id, batch, next_seq);
        }
        let _ = tokio::time::timeout(remaining, notified).await;
    }
}

fn sent_outcome(session_id: String, action: &str) -> MachineCodexVoiceOutcome {
    MachineCodexVoiceOutcome {
        session_id,
        action: action.to_string(),
        status: "sent".to_string(),
        sdp_answer: None,
        thread_id: None,
        realtime_session_id: None,
        events: None,
        next_seq: None,
        voices: None,
        default_voice: None,
        error: None,
    }
}

async fn send_session_control(
    session_id: String,
    action: &str,
    build: impl FnOnce(oneshot::Sender<Result<(), String>>) -> SessionControl,
    timeout_msg: &str,
) -> MachineCodexVoiceOutcome {
    let sender = VOICE_SESSIONS
        .lock_unpoisoned()
        .active
        .get(&session_id)
        .map(|entry| entry.control.clone());
    let Some(sender) = sender else {
        return failed(&session_id, action, "Codex voice session is no longer active");
    };
    let (tx, rx) = oneshot::channel();
    if sender.send(build(tx)).await.is_err() {
        return failed(&session_id, action, "Codex voice session closed");
    }
    match tokio::time::timeout(CONTROL_TIMEOUT, rx).await {
        Ok(Ok(Ok(()))) => sent_outcome(session_id, action),
        Ok(Ok(Err(err))) => failed(&session_id, action, err),
        _ => failed(&session_id, action, timeout_msg),
    }
}

async fn append_context(
    session_id: String,
    role: Option<String>,
    text: Option<String>,
) -> MachineCodexVoiceOutcome {
    let Some(role) = role.filter(|r| !r.trim().is_empty()) else {
        return failed(&session_id, "append_context", "Missing role for context append");
    };
    let Some(text) = text.filter(|t| !t.trim().is_empty()) else {
        return failed(&session_id, "append_context", "Missing text for context append");
    };
    send_session_control(
        session_id,
        "append_context",
        |reply| SessionControl::AppendText { role, text, reply },
        "Timed out appending context to Codex voice session",
    )
    .await
}

async fn append_speech(session_id: String, text: Option<String>) -> MachineCodexVoiceOutcome {
    let Some(text) = text.filter(|t| !t.trim().is_empty()) else {
        return failed(&session_id, "append_speech", "Missing text for proactive speech");
    };
    send_session_control(
        session_id,
        "append_speech",
        |reply| SessionControl::AppendSpeech { text, reply },
        "Timed out sending proactive speech to Codex voice session",
    )
    .await
}

async fn submit_tool_result(
    session_id: String,
    call_id: Option<String>,
    success: Option<bool>,
    text: Option<String>,
) -> MachineCodexVoiceOutcome {
    let Some(call_id) = call_id.filter(|id| !id.trim().is_empty()) else {
        return failed(&session_id, "tool_result", "Missing callId for tool_result");
    };
    let Some(success) = success else {
        return failed(&session_id, "tool_result", "Missing success flag for tool_result");
    };
    let Some(text) = text.filter(|t| !t.trim().is_empty()) else {
        return failed(&session_id, "tool_result", "Missing text for tool_result");
    };
    send_session_control(
        session_id,
        "tool_result",
        |reply| SessionControl::ToolResult {
            call_id,
            success,
            text,
            reply,
        },
        "Timed out submitting tool result to Codex voice session",
    )
    .await
}

async fn stop_session(session_id: String) -> MachineCodexVoiceOutcome {
    let (cancel, removed) = VOICE_SESSIONS
        .lock_unpoisoned()
        .cancel_or_remove(&session_id);
    if let Some(cancel) = cancel {
        cancel.notify_waiters();
    }
    if let Some(entry) = removed {
        stop_evicted_sessions(vec![entry], CONTROL_TIMEOUT).await;
    }
    MachineCodexVoiceOutcome {
        session_id,
        action: "stop".to_string(),
        status: "stopped".to_string(),
        sdp_answer: None,
        thread_id: None,
        realtime_session_id: None,
        events: None,
        next_seq: None,
        voices: None,
        default_voice: None,
        error: None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn voice_rpc_notification_inbound_and_list_voices_parsing() {
        assert_eq!(
            parse_failed_rpc_id(r#"{"jsonrpc":"2.0","id":11,"result":{}}"#),
            Some((11, false))
        );
        assert_eq!(
            parse_failed_rpc_id(
                r#"{"jsonrpc":"2.0","id":12,"error":{"code":-32601,"message":"Method not found"}}"#
            ),
            Some((12, true))
        );
        assert_eq!(
            parse_failed_rpc_id(
                r#"{"jsonrpc":"2.0","id":13,"method":"item/tool/call","params":{}}"#
            ),
            None
        );

        for (raw, expected) in [
            (
                json!({"method":"thread/realtime/itemAdded","params":{"threadId":"t","item":{"type":"handoff_request","handoff_id":"del-1","item_id":"del-1","input_transcript":"帮我往下滑一点"}}}),
                Some(("delegation", "帮我往下滑一点", Some("del-1"))),
            ),
            (
                json!({"method":"thread/realtime/transcript/done","params":{"threadId":"t","role":"user","text":"下滑"}}),
                Some(("user_done", "下滑", None)),
            ),
            (
                json!({"method":"thread/realtime/transcript/done","params":{"threadId":"t","role":"assistant","text":"好的 [[scroll:down]]"}}),
                Some(("assistant_done", "好的 [[scroll:down]]", None)),
            ),
            (
                json!({"method":"thread/realtime/closed","params":{"threadId":"t","reason":"done"}}),
                Some(("closed", "done", None)),
            ),
        ] {
            assert_eq!(
                parse_app_server_notification(&raw.to_string()),
                expected.map(|(k, t, id)| (k, t.into(), id.map(str::to_string)))
            );
        }

        assert_eq!(
            parse_list_voices_result(
                &json!({"voices":{"v1":["juniper","maple","cove","cove"],"v2":["marin"],"defaultV1":"cove","defaultV2":"marin"}})
            ),
            Ok((
                vec!["juniper".into(), "maple".into(), "cove".into()],
                Some("cove".into())
            ))
        );
        assert_eq!(
            parse_list_voices_result(
                &json!({"voices":{"v1":["cove"],"v3":["sol","arbor"],"defaultV1":"cove","defaultV3":"sol"}})
            ),
            Ok((vec!["sol".into(), "arbor".into()], Some("sol".into())))
        );
        assert_eq!(
            parse_list_voices_result(
                &json!({"voices":{"v1":["juniper","cove"],"v2":["marin"],"v3":["juniper","cove","marin"],"defaultV1":"cove","defaultV2":"marin"}})
            ),
            Ok((
                vec!["juniper".into(), "cove".into(), "marin".into()],
                Some("cove".into())
            ))
        );
        assert_eq!(
            parse_list_voices_result(&json!({"voices":{"v1":[]}})),
            Ok((Vec::new(), None))
        );
        assert!(parse_list_voices_result(&json!({})).is_err());

        assert_eq!(
            parse_app_server_inbound(&json!({"jsonrpc":"2.0","id":42,"method":"item/tool/call","params":{"callId":"call-abc","tool":"space_page_search","arguments":{"query":"Voice"}}}).to_string(), true),
            Some(AppServerInbound::ToolCall { rpc_id: json!(42), call_id: "call-abc".into(), tool: "space_page_search".into(), arguments_json: "{\"query\":\"Voice\"}".into() })
        );
        assert_eq!(
            parse_app_server_inbound(&json!({"jsonrpc":"2.0","id":"req-9","method":"item/commandExecution/requestApproval","params":{}}).to_string(), true),
            Some(AppServerInbound::UnsupportedServerRequest { rpc_id: json!("req-9") })
        );
        assert_eq!(
            parse_app_server_inbound(&json!({"method":"thread/realtime/itemAdded","params":{"item":{"type":"handoff_request","item_id":"del-9","input_transcript":"看看卡点"}}}).to_string(), true),
            Some(AppServerInbound::Notification { kind: "reasoning", text: "看看卡点".into(), item_id: Some("del-9".into()) })
        );
    }

    #[tokio::test]
    async fn voice_session_actions_poll_wakeup_and_single_active_registry() {
        let stop = stop_session("00000000-0000-0000-0000-000000000001".into()).await;
        assert_eq!(
            (
                stop.status.as_str(),
                stop.action.as_str(),
                stop.error.is_none()
            ),
            ("stopped", "stop", true)
        );
        let ctx = append_context(
            "00000000-0000-0000-0000-000000000002".into(),
            Some("developer".into()),
            Some("vp".into()),
        )
        .await;
        assert_eq!(
            (
                ctx.status.as_str(),
                ctx.action.as_str(),
                ctx.error.is_some()
            ),
            ("failed", "append_context", true)
        );
        let empty = append_speech(
            "00000000-0000-0000-0000-000000000003".into(),
            Some("   ".into()),
        )
        .await;
        assert!(
            empty.status == "failed"
                && empty
                    .error
                    .as_deref()
                    .unwrap_or("")
                    .contains("Missing text")
        );
        let missing = append_speech(
            "00000000-0000-0000-0000-000000000003".into(),
            Some("hi".into()),
        )
        .await;
        assert!(missing.status == "failed" && missing.error.is_some());

        // Sideband poll_events wakes promptly.
        let sid = "00000000-0000-0000-0000-000000000099".to_string();
        let (tx, _rx) = mpsc::channel(1);
        let buf = Arc::new(Mutex::new(VoiceEventBuffer::default()));
        let notify = Arc::new(Notify::new());
        VOICE_SESSIONS.lock_unpoisoned().active.insert(
            sid.clone(),
            ActiveVoiceSession {
                epoch: 99,
                control: tx,
                events: Arc::clone(&buf),
                notify: Arc::clone(&notify),
            },
        );
        let (bw, nw) = (Arc::clone(&buf), Arc::clone(&notify));
        tokio::spawn(async move {
            tokio::time::sleep(Duration::from_millis(25)).await;
            bw.lock_unpoisoned()
                .push("delegation", "往下滑".into(), Some("del-42".into()), None);
            nw.notify_waiters();
        });
        let t0 = Instant::now();
        let out = poll_events(sid.clone(), 0, Some(3_000)).await;
        VOICE_SESSIONS
            .lock_unpoisoned()
            .remove_active_if_epoch(&sid, 99);
        assert_eq!((out.status.as_str(), out.next_seq), ("events", Some(1)));
        assert!(t0.elapsed() < Duration::from_secs(1));
        let evs = out.events.unwrap();
        assert_eq!(
            (
                evs.len(),
                evs[0].kind.as_str(),
                evs[0].text.as_str(),
                evs[0].item_id.as_deref()
            ),
            (1, "delegation", "往下滑", Some("del-42"))
        );

        // Single-live-session registry supersedes in-flight handshakes and evicts active session.
        let mut reg = VoiceSessionRegistry::default();
        let (e1, c1, tc1, ts1) = reg.begin_start("s1");
        assert!(tc1.is_empty() && ts1.is_empty() && reg.is_start_current("s1", e1));
        let w1 = c1.notified();
        tokio::pin!(w1);
        w1.as_mut().enable();
        let (e2, _c2, tc2, ts2) = reg.begin_start("s2");
        assert!(tc2.len() == 1 && ts2.is_empty());
        tc2[0].notify_waiters();
        tokio::time::timeout(Duration::from_millis(100), w1)
            .await
            .unwrap();

        let mk = |epoch| {
            let (tx, _rx) = mpsc::channel(1);
            let ev = Arc::new(Mutex::new(VoiceEventBuffer::default()));
            (
                ActiveVoiceSession {
                    epoch,
                    control: tx,
                    events: Arc::clone(&ev),
                    notify: Arc::new(Notify::new()),
                },
                ev,
            )
        };
        let (s1, _) = mk(e1);
        assert!(!reg.commit_start("s1".into(), e1, s1) && reg.active.is_empty());
        let (s2, ev2) = mk(e2);
        assert!(reg.commit_start("s2".into(), e2, s2) && reg.active.len() == 1);

        let (e3, c3, _, ts3) = reg.begin_start("s3");
        assert!(ts3.len() == 1 && reg.active.is_empty());
        let (batch2, _, closed2) = ev2.lock_unpoisoned().take_after(0);
        assert!(closed2 && batch2.last().map(|e| e.kind.as_str()) == Some("closed"));
        let w3 = c3.notified();
        tokio::pin!(w3);
        w3.as_mut().enable();
        let (sc3, sa3) = reg.cancel_or_remove("s3");
        assert!(sa3.is_none());
        sc3.unwrap().notify_waiters();
        tokio::time::timeout(Duration::from_millis(100), w3)
            .await
            .unwrap();
        assert!(!reg.is_start_current("s3", e3));
    }
}
