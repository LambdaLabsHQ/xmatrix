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
    require_node_fixture_runtime();
    let agent = test_serialized_agent(name);
    let (url, frames, _, _) = trace_fixture_hub(agent.clone()).await;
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
    (agent, Arc::new(relay), frames, app)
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

async fn start_settled_acp_run<'a>(
    app: AcpSession,
    config: &'a AcpVendorConfig,
    relay: &'a Arc<AgentInstanceConnectionClient>,
    agent: &'a SerializedAgent,
    runtime_state: &'a AgentRuntimeStateTracker,
) -> super::AcpRun<'a> {
    let mut run = super::AcpRun {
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
    };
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
        let waiting = wait_for_frame(&frames, 0, |frame| {
            acp_waiting_report(frame) && frame["runtimeState"]["waiting"]["kind"] == "background"
        })
        .await;
        {
            let recorded = frames.lock().unwrap();
            assert_eq!(recorded[waiting]["runtimeState"]["waiting"]["count"], 1);
            assert_eq!(recorded[waiting]["runtimeState"]["status"], "running");
        }
        // ...and the report waking the turn cleared that wait.
        wait_until_wait_clears(&frames, waiting + 1, &runtime_state).await;

        app.shutdown().await;
    })
    .await
    .expect("antigravity in-turn subagent fixture must not hang");
}

/// Sets the ACP turn timeout to one second for the test's lifetime.
struct ScopedAcpTurnTimeout(Option<std::ffi::OsString>);

impl ScopedAcpTurnTimeout {
    fn one_second() -> Self {
        let previous = xmatrix_cli_core::run_env::var_os("XMATRIX_ACP_TURN_TIMEOUT_SECS");
        unsafe {
            std::env::set_var("XMATRIX_ACP_TURN_TIMEOUT_SECS", "1");
        }
        Self(previous)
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

async fn run_silent_turn(name: &str, tool: &str, mode: &str) -> super::CodexTurnResult {
    let _env_guard = crate::tests::test_process_env_lock();
    let _app_data = ScopedAppDataDir::new("xmatrix-acp-silent-turn");
    let _timeout = ScopedAcpTurnTimeout::one_second();
    let config = AcpVendorConfig::generic(tool);
    let (agent, relay, _frames, mut app) = spawn_acp_waiting_fixture(name, tool, mode, config).await;
    let runtime_state = AgentRuntimeStateTracker::new("acp");
    let _turn_guard = runtime_state.begin_turn(Some("channel-1"), None);
    let turn = submit_acp_waiting_turn(&mut app, &agent, &relay, &runtime_state)
        .await
        .expect("silent ACP turn");
    app.shutdown().await;
    turn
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

#[tokio::test]
async fn acp_turn_silent_with_nothing_running_still_times_out() {
    tokio::time::timeout(Duration::from_secs(20), async {
        let turn = run_silent_turn("generic-silent", "copilot", "silent-no-tool").await;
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
