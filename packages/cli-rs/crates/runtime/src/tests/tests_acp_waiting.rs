fn acp_waiting_fixture_path() -> String {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("tests/fixtures/mock-acp-waiting.mjs")
        .to_string_lossy()
        .into_owned()
}

fn acp_waiting_report(frame: &serde_json::Value) -> bool {
    frame["type"] == "presence_update" && frame["runtimeState"].is_object()
}

async fn wait_for_frame(
    frames: &TraceFixtureLog,
    from: usize,
    predicate: impl Fn(&serde_json::Value) -> bool,
) -> usize {
    let deadline = tokio::time::Instant::now() + Duration::from_secs(5);
    loop {
        if let Some(index) = frames
            .lock()
            .unwrap()
            .iter()
            .enumerate()
            .skip(from)
            .find_map(|(index, frame)| predicate(frame).then_some(index))
        {
            return index;
        }
        assert!(
            tokio::time::Instant::now() < deadline,
            "timed out waiting for expected frame; seen: {:#?}",
            frames.lock().unwrap()
        );
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
}

/// The runtime reported its wait over and holds none.
async fn wait_until_wait_clears(
    frames: &TraceFixtureLog,
    from: usize,
    runtime_state: &AgentRuntimeStateTracker,
) {
    wait_for_frame(frames, from, |frame| {
        acp_waiting_report(frame) && frame["runtimeState"]["waiting"].is_null()
    })
    .await;
    assert!(runtime_state.waiting_snapshot().is_none());
}

async fn spawn_acp_waiting_fixture_with_traces(
    name: &str,
    tool: &str,
    mode: &str,
    config: AcpVendorConfig,
) -> (
    SerializedAgent,
    Arc<AgentInstanceConnectionClient>,
    TraceFixtureLog,
    TraceFixtureLog,
    AcpSession,
) {
    require_node_fixture_runtime();
    let agent = test_serialized_agent(name);
    let (url, frames, traces, _) = trace_fixture_hub(agent.clone()).await;
    let relay =
        AgentInstanceConnectionClient::new(url, "token".into(), name.into(), tool.into(), None);
    relay.register().await.expect("register relay");
    let mut app = AcpSession::spawn_stdio_with_prefix_args(
        "node",
        &[acp_waiting_fixture_path(), mode.into()],
        &[],
        Some(env!("CARGO_MANIFEST_DIR")),
        config,
    )
    .await
    .expect("spawn ACP waiting fixture");
    app.set_wait_timings(Duration::from_millis(150), Duration::from_millis(200));
    app.initialize(Some(env!("CARGO_MANIFEST_DIR")), None, false, None)
        .await
        .expect("initialize ACP waiting fixture");
    (agent, Arc::new(relay), frames, traces, app)
}

async fn spawn_acp_waiting_fixture(
    name: &str,
    tool: &str,
    mode: &str,
    config: AcpVendorConfig,
) -> (
    SerializedAgent,
    Arc<AgentInstanceConnectionClient>,
    TraceFixtureLog,
    AcpSession,
) {
    let (agent, relay, frames, _traces, app) =
        spawn_acp_waiting_fixture_with_traces(name, tool, mode, config).await;
    (agent, relay, frames, app)
}

async fn submit_acp_waiting_turn(
    app: &mut AcpSession,
    agent: &SerializedAgent,
    relay: &Arc<AgentInstanceConnectionClient>,
    runtime_state: &AgentRuntimeStateTracker,
) -> super::error::Result<super::CodexTurnResult> {
    app.submit_turn(
        "watch CI",
        vec![serde_json::json!({"type":"text","text":"watch CI"})],
        None,
        None,
        agent,
        Some(relay),
        Some("channel-1"),
        Some(runtime_state),
    )
    .await
}

async fn spawn_antigravity_fixture(
    name: &str,
    mode: &str,
) -> (
    AcpVendorConfig,
    SerializedAgent,
    Arc<AgentInstanceConnectionClient>,
    TraceFixtureLog,
    AcpSession,
    AgentRuntimeStateTracker,
) {
    let config = AcpVendorConfig::generic("antigravity");
    assert!(config.supports_background_tasks);
    let (agent, relay, frames, app) =
        spawn_acp_waiting_fixture(name, "antigravity", mode, config.clone()).await;
    let runtime_state = AgentRuntimeStateTracker::new("antigravity_acp");
    (config, agent, relay, frames, app, runtime_state)
}

fn build_test_acp_run<'a>(
    app: AcpSession,
    config: &'a AcpVendorConfig,
    relay: &'a Arc<AgentInstanceConnectionClient>,
    agent: &'a SerializedAgent,
    runtime_state: &'a AgentRuntimeStateTracker,
) -> super::AcpRun<'a> {
    super::AcpRun {
        app,
        config,
        relay,
        agent,
        cmd: "node",
        cmd_args: &[],
        cwd: Some(env!("CARGO_MANIFEST_DIR")),
        resume_session_key: None,
        trusted_rules: None,
        runtime_state,
        skill_overlay: Vec::new(),
        latest_model: None,
        latest_effort: None,
        available_models: Vec::new(),
        latest_goal: None,
        latest_usage: None,
        seed_usage: None,
        landed_seed_usage: None,
        last_channel_id: Some("channel-1".into()),
        pending_bg_message: None,
        reactive_wakeup: None,
        subagent_wakeup_grace_deadline: None,
    }
}

async fn start_settled_acp_run<'a>(
    app: AcpSession,
    config: &'a AcpVendorConfig,
    relay: &'a Arc<AgentInstanceConnectionClient>,
    agent: &'a SerializedAgent,
    runtime_state: &'a AgentRuntimeStateTracker,
) -> super::AcpRun<'a> {
    let mut run = build_test_acp_run(app, config, relay, agent, runtime_state);
    let mut runtime_turn = runtime_state.begin_turn(Some("channel-1"), None);
    let turn = submit_acp_waiting_turn(&mut run.app, agent, relay, runtime_state).await;
    let cancelled = run
        .settle_turn(turn, Some("channel-1"), None, Some(&mut runtime_turn))
        .await
        .expect("settle turn");
    assert!(!cancelled);
    run
}

async fn drain_acp_background(run: &mut super::AcpRun<'_>) {
    use crate::ChannelControlledRuntime as _;
    while run.has_active_background_work() {
        if run.next_background_ready().await {
            run.handle_background_ready().await;
        }
    }
}

#[tokio::test]
async fn acp_reports_long_tool_call_and_antigravity_background_tasks_as_waits() {
    tokio::time::timeout(Duration::from_secs(15), async {
        let _env_guard = crate::tests::test_process_env_lock();
        let (config, agent, relay, frames, app, runtime_state) =
            spawn_antigravity_fixture("antigravity-wait", "antigravity").await;
        let mut run = start_settled_acp_run(app, &config, &relay, &agent, &runtime_state).await;

        // 1. Long foreground command was reported as a tool wait, and the
        //    subagent call before it was never reported as a wait.
        let tool = wait_for_frame(&frames, 0, |frame| {
            acp_waiting_report(frame) && frame["runtimeState"]["waiting"]["kind"] == "tool"
        })
        .await;
        {
            let recorded = frames.lock().unwrap();
            assert_eq!(recorded[tool]["runtimeState"]["waiting"]["label"], "Wait for CI");
            assert_eq!(
                recorded[tool]["runtimeState"]["waiting"]["details"],
                serde_json::json!(["gh pr checks 7 --watch"])
            );
            assert!(
                recorded[tool]["status"].is_null(),
                "an in-turn wait update restates no status"
            );
            assert!(
                !recorded.iter().any(|frame| {
                    frame["runtimeState"]["waiting"]["label"]
                        .as_str()
                        .is_some_and(|label| label.contains("invoke_subagent"))
                }),
                "subagent calls must not report as waiting"
            );
        }
        // 2. Completing the foreground command cleared the tool wait.
        let cleared = wait_for_frame(&frames, tool + 1, |frame| {
            acp_waiting_report(frame) && frame["runtimeState"]["waiting"].is_null()
        })
        .await;
        // 3. end_turn with an open non-daemon schedule (and an open IsDaemon
        //    command) settled as idle + background wait for only the schedule.
        let bg_idle = wait_for_frame(&frames, cleared + 1, |frame| {
            acp_waiting_report(frame)
                && frame["status"] == "idle"
                && frame["runtimeState"]["waiting"]["kind"] == "background"
        })
        .await;
        {
            let recorded = frames.lock().unwrap();
            assert_eq!(recorded[bg_idle]["runtimeState"]["waiting"]["count"], 1);
            assert_eq!(
                recorded[bg_idle]["runtimeState"]["waiting"]["details"],
                serde_json::json!(["Check PR #1816 CI"])
            );
        }
        assert!(runtime_state.waiting_snapshot().is_some());

        // 4. Drive between-turns background polling until the timer completes,
        //    runs its reactive wakeup (`busy`), and settles back to `idle` with
        //    no remaining wait.
        drain_acp_background(&mut run).await;
        let wakeup_busy = wait_for_frame(&frames, bg_idle + 1, |frame| {
            acp_waiting_report(frame)
                && frame["status"] == "busy"
                && frame["runtimeState"]["waiting"].is_null()
        })
        .await;
        wait_for_frame(&frames, wakeup_busy + 1, |frame| {
            acp_waiting_report(frame)
                && frame["status"] == "idle"
                && frame["runtimeState"]["waiting"].is_null()
        })
        .await;
        assert!(runtime_state.waiting_snapshot().is_none());

        run.app.shutdown().await;
    })
    .await
    .expect("antigravity waiting fixture must not hang");
}

#[tokio::test]
async fn non_antigravity_acp_reports_tool_waits_and_clears_unclosed_tools_at_end_turn() {
    tokio::time::timeout(Duration::from_secs(10), async {
        let config = AcpVendorConfig::grok();
        assert!(!config.supports_background_tasks);
        let (agent, relay, frames, mut app) =
            spawn_acp_waiting_fixture("grok-wait", "grok", "unclosed-tool", config).await;
        let runtime_state = AgentRuntimeStateTracker::new("grok_acp");
        let _turn_guard = runtime_state.begin_turn(Some("channel-1"), None);
        let turn = submit_acp_waiting_turn(&mut app, &agent, &relay, &runtime_state)
            .await
            .expect("grok turn");
        assert!(!turn.failed, "{:?}", turn.failure_detail);

        let tool = wait_for_frame(&frames, 0, |frame| {
            acp_waiting_report(frame) && frame["runtimeState"]["waiting"]["kind"] == "tool"
        })
        .await;
        assert_eq!(
            frames.lock().unwrap()[tool]["runtimeState"]["waiting"]["label"],
            "gh pr checks 9 --watch"
        );
        wait_until_wait_clears(&frames, tool + 1, &runtime_state).await;

        app.shutdown().await;
    })
    .await
    .expect("grok waiting fixture must not hang");
}

struct ScopedAppDataDir {
    path: PathBuf,
    previous: Option<std::ffi::OsString>,
}

impl ScopedAppDataDir {
    fn new(prefix: &str) -> Self {
        let path = std::env::temp_dir().join(format!("{prefix}-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&path).expect("create temp app data dir");
        let previous = xmatrix_cli_core::run_env::var_os("ANTIGRAVITY_APP_DATA_DIR");
        unsafe {
            std::env::set_var("ANTIGRAVITY_APP_DATA_DIR", &path);
        }
        Self { path, previous }
    }
}

impl Drop for ScopedAppDataDir {
    fn drop(&mut self) {
        match self.previous.take() {
            Some(value) => unsafe { std::env::set_var("ANTIGRAVITY_APP_DATA_DIR", value) },
            None => unsafe { std::env::remove_var("ANTIGRAVITY_APP_DATA_DIR") },
        }
        let _ = std::fs::remove_dir_all(&self.path);
    }
}

async fn run_antigravity_subagent_fixture(mode: &str) -> Vec<serde_json::Value> {
    let _env_guard = crate::tests::test_process_env_lock();
    let _app_data = ScopedAppDataDir::new("xmatrix-acp-subagent-fixture");

    let (config, agent, relay, frames, app, runtime_state) =
        spawn_antigravity_fixture("antigravity-subagent", mode).await;
    let mut run = start_settled_acp_run(app, &config, &relay, &agent, &runtime_state).await;

    // At end_turn the subagent is still running: must stay `busy` (not `idle`
    // or `waiting`) and keep polling ACP stdout for the reactive wakeup.
    let busy_at_end_turn = wait_for_frame(&frames, 0, |frame| {
        acp_waiting_report(frame)
            && frame["status"] == "busy"
            && frame["runtimeState"]["waiting"].is_null()
    })
    .await;
    assert!(run.should_poll_background());
    assert!(run.has_active_background_work());
    assert!(runtime_state.waiting_snapshot().is_none());

    drain_acp_background(&mut run).await;

    wait_for_frame(&frames, busy_at_end_turn + 1, |frame| {
        acp_waiting_report(frame)
            && frame["status"] == "idle"
            && frame["runtimeState"]["waiting"].is_null()
    })
    .await;

    run.app.shutdown().await;
    frames.lock().unwrap().clone()
}

#[tokio::test]
async fn antigravity_stays_busy_across_end_turn_while_subagent_runs_and_handles_wakeup() {
    tokio::time::timeout(Duration::from_secs(15), async {
        let recorded = run_antigravity_subagent_fixture("antigravity-subagent").await;
        // Must never flash `idle` between end_turn and the reactive wakeup.
        let statuses: Vec<&str> = recorded
            .iter()
            .filter(|frame| acp_waiting_report(frame))
            .filter_map(|frame| frame["status"].as_str())
            .collect();
        assert!(
            statuses.len() >= 2 && statuses.last() == Some(&"idle"),
            "expected busy -> ... -> idle statuses, saw {statuses:?}"
        );
        assert!(
            statuses[..statuses.len() - 1].iter().all(|&s| s == "busy"),
            "must stay busy without flashing idle while subagent runs and wakes parent: {statuses:?}"
        );
    })
    .await
    .expect("antigravity subagent wakeup fixture must not hang");
}

#[tokio::test]
async fn antigravity_turn_silent_on_its_subagents_reports_a_wait_not_a_stall() {
    tokio::time::timeout(Duration::from_secs(15), async {
        let _env_guard = crate::tests::test_process_env_lock();
        let _app_data = ScopedAppDataDir::new("xmatrix-acp-subagent-in-turn");
        let (_config, agent, relay, frames, mut app, runtime_state) =
            spawn_antigravity_fixture("antigravity-in-turn", "antigravity-subagent-in-turn").await;
        let _turn_guard = runtime_state.begin_turn(Some("channel-1"), None);
        let turn = submit_acp_waiting_turn(&mut app, &agent, &relay, &runtime_state)
            .await
            .expect("antigravity turn");
        assert!(!turn.failed, "{:?}", turn.failure_detail);

        // The quiet turn reported its live subagent as what it waits on...
        let waiting = wait_for_background_wait(&frames, 1).await;
        assert_eq!(
            frames.lock().unwrap()[waiting]["runtimeState"]["status"],
            "running"
        );
        // ...and the report waking the turn cleared that wait.
        wait_until_wait_clears(&frames, waiting + 1, &runtime_state).await;

        app.shutdown().await;
    })
    .await
    .expect("antigravity in-turn subagent fixture must not hang");
}

/// Sets the ACP turn timeout for the test's lifetime.
struct ScopedAcpTurnTimeout(Option<std::ffi::OsString>);

impl ScopedAcpTurnTimeout {
    fn secs(seconds: u64) -> Self {
        let previous = xmatrix_cli_core::run_env::var_os("XMATRIX_ACP_TURN_TIMEOUT_SECS");
        unsafe {
            std::env::set_var("XMATRIX_ACP_TURN_TIMEOUT_SECS", seconds.to_string());
        }
        Self(previous)
    }

    fn one_second() -> Self {
        Self::secs(1)
    }
}

impl Drop for ScopedAcpTurnTimeout {
    fn drop(&mut self) {
        match self.0.take() {
            Some(value) => unsafe { std::env::set_var("XMATRIX_ACP_TURN_TIMEOUT_SECS", value) },
            None => unsafe { std::env::remove_var("XMATRIX_ACP_TURN_TIMEOUT_SECS") },
        }
    }
}

async fn run_silent_turn_with_traces(
    name: &str,
    tool: &str,
    mode: &str,
) -> (
    super::CodexTurnResult,
    TraceFixtureLog,
    Arc<AgentInstanceConnectionClient>,
) {
    let _env_guard = crate::tests::test_process_env_lock();
    let _app_data = ScopedAppDataDir::new("xmatrix-acp-silent-turn");
    let _timeout = ScopedAcpTurnTimeout::one_second();
    let config = AcpVendorConfig::generic(tool);
    let (agent, relay, _frames, traces, mut app) =
        spawn_acp_waiting_fixture_with_traces(name, tool, mode, config).await;
    let runtime_state = AgentRuntimeStateTracker::new("acp");
    let _turn_guard = runtime_state.begin_turn(Some("channel-1"), None);
    let turn = submit_acp_waiting_turn(&mut app, &agent, &relay, &runtime_state)
        .await
        .expect("silent ACP turn");
    app.shutdown().await;
    (turn, traces, relay)
}

async fn run_silent_turn(name: &str, tool: &str, mode: &str) -> super::CodexTurnResult {
    run_silent_turn_with_traces(name, tool, mode).await.0
}

#[tokio::test]
async fn antigravity_turn_silent_on_a_background_command_outlives_the_turn_timeout() {
    tokio::time::timeout(Duration::from_secs(20), async {
        let turn = run_silent_turn(
            "antigravity-bg-cmd",
            "antigravity",
            "antigravity-background-command",
        )
        .await;
        assert!(!turn.failed, "{:?}", turn.failure_detail);
    })
    .await
    .expect("antigravity background command fixture must not hang");
}

#[tokio::test]
async fn acp_turn_silent_on_an_open_tool_call_outlives_the_turn_timeout() {
    tokio::time::timeout(Duration::from_secs(20), async {
        let turn = run_silent_turn("generic-long-tool", "copilot", "long-open-tool").await;
        assert!(!turn.failed, "{:?}", turn.failure_detail);
    })
    .await
    .expect("open tool call fixture must not hang");
}

async fn wait_for_background_wait(frames: &TraceFixtureLog, expected_count: u64) -> usize {
    let waiting = wait_for_frame(frames, 0, |frame| {
        acp_waiting_report(frame) && frame["runtimeState"]["waiting"]["kind"] == "background"
    })
    .await;
    assert_eq!(
        frames.lock().unwrap()[waiting]["runtimeState"]["waiting"]["count"],
        expected_count
    );
    waiting
}

async fn assert_silent_turn_times_out(name: &str, tool: &str) {
    tokio::time::timeout(Duration::from_secs(20), async {
        let turn = run_silent_turn(name, tool, "silent-no-tool").await;
        assert!(turn.failed);
        assert!(
            turn.failure_detail
                .as_deref()
                .is_some_and(|detail| detail.contains("without agent events")),
            "{:?}",
            turn.failure_detail
        );
    })
    .await
    .expect("silent turn fixture must not hang");
}

#[tokio::test]
async fn acp_turn_silent_with_nothing_running_still_times_out() {
    assert_silent_turn_times_out("generic-silent", "copilot").await;
}

#[tokio::test]
async fn antigravity_subagent_killed_without_wakeup_settles_back_to_idle() {
    tokio::time::timeout(Duration::from_secs(15), async {
        let recorded = run_antigravity_subagent_fixture("antigravity-subagent-killed").await;
        let statuses: Vec<&str> = recorded
            .iter()
            .filter(|frame| acp_waiting_report(frame))
            .filter_map(|frame| frame["status"].as_str())
            .collect();
        assert_eq!(statuses, vec!["busy", "idle"]);
    })
    .await
    .expect("antigravity killed subagent fixture must not hang");
}

#[tokio::test]
async fn acp_publishes_pull_request_activity_over_relay_for_gh_pr_create_only() {
    tokio::time::timeout(Duration::from_secs(10), async {
        let (_, agent, relay, frames, mut app, runtime_state) =
            spawn_antigravity_fixture("antigravity-pr", "pr-activity").await;
        let _turn_guard = runtime_state.begin_turn(Some("channel-1"), None);
        let turn = submit_acp_waiting_turn(&mut app, &agent, &relay, &runtime_state)
            .await
            .expect("antigravity PR activity turn");
        assert!(!turn.failed, "{:?}", turn.failure_detail);

        let index = wait_for_frame(&frames, 0, |frame| frame["type"] == "channel_activity").await;
        let recorded = frames.lock().unwrap();
        let activities: Vec<&serde_json::Value> = recorded
            .iter()
            .filter(|frame| frame["type"] == "channel_activity")
            .collect();
        assert_eq!(activities.len(), 1, "only gh pr create emits activity");
        assert_eq!(recorded[index]["channelId"], "channel-1");
        assert_eq!(recorded[index]["activity"]["kind"], "pull_request");
        assert_eq!(
            recorded[index]["activity"]["url"],
            "https://github.com/LambdaLabsHQ/xmatrix/pull/1969"
        );
        app.shutdown().await;
    })
    .await
    .expect("antigravity PR activity fixture must not hang");
}

#[tokio::test]
async fn startup_quota_read_lands_once_and_then_waits_forever() {
    let mut slot = Some(tokio::spawn(async {
        Some(protocol::LlmUsage {
            output_tokens: Some(7),
            ..protocol::LlmUsage::default()
        })
    }));
    let landed = super::landed_quota_usage(&mut slot).await;
    assert_eq!(landed.and_then(|usage| usage.output_tokens), Some(7));
    assert!(slot.is_none(), "a landed read leaves nothing to wait on");
    let again = tokio::time::timeout(
        std::time::Duration::from_millis(50),
        super::landed_quota_usage(&mut slot),
    )
    .await;
    assert!(again.is_err(), "with no read left the wait never ends");
}

#[tokio::test]
async fn startup_quota_read_survives_a_cancelled_wait() {
    let (release, released) = tokio::sync::oneshot::channel::<()>();
    let mut slot = Some(tokio::spawn(async move {
        let _ = released.await;
        Some(protocol::LlmUsage {
            input_tokens: Some(3),
            ..protocol::LlmUsage::default()
        })
    }));
    // The run loop races the read against channel events; an event winning
    // drops this wait, and the read must still be there for the next one.
    let raced = tokio::time::timeout(
        std::time::Duration::from_millis(20),
        super::landed_quota_usage(&mut slot),
    )
    .await;
    assert!(raced.is_err());
    assert!(slot.is_some());
    release.send(()).expect("read still running");
    let landed = super::landed_quota_usage(&mut slot).await;
    assert_eq!(landed.and_then(|usage| usage.input_tokens), Some(3));
}

#[tokio::test]
async fn startup_quota_read_folds_mid_turn_while_turn_is_still_running() {
    let (finish_turn, turn_done) = tokio::sync::oneshot::channel::<&'static str>();
    let (seeded_tx, seeded_rx) = tokio::sync::oneshot::channel::<Option<u64>>();
    let mut slot = Some(tokio::spawn(async {
        Some(protocol::LlmUsage {
            output_tokens: Some(42),
            ..protocol::LlmUsage::default()
        })
    }));
    let mut seeded_tx = Some(seeded_tx);
    let turn_driver = async {
        let observed = tokio::time::timeout(Duration::from_secs(2), seeded_rx)
            .await
            .expect("seed usage must fold before turn completes")
            .expect("seed channel must deliver");
        assert_eq!(observed, Some(42));
        let _ = finish_turn.send("turn-finished");
    };
    let (result, ()) = tokio::join!(
        super::await_turn_folding_seed_usage(
            async move { turn_done.await.expect("turn resolves") },
            &mut slot,
            |usage| {
                if let Some(tx) = seeded_tx.take() {
                    let _ = tx.send(usage.output_tokens);
                }
            },
        ),
        turn_driver,
    );
    assert_eq!(result, "turn-finished");
    assert!(slot.is_none());
}

#[tokio::test]
async fn startup_quota_read_stays_pending_when_turn_finishes_first() {
    let (release_quota, quota_released) = tokio::sync::oneshot::channel::<()>();
    let mut slot = Some(tokio::spawn(async move {
        let _ = quota_released.await;
        Some(protocol::LlmUsage {
            input_tokens: Some(11),
            ..protocol::LlmUsage::default()
        })
    }));
    let mut folded = false;
    let result = super::await_turn_folding_seed_usage(
        async { "fast-turn" },
        &mut slot,
        |_| folded = true,
    )
    .await;
    assert_eq!(result, "fast-turn");
    assert!(!folded);
    assert!(slot.is_some(), "unfinished quota read must stay in slot");
    release_quota.send(()).expect("quota read still running");
    let landed = super::landed_quota_usage(&mut slot).await;
    assert_eq!(landed.and_then(|usage| usage.input_tokens), Some(11));
}

#[tokio::test]
async fn acp_timeout_graceful_cancel_unwinds_without_process_restart() {
    tokio::time::timeout(Duration::from_secs(30), async {
        let (turn, traces, _relay) = run_silent_turn_with_traces(
            "acp-cancel-unwind",
            "copilot",
            "silent-cancel-unwind",
        )
        .await;
        assert!(turn.failed);
        assert!(
            !turn.restart_after_turn,
            "responsive ACP server that unwound via session/cancel must not be SIGKILLed"
        );
        assert_eq!(
            turn.acp_recovery.as_ref().map(|h| h.kind),
            Some(super::AcpRecoveryKind::TimedOutUnwound)
        );
        assert!(
            turn.failure_detail
                .as_deref()
                .is_some_and(|d| d.contains("unwound cleanly after session/cancel")),
            "{:?}",
            turn.failure_detail
        );
        // Stall warning diagnostic trace was emitted before session/cancel.
        wait_for_frame(&traces, 0, |frame| {
            frame["metadata"]["payload"]["payload"]["category"] == "stall"
        })
        .await;
    })
    .await
    .expect("graceful cancel fixture must not hang");
}

#[tokio::test]
async fn acp_timeout_unresponsive_escalates_to_restart_with_stderr_tail() {
    tokio::time::timeout(Duration::from_secs(30), async {
        let turn = run_silent_turn(
            "acp-cancel-unresponsive",
            "copilot",
            "silent-cancel-unresponsive",
        )
        .await;
        assert!(turn.failed);
        assert!(
            turn.restart_after_turn,
            "unresponsive ACP server must escalate to process restart"
        );
        assert_eq!(
            turn.acp_recovery.as_ref().map(|h| h.kind),
            Some(super::AcpRecoveryKind::TimedOutRestarted)
        );
        let detail = turn.failure_detail.as_deref().unwrap_or("");
        assert!(
            detail.contains("did not respond to session/cancel")
                && detail.contains("mock unresponsive stderr detail"),
            "expected escalation note and stderr tail, got: {detail}"
        );
    })
    .await
    .expect("unresponsive cancel fixture must not hang");
}

#[tokio::test]
async fn acp_dead_child_with_open_stdout_fails_fast_instead_of_waiting_turn_timeout() {
    tokio::time::timeout(Duration::from_secs(30), async {
        let _env_guard = crate::tests::test_process_env_lock();
        let _app_data = ScopedAppDataDir::new("xmatrix-acp-dead-child");
        // Set a long 30s turn timeout so passing within 4s proves child.try_wait()
        // caught the exit while the grandchild kept stdout open.
        let _timeout = ScopedAcpTurnTimeout::secs(30);
        let config = AcpVendorConfig::generic("copilot");
        let (agent, relay, _frames, mut app) = spawn_acp_waiting_fixture(
            "acp-dead-child",
            "copilot",
            "child-exit-open-stdout",
            config,
        )
        .await;
        let runtime_state = AgentRuntimeStateTracker::new("acp");
        let _turn_guard = runtime_state.begin_turn(Some("channel-1"), None);
        let started = Instant::now();
        let turn = submit_acp_waiting_turn(&mut app, &agent, &relay, &runtime_state)
            .await
            .expect("dead child turn");
        let elapsed = started.elapsed();
        assert!(
            elapsed < Duration::from_secs(4),
            "expected fast detection of exited child, took {elapsed:?}"
        );
        assert!(turn.failed);
        assert!(turn.restart_after_turn);
        assert_eq!(
            turn.acp_recovery.as_ref().map(|h| h.kind),
            Some(super::AcpRecoveryKind::ChildExitedWithOpenStdout)
        );
        let detail = turn.failure_detail.as_deref().unwrap_or("");
        assert!(
            detail.contains("while stdout remained open")
                && detail.contains("mock child exited leaving stdout open"),
            "unexpected detail: {detail}"
        );
        app.shutdown().await;
    })
    .await
    .expect("dead child fixture must not hang");
}

#[tokio::test]
async fn antigravity_turn_silent_with_disk_progress_outlives_turn_timeout() {
    tokio::time::timeout(Duration::from_secs(30), async {
        let turn = run_silent_turn(
            "antigravity-disk-progress",
            "antigravity",
            "antigravity-disk-progress",
        )
        .await;
        assert!(!turn.failed, "{:?}", turn.failure_detail);
        assert!(turn.local_output.contains("Workflow completed via disk progress."));
    })
    .await
    .expect("disk progress fixture must not hang");
}

#[tokio::test]
async fn antigravity_turn_with_recent_undelivered_wakeup_outlives_turn_timeout() {
    tokio::time::timeout(Duration::from_secs(30), async {
        let turn = run_silent_turn(
            "antigravity-undelivered",
            "antigravity",
            "antigravity-undelivered-wakeup",
        )
        .await;
        assert!(!turn.failed, "{:?}", turn.failure_detail);
        assert!(turn.local_output.contains("Woke up after undelivered task."));
    })
    .await
    .expect("undelivered wakeup fixture must not hang");
}

async fn execute_test_acp_turn(
    run: &mut super::AcpRun<'_>,
    events: &mut crate::RunLoopEvents<'_>,
    runtime_state: &AgentRuntimeStateTracker,
    prompt: &str,
) {
    let mut runtime_turn = runtime_state.begin_turn(Some("channel-1"), None);
    let mut images = Vec::new();
    let cancelled = run
        .execute_turn_with_recovery(
            events,
            Some("channel-1"),
            None,
            prompt,
            vec![serde_json::json!({"type":"text","text":prompt})],
            None,
            true,
            Some(&mut runtime_turn),
            &mut images,
        )
        .await
        .expect("ACP test turn should complete");
    assert!(!cancelled);
}

async fn run_antigravity_recovery_fixture(
    name: &str,
    queued_events: Vec<xmatrix_cli_core::agent_instance_connection::AgentInstanceConnectionEvent>,
    expect_interactive_queued: bool,
) -> (TraceFixtureLog, TraceFixtureLog) {
    let _env_guard = crate::tests::test_process_env_lock();
    let _app_data = ScopedAppDataDir::new(name);
    let _timeout = ScopedAcpTurnTimeout::one_second();
    let config = AcpVendorConfig::generic("antigravity");
    let (agent, relay, frames, traces, app) = spawn_acp_waiting_fixture_with_traces(
        name,
        "antigravity",
        "recover-after-timeout",
        config.clone(),
    )
    .await;
    let runtime_state = AgentRuntimeStateTracker::new("antigravity_acp");
    let (tx, rx) = tokio::sync::mpsc::unbounded_channel();
    for event in queued_events {
        tx.send(event).expect("queue event");
    }
    let mut events =
        crate::RunLoopEvents::with_termination(rx, &relay, Some("channel-1"), &agent, false);
    assert_eq!(
        events.has_queued_interactive_channel_delivery(),
        expect_interactive_queued
    );
    let mut run = build_test_acp_run(app, &config, &relay, &agent, &runtime_state);
    execute_test_acp_turn(&mut run, &mut events, &runtime_state, "do long task").await;

    wait_for_frame(&traces, 0, |frame| {
        frame["metadata"]["payload"]["payload"]["category"] == "recovery"
    })
    .await;
    wait_for_frame(&traces, 0, |frame| {
        frame["metadata"]["payload"]["phase"] == "assistant_delta"
            && frame["metadata"]["payload"]["payload"]["delta"] == "recovered cleanly"
    })
    .await;
    // Self-healing succeeded, so no agent turn-failure lifecycle notice was posted.
    let recorded = frames.lock().unwrap();
    assert!(
        !recorded.iter().any(|frame| {
            frame["type"] == "agent_lifecycle" && frame["reason"] == "turn_failed"
        }),
        "recovered turn must not post a false-alarm turn_failed notice"
    );
    drop(recorded);
    run.app.shutdown().await;
    (frames, traces)
}

#[tokio::test]
async fn acp_execute_turn_with_recovery_recovers_once_after_timeout() {
    tokio::time::timeout(Duration::from_secs(30), async {
        let _ = run_antigravity_recovery_fixture("xmatrix-acp-recover-once", Vec::new(), false)
            .await;
    })
    .await
    .expect("recovery fixture must not hang");
}

#[test]
fn acp_recovery_policy_enforces_bounds_and_safety_guards() {
    let hint = |kind, saw_output, saw_tool_call, externally_terminated| super::AcpTurnRecoveryHint {
        kind,
        saw_output,
        saw_tool_call,
        externally_terminated,
    };
    assert_eq!(
        super::decide_acp_turn_recovery(
            Some(&hint(super::AcpRecoveryKind::TimedOutUnwound, false, false, false)),
            0,
            false,
            false,
            Some("Antigravity ACP turn timed out"),
        ),
        super::AcpRecoveryAction::ContinueOnce {
            verify_side_effects: false,
        }
    );
    assert_eq!(
        super::decide_acp_turn_recovery(
            Some(&hint(super::AcpRecoveryKind::StreamClosed, true, false, false)),
            0,
            false,
            false,
            Some("Antigravity ACP event stream closed"),
        ),
        super::AcpRecoveryAction::ContinueOnce {
            verify_side_effects: true,
        }
    );
    // Hard cap: never exceeds 1 automatic recovery attempt.
    assert_eq!(
        super::decide_acp_turn_recovery(
            Some(&hint(super::AcpRecoveryKind::TimedOutRestarted, false, true, false)),
            super::ACP_MAX_AUTO_RECOVERY_ATTEMPTS,
            false,
            false,
            Some("timed out"),
        ),
        super::AcpRecoveryAction::StopAndReport
    );
    // User cancel, queued delivery, external kill, missing hint, and auth/network failures never auto-recover.
    for (h, cancelled, queued, detail) in [
        (Some(hint(super::AcpRecoveryKind::TimedOutUnwound, false, false, false)), true, false, None),
        (Some(hint(super::AcpRecoveryKind::TimedOutUnwound, false, false, false)), false, true, None),
        (Some(hint(super::AcpRecoveryKind::ChildExitedWithOpenStdout, false, false, true)), false, false, None),
        (None, false, false, Some("generic error")),
        (Some(hint(super::AcpRecoveryKind::StreamClosed, false, false, false)), false, false, Some("401 Unauthorized")),
        (Some(hint(super::AcpRecoveryKind::StreamClosed, false, false, false)), false, false, Some("ECONNRESET")),
    ] {
        assert_eq!(
            super::decide_acp_turn_recovery(h.as_ref(), 0, cancelled, queued, detail),
            super::AcpRecoveryAction::StopAndReport
        );
    }
}

#[test]
fn acp_non_final_continuation_policy_enforces_bounds_and_safety_guards() {
    let no_progress = crate::runtime_live_output::PendingNonFinalContinuation {
        made_tool_progress: false,
        last_channel_say_at: None,
    };
    let with_progress = crate::runtime_live_output::PendingNonFinalContinuation {
        made_tool_progress: true,
        last_channel_say_at: None,
    };

    // Consecutive no-progress turns stop after 2 attempts to prevent ping-pong loops.
    let mut budget = crate::runtime_marked_reply::NonFinalContinuationBudget::default();
    assert!(super::should_continue_non_final_acp_turn(
        Some(no_progress),
        budget,
        false,
        false,
        false
    ));
    budget.record_continuation(no_progress);
    assert_eq!(budget.total_continuations, 1);
    assert_eq!(budget.consecutive_no_progress, 1);
    assert!(super::should_continue_non_final_acp_turn(
        Some(no_progress),
        budget,
        false,
        false,
        false
    ));
    budget.record_continuation(no_progress);
    assert_eq!(budget.total_continuations, 2);
    assert_eq!(
        budget.consecutive_no_progress,
        super::ACP_MAX_CONSECUTIVE_NO_PROGRESS_NON_FINAL_CONTINUATIONS
    );
    assert!(!super::should_continue_non_final_acp_turn(
        Some(no_progress),
        budget,
        false,
        false,
        false
    ));

    // Real tool progress resets the consecutive no-progress counter so long
    // multi-update tasks continue seamlessly beyond 2 progress updates.
    assert!(super::should_continue_non_final_acp_turn(
        Some(with_progress),
        budget,
        false,
        false,
        false
    ));
    budget.record_continuation(with_progress);
    assert_eq!(budget.total_continuations, 3);
    assert_eq!(budget.consecutive_no_progress, 0);
    assert!(super::should_continue_non_final_acp_turn(
        Some(no_progress),
        budget,
        false,
        false,
        false
    ));

    // Total ceiling still bounds even with tool progress.
    let exhausted = crate::runtime_marked_reply::NonFinalContinuationBudget {
        total_continuations: super::ACP_MAX_NON_FINAL_CONTINUATIONS,
        consecutive_no_progress: 0,
    };
    assert!(!super::should_continue_non_final_acp_turn(
        Some(with_progress),
        exhausted,
        false,
        false,
        false
    ));

    // Missing flag, active background work, queued user delivery, and Page co-writes never auto-continue.
    let fresh = crate::runtime_marked_reply::NonFinalContinuationBudget::default();
    assert!(!super::should_continue_non_final_acp_turn(
        None, fresh, false, false, false
    ));
    assert!(!super::should_continue_non_final_acp_turn(
        Some(with_progress),
        fresh,
        true,
        false,
        false
    ));
    assert!(!super::should_continue_non_final_acp_turn(
        Some(with_progress),
        fresh,
        false,
        true,
        false
    ));
    assert!(!super::should_continue_non_final_acp_turn(
        Some(with_progress),
        fresh,
        false,
        false,
        true
    ));
}

#[tokio::test]
async fn acp_execute_turn_with_recovery_continues_after_non_final_doc_turn_without_going_idle() {
    tokio::time::timeout(Duration::from_secs(30), async {
        let _env_guard = crate::tests::test_process_env_lock();
        let _app_data = ScopedAppDataDir::new("xmatrix-acp-non-final-continue");
        crate::runtime_marked_reply::remember_channel_block("channel-1", "msg-root-1", Some(1), Some("root"));
        let config = AcpVendorConfig::generic("antigravity");
        let (agent, relay, frames, traces, app) = spawn_acp_waiting_fixture_with_traces(
            "xmatrix-acp-non-final-continue",
            "antigravity",
            "non-final-progress-then-final",
            config.clone(),
        )
        .await;
        let runtime_state = AgentRuntimeStateTracker::new("antigravity_acp");
        let (_tx, rx) = tokio::sync::mpsc::unbounded_channel();
        let mut events =
            crate::RunLoopEvents::with_termination(rx, &relay, Some("channel-1"), &agent, false);
        let mut run = build_test_acp_run(app, &config, &relay, &agent, &runtime_state);
        execute_test_acp_turn(
            &mut run,
            &mut events,
            &runtime_state,
            "implement the approved plan",
        )
        .await;

        wait_for_frame(&traces, 0, |frame| {
            frame["metadata"]["payload"]["payload"]["details"]["reason"]
                == "non_final_doc_turn_ended"
        })
        .await;
        wait_for_frame(&traces, 0, |frame| {
            frame["metadata"]["payload"]["phase"] == "assistant_delta"
                && frame["metadata"]["payload"]["payload"]["delta"]
                    .as_str()
                    .is_some_and(|delta| delta.contains("Branch created and verified."))
        })
        .await;
        wait_for_frame(&frames, 0, |frame| {
            frame["type"] == "presence_update" && frame["status"] == "idle"
        })
        .await;
        crate::runtime_marked_reply::settle().await;

        let recorded = frames.lock().unwrap();
        let presence_statuses: Vec<&str> = recorded
            .iter()
            .filter(|frame| frame["type"] == "presence_update")
            .filter_map(|frame| frame["status"].as_str())
            .collect();
        // Must only transition to `idle` once at the very end (after the `final` turn), never after prompt 1.
        assert_eq!(
            presence_statuses.iter().filter(|status| **status == "idle").count(),
            1,
            "unexpected premature idle transitions: {presence_statuses:?}"
        );
        assert_eq!(presence_statuses.last().copied(), Some("idle"));

        // Verify `edit:self final` in the continued turn updated the exact block created in prompt 1.
        let closed_block_ids: Vec<&str> = recorded
            .iter()
            .filter(|frame| frame["type"] == "block_stream_close")
            .filter_map(|frame| frame["blockId"].as_str())
            .collect();
        assert_eq!(
            closed_block_ids.len(),
            2,
            "expected create + in-place edit:self close frames, got {closed_block_ids:?}"
        );
        assert_eq!(
            closed_block_ids[0], closed_block_ids[1],
            "`edit:self final` must target the exact block created before continuation"
        );
        drop(recorded);
        run.app.shutdown().await;
    })
    .await
    .expect("non-final continuation fixture must not hang");
}

#[tokio::test]
async fn antigravity_turn_end_refreshes_running_background_commands_to_zero() {
    tokio::time::timeout(Duration::from_secs(20), async {
        let _env_guard = crate::tests::test_process_env_lock();
        let _app_data = ScopedAppDataDir::new("xmatrix-acp-bg-cmd-clear");
        let _timeout = ScopedAcpTurnTimeout::one_second();
        let config = AcpVendorConfig::generic("antigravity");
        let (agent, relay, _frames, mut app) = spawn_acp_waiting_fixture(
            "antigravity-bg-clear",
            "antigravity",
            "antigravity-background-command",
            config,
        )
        .await;
        let runtime_state = AgentRuntimeStateTracker::new("antigravity_acp");
        let _turn_guard = runtime_state.begin_turn(Some("channel-1"), None);
        let turn = submit_acp_waiting_turn(&mut app, &agent, &relay, &runtime_state)
            .await
            .expect("background command turn");
        assert!(!turn.failed, "{:?}", turn.failure_detail);
        assert_eq!(
            app.running_background_commands, 0,
            "completed background command must be refreshed to 0 at turn end so daemon handoff is not blocked"
        );
        app.shutdown().await;
    })
    .await
    .expect("background command clear fixture must not hang");
}

#[tokio::test]
async fn acp_execute_turn_with_recovery_ignores_queued_app_notifications_and_emits_stall_code() {
    tokio::time::timeout(Duration::from_secs(30), async {
        // Queue a passive GitHub app notification before the timeout occurs.
        let app_msg: protocol::ChannelMessage = serde_json::from_value(serde_json::json!({
            "messageId": "app:github:commit:test",
            "channelId": "channel-1",
            "from": { "kind": "app", "label": "GitHub" },
            "body": "CI passed",
            "sentAt": "2026-12-07T14:00:00Z"
        }))
        .expect("app channel message");
        let queued = vec![
            xmatrix_cli_core::agent_instance_connection::AgentInstanceConnectionEvent::Server(
                protocol::AgentInstanceServerMessage::ChannelMessageReceived {
                    message: app_msg,
                    client_message_id: None,
                    ack_required: Some(true),
                    interrupt_requested: Some(false),
                    steer_allowed: Some(false),
                    delivery_intent: None,
                    prompt: None,
                    wake_entity_version: None,
                },
            ),
        ];
        let (_frames, traces) =
            run_antigravity_recovery_fixture("xmatrix-acp-recover-app-queued", queued, false).await;
        let stall_idx = wait_for_frame(&traces, 0, |frame| {
            frame["metadata"]["payload"]["payload"]["category"] == "stall"
        })
        .await;
        let recorded = traces.lock().unwrap();
        assert_eq!(
            recorded[stall_idx]["metadata"]["payload"]["payload"]["details"]["stallCode"],
            "acp_turn_stalled"
        );
    })
    .await
    .expect("app-queued recovery fixture must not hang");
}

#[tokio::test]
async fn cursor_turn_silent_on_background_shell_reports_wait_and_outlives_turn_timeout() {
    tokio::time::timeout(Duration::from_secs(20), async {
        let _env_guard = crate::tests::test_process_env_lock();
        let _timeout = ScopedAcpTurnTimeout::one_second();
        let config = AcpVendorConfig::generic("cursor-agent");
        assert!(config.tracks_child_process_waits);
        assert!(!config.supports_mid_turn_steer);
        let (agent, relay, frames, mut app) = spawn_acp_waiting_fixture(
            "cursor-bg-shell",
            "cursor-agent",
            "cursor-background-shell",
            config,
        )
        .await;
        let runtime_state = AgentRuntimeStateTracker::new("cursor_acp");
        let _turn_guard = runtime_state.begin_turn(Some("channel-1"), None);
        let turn = submit_acp_waiting_turn(&mut app, &agent, &relay, &runtime_state)
            .await
            .expect("cursor background shell turn");
        assert!(!turn.failed, "{:?}", turn.failure_detail);
        assert!(turn.local_output.contains("Cursor AwaitShell finished."));

        let waiting = wait_for_background_wait(&frames, 1).await;
        assert_eq!(
            frames.lock().unwrap()[waiting]["runtimeState"]["waiting"]["details"],
            serde_json::json!(["xmatrix channel subscribe pr --wait"])
        );
        wait_until_wait_clears(&frames, waiting + 1, &runtime_state).await;

        app.shutdown().await;
    })
    .await
    .expect("cursor background shell fixture must not hang");
}

#[tokio::test]
async fn cursor_turn_silent_without_background_shell_still_times_out() {
    assert_silent_turn_times_out("cursor-silent", "cursor-agent").await;
}

async fn run_cursor_empty_turn_fixture(
    name: &str,
    mode: &str,
    norn_message_id: Option<&str>,
) -> CodexTurnResult {
    tokio::time::timeout(Duration::from_secs(20), async {
        let _env_guard = crate::tests::test_process_env_lock();
        let (agent, relay, _frames, mut app) = spawn_acp_waiting_fixture(
            name,
            "cursor-agent",
            mode,
            AcpVendorConfig::generic("cursor-agent"),
        )
        .await;
        let runtime_state = AgentRuntimeStateTracker::new("cursor_acp");
        let _turn_guard = match norn_message_id {
            Some(id) => runtime_state.begin_message_turn(Some("channel-1"), Some(id), 1, vec![]),
            None => runtime_state.begin_turn(Some("channel-1"), None),
        };
        let turn = submit_acp_waiting_turn(&mut app, &agent, &relay, &runtime_state)
            .await
            .expect("empty cursor turn result");
        app.shutdown().await;
        turn
    })
    .await
    .expect("cursor empty turn fixture must not hang")
}

#[tokio::test]
async fn cursor_empty_end_turn_on_norn_request_fails_instead_of_silent_completed() {
    let turn = run_cursor_empty_turn_fixture(
        "cursor-empty-norn",
        "empty-end-turn",
        Some("norn:r7zrsj9qt7e:1"),
    )
    .await;
    assert!(turn.failed, "empty Norn turn must fail rather than complete silently");
    assert!(turn.restart_after_turn, "empty turn should restart wedged ACP subprocess");
    assert!(
        turn.failure_detail
            .as_deref()
            .is_some_and(|detail| detail.contains("no output or tool calls")),
        "unexpected failure detail: {:?}",
        turn.failure_detail
    );
}

#[tokio::test]
async fn cursor_empty_end_turn_with_stderr_resource_exhausted_surfaces_failure() {
    let turn = run_cursor_empty_turn_fixture(
        "cursor-empty-stderr",
        "empty-end-turn-stderr-error",
        None,
    )
    .await;
    assert!(turn.failed, "empty turn with new stderr must fail");
    assert!(turn.restart_after_turn);
    assert!(
        turn.failure_detail
            .as_deref()
            .is_some_and(|detail| detail.contains("[resource_exhausted] Error")),
        "stderr detail must reach Hub for usage-limit classification: {:?}",
        turn.failure_detail
    );
}

#[tokio::test]
async fn antigravity_reactive_wakeup_quota_refusal_without_usage_update_fails_and_goes_idle() {
    tokio::time::timeout(Duration::from_secs(15), async {
        let _env_guard = crate::tests::test_process_env_lock();
        let _app_data = ScopedAppDataDir::new("xmatrix-acp-reactive-quota");
        let config = AcpVendorConfig::generic("antigravity");
        let (agent, relay, frames, traces, app) = spawn_acp_waiting_fixture_with_traces(
            "antigravity-reactive-quota",
            "antigravity",
            "antigravity-reactive-quota",
            config.clone(),
        )
        .await;
        let runtime_state = AgentRuntimeStateTracker::new("antigravity_acp");
        let mut run = start_settled_acp_run(app, &config, &relay, &agent, &runtime_state).await;

        drain_acp_background(&mut run).await;

        wait_for_frame(&frames, 0, |frame| {
            frame["type"] == "agent_lifecycle"
                && frame["reason"] == "turn_failed"
                && frame["detail"].as_str().is_some_and(|detail| {
                    detail.contains("Individual quota reached")
                        && detail.contains("Resets in 21m19s")
                })
        })
        .await;
        wait_for_frame(&traces, 0, |frame| {
            frame["metadata"]["payload"]["phase"] == "turn_failed"
                && frame["metadata"]["payload"]["payload"]["reactiveWakeup"] == true
        })
        .await;
        let recorded = frames.lock().unwrap();
        let last_status = recorded
            .iter()
            .rev()
            .find(|frame| frame["type"] == "presence_update" && frame["status"].is_string())
            .and_then(|frame| frame["status"].as_str());
        assert_eq!(last_status, Some("idle"));
        drop(recorded);
        run.app.shutdown().await;
    })
    .await
    .expect("reactive wakeup quota fixture must not hang");
}

#[tokio::test]
async fn antigravity_reactive_wakeup_silence_without_usage_update_times_out_to_idle() {
    tokio::time::timeout(Duration::from_secs(15), async {
        let _env_guard = crate::tests::test_process_env_lock();
        let _app_data = ScopedAppDataDir::new("xmatrix-acp-reactive-stall");
        let _timeout = ScopedAcpTurnTimeout::one_second();
        let config = AcpVendorConfig::generic("antigravity");
        let (agent, relay, frames, traces, app) = spawn_acp_waiting_fixture_with_traces(
            "antigravity-reactive-stall",
            "antigravity",
            "antigravity-reactive-stall",
            config.clone(),
        )
        .await;
        let runtime_state = AgentRuntimeStateTracker::new("antigravity_acp");
        let mut run = start_settled_acp_run(app, &config, &relay, &agent, &runtime_state).await;

        drain_acp_background(&mut run).await;

        wait_for_frame(&traces, 0, |frame| {
            frame["metadata"]["payload"]["payload"]["category"] == "stall"
                && frame["metadata"]["payload"]["payload"]["details"]["stallCode"]
                    == "acp_reactive_wakeup_stalled"
        })
        .await;
        wait_for_frame(&frames, 0, |frame| {
            frame["type"] == "agent_lifecycle"
                && frame["reason"] == "turn_failed"
                && frame["detail"]
                    .as_str()
                    .is_some_and(|detail| detail.contains("acp_reactive_wakeup_stalled"))
        })
        .await;
        let recorded = frames.lock().unwrap();
        let last_status = recorded
            .iter()
            .rev()
            .find(|frame| frame["type"] == "presence_update" && frame["status"].is_string())
            .and_then(|frame| frame["status"].as_str());
        assert_eq!(last_status, Some("idle"));
        drop(recorded);
        run.app.shutdown().await;
    })
    .await
    .expect("reactive wakeup stall fixture must not hang");
}
