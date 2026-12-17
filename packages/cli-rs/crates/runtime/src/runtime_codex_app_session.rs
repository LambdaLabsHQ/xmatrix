#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum CodexTransportKind {
    WebSocket,
    Stdio,
}

/// One Codex turn: its input and settings, and where it reports.
#[derive(Clone, Copy)]
struct CodexTurnRequest<'a> {
    text: &'a str,
    model: Option<&'a str>,
    effort: Option<&'a str>,
    /// The model catalog the turn's presence reports.
    models: &'a [protocol::AgentModelInfo],
    attachments: Option<&'a [protocol::ChannelAttachment]>,
    agent: &'a protocol::SerializedAgent,
    trace_relay: Option<&'a Arc<agent_instance_connection::AgentInstanceConnectionClient>>,
    trace_channel_id: Option<&'a str>,
    /// Whether replayed channel history may interrupt the turn.
    interrupt_history_replay: bool,
    runtime_state: Option<&'a AgentRuntimeStateTracker>,
    initial_goal: Option<&'a protocol::AgentGoalStatus>,
    /// Start the turn with this app-server request instead of `turn/start`.
    native: Option<&'a CodexNativeTurn>,
}

impl<'a> CodexTurnRequest<'a> {
    /// A bare turn: no settings, attachments, trace or runtime state.
    fn new(text: &'a str, agent: &'a protocol::SerializedAgent) -> Self {
        Self {
            text,
            model: None,
            effort: None,
            models: &[],
            attachments: None,
            agent,
            trace_relay: None,
            trace_channel_id: None,
            interrupt_history_replay: false,
            runtime_state: None,
            initial_goal: None,
            native: None,
        }
    }
}

struct CodexAppSession {
    write: AppServerWrite,
    inbox: ProviderInbox,
    process_tree: process_tree::ProcessTreeGuard,
    child: Child,
    next_id: u64,
    /// The Codex release that answered `initialize`, when it said.
    codex_version: Option<codex_quota::CodexVersion>,
    thread_id: Option<String>,
    current_model: Option<String>,
    current_effort: Option<String>,
    schema_parameters: Vec<protocol::HarnessParameter>,
    native_parameter_schema: Value,
    native_settings_schema: Value,
    settings_update_supported: bool,
    observed_parameters: serde_json::Map<String, Value>,
    settings_revision: u64,
    settings_uncertain: bool,
    parameter_catalogs: HashMap<String, Vec<protocol::HarnessParameter>>,
    selected_parameters: serde_json::Map<String, Value>,
    reset_service_tier: bool,
    fast_tiers: HashMap<String, String>,
    active_turn: Arc<Mutex<Option<CodexActiveTurn>>>,
    graceful_interrupt: Arc<Mutex<Option<CodexGracefulInterrupt>>>,
    /// `turn/steer` requests awaiting their response, by request id.
    pending_steers: CodexPendingSteers,
    /// `requestUserInput` and approval requests parked until their card is
    /// answered, keyed by item/approval id.
    questions: crate::runtime_harness_questions::PendingQuestions<CodexParkedRequest>,
    /// Pull requests already reported outlive a turn, so the reporter does too.
    activity: ChannelActivityReporter,
}

fn resume_session_digest(key: &str) -> String {
    let mut digest = 0xcbf29ce484222325u64;
    for byte in key.as_bytes() {
        digest ^= u64::from(*byte);
        digest = digest.wrapping_mul(0x100000001b3);
    }
    format!("{digest:016x}")
}

fn resume_session_path(namespace: &str, key: &str) -> PathBuf {
    config::profile_state_dir()
        .join(namespace)
        .join(format!("{}.session", resume_session_digest(key)))
}

#[cfg(test)]
fn codex_resume_session_path(key: &str) -> PathBuf {
    resume_session_path("codex-resume", key)
}

fn load_codex_resume_session_id(key: Option<&str>) -> Option<String> {
    load_resume_session_id("codex-resume", key)
}

fn save_codex_resume_session_id(key: Option<&str>, session_id: Option<&str>) -> error::Result<()> {
    save_resume_session_id("codex-resume", "Codex", key, session_id)
}

/// The startup failure code of a resume Codex refused because another live
/// Codex process still writes the thread (protocol `machine-startup-failure`).
const HARNESS_SESSION_IN_USE: &str = "harness_session_in_use";

/// Which process opened a session's Codex thread as its writer, so a later
/// resume that Codex refuses can name it. Codex allows one writer per thread
/// across every process on the computer and does not say which holds it.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CodexThreadWriter {
    thread_id: String,
    codex_pid: u32,
    wrapper_pid: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    run_id: Option<String>,
    opened_at_millis: u64,
}

fn codex_thread_writer_path(key: Option<&str>) -> Option<PathBuf> {
    let key = key.map(str::trim).filter(|key| !key.is_empty())?;
    Some(resume_session_path("codex-writer", key))
}

/// Best effort: the record only names a holder in a later failure.
fn save_codex_thread_writer(key: Option<&str>, writer: &CodexThreadWriter) {
    let Some(path) = codex_thread_writer_path(key) else {
        return;
    };
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(bytes) = serde_json::to_vec(writer) {
        let _ = std::fs::write(path, bytes);
    }
}

fn load_codex_thread_writer(key: Option<&str>) -> Option<CodexThreadWriter> {
    let raw = std::fs::read(codex_thread_writer_path(key)?).ok()?;
    serde_json::from_slice(&raw).ok()
}

fn codex_resume_refused_for_active_writer(err: &CliError) -> bool {
    err.to_string().contains("already has an active writer")
}

/// A resume Codex refused because another live process holds the thread. The
/// saved thread stays this session's: starting a new one would quietly drop
/// the conversation. The failure names the holder when this computer recorded
/// it and that same process is still running, and says how to end the
/// conflict.
fn codex_thread_in_use_error(
    thread_id: &str,
    writer: Option<&CodexThreadWriter>,
    processes: &[runtime_daemon_idle_sleep::ProcessView],
) -> CliError {
    let holder = writer
        .filter(|writer| writer.thread_id == thread_id)
        .filter(|writer| {
            runtime_daemon_idle_sleep::is_marker_writer(
                writer.codex_pid,
                writer.opened_at_millis,
                processes,
            )
        });
    let detail = match holder {
        Some(writer) => format!(
            "{HARNESS_SESSION_IN_USE}: Codex conversation {thread_id} is still open in Codex \
             process {} on this computer, so it cannot be resumed here. That process was \
             started by xMatrix process {}{} and is still running. End that process (or stop \
             the Agent Run it serves), then send the message again. xMatrix does not start a \
             new conversation in its place.",
            writer.codex_pid,
            writer.wrapper_pid,
            writer
                .run_id
                .as_deref()
                .map(|run| format!(" for Run {run}"))
                .unwrap_or_default(),
        ),
        None => format!(
            "{HARNESS_SESSION_IN_USE}: Codex conversation {thread_id} is still open in another \
             Codex process on this computer (for example `codex resume` in a terminal, or a \
             Codex app-server that outlived its Agent), so it cannot be resumed here. Close \
             that Codex process, then send the message again. xMatrix does not start a new \
             conversation in its place."
        ),
    };
    CliError::Launch(detail)
}

#[cfg(test)]
fn grok_resume_session_path(key: &str) -> PathBuf {
    resume_session_path("grok-resume", key)
}

fn load_acp_resume_session_id(namespace: &str, key: Option<&str>) -> Option<String> {
    load_resume_session_id(namespace, key)
}

fn save_acp_resume_session_id(
    namespace: &str,
    key: Option<&str>,
    session_id: Option<&str>,
) -> error::Result<()> {
    save_resume_session_id(namespace, "ACP", key, session_id)
}

/// The session id a run under `key` persisted in `namespace`, if any.
fn load_resume_session_id(namespace: &str, key: Option<&str>) -> Option<String> {
    let key = key?.trim();
    if key.is_empty() {
        return None;
    }
    std::fs::read_to_string(resume_session_path(namespace, key))
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
}

/// Persist `session_id` for a later resume under `key`; a blank key or id
/// leaves nothing to persist. `vendor` names the session in errors.
fn save_resume_session_id(
    namespace: &str,
    vendor: &str,
    key: Option<&str>,
    session_id: Option<&str>,
) -> error::Result<()> {
    let Some(key) = key.map(str::trim).filter(|value| !value.is_empty()) else {
        return Ok(());
    };
    let Some(session_id) = session_id.map(str::trim).filter(|value| !value.is_empty()) else {
        return Ok(());
    };
    let path = resume_session_path(namespace, key);
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|err| {
            CliError::Launch(format!("Failed to create {vendor} resume directory: {err}"))
        })?;
    }
    std::fs::write(&path, session_id).map_err(|err| {
        CliError::Launch(format!("Failed to save {vendor} resume session: {err}"))
    })?;
    Ok(())
}

fn codex_config_model_from_str(raw: &str) -> Option<String> {
    clean_run_model(codex_config_top_level_string(raw, "model")?)
}

fn codex_default_model() -> Option<String> {
    codex_config_model_from_str(&read_codex_config_toml()?)
}

fn codex_default_effort() -> Option<String> {
    codex_config_effort_from_str(&read_codex_config_toml()?)
}

/// The user's Codex `config.toml`, under `CODEX_HOME` or `~/.codex`.
fn read_codex_config_toml() -> Option<String> {
    let config_dir = xmatrix_cli_core::run_env::var_os("CODEX_HOME")
        .map(PathBuf::from)
        .or_else(|| dirs::home_dir().map(|home| home.join(".codex")))?;
    std::fs::read_to_string(config_dir.join("config.toml")).ok()
}

fn codex_config_effort_from_str(raw: &str) -> Option<String> {
    clean_run_effort(codex_config_top_level_string(
        raw,
        "model_reasoning_effort",
    )?)
}

/// A top-level string key of a Codex `config.toml`, quoted or bare; keys
/// inside tables are not top-level and are never read.
fn codex_config_top_level_string<'a>(raw: &'a str, wanted: &str) -> Option<&'a str> {
    for line in raw.lines() {
        let line = line.trim();
        if line.starts_with('[') {
            break;
        }
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        let Some((key, value)) = line.split_once('=') else {
            continue;
        };
        if key.trim() != wanted {
            continue;
        }
        let value = value.trim();
        return Some(if let Some(rest) = value.strip_prefix('"') {
            rest.split('"').next().unwrap_or_default()
        } else {
            value.split('#').next().unwrap_or_default().trim()
        });
    }
    None
}

fn codex_model_entry_for_name<'a>(
    models: &'a [protocol::AgentModelInfo],
    model: Option<&str>,
) -> Option<&'a protocol::AgentModelInfo> {
    let current = model?.trim();
    if current.is_empty() {
        return None;
    }
    models.iter().find(|candidate| {
        candidate.model.eq_ignore_ascii_case(current) || candidate.id.eq_ignore_ascii_case(current)
    })
}

fn codex_effort_options_for_model(
    models: &[protocol::AgentModelInfo],
    model: Option<&str>,
) -> Vec<String> {
    let scoped = codex_model_entry_for_name(models, model)
        .or_else(|| models.iter().find(|item| item.is_default == Some(true)))
        .or_else(|| models.first());
    let Some(scoped) = scoped else {
        return Vec::new();
    };
    let mut options = Vec::new();
    let mut seen = std::collections::HashSet::new();
    if let Some(efforts) = scoped.supported_reasoning_efforts.as_ref() {
        for entry in efforts {
            let effort = entry.reasoning_effort.trim();
            if effort.is_empty() {
                continue;
            }
            let key = effort.to_ascii_lowercase();
            if seen.insert(key) {
                options.push(effort.to_string());
            }
        }
    }
    if let Some(default) = scoped
        .default_reasoning_effort
        .as_deref()
        .and_then(clean_run_effort)
    {
        let key = default.to_ascii_lowercase();
        if seen.insert(key) {
            options.push(default);
        }
    }
    options
}

fn codex_default_effort_for_model(
    models: &[protocol::AgentModelInfo],
    model: Option<&str>,
) -> Option<String> {
    let scoped = codex_model_entry_for_name(models, model)
        .or_else(|| models.iter().find(|item| item.is_default == Some(true)))
        .or_else(|| models.first())?;
    scoped
        .default_reasoning_effort
        .as_deref()
        .and_then(clean_run_effort)
        .or_else(|| {
            scoped
                .supported_reasoning_efforts
                .as_ref()
                .and_then(|items| items.first())
                .map(|item| item.reasoning_effort.clone())
                .and_then(|value| clean_run_effort(&value))
        })
}

struct CodexTurnResult {
    failure_reported_by_hub: bool,
    local_output: String,
    restart_after_turn: bool,
    failed: bool,
    failure_detail: Option<String>,
    usage: Option<protocol::LlmUsage>,
    goal: Option<protocol::AgentGoalStatus>,
    model: Option<String>,
    acp_recovery: Option<AcpTurnRecoveryHint>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum CodexThreadActivityEvent {
    None,
    TurnStarted { turn_id: String, continued: bool },
    TurnCompleted { turn_id: String },
    Active,
    Idle,
    SystemError,
}

#[derive(Debug, Clone)]
struct CodexThreadActivity {
    thread_id: String,
    active_turn_id: Option<String>,
}

impl CodexThreadActivity {
    fn new(thread_id: &str, turn_id: Option<&str>) -> Self {
        Self {
            thread_id: thread_id.to_string(),
            active_turn_id: turn_id.map(str::to_string),
        }
    }

    fn event_is_current_turn(&self, params: &Value) -> bool {
        match (
            self.active_turn_id.as_deref(),
            codex_app_event_turn_id(params),
        ) {
            (Some(active), Some(event)) => active == event,
            (None, _) | (_, None) => true,
        }
    }

    fn observe(&mut self, method: Option<&str>, params: &Value) -> CodexThreadActivityEvent {
        if params.get("threadId").and_then(Value::as_str) != Some(self.thread_id.as_str()) {
            return CodexThreadActivityEvent::None;
        }
        match method {
            Some("turn/started") => {
                let Some(turn_id) = codex_app_event_turn_id(params).map(str::to_string) else {
                    return CodexThreadActivityEvent::None;
                };
                let continued = self
                    .active_turn_id
                    .as_deref()
                    .is_some_and(|active| active != turn_id);
                self.active_turn_id = Some(turn_id.clone());
                CodexThreadActivityEvent::TurnStarted { turn_id, continued }
            }
            Some("turn/completed") if self.event_is_current_turn(params) => {
                let Some(turn_id) = codex_app_event_turn_id(params)
                    .map(str::to_string)
                    .or_else(|| self.active_turn_id.clone())
                else {
                    return CodexThreadActivityEvent::None;
                };
                CodexThreadActivityEvent::TurnCompleted { turn_id }
            }
            Some("thread/status/changed") => {
                match params
                    .get("status")
                    .and_then(|status| status.get("type"))
                    .and_then(Value::as_str)
                {
                    Some("active") => CodexThreadActivityEvent::Active,
                    Some("idle") => CodexThreadActivityEvent::Idle,
                    Some("systemError") => CodexThreadActivityEvent::SystemError,
                    _ => CodexThreadActivityEvent::None,
                }
            }
            _ => CodexThreadActivityEvent::None,
        }
    }

    fn active_turn_id(&self) -> Option<&str> {
        self.active_turn_id.as_deref()
    }
}

fn codex_model_catalog_from_response(value: &Value) -> Vec<protocol::AgentModelInfo> {
    value
        .get("data")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(codex_model_info_from_value)
        .collect()
}

fn codex_model_info_from_value(value: &Value) -> Option<protocol::AgentModelInfo> {
    let id = value
        .get("id")
        .and_then(Value::as_str)
        .and_then(clean_run_model)?;
    let model = value
        .get("model")
        .and_then(Value::as_str)
        .and_then(clean_run_model)
        .unwrap_or_else(|| id.clone());
    let clean = |key: &str, limit: usize| {
        value
            .get(key)
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|item| !item.is_empty())
            .map(|item| item.chars().take(limit).collect::<String>())
    };
    let supported_reasoning_efforts = value
        .get("supportedReasoningEfforts")
        .and_then(Value::as_array)
        .map(|items| {
            items
                .iter()
                .filter_map(|item| {
                    let reasoning_effort = item
                        .get("reasoningEffort")
                        .and_then(Value::as_str)
                        .map(str::trim)
                        .filter(|value| !value.is_empty())?
                        .chars()
                        .take(64)
                        .collect();
                    let description = item
                        .get("description")
                        .and_then(Value::as_str)
                        .map(str::trim)
                        .filter(|value| !value.is_empty())
                        .map(|value| value.chars().take(256).collect());
                    Some(protocol::AgentModelReasoningEffort {
                        reasoning_effort,
                        description,
                    })
                })
                .collect::<Vec<_>>()
        })
        .filter(|items| !items.is_empty());
    let input_modalities = value
        .get("inputModalities")
        .and_then(Value::as_array)
        .map(|items| {
            items
                .iter()
                .filter_map(Value::as_str)
                .map(str::trim)
                .filter(|value| !value.is_empty())
                .map(|value| value.chars().take(32).collect())
                .take(8)
                .collect::<Vec<_>>()
        })
        .filter(|items| !items.is_empty())
        .or_else(|| Some(vec!["text".to_string(), "image".to_string()]));

    Some(protocol::AgentModelInfo {
        id,
        model,
        display_name: clean("displayName", 128),
        description: clean("description", 512),
        hidden: value.get("hidden").and_then(Value::as_bool),
        is_default: value.get("isDefault").and_then(Value::as_bool),
        default_reasoning_effort: clean("defaultReasoningEffort", 64),
        supported_reasoning_efforts,
        input_modalities,
        supports_personality: value.get("supportsPersonality").and_then(Value::as_bool),
        upgrade: clean("upgrade", 128),
        quota_scopes: None,
    })
}

fn codex_turn_start_params(
    thread_id: &str,
    input: Vec<Value>,
    model: Option<&str>,
    effort: Option<&str>,
) -> Value {
    let mut params = serde_json::json!({
        "threadId": thread_id,
        "input": input,
    });
    if let Some(model) = model.and_then(clean_run_model) {
        params["model"] = Value::String(model);
    }
    if let Some(effort) = effort.and_then(clean_run_effort) {
        params["effort"] = Value::String(effort);
    }
    params
}

enum InterruptibleCodexTurn {
    Completed(error::Result<CodexTurnResult>),
    /// A newer live channel message preempted this turn. The native interrupt
    /// has already been sent; the wrapper must yield immediately instead of
    /// waiting for a provider terminal event that may never be emitted.
    Interrupted,
    Shutdown(String),
    EventStreamClosed,
}

/// Report a changed wait during a turn; an unchanged one sends nothing.
fn report_runtime_waiting(
    relay: Option<&Arc<agent_instance_connection::AgentInstanceConnectionClient>>,
    runtime_state: Option<&AgentRuntimeStateTracker>,
    waiting: Option<protocol::AgentRuntimeWaiting>,
) {
    if let Some(runtime_state) = runtime_state
        && runtime_state.set_waiting(waiting)
        && let Some(relay) = relay
    {
        send_presence(
            relay,
            None,
            PresencePatch::default().runtime_state(Some(runtime_state.snapshot())),
        );
    }
}

#[derive(Clone, Debug)]
struct AgentRuntimeStateTracker {
    source: String,
    marker_path: Option<PathBuf>,
    execution_outbox: Option<runtime_execution_outbox::ExecutionOutbox>,
    inner: Arc<Mutex<AgentRuntimeStateInner>>,
}

#[derive(Clone, Debug, Default)]
struct AgentRuntimeStateInner {
    active_channel_id: Option<String>,
    active_message_id: Option<String>,
    active_thread_id: Option<String>,
    active_turn_id: Option<String>,
    started_at_millis: Option<u64>,
    updated_at_millis: u64,
    execution: Option<protocol::AgentRuntimeExecutionEvidence>,
    recent_executions: Vec<protocol::AgentRuntimeExecutionEvidence>,
    persisted_execution_revisions: HashMap<String, u64>,
    /// What the Instance waits on while its model produces nothing; set by the
    /// runtime's stream reader (docs/design/agent-status.md).
    waiting: Option<protocol::AgentRuntimeWaiting>,
}

impl AgentRuntimeStateInner {
    fn retire_execution(&mut self, outcome: &str, now: u64) {
        if let Some(mut execution) = self.execution.take() {
            let outcome = if execution.input_disposition.as_deref() == Some("resumed_existing")
                && execution.source_count > 0
            {
                "unknown"
            } else {
                outcome
            };
            execution.state = if matches!(outcome, "completed" | "failed" | "interrupted") {
                outcome
            } else {
                "unknown"
            }
            .into();
            execution.revision += 1;
            execution.updated_at_millis = now.max(execution.updated_at_millis);
            execution.finished_at_millis = Some(execution.updated_at_millis);
            self.recent_executions.push(execution);
            if self.recent_executions.len() > 8 {
                self.recent_executions.remove(0);
            }
        }
    }
}

struct AgentRuntimeTurnGuard {
    tracker: AgentRuntimeStateTracker,
    execution_id: String,
    finished: bool,
}

impl AgentRuntimeStateTracker {
    fn new(source: impl Into<String>) -> Self {
        Self {
            source: source.into(),
            marker_path: None,
            execution_outbox: None,
            inner: Arc::new(Mutex::new(AgentRuntimeStateInner {
                updated_at_millis: unix_millis_now(),
                ..AgentRuntimeStateInner::default()
            })),
        }
    }

    fn for_current_run(source: impl Into<String>) -> Self {
        let mut tracker = Self::new(source);
        tracker.marker_path =
            xmatrix_cli_core::run_env::var_os("XMATRIX_RUN_STATUS_FILE").map(PathBuf::from);
        tracker.execution_outbox = runtime_execution_outbox::ExecutionOutbox::from_environment();
        tracker
    }

    fn persist(&self) {
        // A reply the Agent marks as final ends the execution its prompt named.
        runtime_marked_reply::set_final_reference(self.final_reference());
        if let Ok(inner) = self.inner.lock() {
            crate::runtime_live_output::set_trigger_message(
                inner.active_channel_id.as_deref(),
                inner.active_message_id.as_deref(),
            );
            if inner.active_message_id.is_none() {
                crate::runtime_live_output::set_default_reply_anchor(
                    inner.active_channel_id.as_deref(),
                    None,
                );
                crate::runtime_live_output::set_human_turn(
                    inner.active_channel_id.as_deref(),
                    false,
                );
            }
        }
        if let Some(path) = &self.marker_path {
            // Keep state ordering through the write: an older captured snapshot
            // must not overwrite a newer turn while callbacks run concurrently.
            if let Ok(mut inner) = self.inner.lock() {
                if daemon_run_status_writer_pid(path).is_none() {
                    return;
                }
                if let Some(outbox) = self.execution_outbox.as_ref().filter(|_| {
                    read_daemon_run_status_marker(Some(path))
                        .is_some_and(|marker| marker.pid == std::process::id())
                }) {
                    let reports = inner
                        .recent_executions
                        .iter()
                        .chain(inner.execution.iter())
                        .filter(|report| !report.sources.is_empty())
                        .cloned()
                        .collect::<Vec<_>>();
                    inner
                        .persisted_execution_revisions
                        .retain(|id, _| reports.iter().any(|report| &report.execution_id == id));
                    for report in &reports {
                        if inner
                            .persisted_execution_revisions
                            .get(&report.execution_id)
                            == Some(&report.revision)
                        {
                            continue;
                        }
                        match outbox.save(report) {
                            Ok(()) => {
                                inner
                                    .persisted_execution_revisions
                                    .insert(report.execution_id.clone(), report.revision);
                            }
                            Err(error) => {
                                eprintln!("Execution evidence is not durably queued: {error}")
                            }
                        }
                    }
                }
                write_task_execution_to_path(path, self.snapshot_inner(inner.clone()));
            }
        }
    }

    fn begin_initial_turn(&self, channel_id: Option<&str>) -> AgentRuntimeTurnGuard {
        let source = env_initial_message_source(channel_id);
        if let Some(source) = source {
            self.begin_message_turn(
                channel_id,
                Some(&source.message_id),
                1,
                vec![source.clone()],
            )
        } else {
            self.begin_turn(channel_id, None)
        }
    }

    /// Open the launch message's turn, when the run starts with one, and
    /// report `busy` for it before the backend is up.
    fn begin_initial_message_turn(
        &self,
        relay: &agent_instance_connection::AgentInstanceConnectionClient,
        has_initial_message: bool,
        channel_id: Option<&str>,
        model: Option<String>,
        usage: Option<protocol::LlmUsage>,
        goal: Option<protocol::AgentGoalStatus>,
    ) -> Option<AgentRuntimeTurnGuard> {
        if !has_initial_message {
            return None;
        }
        let turn = self.begin_initial_turn(channel_id);
        send_presence(
            relay,
            Some("busy"),
            PresencePatch::presentation(model_presentation(model, None, usage))
                .goal(goal)
                .runtime_state(Some(self.snapshot())),
        );
        Some(turn)
    }

    /// The Channel the running execution answers and its id: what a final
    /// reply there ends. `None` unless every source is of one Channel.
    fn final_reference(&self) -> Option<(String, String)> {
        let inner = self.inner.lock().ok()?;
        let execution = inner.execution.as_ref()?;
        let channel_id = &execution.sources.first()?.channel_id;
        execution
            .sources
            .iter()
            .all(|source| source.channel_id == *channel_id)
            .then(|| (channel_id.clone(), execution.execution_id.clone()))
    }

    /// Whether the active turn is answering a Norn program request (`norn:*`),
    /// which always requires an explicit action/reply and can never legitimately
    /// finish with zero output, zero thought, and zero tool calls.
    fn active_turn_is_norn_request(&self) -> bool {
        self.inner.lock().ok().is_some_and(|inner| {
            inner
                .active_message_id
                .as_deref()
                .is_some_and(|id| id.starts_with("norn:"))
                || inner.execution.as_ref().is_some_and(|exec| {
                    exec.sources
                        .iter()
                        .any(|source| source.message_id.starts_with("norn:"))
                })
        })
    }

    /// Capture the current task identity in its prompt; never infer it at send time.
    fn final_reply_instruction(&self, channel_id: Option<&str>) -> Option<String> {
        self.final_reply_instruction_for(
            channel_id,
            xmatrix_cli_core::bootstrap::marked_replies_enabled(),
        )
    }

    fn final_reply_instruction_for(
        &self,
        channel_id: Option<&str>,
        marked_replies: bool,
    ) -> Option<String> {
        let (_, execution_id) = self
            .final_reference()
            .filter(|(channel, _)| Some(channel.as_str()) == channel_id)?;
        if marked_replies {
            return Some(format!(
                "xMatrix execution reference: {execution_id}. Text outside `⟦doc <target> …⟧ … ⟦/doc⟧` is invisible in the Channel (`⟦status⟧` is cursor-only). If the live block is a bare lead-in still missing its target/objects, assume the author is still typing and stay silent (zero `⟦doc⟧` blocks, no clarifying questions); once complete, advance it on turn 1 with real substance (no empty acks), keep your active block current for the reader in place (`patch:self` / `edit:self`) while no newer turns follow it, update affected `#seq` passages in place when an earlier block is edited, move forward for newer follow-ups instead of back-patching above them, and mark `final` when complete (bare `⟦doc⟧` without a target is rejected). Check your next input's receipt list before resending; do not execute the task again to resend its reply."
            ));
        }
        Some(format!(
            "xMatrix execution reference: {execution_id}. When sending this input's final channel reply with xmatrix send, include --final-for {execution_id}. Omit it for progress updates. Reuse the original message ID or --recover for an uncertain send; do not execute the task again to resend its reply."
        ))
    }

    /// A message steered into the running turn becomes one of its sources, so
    /// the turn's execution answers for it too. Returns `(final_reply_line,
    /// newly_added)`. If `(channel_id, message_id)` is already bound (for
    /// example, an in-place edit of a source message mid-turn), preserves the
    /// initially bound `(entity_version, body_hash, sequence)` so outbox
    /// validation and DB `preservesPriorSources` stay valid, returning
    /// `newly_added = false` so steer rollback never drops the original source.
    fn join_message_turn_source(
        &self,
        source: protocol::AgentRuntimeMessageSource,
    ) -> (Option<String>, bool) {
        let channel_id = source.channel_id.clone();
        let added = {
            let Ok(mut inner) = self.inner.lock() else {
                return (None, false);
            };
            let now = unix_millis_now();
            let Some(execution) = inner.execution.as_mut() else {
                return (None, false);
            };
            let already_bound = execution.sources.iter().any(|existing| {
                existing.channel_id == source.channel_id
                    && existing.message_id == source.message_id
            });
            if already_bound {
                false
            } else {
                if execution.sources.len() < 100 {
                    execution.sources.push(source);
                }
                execution.source_count = execution.source_count.saturating_add(1).min(100);
                execution.revision += 1;
                execution.updated_at_millis = now.max(execution.started_at_millis);
                inner.updated_at_millis = now;
                true
            }
        };
        if added {
            self.persist();
        }
        (self.final_reply_instruction(Some(&channel_id)), added)
    }

    /// Undo a `join_message_turn_source` when an ACP agent rejects a mid-turn
    /// steered prompt and the message is deferred to the next turn.
    fn unjoin_message_turn_source(&self, message_id: &str) {
        let removed = {
            let Ok(mut inner) = self.inner.lock() else {
                return;
            };
            let now = unix_millis_now();
            let Some(execution) = inner.execution.as_mut() else {
                return;
            };
            let Some(pos) = execution
                .sources
                .iter()
                .rposition(|source| source.message_id == message_id)
            else {
                return;
            };
            execution.sources.remove(pos);
            execution.source_count = execution.source_count.saturating_sub(1);
            execution.revision += 1;
            execution.updated_at_millis = now.max(execution.started_at_millis);
            inner.updated_at_millis = now;
            true
        };
        if removed {
            self.persist();
        }
    }

    fn begin_turn(
        &self,
        active_channel_id: Option<&str>,
        active_message_id: Option<&str>,
    ) -> AgentRuntimeTurnGuard {
        self.begin_message_turn(active_channel_id, active_message_id, 0, Vec::new())
    }

    fn begin_message_turn(
        &self,
        active_channel_id: Option<&str>,
        active_message_id: Option<&str>,
        source_count: usize,
        sources: Vec<protocol::AgentRuntimeMessageSource>,
    ) -> AgentRuntimeTurnGuard {
        let execution_id = uuid::Uuid::new_v4().to_string();
        let now = unix_millis_now();
        if let Ok(mut inner) = self.inner.lock() {
            inner.retire_execution("unknown", now);
            inner.active_channel_id = active_channel_id.map(str::to_string);
            inner.active_message_id = active_message_id.map(str::to_string);
            inner.active_thread_id = None;
            inner.active_turn_id = None;
            inner.started_at_millis = Some(now);
            inner.updated_at_millis = now;
            inner.execution = Some(protocol::AgentRuntimeExecutionEvidence {
                execution_id: execution_id.clone(),
                revision: 1,
                source_count: source_count.min(100) as u32,
                sources: if source_count <= 100 {
                    sources
                } else {
                    Vec::new()
                },
                state: "accepted".into(),
                input_disposition: None,
                started_at_millis: now,
                updated_at_millis: now,
                finished_at_millis: None,
            });
        }
        self.persist();
        AgentRuntimeTurnGuard {
            tracker: self.clone(),
            execution_id,
            finished: false,
        }
    }

    fn execution_id(&self) -> Option<String> {
        self.inner
            .lock()
            .ok()?
            .execution
            .as_ref()
            .map(|execution| execution.execution_id.clone())
    }

    fn set_codex_turn(
        &self,
        execution_id: Option<&str>,
        thread_id: &str,
        turn_id: Option<&str>,
        input_submitted: bool,
    ) {
        if let Ok(mut inner) = self.inner.lock() {
            if inner
                .execution
                .as_ref()
                .map(|execution| execution.execution_id.as_str())
                != execution_id
                || execution_id.is_none()
            {
                return;
            }
            inner.active_thread_id = Some(thread_id.to_string());
            inner.active_turn_id = turn_id.map(str::to_string);
            if !input_submitted {
                inner.active_message_id = None;
            }
            inner.updated_at_millis = unix_millis_now();
            if let Some(execution) = inner.execution.as_mut() {
                let disposition = if input_submitted {
                    "submitted"
                } else {
                    "resumed_existing"
                };
                if execution.input_disposition.as_deref() != Some(disposition)
                    || turn_id.is_some() && execution.state == "accepted"
                {
                    execution.input_disposition = Some(disposition.into());
                    if input_submitted && turn_id.is_some() {
                        execution.state = "running".into();
                    }
                    execution.revision += 1;
                    execution.updated_at_millis =
                        unix_millis_now().max(execution.started_at_millis);
                }
            }
        }
        self.persist();
    }

    fn finish_turn(&self, execution_id: &str, outcome: &str) {
        if let Ok(mut inner) = self.inner.lock() {
            if inner
                .execution
                .as_ref()
                .is_none_or(|execution| execution.execution_id != execution_id)
            {
                return;
            }
            let now = unix_millis_now();
            inner.retire_execution(outcome, now);
            inner.active_channel_id = None;
            inner.active_message_id = None;
            inner.active_thread_id = None;
            inner.active_turn_id = None;
            inner.started_at_millis = None;
            inner.updated_at_millis = now;
            // A tool call cannot outlive its turn, however the turn ended;
            // background tasks can, and their wait stays.
            if inner
                .waiting
                .as_ref()
                .is_some_and(|waiting| waiting.kind == "tool")
            {
                inner.waiting = None;
            }
        }
        self.persist();
    }

    fn snapshot(&self) -> protocol::AgentRuntimeState {
        let inner = self
            .inner
            .lock()
            .map(|guard| guard.clone())
            .unwrap_or_default();
        self.snapshot_inner(inner)
    }

    fn snapshot_inner(&self, inner: AgentRuntimeStateInner) -> protocol::AgentRuntimeState {
        // The current execution, then the newest recent ones, while they fit.
        let mut remaining = 128 * 1024;
        let mut fits = |entry: &protocol::AgentRuntimeExecutionEvidence| {
            let bytes = serde_json::to_vec(entry)
                .map(|value| value.len())
                .unwrap_or(usize::MAX);
            if bytes > remaining {
                return false;
            }
            remaining -= bytes;
            true
        };
        let execution = inner.execution.filter(&mut fits);
        let mut recent_executions: Vec<_> = inner
            .recent_executions
            .into_iter()
            .rev()
            .filter(|entry| fits(entry))
            .collect();
        recent_executions.reverse();
        protocol::AgentRuntimeState {
            status: if inner.started_at_millis.is_some() {
                "running".to_string()
            } else {
                "idle".to_string()
            },
            source: Some(self.source.to_string()),
            active_channel_id: inner.active_channel_id,
            active_message_id: inner.active_message_id,
            active_thread_id: inner.active_thread_id,
            active_turn_id: inner.active_turn_id,
            started_at_millis: inner.started_at_millis,
            updated_at_millis: Some(inner.updated_at_millis),
            execution,
            recent_executions,
            waiting: inner.waiting,
            issue: None,
            notice: None,
        }
    }

    /// Record what the Instance waits on; true when that changed and must be
    /// reported.
    fn set_waiting(&self, waiting: Option<protocol::AgentRuntimeWaiting>) -> bool {
        let Ok(mut inner) = self.inner.lock() else {
            return false;
        };
        if inner.waiting == waiting {
            return false;
        }
        inner.waiting = waiting;
        true
    }

    /// The state an `idle` report must carry so a wait outlives the turn that
    /// started it; `None` (the report omits the state) when nothing waits.
    fn waiting_snapshot(&self) -> Option<protocol::AgentRuntimeState> {
        let waiting = self.inner.lock().ok()?.waiting.is_some();
        waiting.then(|| self.snapshot())
    }
}

impl AgentRuntimeTurnGuard {
    /// Every explicit end site names its outcome. Only an unwound guard — a
    /// panic, or an early return that never classified the turn — is unknown.
    fn finish_as(&mut self, outcome: &str) {
        if !self.finished {
            self.tracker.finish_turn(&self.execution_id, outcome);
            self.finished = true;
        }
    }
}

impl Drop for AgentRuntimeTurnGuard {
    fn drop(&mut self) {
        self.finish_as("unknown");
    }
}

/// `turn/steer` requests in flight. The session's reader answers each one
/// from its response; the turn loop waits on it.
#[derive(Clone, Default)]
struct CodexPendingSteers(Arc<Mutex<HashMap<String, oneshot::Sender<Result<(), String>>>>>);

impl CodexPendingSteers {
    fn register(&self, request_id: &str) -> oneshot::Receiver<Result<(), String>> {
        let (accepted_tx, accepted_rx) = oneshot::channel();
        if let Ok(mut pending) = self.0.lock() {
            pending.insert(request_id.to_string(), accepted_tx);
        }
        accepted_rx
    }

    fn forget(&self, request_id: &str) {
        if let Ok(mut pending) = self.0.lock() {
            pending.remove(request_id);
        }
    }

    /// True when `message` answered a steer; it is consumed then.
    fn answer(&self, message: &Value) -> bool {
        let Some(request_id) = message.get("id").and_then(Value::as_str) else {
            return false;
        };
        let Some(accepted) = self
            .0
            .lock()
            .ok()
            .and_then(|mut pending| pending.remove(request_id))
        else {
            return false;
        };
        let _ = accepted.send(match message.get("error") {
            Some(error) => Err(error.to_string()),
            None => Ok(()),
        });
        true
    }
}

#[derive(Clone)]
struct CodexActiveTurn {
    thread_id: String,
    turn_id: String,
}

struct CodexGracefulInterrupt {
    request_id: String,
    thread_id: String,
    turn_id: String,
    quiesced: oneshot::Sender<error::Result<()>>,
}

struct CodexGracefulInterruptWaiter {
    thread_id: String,
    turn_id: String,
    quiesced: oneshot::Receiver<error::Result<()>>,
    active_turn: Arc<Mutex<Option<CodexActiveTurn>>>,
}

#[derive(Clone, Debug)]
enum CodexParkedRequest {
    UserInput {
        request_id: Value,
    },
    Approval {
        request_id: Value,
        kind: crate::runtime_harness_questions::CodexApprovalKind,
    },
}

impl CodexParkedRequest {
    fn request_id(&self) -> &Value {
        match self {
            Self::UserInput { request_id } | Self::Approval { request_id, .. } => request_id,
        }
    }
}

#[derive(Clone)]
struct CodexAppInterrupter {
    write: AppServerWrite,
    active_turn: Arc<Mutex<Option<CodexActiveTurn>>>,
    graceful_interrupt: Arc<Mutex<Option<CodexGracefulInterrupt>>>,
    pending_steers: CodexPendingSteers,
    questions: crate::runtime_harness_questions::PendingQuestions<CodexParkedRequest>,
}

impl CodexAppSession {
    fn from_transport(
        write: AppServerWrite,
        inbox: ProviderInbox,
        process_tree: process_tree::ProcessTreeGuard,
        child: Child,
    ) -> Self {
        Self {
            write,
            inbox,
            process_tree,
            child,
            next_id: 1,
            codex_version: None,
            thread_id: None,
            current_model: None,
            current_effort: None,
            schema_parameters: Vec::new(),
            native_parameter_schema: Value::Null,
            native_settings_schema: Value::Null,
            settings_update_supported: false,
            observed_parameters: serde_json::Map::new(),
            settings_revision: 0,
            settings_uncertain: false,
            parameter_catalogs: HashMap::new(),
            selected_parameters: serde_json::Map::new(),
            reset_service_tier: false,
            fast_tiers: HashMap::new(),
            active_turn: Arc::new(Mutex::new(None)),
            graceful_interrupt: Arc::new(Mutex::new(None)),
            pending_steers: Default::default(),
            questions: Default::default(),
            activity: ChannelActivityReporter::default(),
        }
    }

    async fn spawn(
        cmd: &str,
        cwd: Option<&str>,
        agent: Option<&protocol::SerializedAgent>,
    ) -> error::Result<Self> {
        validate_codex_app_cwd(cwd)?;
        match codex_transport_kind() {
            CodexTransportKind::WebSocket => Self::spawn_websocket(cmd, cwd, agent).await,
            CodexTransportKind::Stdio => Self::spawn_stdio(cmd, cwd, agent).await,
        }
    }

    async fn spawn_stdio(
        cmd: &str,
        cwd: Option<&str>,
        agent: Option<&protocol::SerializedAgent>,
    ) -> error::Result<Self> {
        Self::spawn_stdio_with_prefix_args(cmd, &[], cwd, agent).await
    }

    async fn spawn_stdio_with_prefix_args(
        cmd: &str,
        prefix_args: &[String],
        cwd: Option<&str>,
        agent: Option<&protocol::SerializedAgent>,
    ) -> error::Result<Self> {
        let mut app_args = prefix_args.to_vec();
        app_args.extend(codex_app_spawn_args(CodexTransportKind::Stdio, None));
        let mut server = AppServerChild::spawn(
            cmd,
            &app_args,
            cwd,
            Stdio::piped(),
            "codex app-server",
            |command| {
                if let Some(agent) = agent {
                    apply_codex_app_agent_env(command, agent);
                }
            },
        )?;
        let stdin = server.take_stdin()?;
        let AppServerChild {
            child,
            process_tree,
            stdout,
            ..
        } = server;
        let inbox = spawn_stdio_json_value_reader(stdout, "Codex".to_string());

        Ok(Self::from_transport(
            AppServerWrite::Stdio(Arc::new(AsyncMutex::new(stdin))),
            inbox,
            process_tree,
            child,
        ))
    }

    async fn spawn_websocket(
        cmd: &str,
        cwd: Option<&str>,
        agent: Option<&protocol::SerializedAgent>,
    ) -> error::Result<Self> {
        let bind = loopback_ws_bind_address("XMATRIX_CODEX_WS_BIND", "codex app-server")?;
        let listen = format!("ws://{bind}");
        let app_args = codex_app_spawn_args(CodexTransportKind::WebSocket, Some(&listen));
        let mut server = AppServerChild::spawn(
            cmd,
            &app_args,
            cwd,
            Stdio::null(),
            "codex app-server WebSocket",
            |command| {
                // Codex says why it stopped on stderr (signed out, a bad
                // config): kept for the failure, still echoed to err.log.
                command.stderr(Stdio::piped());
                if let Some(agent) = agent {
                    apply_codex_app_agent_env(command, agent);
                }
            },
        )?;
        let stderr_tail = server.tee_stderr();
        let AppServerChild {
            mut child,
            mut process_tree,
            stdout,
            ..
        } = server;

        // Drain banner logs so the pipe cannot fill; readiness is polled over HTTP.
        config::spawn_profile_task(async move {
            let mut lines = BufReader::new(stdout).lines();
            while let Ok(Some(_line)) = lines.next_line().await {}
        });

        let ws_url = format!("ws://{bind}/");
        let readyz = format!("http://{bind}/readyz");
        let deadline = Instant::now() + Duration::from_secs(20);
        let mut last_err = None;
        let mut ws_stream = None;
        while Instant::now() < deadline {
            let _ = reqwest_client()
                .get(&readyz)
                .timeout(Duration::from_secs(1))
                .send()
                .await;
            match tokio_tungstenite::connect_async_with_config(
                &ws_url,
                Some(provider_websocket_config()),
                // A thread request may immediately follow the initialized notification.
                true,
            )
            .await
            {
                Ok((stream, _)) => {
                    ws_stream = Some(stream);
                    break;
                }
                Err(err) => {
                    last_err = Some(err.to_string());
                    tokio::time::sleep(Duration::from_millis(150)).await;
                }
            }
            if let Some(status) = child.try_wait().ok().flatten() {
                let _ = process_tree.terminate();
                // Its last stderr lines may still be in the pipe.
                tokio::time::sleep(Duration::from_millis(200)).await;
                return Err(CliError::Launch(with_stderr_tail(
                    format!("codex app-server exited ({status}) before WebSocket became ready"),
                    &stderr_tail,
                )));
            }
        }
        let Some(ws) = ws_stream else {
            terminate_app_server(&mut process_tree, &mut child).await;
            return Err(CliError::Launch(format!(
                "Timed out connecting to codex app-server WebSocket ({ws_url}){}",
                last_err.map(|err| format!(": {err}")).unwrap_or_default()
            )));
        };

        let (write, read) = ws.split();
        let inbox = spawn_ws_json_value_reader(read, "Codex".to_string());

        eprintln!(
            "{} Connected to Codex app-server WebSocket at {bind}",
            "✓".green().bold()
        );

        Ok(Self::from_transport(
            AppServerWrite::WebSocket(Arc::new(AsyncMutex::new(write))),
            inbox,
            process_tree,
            child,
        ))
    }

    async fn write_message(&self, value: &Value) -> error::Result<()> {
        write_codex_app_message(&self.write, value).await
    }

    fn interrupter(&self) -> CodexAppInterrupter {
        CodexAppInterrupter {
            write: self.write.clone(),
            active_turn: self.active_turn.clone(),
            graceful_interrupt: self.graceful_interrupt.clone(),
            pending_steers: self.pending_steers.clone(),
            questions: self.questions.clone(),
        }
    }

    fn set_active_turn(&self, active_turn: Option<CodexActiveTurn>) {
        if let Ok(mut guard) = self.active_turn.lock() {
            *guard = active_turn;
        }
    }

    fn clear_active_turn(&self, thread_id: &str, turn_id: Option<&str>) {
        if let Ok(mut guard) = self.active_turn.lock() {
            let should_clear = guard.as_ref().is_some_and(|active| {
                active.thread_id == thread_id
                    && turn_id.map(|id| active.turn_id == id).unwrap_or(true)
            });
            if should_clear {
                *guard = None;
            }
        }
    }

    fn observe_graceful_interrupt(&self, message: &Value) {
        let mut guard = match self.graceful_interrupt.lock() {
            Ok(guard) => guard,
            Err(_) => return,
        };
        let Some(interrupt) = guard.as_ref() else {
            return;
        };

        let params = message.get("params").unwrap_or(&Value::Null);
        let method = message.get("method").and_then(Value::as_str);
        let same_thread =
            params.get("threadId").and_then(Value::as_str) == Some(interrupt.thread_id.as_str());
        let event_turn_id = codex_app_event_turn_id(params);
        let same_turn = event_turn_id
            .map(|turn_id| turn_id == interrupt.turn_id)
            .unwrap_or(true);
        let quiesced = same_thread
            && ((method == Some("thread/status/changed")
                && params
                    .get("status")
                    .and_then(|status| status.get("type"))
                    .and_then(Value::as_str)
                    == Some("idle"))
                || (method == Some("turn/completed") && same_turn));
        let rejected = message.get("id").and_then(Value::as_str)
            == Some(interrupt.request_id.as_str())
            && message.get("error").is_some();

        if !quiesced && !rejected {
            return;
        }
        let interrupt = guard.take().expect("graceful interrupt disappeared");
        let result = if rejected {
            Err(CliError::Launch(format!(
                "codex app-server turn/interrupt failed: {}",
                message.get("error").unwrap_or(&Value::Null)
            )))
        } else {
            Ok(())
        };
        let _ = interrupt.quiesced.send(result);
    }
}

fn codex_app_agent_env(agent: &protocol::SerializedAgent) -> Vec<(&'static str, String)> {
    let mut env = vec![
        ("XMATRIX_AGENT_NAME", agent.name.clone()),
        ("XMATRIX_AGENT_ID", agent.id.clone()),
        ("XMATRIX_AGENT_SESSION", "1".to_string()),
    ];
    if let Some(instance_id) = agent
        .instance_id
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        env.push(("XMATRIX_AGENT_INSTANCE_ID", instance_id.to_string()));
    }
    env
}

fn apply_codex_app_agent_env(
    command: &mut tokio::process::Command,
    agent: &protocol::SerializedAgent,
) {
    for (key, value) in codex_app_agent_env(agent) {
        command.env(key, value);
    }
}

impl CodexAppInterrupter {
    /// Answer the requestUserInput or approval `reply` is for. False when none
    /// is parked (the card outlived its turn): the reply is then an ordinary message.
    pub(crate) async fn answer_question(
        &self,
        reply: &crate::runtime_harness_questions::QuestionnaireReply,
    ) -> bool {
        let Some(parked) = self.questions.take(&reply.request_key) else {
            return false;
        };
        write_codex_parked_answer(&self.write, parked, Some(&reply.answers))
            .await
            .is_ok()
    }

    /// Answer every parked question or approval with cancel/empty: the person
    /// typed a message instead or the turn ended, so Codex must not wait on a
    /// card any longer.
    pub(crate) async fn cancel_questions(&self) {
        self.cancel_questions_with_reason(None).await;
    }

    pub(crate) async fn cancel_questions_with_reason(&self, reason: Option<&str>) {
        for parked in self.questions.drain_with_reason(reason) {
            let _ = write_codex_parked_answer(&self.write, parked, None).await;
        }
    }

    pub(crate) fn has_parked_questions(&self) -> bool {
        self.questions.any()
    }

    fn current_turn(&self) -> Option<CodexActiveTurn> {
        self.active_turn.lock().ok().and_then(|guard| guard.clone())
    }

    /// Join `text` to the running turn with `turn/steer`. `None` with no turn
    /// running; otherwise the response to wait for, since only an accepted
    /// steer means Codex has the message.
    async fn begin_steer(
        &self,
        text: &str,
    ) -> error::Result<Option<oneshot::Receiver<Result<(), String>>>> {
        let Some(active_turn) = self.current_turn() else {
            return Ok(None);
        };
        let request_id = format!("xmatrix-steer-{}", uuid::Uuid::new_v4());
        let accepted = self.pending_steers.register(&request_id);
        let written = write_codex_app_message(
            &self.write,
            &serde_json::json!({
                "jsonrpc": "2.0",
                "id": request_id,
                "method": "turn/steer",
                "params": {
                    "threadId": active_turn.thread_id,
                    "expectedTurnId": active_turn.turn_id,
                    "input": [{ "type": "text", "text": text, "text_elements": [] }],
                },
            }),
        )
        .await;
        if let Err(err) = written {
            self.pending_steers.forget(&request_id);
            return Err(err);
        }
        Ok(Some(accepted))
    }

    pub(crate) async fn interrupt_active_turn(&self) -> error::Result<bool> {
        let Some(active_turn) = self.current_turn() else {
            return Ok(false);
        };
        let request_id = format!("xmatrix-interrupt-{}", uuid::Uuid::new_v4());
        write_codex_turn_interrupt(
            &self.write,
            &request_id,
            &active_turn.thread_id,
            &active_turn.turn_id,
        )
        .await?;
        if let Ok(mut guard) = self.active_turn.lock()
            && guard.as_ref().is_some_and(|current| {
                current.thread_id == active_turn.thread_id && current.turn_id == active_turn.turn_id
            })
        {
            *guard = None;
        }
        Ok(true)
    }

    async fn begin_graceful_interrupt(
        &self,
    ) -> error::Result<Option<CodexGracefulInterruptWaiter>> {
        let Some(active_turn) = self.current_turn() else {
            return Ok(None);
        };
        let request_id = format!("xmatrix-shutdown-interrupt-{}", uuid::Uuid::new_v4());
        let (quiesced_tx, quiesced_rx) = oneshot::channel();
        {
            let mut guard = self.graceful_interrupt.lock().map_err(|_| {
                CliError::Launch("codex graceful interrupt state lock poisoned".into())
            })?;
            *guard = Some(CodexGracefulInterrupt {
                request_id: request_id.clone(),
                thread_id: active_turn.thread_id.clone(),
                turn_id: active_turn.turn_id.clone(),
                quiesced: quiesced_tx,
            });
        }
        if let Err(err) = write_codex_turn_interrupt(
            &self.write,
            &request_id,
            &active_turn.thread_id,
            &active_turn.turn_id,
        )
        .await
        {
            if let Ok(mut guard) = self.graceful_interrupt.lock()
                && guard
                    .as_ref()
                    .is_some_and(|interrupt| interrupt.request_id == request_id)
            {
                *guard = None;
            }
            return Err(err);
        }
        Ok(Some(CodexGracefulInterruptWaiter {
            thread_id: active_turn.thread_id,
            turn_id: active_turn.turn_id,
            quiesced: quiesced_rx,
            active_turn: self.active_turn.clone(),
        }))
    }
}

impl CodexGracefulInterruptWaiter {
    async fn wait(self) -> error::Result<()> {
        let result = self.quiesced.await.map_err(|_| {
            CliError::Launch("codex graceful interrupt acknowledgement channel closed".into())
        })?;
        if result.is_ok()
            && let Ok(mut guard) = self.active_turn.lock()
            && guard.as_ref().is_some_and(|active| {
                active.thread_id == self.thread_id && active.turn_id == self.turn_id
            })
        {
            *guard = None;
        }
        result
    }
}

async fn write_codex_app_message(write: &AppServerWrite, value: &Value) -> error::Result<()> {
    write
        .send(value, "codex app-server", "codex app-server WebSocket")
        .await
}

async fn write_codex_rpc_result(
    write: &AppServerWrite,
    request_id: Value,
    result: Value,
) -> error::Result<()> {
    write_codex_app_message(
        write,
        &serde_json::json!({
            "jsonrpc": "2.0",
            "id": request_id,
            "result": result,
        }),
    )
    .await
}

async fn write_codex_question_answer(
    write: &AppServerWrite,
    request_id: Value,
    answers: &crate::runtime_harness_questions::HarnessAnswers,
) -> error::Result<()> {
    write_codex_rpc_result(
        write,
        request_id,
        crate::runtime_harness_questions::codex_answer_result(answers),
    )
    .await
}

async fn write_codex_parked_answer(
    write: &AppServerWrite,
    parked: CodexParkedRequest,
    answers: Option<&crate::runtime_harness_questions::HarnessAnswers>,
) -> error::Result<()> {
    match parked {
        CodexParkedRequest::UserInput { request_id } => {
            let empty = crate::runtime_harness_questions::HarnessAnswers::default();
            write_codex_question_answer(write, request_id, answers.unwrap_or(&empty)).await
        }
        CodexParkedRequest::Approval { request_id, kind } => {
            let result = match answers {
                Some(answers) => {
                    crate::runtime_harness_questions::codex_approval_answer_result(&kind, answers)
                }
                None => crate::runtime_harness_questions::codex_approval_cancel_result(&kind),
            };
            write_codex_rpc_result(write, request_id, result).await
        }
    }
}

async fn write_codex_turn_interrupt(
    write: &AppServerWrite,
    request_id: &str,
    thread_id: &str,
    turn_id: &str,
) -> error::Result<()> {
    write_codex_app_message(
        write,
        &serde_json::json!({
            "jsonrpc": "2.0",
            "id": request_id,
            "method": "turn/interrupt",
            "params": {
                "threadId": thread_id,
                "turnId": turn_id,
            },
        }),
    )
    .await
}

fn codex_transport_kind() -> CodexTransportKind {
    match xmatrix_cli_core::run_env::var("XMATRIX_CODEX_TRANSPORT") {
        Ok(value) => match value.trim().to_ascii_lowercase().as_str() {
            "stdio" | "std" | "pipe" => CodexTransportKind::Stdio,
            "ws" | "websocket" | "serve" | "server" | "" => CodexTransportKind::WebSocket,
            other => {
                eprintln!(
                    "{} Unknown XMATRIX_CODEX_TRANSPORT={other:?}; using WebSocket",
                    "⚠".yellow().bold()
                );
                CodexTransportKind::WebSocket
            }
        },
        // Codex app-server defaults to its local WebSocket transport.
        Err(_) => CodexTransportKind::WebSocket,
    }
}

fn codex_app_spawn_args(transport: CodexTransportKind, listen: Option<&str>) -> Vec<String> {
    // Global `-c` overrides go before the subcommand. Outside Plan mode Codex
    // withholds request_user_input unless this feature is on; with it, its
    // questions reach the channel as cards.
    let mut args = vec![
        "-c".to_string(),
        "features.default_mode_request_user_input=true".to_string(),
    ];
    args.push("app-server".to_string());
    match transport {
        CodexTransportKind::Stdio => {
            // Default upstream transport is stdio://; keep explicit for clarity.
            args.push("--listen".to_string());
            args.push("stdio://".to_string());
        }
        CodexTransportKind::WebSocket => {
            let listen = listen.unwrap_or("ws://127.0.0.1:0");
            args.push("--listen".to_string());
            args.push(listen.to_string());
        }
    }
    args
}

const CODEX_GOAL_TOOL_NAMESPACE: &str = "goal";

enum CodexGoalToolCallOutcome {
    Applied(Option<protocol::AgentGoalStatus>),
    Failed,
}

fn codex_goal_dynamic_tools() -> Value {
    serde_json::json!([{
        "type": "namespace",
        "name": CODEX_GOAL_TOOL_NAMESPACE,
        "description": "Read and control this Codex thread's persisted goal.",
        "tools": [
            {
                "type": "function",
                "name": "set",
                "description": "Partially update the current goal. Supply one or more of objective or status. Status may be active, paused, blocked, usageLimited, or complete.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "objective": {
                            "type": ["string", "null"],
                            "description": "New goal objective. Omit to preserve the current objective."
                        },
                        "status": {
                            "enum": ["active", "paused", "blocked", "usageLimited", "complete", null],
                            "description": "New persisted goal status. Omit to preserve the current status."
                        }
                    },
                    "additionalProperties": false,
                    "minProperties": 1
                }
            },
            {
                "type": "function",
                "name": "get",
                "description": "Return the current persisted goal, including status and resource usage.",
                "inputSchema": {
                    "type": "object",
                    "properties": {},
                    "additionalProperties": false
                }
            },
            {
                "type": "function",
                "name": "clear",
                "description": "Remove the current persisted goal completely.",
                "inputSchema": {
                    "type": "object",
                    "properties": {},
                    "additionalProperties": false
                }
            }
        ]
    }])
}

fn codex_goal_set_patch_from_tool_arguments(arguments: &Value) -> error::Result<Value> {
    let Value::Object(arguments) = arguments else {
        return Err(CliError::Launch(
            "goal.set arguments must be a JSON object".into(),
        ));
    };
    let allowed = ["objective", "status"];
    if let Some(key) = arguments
        .keys()
        .find(|key| !allowed.contains(&key.as_str()))
    {
        return Err(CliError::Launch(format!(
            "goal.set does not accept argument '{key}'"
        )));
    }
    if arguments.is_empty() {
        return Err(CliError::Launch(
            "goal.set requires objective or status".into(),
        ));
    }

    if let Some(objective) = arguments.get("objective")
        && !objective.is_null()
        && objective.as_str().is_none()
    {
        return Err(CliError::Launch(
            "goal.set objective must be a string or null".into(),
        ));
    }
    if let Some(status) = arguments.get("status") {
        let valid = status.is_null()
            || status.as_str().is_some_and(|status| {
                matches!(
                    status,
                    "active" | "paused" | "blocked" | "usageLimited" | "complete"
                )
            });
        if !valid {
            return Err(CliError::Launch(
                "goal.set status must be active, paused, blocked, usageLimited, complete, or null"
                    .into(),
            ));
        }
    }
    Ok(Value::Object(arguments.clone()))
}

impl CodexAppSession {
    async fn notify(&self, method: &str) -> error::Result<()> {
        self.write_message(&serde_json::json!({
            "jsonrpc": "2.0",
            "method": method,
        }))
        .await
    }
    async fn request(&mut self, method: &str, params: Value) -> error::Result<Value> {
        let id = self.next_id;
        self.next_id += 1;
        let mut request = serde_json::json!({
            "jsonrpc": "2.0",
            "id": id,
            "method": method,
        });
        if !params.is_null() {
            request["params"] = params;
        }
        self.write_message(&request).await?;

        let response =
            tokio::time::timeout(Duration::from_secs(CODEX_APP_REQUEST_TIMEOUT_SECS), async {
                while let Some(message) = self.inbox.recv().await {
                    self.observe_graceful_interrupt(&message);
                    if self.pending_steers.answer(&message) {
                        continue;
                    }
                    if self.observe_parameter_notification(&message) {
                        continue;
                    }
                    if message.get("method").is_some()
                        || message.get("id").and_then(Value::as_u64) != Some(id)
                    {
                        self.inbox.defer(message)?;
                        continue;
                    }
                    if let Some(error) = message.get("error") {
                        return Err(CliError::Launch(format!(
                            "codex app-server {method} failed: {error}"
                        )));
                    }
                    return Ok(message.get("result").cloned().unwrap_or(Value::Null));
                }

                Err(self.inbox.error())
            })
            .await;

        response.unwrap_or_else(|_| {
            Err(CliError::Launch(format!(
                "codex app-server {method} timed out after {CODEX_APP_REQUEST_TIMEOUT_SECS}s"
            )))
        })
    }

    fn require_thread_id(&self) -> error::Result<String> {
        self.thread_id
            .clone()
            .ok_or_else(|| CliError::Launch("codex app-server thread not initialized".into()))
    }

    async fn update_goal(&mut self, patch: Value) -> error::Result<Value> {
        let thread_id = self.require_thread_id()?;
        let Value::Object(mut params) = patch else {
            return Err(CliError::Launch(
                "codex goal update must be a JSON object".into(),
            ));
        };
        params.insert("threadId".to_string(), Value::String(thread_id));
        self.request("thread/goal/set", Value::Object(params)).await
    }

    async fn set_goal(&mut self, objective: &str) -> error::Result<Value> {
        self.update_goal(serde_json::json!({
            "objective": objective,
            "status": "active",
        }))
        .await
    }

    async fn clear_goal(&mut self) -> error::Result<Value> {
        let thread_id = self.require_thread_id()?;
        self.request("thread/goal/clear", serde_json::json!({ "threadId": thread_id }))
            .await
    }

    async fn get_goal(&mut self) -> error::Result<Value> {
        let thread_id = self.require_thread_id()?;
        self.request("thread/goal/get", serde_json::json!({ "threadId": thread_id }))
            .await
    }

    async fn resume_goal(&mut self) -> error::Result<Value> {
        let thread_id = self.require_thread_id()?;
        let current = self.get_goal().await?;
        let params = codex_resume_goal_params(&thread_id, &current)?;
        self.request("thread/goal/set", params).await
    }

    async fn pause_goal(&mut self) -> error::Result<Value> {
        self.update_goal(serde_json::json!({ "status": "paused" }))
            .await
    }

    /// Show a requestUserInput as a card and park it for the answer; with no
    /// channel to show it in, answer it with nothing at once.
    async fn park_codex_question(
        &mut self,
        message: &Value,
        relay: Option<&Arc<agent_instance_connection::AgentInstanceConnectionClient>>,
        channel_id: Option<&str>,
    ) {
        let request_id = message.get("id").cloned().unwrap_or(Value::Null);
        let params = message.get("params").unwrap_or(&Value::Null);
        let questions = crate::runtime_harness_questions::codex_questions(params);
        let key = params
            .get("itemId")
            .and_then(Value::as_str)
            .map(ToString::to_string)
            .unwrap_or_else(|| request_id.to_string());
        match (relay, channel_id) {
            (Some(relay), Some(channel_id)) if !questions.is_empty() => {
                let card = crate::runtime_harness_questions::publish_questionnaire(
                    relay,
                    channel_id,
                    crate::runtime_harness_questions::questionnaire_message(
                        "codex", "Codex", &key, &questions,
                    ),
                );
                self.questions
                    .park(key, CodexParkedRequest::UserInput { request_id }, card);
            }
            _ => {
                let _ =
                    write_codex_question_answer(&self.write, request_id, &Default::default()).await;
            }
        }
    }

    /// Handle a Codex app-server approval ServerRequest (`item/*/requestApproval`
    /// or legacy `execCommandApproval` / `applyPatchApproval`). In `full` mode or
    /// for a plain `xmatrix` command, approves immediately; in `ask` mode, shows
    /// a permission card in the Channel and parks the request until answered.
    async fn handle_codex_approval_request(
        &mut self,
        message: &Value,
        relay: Option<&Arc<agent_instance_connection::AgentInstanceConnectionClient>>,
        channel_id: Option<&str>,
    ) -> bool {
        let Some(method) = message.get("method").and_then(Value::as_str) else {
            return false;
        };
        let Some(request_id) = message.get("id").cloned() else {
            return false;
        };
        if message.get("result").is_some() || message.get("error").is_some() {
            return false;
        }
        let params = message.get("params").unwrap_or(&Value::Null);
        let Some(spec) =
            crate::runtime_harness_questions::codex_approval_request(method, &request_id, params)
        else {
            return false;
        };
        if launch_access().approves_requests
            || spec
                .command
                .as_deref()
                .is_some_and(crate::runtime_harness_questions::is_plain_xmatrix_command)
        {
            let _ = write_codex_rpc_result(
                &self.write,
                request_id,
                crate::runtime_harness_questions::codex_approval_allow_result(&spec.kind),
            )
            .await;
            return true;
        }
        match (relay, channel_id) {
            (Some(relay), Some(channel_id)) => {
                let question = crate::runtime_harness_questions::codex_approval_question(&spec.what);
                let card = crate::runtime_harness_questions::publish_questionnaire(
                    relay,
                    channel_id,
                    crate::runtime_harness_questions::questionnaire_message(
                        "codex",
                        "Codex",
                        &spec.key,
                        &[question],
                    ),
                );
                self.questions.park(
                    spec.key,
                    CodexParkedRequest::Approval {
                        request_id,
                        kind: spec.kind,
                    },
                    card,
                );
            }
            _ => {
                let _ = write_codex_rpc_result(
                    &self.write,
                    request_id,
                    crate::runtime_harness_questions::codex_approval_cancel_result(&spec.kind),
                )
                .await;
            }
        }
        true
    }

    async fn handle_goal_dynamic_tool_call(
        &mut self,
        message: &Value,
    ) -> Option<CodexGoalToolCallOutcome> {
        if message.get("method").and_then(Value::as_str) != Some("item/tool/call") {
            return None;
        }
        let params = message.get("params").unwrap_or(&Value::Null);
        if params.get("namespace").and_then(Value::as_str) != Some(CODEX_GOAL_TOOL_NAMESPACE) {
            return None;
        }
        let request_id = message.get("id").cloned().unwrap_or(Value::Null);
        let current_thread_id = self.thread_id.clone().unwrap_or_default();
        let requested_thread_id = params
            .get("threadId")
            .and_then(Value::as_str)
            .unwrap_or_default();
        let operation = if requested_thread_id != current_thread_id {
            Err(CliError::Launch(
                "goal tool call does not belong to the current Codex thread".into(),
            ))
        } else {
            match params.get("tool").and_then(Value::as_str) {
                Some("set") => match codex_goal_set_patch_from_tool_arguments(
                    params.get("arguments").unwrap_or(&Value::Null),
                ) {
                    Ok(patch) => match self.update_goal(patch).await {
                        Ok(value) => match codex_goal_status_from_get_response(&value) {
                            Some(goal) => Ok((value, Some(goal))),
                            None => Err(CliError::Launch(
                                "codex goal.set response did not contain the updated goal".into(),
                            )),
                        },
                        Err(err) => Err(err),
                    },
                    Err(err) => Err(err),
                },
                Some("get") => self.get_goal().await.map(|value| {
                    let goal = codex_goal_status_from_get_response(&value);
                    (value, goal)
                }),
                Some("clear") => self.clear_goal().await.map(|value| (value, None)),
                Some(tool) => Err(CliError::Launch(format!(
                    "unknown {CODEX_GOAL_TOOL_NAMESPACE} tool '{tool}'"
                ))),
                None => Err(CliError::Launch(
                    "goal tool call is missing its tool name".into(),
                )),
            }
        };

        let (success, text, outcome) = match operation {
            Ok((value, goal)) => (
                true,
                serde_json::to_string(&value).unwrap_or_else(|_| value.to_string()),
                CodexGoalToolCallOutcome::Applied(goal),
            ),
            Err(err) => (false, err.to_string(), CodexGoalToolCallOutcome::Failed),
        };
        if let Err(err) = self
            .write_message(&serde_json::json!({
                "jsonrpc": "2.0",
                "id": request_id,
                "result": {
                    "contentItems": [{ "type": "inputText", "text": text }],
                    "success": success,
                },
            }))
            .await
        {
            eprintln!(
                "{} failed to answer Codex goal tool call: {err}",
                "⚠".yellow().bold()
            );
            return Some(CodexGoalToolCallOutcome::Failed);
        }
        Some(outcome)
    }

    async fn list_models(&mut self) -> error::Result<Vec<protocol::AgentModelInfo>> {
        self.parameter_catalogs.clear();
        self.fast_tiers.clear();
        let mut models = Vec::new();
        let mut cursor: Option<String> = None;
        for _ in 0..10 {
            let mut params = serde_json::json!({
                "limit": 100,
                "includeHidden": false,
            });
            if let Some(value) = cursor.as_deref() {
                params["cursor"] = Value::String(value.to_string());
            }
            let result = self.request("model/list", params).await?;
            for entry in result
                .get("data")
                .and_then(Value::as_array)
                .into_iter()
                .flatten()
            {
                let Some(model) = entry.get("model").and_then(Value::as_str) else {
                    continue;
                };
                let tiers = entry.get("serviceTiers").and_then(Value::as_array);
                let values: Vec<String> = tiers
                    .into_iter()
                    .flatten()
                    .filter_map(|t| t.get("id")?.as_str().map(str::to_string))
                    .collect();
                let mut parameters = Vec::new();
                if let Some(mut parameter) =
                    crate::harness_parameters::choice("serviceTier", "Service tier", values, None)
                {
                    parameter.kind = Some(protocol::HarnessParameterKind::Enum);
                    crate::harness_parameters::add_choice_metadata(
                        &mut parameter,
                        tiers.unwrap_or(&Vec::new()),
                        "id",
                        "name",
                    );
                    parameters.push(parameter);
                }
                if let Some(tier) = tiers.into_iter().flatten().find(|t| {
                    t.get("name")
                        .and_then(Value::as_str)
                        .is_some_and(|name| name.eq_ignore_ascii_case("fast"))
                        || t.get("id")
                            .and_then(Value::as_str)
                            .is_some_and(|id| id == "fast" || id == "priority")
                }) && let Some(id) = tier.get("id").and_then(Value::as_str).filter(|id| {
                    parameters
                        .iter()
                        .any(|p| p.id == "serviceTier" && p.options.iter().any(|v| v == id))
                }) {
                    self.fast_tiers.insert(model.to_string(), id.to_string());
                    if let Some(mut parameter) = crate::harness_parameters::choice(
                        "fast",
                        "Fast",
                        vec!["on".into(), "off".into()],
                        None,
                    ) {
                        parameter.alias_of = Some("serviceTier".into());
                        parameters.push(parameter);
                    }
                }
                self.parameter_catalogs
                    .insert(model.to_string(), parameters);
            }
            models.extend(codex_model_catalog_from_response(&result));
            cursor = result
                .get("nextCursor")
                .and_then(Value::as_str)
                .map(str::trim)
                .filter(|value| !value.is_empty())
                .map(str::to_string);
            if cursor.is_none() {
                break;
            }
        }
        Ok(models)
    }

    fn parameters(
        &self,
        models: &[protocol::AgentModelInfo],
        model: Option<&str>,
        effort: Option<&str>,
    ) -> Vec<protocol::HarnessParameter> {
        let mut result = crate::harness_parameters::model_parameters(models, model, effort);
        result.extend(self.schema_parameters.clone());
        result.extend(
            model
                .and_then(|m| self.parameter_catalogs.get(m))
                .cloned()
                .unwrap_or_default(),
        );
        for parameter in &mut result {
            let value = if self.reset_service_tier
                && matches!(parameter.id.as_str(), "fast" | "serviceTier")
            {
                None
            } else if parameter.id == "fast" {
                self.observed_parameters.get("serviceTier").map(|tier| {
                    if tier.as_str()
                        == model
                            .and_then(|m| self.fast_tiers.get(m))
                            .map(String::as_str)
                        && tier.is_string()
                    {
                        "on".into()
                    } else {
                        "off".into()
                    }
                })
            } else {
                self.observed_parameters
                    .get(&parameter.id)
                    .filter(|v| {
                        !(v.is_null()
                            || parameter.id == "serviceTier" && v.as_str() == Some("default"))
                    })
                    .map(|value| {
                        value
                            .as_str()
                            .map(str::to_string)
                            .unwrap_or_else(|| value.to_string())
                    })
            };
            if let Some(value) = value.filter(|v| parameter.options.contains(v)) {
                parameter.current_value = Some(value);
            }
        }
        result
    }

    fn select_parameter(
        &mut self,
        parameters: &[protocol::HarnessParameter],
        model: Option<&str>,
        id: &str,
        value: &str,
    ) -> Result<(), String> {
        let parameter = crate::harness_parameters::validate(parameters, id, value)?;
        let value = crate::harness_parameters::canonical_value(parameter, value).unwrap();
        let selected = if id == "fast" {
            if value == "off" {
                Value::Null
            } else {
                Value::String(
                    model
                        .and_then(|m| self.fast_tiers.get(m))
                        .ok_or_else(|| "Fast tier is unavailable".to_string())?
                        .clone(),
                )
            }
        } else if id == "serviceTier" {
            Value::String(value.to_string())
        } else if self.schema_parameters.iter().any(|p| p.id == id) {
            crate::harness_parameters::native_schema_value(&self.native_parameter_schema, id, value)
                .ok_or_else(|| format!("Harness parameter '{id}' has no native binding"))?
        } else {
            return Err(format!("Harness parameter '{id}' has no native binding"));
        };
        self.selected_parameters.insert(
            if id == "fast" { "serviceTier" } else { id }.into(),
            selected,
        );
        if id == "fast" || id == "serviceTier" {
            self.reset_service_tier = false;
        }
        Ok(())
    }

    fn clear_model_parameters(&mut self) {
        // An omitted native field retains the previous thread override. Clear
        // that override explicitly on the next turn, preserving global knobs.
        if self.selected_parameters.remove("serviceTier").is_some() {
            self.reset_service_tier = true;
        }
    }

    fn parameter_value_supported(
        &self,
        parameter: &protocol::HarnessParameter,
        value: &Value,
    ) -> bool {
        if parameter.id == "serviceTier" {
            value.is_null()
                || value
                    .as_str()
                    .is_some_and(|v| parameter.options.iter().any(|option| option == v))
        } else {
            parameter.options.iter().any(|option| {
                crate::harness_parameters::native_schema_value(
                    &self.native_parameter_schema,
                    &parameter.id,
                    option,
                )
                .as_ref()
                    == Some(value)
            })
        }
    }

    fn pending_parameter_value(&self, id: &str, model: Option<&str>) -> Option<String> {
        let binding = if id == "fast" { "serviceTier" } else { id };
        self.selected_parameters
            .get(binding)
            .filter(|value| !self.native_setting_confirmed(binding, value))
            .map(|value| {
                if id == "fast" {
                    if value.as_str().is_some_and(|tier| {
                        model
                            .and_then(|m| self.fast_tiers.get(m))
                            .map(String::as_str)
                            == Some(tier)
                    }) {
                        "on".into()
                    } else {
                        "off".into()
                    }
                } else {
                    value
                        .as_str()
                        .map(str::to_string)
                        .unwrap_or_else(|| value.to_string())
                }
            })
    }

    fn parameter_status(
        &self,
        parameter: &protocol::HarnessParameter,
        model: Option<&str>,
    ) -> String {
        let pending = self.pending_parameter_value(&parameter.id, model);
        format!(
            "{}: {}; choices: {}{}",
            parameter.label,
            parameter
                .current_value
                .as_deref()
                .or_else(|| (parameter.id == "serviceTier")
                    .then(|| self.observed_parameters.get("serviceTier")?.as_str())
                    .flatten())
                .unwrap_or("provider state not reported"),
            parameter.options.join(", "),
            pending
                .map(|value| format!("; pending selection: {value}"))
                .unwrap_or_default()
        )
    }

    fn current_model(&self) -> Option<&str> {
        self.current_model.as_deref()
    }

    fn current_effort(&self) -> Option<&str> {
        self.current_effort.as_deref()
    }

    /// The signed-in account's quota, asked of this app-server with
    /// `account/rateLimits/read`. Codex reads its own credentials; the
    /// per-thread rate-limit snapshots a turn streams are never used as the
    /// account meter. `None` on a release without the method, an account
    /// without ChatGPT windows, or no answer in time.
    async fn read_account_usage(&mut self) -> Option<protocol::LlmUsage> {
        const ACCOUNT_READ_TIMEOUT: Duration = Duration::from_secs(10);
        if !codex_quota::account_rate_limits_supported(self.codex_version) {
            return None;
        }
        let params = codex_quota::account_rate_limits_params(self.codex_version);
        let read = self.request(codex_quota::ACCOUNT_RATE_LIMITS_METHOD, params);
        match tokio::time::timeout(ACCOUNT_READ_TIMEOUT, read).await {
            Ok(Ok(result)) => codex_quota::codex_account_usage_from_response(&result),
            Ok(Err(err)) => {
                if xmatrix_cli_core::run_env::var_os("XMATRIX_CODEX_QUOTA_DEBUG").is_some() {
                    eprintln!("{} codex quota {err}", "⚠".yellow().bold());
                }
                None
            }
            Err(_) => None,
        }
    }

    async fn next_message(&mut self) -> Option<Value> {
        let message = self.inbox.next().await?;
        self.observe_parameter_notification(&message);
        Some(message)
    }

    async fn handshake(&mut self) -> error::Result<()> {
        let initialized = self
            .request(
                "initialize",
                serde_json::json!({
                    "clientInfo": {
                        "name": "xmatrix",
                        "version": xmatrix_cli_core::version::current(),
                    },
                    "capabilities": {
                        "experimentalApi": true,
                    },
                }),
            )
            .await?;
        self.codex_version = codex_quota::codex_version_from_initialize(&initialized);
        self.notify("initialized").await?;
        Ok(())
    }

    async fn open_thread(
        &mut self,
        cwd: Option<&str>,
        resume_session_key: Option<&str>,
        resume_requested: bool,
    ) -> error::Result<()> {
        let resume_thread_id = resume_requested
            .then(|| load_codex_resume_session_id(resume_session_key))
            .flatten();
        // App-server accepts developerInstructions on thread/start and resume,
        // not turn/start or steer. Keep the reminder in the persistent native
        // context, including recovery, without promoting any user input.
        let developer_instructions = codex_thread_developer_instructions();
        // The sandbox and approval policy are the launch's access grant;
        // without them Codex applies its own configuration.
        let params = if let Some(thread_id) = resume_thread_id.as_deref() {
            codex_thread_resume_params(thread_id, cwd)
        } else {
            serde_json::json!({
                "cwd": cwd,
                "dynamicTools": codex_goal_dynamic_tools(),
            })
        };
        let mut params = with_access_session(params, &launch_access());
        if let Some(instructions) = developer_instructions {
            params["developerInstructions"] = Value::String(instructions);
        }
        let result = if let Some(thread_id) = resume_thread_id.as_deref() {
            match self.request("thread/resume", params).await {
                Ok(result) => result,
                Err(err) if codex_resume_refused_for_active_writer(&err) => {
                    let writer = load_codex_thread_writer(resume_session_key);
                    let processes =
                        tokio::task::spawn_blocking(runtime_daemon_idle_sleep::process_snapshot)
                            .await
                            .unwrap_or_default();
                    return Err(codex_thread_in_use_error(
                        thread_id,
                        writer.as_ref(),
                        &processes,
                    ));
                }
                Err(err) => return Err(err),
            }
        } else {
            self.request("thread/start", params).await?
        };
        self.thread_id = result
            .get("thread")
            .and_then(|thread| thread.get("id"))
            .and_then(Value::as_str)
            .map(ToString::to_string);
        self.current_model = result
            .get("thread")
            .and_then(|thread| thread.get("model"))
            .and_then(Value::as_str)
            .and_then(clean_run_model)
            .or_else(|| {
                result
                    .get("model")
                    .and_then(Value::as_str)
                    .and_then(clean_run_model)
            });
        self.current_effort = result
            .get("reasoningEffort")
            .and_then(Value::as_str)
            .and_then(clean_run_effort)
            .or_else(|| {
                result
                    .get("thread")
                    .and_then(|thread| thread.get("reasoningEffort"))
                    .and_then(Value::as_str)
                    .and_then(clean_run_effort)
            });
        self.observe_parameter_snapshot(&result);

        if self.thread_id.is_none() {
            return Err(CliError::Launch(
                "codex app-server thread start/resume did not return a thread id".into(),
            ));
        }
        save_codex_resume_session_id(resume_session_key, self.thread_id.as_deref())?;
        if let (Some(thread_id), Some(codex_pid)) = (self.thread_id.clone(), self.child.id()) {
            save_codex_thread_writer(
                resume_session_key,
                &CodexThreadWriter {
                    thread_id,
                    codex_pid,
                    wrapper_pid: std::process::id(),
                    run_id: non_empty_env("XMATRIX_RUN_ID"),
                    opened_at_millis: unix_millis_now(),
                },
            );
        }

        Ok(())
    }

    /// Run one isolated static `ready` turn on a disposable read-only thread
    /// during proactive New Flow standby warm-up (zero user or Space content),
    /// warming the provider connection and prefix cache without polluting the
    /// Run's own thread.
    async fn warm_up_inference(&mut self, cwd: Option<&str>) {
        let mut thread_params = serde_json::json!({
            "approvalPolicy": "never",
            "sandbox": "read-only",
        });
        if let Some(dir) = cwd.filter(|value| !value.trim().is_empty()) {
            thread_params["cwd"] = Value::String(dir.to_string());
        }
        let thread_result = match tokio::time::timeout(
            Duration::from_secs(15),
            self.request("thread/start", thread_params),
        )
        .await
        {
            Ok(Ok(result)) => result,
            Ok(Err(err)) => {
                eprintln!(
                    "{} codex standby warm-up thread failed: {err}",
                    "⚠".yellow().bold()
                );
                return;
            }
            Err(_) => return,
        };
        let Some(thread_id) = thread_result
            .get("thread")
            .and_then(|thread| thread.get("id"))
            .and_then(Value::as_str)
            .filter(|id| !id.is_empty())
            .map(str::to_string)
        else {
            return;
        };
        let turn_params = serde_json::json!({
            "threadId": thread_id,
            "input": [{
                "type": "text",
                "text": "Reply with ready only. Do not run tools or call commands.",
            }],
        });
        if let Err(err) = self.request("turn/start", turn_params).await {
            eprintln!(
                "{} codex standby static pre-inference skipped: {err}",
                "⚠".yellow().bold()
            );
            return;
        }
        let _ = tokio::time::timeout(Duration::from_secs(25), async {
            while let Some(message) = self.inbox.recv().await {
                if message.get("method").and_then(Value::as_str) == Some("turn/completed") {
                    break;
                }
            }
        })
        .await;
    }

    async fn initialize(
        &mut self,
        cwd: Option<&str>,
        resume_session_key: Option<&str>,
        resume_requested: bool,
    ) -> error::Result<()> {
        self.handshake().await?;
        self.open_thread(cwd, resume_session_key, resume_requested)
            .await
    }

    async fn submit_turn_attempt(
        &mut self,
        request: CodexTurnRequest<'_>,
        capacity_retry_offer: &mut Option<CodexCapacityRetryOffer>,
        hub_retry_available: bool,
    ) -> error::Result<CodexTurnResult> {
        let CodexTurnRequest {
            text,
            model,
            effort,
            attachments,
            agent,
            trace_relay,
            trace_channel_id,
            runtime_state,
            initial_goal,
            native,
            ..
        } = request;
        let trace = TurnTrace {
            relay: trace_relay,
            channel_id: trace_channel_id,
            source: "codex_app_server",
            agent,
        };
        if self.settings_uncertain {
            return Err(CliError::Launch(
                "Native parameter state is unconfirmed; restart the provider before work".into(),
            ));
        }
        self.apply_selected_settings(model)
            .await
            .map_err(CliError::Launch)?;
        let runtime_execution_id = runtime_state.and_then(AgentRuntimeStateTracker::execution_id);
        let text = redact_data_urls(text);
        let text =
            match runtime_state.and_then(|state| state.final_reply_instruction(trace_channel_id)) {
                Some(instruction) => format!("{text}\n\n{instruction}"),
                None => text,
            };
        let thread_id = self
            .thread_id
            .clone()
            .ok_or_else(|| CliError::Launch("codex app-server thread not initialized".into()))?;
        // `thread/resume` autonomously restarts an interrupted Codex turn and
        // queues its notifications while the resume request is in flight. Do
        // not submit the channel input a second time in that case: doing so
        // creates a second turn while the wrapper waits for the wrong turn id,
        // dropping the recovered turn's live trace and completion forever.
        let recovered_turn_id = codex_active_turn_id_from_events(self.inbox.pending(), &thread_id);
        let turn_id = if let Some(turn_id) = recovered_turn_id.as_deref() {
            Some(turn_id.to_string())
        } else if let Some(native) = native {
            // Compaction answers `{}` and names its turn in `turn/started`.
            let (method, params) = native.request(&thread_id);
            let result = self.request(method, params).await?;
            result
                .get("turn")
                .and_then(|turn| turn.get("id"))
                .and_then(Value::as_str)
                .map(ToString::to_string)
        } else {
            let (local_image_files, image_download_failed) = match materialize_local_image_files(
                attachments,
                trace_relay.map(Arc::as_ref),
            )
            .await
            {
                Ok(files) => (files, false),
                Err(err) => {
                    eprintln!(
                        "{} Failed to materialize Codex channel images: {err}",
                        "⚠".yellow().bold()
                    );
                    (LocalImageFiles::empty(), true)
                }
            };
            let text = if image_download_failed {
                codex_turn_text_with_unavailable_images(&text)
            } else {
                text.clone()
            };
            let text = append_local_attachment_prompt_lines(&text, attachments, &local_image_files);
            let input =
                codex_turn_input_items(&text, attachments, Some(local_image_files.image_paths()))?;
            let mut params = codex_turn_start_params(
                &thread_id,
                input,
                model,
                effort.or(self.current_effort.as_deref()),
            );
            let selected_model = model.or(self.current_model.as_deref());
            let mut parameters = self.schema_parameters.clone();
            parameters.extend(
                selected_model
                    .and_then(|m| self.parameter_catalogs.get(m))
                    .cloned()
                    .unwrap_or_default(),
            );
            for (id, value) in &self.selected_parameters {
                let supported = parameters.iter().find(|p| p.id == *id);
                if !supported.is_some_and(|p| self.parameter_value_supported(p, value)) {
                    return Err(CliError::Launch(format!(
                        "Selected parameter '{id}' is no longer available"
                    )));
                }
            }
            if let Some(object) = params.as_object_mut() {
                if self.reset_service_tier {
                    object.insert("serviceTier".into(), Value::Null);
                }
                object.extend(self.selected_parameters.clone());
            }
            if let Some(model) = params.get("model").and_then(Value::as_str) {
                self.current_model = Some(model.to_string());
            }
            if let Some(effort) = params.get("effort").and_then(Value::as_str) {
                self.current_effort = Some(effort.to_string());
            }
            let result = self.request("turn/start", params).await?;
            self.reset_service_tier = false;
            result
                .get("turn")
                .and_then(|turn| turn.get("id"))
                .and_then(Value::as_str)
                .map(ToString::to_string)
        };
        if let Some(turn_id) = turn_id.as_deref() {
            self.set_active_turn(Some(CodexActiveTurn {
                thread_id: thread_id.clone(),
                turn_id: turn_id.to_string(),
            }));
        }
        if let Some(runtime_state) = runtime_state {
            runtime_state.set_codex_turn(
                runtime_execution_id.as_deref(),
                &thread_id,
                turn_id.as_deref(),
                recovered_turn_id.is_none(),
            );
        }
        if recovered_turn_id.is_none() {
            trace
                .send(
                    "turn_started",
                    None,
                    None,
                    serde_json::json!({
                        "threadId": thread_id.clone(),
                        "turnId": turn_id.clone(),
                        "input": text,
                        "attachments": trace_attachment_summaries(attachments),
                    }),
                )
                .await;
        }

        let mut progress = CodexTurnProgress {
            latest_model: self.current_model.clone(),
            ..CodexTurnProgress::default()
        };
        let mut last_delta_sent = Instant::now();
        let mut message_phases: HashMap<String, String> = HashMap::new();
        let mut raw_response_streamed_items: HashSet<String> = HashSet::new();
        let mut latest_goal = initial_goal.cloned();
        let mut transport_recovery = CodexTransportRecoveryState::Healthy;
        let mut thread_activity = CodexThreadActivity::new(&thread_id, turn_id.as_deref());
        let mut completed_result: Option<CodexTurnResult> = None;
        let mut execution_observed = false;
        let mut pending_error: Option<(String, tokio::time::Instant)> = None;
        // Commands and tool calls open in this turn (docs/design/agent-status.md).
        let mut tool_waits = crate::runtime_waiting::ToolWaits::default();
        loop {
            report_runtime_waiting(
                trace_relay,
                runtime_state,
                tool_waits.waiting(Instant::now()),
            );
            let wait_timeout =
                codex_reconnect_wait_timeout(transport_recovery.awaiting_https_fallback());
            let wait_deadline = tool_waits.deadline(Instant::now());
            let next_message = if let Some((error, deadline)) = pending_error.as_ref() {
                match tokio::time::timeout_at(*deadline, self.next_message()).await {
                    Ok(message) => message,
                    Err(_) => {
                        // No terminal receipt means the provider may still be
                        // running. Fail visibly; never start overlapping work.
                        self.abandon_turn(
                            trace,
                            &thread_id,
                            turn_id.as_deref(),
                            &progress,
                            error,
                            false,
                        )
                        .await;
                        // Stop the uncertain provider without resuming it:
                        // a restart could autonomously recover an interrupted
                        // native turn before Hub authorized any continuation.
                        self.shutdown().await;
                        return Ok(progress.into_failure(
                            format!("Codex error: {error}"),
                            false,
                            latest_goal,
                        ));
                    }
                }
            } else {
                match wait_timeout {
                    Some(wait_timeout) => {
                        match tokio::time::timeout(wait_timeout, self.next_message()).await {
                            Ok(message) => message,
                            Err(_) => {
                                let error = codex_reconnect_wait_timeout_error(
                                    transport_recovery.last_exhausted_error().expect(
                                        "reconnect timeout requires an exhausted reconnect error",
                                    ),
                                    wait_timeout.as_secs().max(1),
                                );
                                if let (Some(relay), Some(channel_id)) =
                                    (trace_relay, trace_channel_id)
                                {
                                    let relay = relay.clone();
                                    send_agent_lifecycle(
                                        &relay,
                                        Some(channel_id),
                                        agent,
                                        "application",
                                        "failed",
                                        Some("codex_connection_lost"),
                                        Some(&error),
                                        Some(protocol::AgentLifecycleSnapshot {
                                            presence: Some("online".to_string()),
                                            run: Some("failed".to_string()),
                                            process: Some("online".to_string()),
                                        }),
                                    );
                                }
                                if let Some(result) = self
                                    .abandon_turn(
                                        trace,
                                        &thread_id,
                                        turn_id.as_deref(),
                                        &progress,
                                        &error,
                                        true,
                                    )
                                    .await
                                {
                                    return Ok(result);
                                }
                                return Err(CliError::Launch(error));
                            }
                        }
                    }
                    // Wake when the oldest open command turns into a wait, unless
                    // an event comes first; the inbox is a channel, so this is
                    // cancellation safe.
                    None => match wait_deadline {
                        Some(deadline) => {
                            match tokio::time::timeout_at(deadline.into(), self.next_message())
                                .await
                            {
                                Ok(message) => message,
                                Err(_) => continue,
                            }
                        }
                        None => self.next_message().await,
                    },
                }
            };
            let Some(message) = next_message else {
                if self.inbox.has_failure() {
                    let error = self.inbox.error().to_string();
                    let retryable = self.inbox.retryable();
                    if let Some(result) = self
                        .abandon_turn(
                            trace,
                            &thread_id,
                            turn_id.as_deref(),
                            &progress,
                            &error,
                            retryable,
                        )
                        .await
                    {
                        return Ok(result);
                    }
                    return Ok(progress.into_failure(error, retryable, latest_goal));
                }
                break;
            };
            self.observe_graceful_interrupt(&message);
            if self.pending_steers.answer(&message) {
                continue;
            }
            let method = message.get("method").and_then(Value::as_str);
            if method != Some("error") {
                // Any other app-server event means the stream recovered.
                transport_recovery.observe_non_error_event();
            }
            let params = message.get("params").unwrap_or(&Value::Null);
            let same_thread =
                params.get("threadId").and_then(Value::as_str) == Some(thread_id.as_str());
            // Batch only consecutive chunks of one item. Flush before a later
            // event is recorded, including a tool, error, or new turn/item.
            if (same_thread || method == Some("error"))
                && (method != Some("item/agentMessage/delta")
                    || params.get("itemId").and_then(Value::as_str)
                        != progress.delta_item_id.as_deref())
            {
                progress
                    .flush_trace_delta(trace, &thread_id, thread_activity.active_turn_id())
                    .await;
            }
            let activity_event = thread_activity.observe(method, params);
            let turn_id = thread_activity.active_turn_id().map(str::to_string);
            let same_active_turn =
                codex_app_event_matches_active_turn(params, &thread_id, turn_id.as_deref());
            if same_active_turn && codex_event_shows_execution(method, params) {
                execution_observed = true;
            }
            if same_active_turn
                && let (Some(relay), Some(channel_id)) = (trace_relay, trace_channel_id)
            {
                observe_codex_activity(&mut self.activity, relay, channel_id, method, params);
            }
            match &activity_event {
                CodexThreadActivityEvent::TurnStarted {
                    turn_id: next_turn_id,
                    continued,
                } => {
                    self.set_active_turn(Some(CodexActiveTurn {
                        thread_id: thread_id.clone(),
                        turn_id: next_turn_id.clone(),
                    }));
                    if let Some(runtime_state) = runtime_state {
                        runtime_state.set_codex_turn(
                            runtime_execution_id.as_deref(),
                            &thread_id,
                            Some(next_turn_id),
                            recovered_turn_id.is_none(),
                        );
                    }
                    if *continued {
                        completed_result = None;
                        progress.primary_output.clear();
                        progress.fallback_output.clear();
                        progress.delta_buffer.clear();
                        message_phases.clear();
                        raw_response_streamed_items.clear();
                        last_delta_sent = Instant::now();
                        trace
                            .send(
                                "turn_started",
                                None,
                                progress.latest_model.clone(),
                                serde_json::json!({
                                    "threadId": thread_id.clone(),
                                    "turnId": next_turn_id,
                                    "continued": true,
                                }),
                            )
                            .await;
                    }
                }
                CodexThreadActivityEvent::Active => {
                    if let Some(relay) = trace_relay {
                        send_presence(
                            relay,
                            Some("busy"),
                            PresencePatch::presentation(model_presentation(
                                progress.latest_model.clone(),
                                None,
                                progress.latest_usage.clone(),
                            ))
                            .goal(latest_goal.clone())
                            .runtime_state(runtime_state.map(AgentRuntimeStateTracker::snapshot)),
                        );
                    }
                }
                _ => {}
            }
            if method == Some("item/tool/requestUserInput") {
                self.park_codex_question(&message, trace_relay, trace_channel_id)
                    .await;
                continue;
            }
            if method == Some("serverRequest/resolved") {
                if let Some(resolved_id) = params.get("requestId") {
                    self.questions
                        .forget(|parked| parked.request_id() == resolved_id);
                }
                continue;
            }
            if self
                .handle_codex_approval_request(&message, trace_relay, trace_channel_id)
                .await
            {
                continue;
            }
            if method == Some("item/tool/call")
                && let Some(outcome) = self.handle_goal_dynamic_tool_call(&message).await
            {
                if let CodexGoalToolCallOutcome::Applied(goal) = outcome {
                    latest_goal = goal.clone();
                    if let Some(relay) = trace_relay {
                        send_presence(
                            relay,
                            Some("busy"),
                            PresencePatch::presentation(model_presentation(
                                progress.latest_model.clone(),
                                None,
                                progress.latest_usage.clone(),
                            ))
                            .goal(goal.clone())
                            .runtime_state(runtime_state.map(AgentRuntimeStateTracker::snapshot)),
                        );
                        if let Some(channel_id) = trace_channel_id {
                            send_llm_trace(
                                relay,
                                channel_id,
                                "goal_updated",
                                agent,
                                progress.latest_usage.clone(),
                                progress.latest_model.clone(),
                                serde_json::json!({ "codexGoal": goal }),
                            )
                            .await;
                        }
                    }
                }
                continue;
            }
            if same_active_turn {
                let discovered_model = progress
                    .latest_model
                    .is_none()
                    .then(|| extract_llm_model(&message))
                    .flatten();
                if let Some(model) = discovered_model {
                    progress.latest_model = Some(model.clone());
                    write_current_run_model(Some(&model));
                    if let Some(relay) = trace_relay {
                        send_presence(
                            relay,
                            Some("busy"),
                            PresencePatch::presentation(model_presentation(
                                Some(model),
                                None,
                                progress.latest_usage.clone(),
                            ))
                            .goal(latest_goal.clone())
                            .runtime_state(runtime_state.map(AgentRuntimeStateTracker::snapshot)),
                        );
                    }
                }
            }
            if same_thread && method == Some("thread/goal/cleared") {
                latest_goal = None;
                if let Some(relay) = trace_relay {
                    send_presence(
                        relay,
                        Some("busy"),
                        PresencePatch::presentation(model_presentation(
                            progress.latest_model.clone(),
                            None,
                            progress.latest_usage.clone(),
                        ))
                        .goal(None)
                        .runtime_state(runtime_state.map(AgentRuntimeStateTracker::snapshot)),
                    );
                }
            } else if same_thread && let Some(goal) = codex_goal_status_from_app_event(&message) {
                latest_goal = Some(goal.clone());
                if let Some(relay) = trace_relay {
                    send_presence(
                        relay,
                        Some("busy"),
                        PresencePatch::presentation(model_presentation(
                            progress.latest_model.clone(),
                            None,
                            progress.latest_usage.clone(),
                        ))
                        .goal(Some(goal))
                        .runtime_state(runtime_state.map(AgentRuntimeStateTracker::snapshot)),
                    );
                }
            }
            if let Some(method) = method {
                let runtime_trace_in_scope = same_thread || same_active_turn || method == "error";
                if runtime_trace_in_scope && should_publish_codex_runtime_trace(method, params) {
                    let event_turn_id = codex_app_event_turn_id(params).or(turn_id.as_deref());
                    send_codex_runtime_trace(
                        trace_relay,
                        trace_channel_id,
                        agent,
                        &thread_id,
                        event_turn_id,
                        method,
                        params,
                    )
                    .await;
                }
            }

            match method {
                Some("item/started") if same_active_turn => {
                    if let Some(item) = params.get("item") {
                        record_codex_agent_message_phase(item, &mut message_phases);
                        if let (Some(id), Some(wait)) = (
                            item.get("id").and_then(Value::as_str),
                            crate::runtime_waiting::codex_item_wait(item),
                        ) {
                            tool_waits.open(
                                id.to_string(),
                                wait,
                                Instant::now(),
                                unix_millis_now(),
                            );
                        }
                    }
                }
                Some("item/agentMessage/delta") if same_active_turn => {
                    if let Some(delta) = params.get("delta").and_then(Value::as_str) {
                        let item_id = params.get("itemId").and_then(Value::as_str);
                        // Feed live channel streaming immediately on every token (matching Claude)
                        // instead of waiting behind the 400ms / 160-byte trace coalesce buffer.
                        if let (Some(relay), Some(channel_id)) = (trace_relay, trace_channel_id) {
                            crate::runtime_live_output::text_with_message_id(
                                relay,
                                agent,
                                channel_id,
                                item_id,
                                delta,
                            );
                        }
                        if let Some(item_id) = codex_response_item_id(params) {
                            raw_response_streamed_items.insert(item_id);
                        }
                        let item_phase = item_id
                            .and_then(|item_id| message_phases.get(item_id))
                            .map(String::as_str);
                        if item_phase == Some(codex_primary_output_phase().as_str()) {
                            progress.primary_output.push_str(delta);
                        } else {
                            progress.fallback_output.push_str(delta);
                        }
                        if progress.delta_buffer.is_empty() {
                            progress.delta_item_id = item_id.map(str::to_string);
                        }
                        progress.delta_buffer.push_str(delta);
                        if progress.delta_buffer.len() >= CODEX_TRACE_DELTA_FLUSH_BYTES
                            || last_delta_sent.elapsed()
                                >= Duration::from_millis(CODEX_TRACE_DELTA_FLUSH_MS)
                        {
                            progress
                                .flush_trace_delta(trace, &thread_id, turn_id.as_deref())
                                .await;
                            last_delta_sent = Instant::now();
                        }
                    }
                }
                Some(method)
                    if same_active_turn
                        && method.starts_with("rawResponseItem/")
                        && method != "rawResponseItem/completed" =>
                {
                    // Unknown raw deltas are diagnostic events, not verified
                    // assistant output. Only a typed assistant message may
                    // reach the acknowledged Page transport from this path.
                    if let Some((delta, _)) =
                        params.get("item").and_then(codex_raw_response_message_text)
                    {
                        if let Some(item_id) = codex_response_item_id(params) {
                            raw_response_streamed_items.insert(item_id);
                        }
                        trace
                            .send(
                                "assistant_delta",
                                None,
                                None,
                                serde_json::json!({
                                    "threadId": thread_id.clone(),
                                    "turnId": turn_id.clone(),
                                    "delta": delta,
                                    "sourceMethod": method,
                                    "messageId": codex_response_item_id(params),
                                }),
                            )
                            .await;
                    }
                }
                Some("item/completed") if same_active_turn => {
                    if let Some(id) = params
                        .get("item")
                        .and_then(|item| item.get("id"))
                        .and_then(Value::as_str)
                    {
                        tool_waits.close(id);
                    }
                    if let Some(item) = params.get("item")
                        && record_codex_agent_message_phase(item, &mut message_phases)
                        && let Some(text) = codex_thread_agent_message_text(item)
                    {
                        if codex_is_primary_output_phase(item.get("phase").and_then(Value::as_str))
                        {
                            progress.primary_output = text;
                        } else if !text.trim().is_empty() {
                            progress.fallback_output = text;
                        }
                    }
                }
                Some("rawResponseItem/completed") if same_active_turn => {
                    if let Some(item) = params.get("item")
                        && let Some((text, phase)) = codex_raw_response_message_text(item)
                    {
                        if codex_is_primary_output_phase(phase.as_deref()) {
                            progress.primary_output = text;
                        } else if !text.trim().is_empty() {
                            if codex_response_item_id(params)
                                .map(|item_id| !raw_response_streamed_items.contains(&item_id))
                                .unwrap_or(true)
                            {
                                trace
                                    .send(
                                        "assistant_delta",
                                        None,
                                        None,
                                        serde_json::json!({
                                            "threadId": thread_id.clone(),
                                            "turnId": turn_id.clone(),
                                            "delta": text.clone(),
                                            "sourceMethod": "rawResponseItem/completed",
                                        }),
                                    )
                                    .await;
                            }
                            progress.fallback_output = text;
                        }
                    }
                }
                Some("turn/completed") if same_active_turn => {
                    tool_waits.clear();
                    let terminal_turn = params.get("turn").unwrap_or(&Value::Null);
                    let status = terminal_turn.get("status").and_then(Value::as_str);
                    if matches!(status, Some("failed" | "interrupted")) || pending_error.is_some() {
                        let error = terminal_turn
                            .get("error")
                            .filter(|error| !error.is_null())
                            .map(codex_app_error_message)
                            .or_else(|| pending_error.as_ref().map(|(error, _)| error.clone()))
                            .unwrap_or_else(|| {
                                format!("Codex turn {}", status.unwrap_or("failed"))
                            });
                        if hub_retry_available
                            && status == Some("failed")
                            && let Some(turn_id) = turn_id.as_deref()
                        {
                            *capacity_retry_offer = Some(CodexCapacityRetryOffer {
                                thread_id: thread_id.clone(),
                                turn_id: turn_id.to_string(),
                                error_message: crate::truncate_chars(&error, 4_000),
                                safe_to_continue: !execution_observed
                                    && terminal_turn
                                        .get("items")
                                        .and_then(Value::as_array)
                                        .is_some_and(|items| {
                                            items.iter().all(|item| item["type"] == "userMessage")
                                        }),
                            });
                        }
                        self.interrupter().cancel_questions().await;
                        if capacity_retry_offer.is_some() {
                            self.clear_active_turn(&thread_id, turn_id.as_deref());
                        } else {
                            self.abandon_turn(
                                trace,
                                &thread_id,
                                turn_id.as_deref(),
                                &progress,
                                &error,
                                false,
                            )
                            .await;
                        }
                        return Ok(progress.into_failure(
                            format!("Codex error: {error}"),
                            false,
                            latest_goal,
                        ));
                    }
                    let local_output =
                        codex_visible_output(&progress.primary_output, &progress.fallback_output)
                            .to_string();
                    trace
                        .send(
                            "turn_completed",
                            progress.latest_usage.clone(),
                            progress.latest_model.clone(),
                            serde_json::json!({
                                "threadId": thread_id.clone(),
                                "turnId": turn_id.clone(),
                                "backgroundWork": runtime_state
                                    .is_some_and(|state| state.waiting_snapshot().is_some()),
                                "deferNonFinalContinuation": true,
                            }),
                        )
                        .await;
                    self.interrupter().cancel_questions().await;
                    self.clear_active_turn(&thread_id, turn_id.as_deref());
                    completed_result = Some(CodexTurnResult {
                        failure_reported_by_hub: false,
                        local_output,
                        restart_after_turn: false,
                        failed: false,
                        failure_detail: None,
                        usage: progress.latest_usage.clone(),
                        goal: latest_goal.clone(),
                        model: progress.latest_model.clone(),
                        acp_recovery: None,
                    });
                }
                Some("error") => {
                    let error = codex_app_error_message(params);
                    eprintln!("{} codex app-server error: {error}", "⚠".yellow().bold());
                    if transport_recovery.observe_transport_error(&error) {
                        continue;
                    }
                    let error_thread = params.get("threadId").and_then(Value::as_str);
                    let error_turn = params.get("turnId").and_then(Value::as_str);
                    let scoped_to_current_turn = error_thread
                        .map(|id| id == thread_id.as_str())
                        .unwrap_or(true)
                        && error_turn
                            .zip(turn_id.as_deref())
                            .map(|(left, right)| left == right)
                            .unwrap_or(true);
                    if scoped_to_current_turn {
                        if params.get("willRetry").and_then(Value::as_bool) == Some(true) {
                            continue;
                        }
                        {
                            pending_error.get_or_insert_with(|| {
                                (
                                    error,
                                    tokio::time::Instant::now()
                                        + Duration::from_secs(CODEX_FAILURE_TERMINAL_WAIT_SECS),
                                )
                            });
                            continue;
                        }
                    }
                }
                _ => {}
            }
            // `turn/completed` is the app-server's authoritative terminal
            // notification. Codex publishes `thread/status/changed: idle`
            // before it, so waiting for another idle event hangs ordinary
            // turns forever. The only reason to keep reading is an active
            // provider-managed goal, whose next continuation turn is started
            // by Codex after the current terminal notification.
            if completed_result.is_some()
                && !codex_goal_is_active(latest_goal.as_ref())
                && let Some(result) = completed_result.take()
            {
                self.clear_active_turn(&thread_id, turn_id.as_deref());
                report_runtime_waiting(trace_relay, runtime_state, None);
                return Ok(result);
            }
        }

        let error = "Codex app-server exited during turn";
        if let (Some(relay), Some(channel_id)) = (trace_relay, trace_channel_id) {
            let relay = relay.clone();
            send_agent_lifecycle(
                &relay,
                Some(channel_id),
                agent,
                "process",
                "exited",
                Some("app_server_exited"),
                Some(error),
                Some(protocol::AgentLifecycleSnapshot {
                    presence: Some("online".to_string()),
                    run: Some("failed".to_string()),
                    process: Some("exited".to_string()),
                }),
            );
        }
        if let Some(result) = self
            .abandon_turn(
                trace,
                &thread_id,
                turn_id.as_deref(),
                &progress,
                error,
                true,
            )
            .await
        {
            return Ok(result);
        }
        Ok(progress.into_failure(error.to_string(), true, latest_goal))
    }

    /// Close a turn that broke off with `error`: flush its buffered delta,
    /// recover the answer it already streamed when `recover_partial` allows,
    /// and otherwise trace the failure. The turn stops being active either
    /// way; a recovered answer is returned.
    async fn abandon_turn(
        &mut self,
        trace: TurnTrace<'_>,
        thread_id: &str,
        turn_id: Option<&str>,
        progress: &CodexTurnProgress,
        error: &str,
        recover_partial: bool,
    ) -> Option<CodexTurnResult> {
        send_codex_assistant_delta(
            trace,
            thread_id,
            turn_id,
            &progress.delta_buffer,
            None,
            progress.delta_item_id.as_deref(),
        )
        .await;
        let recovered = match recover_partial {
            true => {
                progress
                    .partial_output_restart_result(trace, thread_id, turn_id, error)
                    .await
            }
            false => None,
        };
        if recovered.is_none() {
            send_codex_turn_failed_trace(
                trace,
                thread_id,
                turn_id,
                error,
                progress.latest_usage.clone(),
            )
            .await;
        }
        self.clear_active_turn(thread_id, turn_id);
        recovered
    }

    async fn shutdown(&mut self) {
        terminate_app_server(&mut self.process_tree, &mut self.child).await;
    }
}

async fn spawn_initialized_codex_app(
    cmd: &str,
    cwd: Option<&str>,
    agent: &protocol::SerializedAgent,
    resume_session_key: Option<&str>,
    resume_requested: bool,
) -> error::Result<CodexAppSession> {
    const STARTUP_ATTEMPTS: usize = 3;
    let mut last_error: Option<CliError> = None;

    for attempt in 1..=STARTUP_ATTEMPTS {
        match CodexAppSession::spawn(cmd, cwd, Some(agent)).await {
            Ok(mut app) => match app
                .initialize(cwd, resume_session_key, resume_requested)
                .await
            {
                Ok(()) => return Ok(app),
                Err(err) => {
                    app.shutdown().await;
                    if !provider_transport_should_retry_startup(&err) {
                        return Err(err);
                    }
                    last_error = Some(err);
                }
            },
            Err(err) => {
                last_error = Some(err);
            }
        }

        if attempt < STARTUP_ATTEMPTS {
            if let Some(err) = last_error.as_ref() {
                eprintln!(
                    "{} Codex app-server startup failed: {err}; retrying ({}/{})",
                    "⚠".yellow().bold(),
                    attempt + 1,
                    STARTUP_ATTEMPTS
                );
            }
            tokio::time::sleep(Duration::from_millis(750 * attempt as u64)).await;
        }
    }

    Err(last_error
        .unwrap_or_else(|| CliError::Launch("codex app-server startup failed".to_string())))
}

/// Remember which output phase an agent message item streams into. Returns
/// whether `item` is an agent message at all.
fn record_codex_agent_message_phase(item: &Value, phases: &mut HashMap<String, String>) -> bool {
    if item.get("type").and_then(Value::as_str) != Some("agentMessage") {
        return false;
    }
    if let (Some(item_id), Some(phase)) = (
        item.get("id").and_then(Value::as_str),
        item.get("phase").and_then(Value::as_str),
    ) {
        phases.insert(item_id.to_string(), phase.to_string());
    }
    true
}

async fn send_codex_assistant_delta(
    trace: TurnTrace<'_>,
    thread_id: &str,
    turn_id: Option<&str>,
    delta: &str,
    source_method: Option<&str>,
    message_id: Option<&str>,
) {
    if delta.is_empty() {
        return;
    }
    let mut payload = serde_json::json!({
        "threadId": thread_id,
        "turnId": turn_id,
        "delta": delta,
        "liveStreamed": true,
    });
    if let Some(message_id) = message_id {
        payload["messageId"] = serde_json::json!(message_id);
    }
    if let Some(source_method) = source_method {
        payload["sourceMethod"] = serde_json::json!(source_method);
    }
    trace.send("assistant_delta", None, None, payload).await;
}

/// What a Codex turn has streamed and learned so far.
#[derive(Default)]
struct CodexTurnProgress {
    primary_output: String,
    fallback_output: String,
    delta_buffer: String,
    delta_item_id: Option<String>,
    latest_usage: Option<protocol::LlmUsage>,
    latest_model: Option<String>,
}

impl CodexTurnProgress {
    async fn flush_trace_delta(
        &mut self,
        trace: TurnTrace<'_>,
        thread_id: &str,
        turn_id: Option<&str>,
    ) {
        send_codex_assistant_delta(
            trace,
            thread_id,
            turn_id,
            &std::mem::take(&mut self.delta_buffer),
            None,
            self.delta_item_id.as_deref(),
        )
        .await;
    }

    /// A turn that broke off after streaming a visible answer restarts the
    /// app-server but keeps that answer.
    async fn partial_output_restart_result(
        &self,
        trace: TurnTrace<'_>,
        thread_id: &str,
        turn_id: Option<&str>,
        error: &str,
    ) -> Option<CodexTurnResult> {
        let local_output =
            codex_failure_local_output(&self.primary_output, &self.fallback_output, error)?;
        trace
            .send(
                "turn_failed",
                self.latest_usage.clone(),
                self.latest_model.clone(),
                serde_json::json!({
                    "threadId": thread_id,
                    "turnId": turn_id,
                    "partialOutputRecovered": true,
                    "error": error,
                }),
            )
            .await;
        Some(CodexTurnResult {
            failure_reported_by_hub: false,
            local_output,
            restart_after_turn: true,
            failed: true,
            failure_detail: Some(error.to_string()),
            usage: self.latest_usage.clone(),
            goal: None,
            model: self.latest_model.clone(),
            acp_recovery: None,
        })
    }

    fn into_failure(
        self,
        failure_detail: String,
        restart_after_turn: bool,
        goal: Option<protocol::AgentGoalStatus>,
    ) -> CodexTurnResult {
        CodexTurnResult {
            failure_reported_by_hub: false,
            local_output: String::new(),
            restart_after_turn,
            failed: true,
            failure_detail: Some(failure_detail),
            usage: self.latest_usage,
            goal,
            model: self.latest_model,
            acp_recovery: None,
        }
    }
}

include!("runtime_codex_parameter_settings.rs");
