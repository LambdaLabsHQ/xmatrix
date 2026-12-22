struct ClaudeCliTurnFixture {
    _process_env: std::sync::MutexGuard<'static, ()>,
    root: std::path::PathBuf,
    session: ClaudeStreamSession,
    relay: Arc<AgentInstanceConnectionClient>,
    agent: SerializedAgent,
    frames: TraceFixtureLog,
    traces: TraceFixtureLog,
    commit_gate: TraceFixtureCommitGate,
    patience: Duration,
}

impl ClaudeCliTurnFixture {
    async fn start(script: &str) -> Self {
        let root =
            std::env::temp_dir().join(format!("xmatrix-claude-cli-turn-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&root).unwrap();
        let script_path = root.join("fake-claude.sh");
        let read_user = r#"read_user() { while IFS= read -r line; do case "$line" in *'"type":"user"'*) return 0;; esac; done; return 1; }
"#;
        std::fs::write(&script_path, format!("{read_user}{script}")).unwrap();
        let args = [
            script_path.to_string_lossy().into_owned(),
            root.to_string_lossy().into_owned(),
        ];
        Self::start_command(root, "sh", &args, Duration::from_secs(5)).await
    }

    async fn start_command(
        root: std::path::PathBuf,
        cmd: &str,
        args: &[String],
        patience: Duration,
    ) -> Self {
        let mut agent = test_serialized_agent("claude-cli-turn");
        agent.agent_type = "claude_code".into();
        let (url, frames, traces, commit_gate) = trace_fixture_hub(agent.clone()).await;
        let relay = AgentInstanceConnectionClient::new(
            url,
            "token".into(),
            "claude-cli-turn".into(),
            "claude_code".into(),
            None,
        );
        relay.register().await.expect("fake hub registration");
        let relay = Arc::new(relay);
        let session = ClaudeStreamSession::new(
            cmd,
            args,
            root.to_str(),
            None,
            false,
            relay.clone(),
            agent.clone(),
            None,
        );
        Self {
            _process_env: test_process_env_lock(),
            root,
            session,
            relay,
            agent,
            frames,
            traces,
            commit_gate,
            patience,
        }
    }

    async fn submit(
        &mut self,
        text: &str,
    ) -> crate::runtime_claude_stream_session::ClaudeStreamOutcome {
        tokio::time::timeout(
            self.patience * 2,
            self.session.submit_turn(
                text,
                vec![serde_json::json!({ "type": "text", "text": text })],
                "channel-1",
            ),
        )
        .await
        .expect("turn finishes")
    }

    async fn wait_for(&self, from: usize, pred: impl Fn(&serde_json::Value) -> bool) -> usize {
        Self::wait_in(&self.frames, from, self.patience, pred).await
    }

    async fn wait_for_trace(
        &self,
        from: usize,
        pred: impl Fn(&serde_json::Value) -> bool,
    ) -> usize {
        Self::wait_in(&self.traces, from, self.patience, pred).await
    }

    async fn wait_in(
        log: &TraceFixtureLog,
        from: usize,
        patience: Duration,
        pred: impl Fn(&serde_json::Value) -> bool,
    ) -> usize {
        let deadline = std::time::Instant::now() + patience;
        loop {
            if let Some(index) = log.lock().unwrap().iter().skip(from).position(&pred) {
                return from + index;
            }
            assert!(
                std::time::Instant::now() < deadline,
                "frame never arrived after index {from}: {:#?}",
                *log.lock().unwrap()
            );
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
    }

    async fn finish(mut self) {
        self.session.shutdown().await;
        let _ = std::fs::remove_dir_all(&self.root);
    }
}

fn claude_cli_turn_trace(event: &serde_json::Value, phase: &str) -> bool {
    event["channelId"] == "channel-1"
        && event["metadata"]["payload"]["phase"] == phase
        && event["metadata"]["payload"]["payload"]["origin"] == "task-notification"
}

fn claude_cli_turn_presence(frame: &serde_json::Value, status: &str) -> bool {
    frame["type"] == "presence_update" && frame["status"] == status
}

fn claude_waiting_report(frame: &serde_json::Value) -> bool {
    frame["type"] == "presence_update" && frame["runtimeState"].is_object()
}

fn claude_presentation_read_context(
    controls: Arc<crate::runtime_claude_stream_session::ClaudeSessionControls>,
    effort_transcript: crate::runtime_agent_goal_status::ClaudeTranscriptWatcher,
    presentation_pending: bool,
) -> crate::runtime_claude_stream_io::ClaudeStreamReadContext {
    crate::runtime_claude_stream_io::ClaudeStreamReadContext {
        session: crate::runtime_claude_stream_io::ClaudeSessionState {
            last_session_id: Arc::new(std::sync::Mutex::new(None)),
            resume_session_key: None,
            goal_supported: Arc::new(std::sync::Mutex::new(None)),
            slash_command_overlay: Arc::new(std::sync::Mutex::new(Vec::new())),
            model_state: controls,
        },
        control_stdin: Arc::new(std::sync::Mutex::new(None)),
        cli_turn_channel: Arc::new(std::sync::Mutex::new(None)),
        effort_transcript,
        presentation_pending,
        runtime_state: crate::AgentRuntimeStateTracker::new("claude_code"),
        tool_wait_threshold: crate::runtime_waiting::TOOL_WAIT_THRESHOLD,
    }
}

#[cfg(unix)]
async fn run_isolated_claude_test(test_name: &str, child_env: &str) {
    let output = tokio::time::timeout(
        Duration::from_secs(20),
        tokio::process::Command::new(std::env::current_exe().unwrap())
            .args(["--exact", test_name, "--nocapture", "--test-threads=1"])
            .env(child_env, "1")
            .env_remove("XMATRIX_RUN_ID")
            .env_remove("XMATRIX_RUN_STATUS_FILE")
            .kill_on_drop(true)
            .output(),
    )
    .await
    .expect("isolated Claude test must finish in time")
    .expect("start isolated Claude test");
    assert!(
        output.status.success(),
        "isolated Claude test `{test_name}` failed:\n{}\n{}",
        String::from_utf8_lossy(&output.stdout),
        String::from_utf8_lossy(&output.stderr),
    );
}

const CLAUDE_CLI_TURN_PRELUDE: &str = r#"root="$1"
emit() { printf '%s\n' "$1"; }
runs=$(cat "$root/runs" 2>/dev/null || echo 0)
echo $((runs + 1)) > "$root/runs"
read_user || exit 0
if [ "$runs" -gt 0 ]; then
  emit '{"type":"result","subtype":"success","result":"SECOND","session_id":"s2"}'
  sleep 30
  exit 0
fi
emit '{"type":"system","subtype":"init","session_id":"s1","model":"claude-test"}'
emit '{"type":"assistant","message":{"id":"m1","role":"assistant","content":[{"type":"text","text":"STARTED"}]},"session_id":"s1"}'
emit '{"type":"result","subtype":"success","result":"STARTED","session_id":"s1"}'
sleep 1
emit '{"type":"system","subtype":"task_notification","task_id":"t1","status":"completed","summary":"Background command \"hub suite\" completed (exit code 0)","session_id":"s1"}'
"#;

const CLAUDE_CLI_TURN_WORKS: &str = r#"emit '{"type":"system","subtype":"init","session_id":"s1","model":"claude-test"}'
emit '{"type":"system","subtype":"api_retry","attempt":1,"max_retries":10,"retry_delay_ms":500,"error_status":529,"error":"overloaded","session_id":"s1"}'
emit '{"type":"assistant","message":{"id":"m2","role":"assistant","content":[{"type":"text","text":"FINISHED"}]},"session_id":"s1"}'
sleep 2
emit '{"type":"result","subtype":"success","result":"FINISHED","origin":{"kind":"task-notification"},"session_id":"s1"}'
read_user || exit 0
emit '{"type":"result","subtype":"success","result":"SECOND","session_id":"s1"}'
sleep 30
"#;

const CLAUDE_CLI_TURN_ABSORBS_INPUT: &str = r#"emit '{"type":"system","subtype":"init","session_id":"s1","model":"claude-test"}'
emit '{"type":"assistant","message":{"id":"m2","role":"assistant","content":[{"type":"tool_use","id":"toolu_1","name":"Bash","input":{"command":"sleep 12"}}]},"session_id":"s1"}'
read_user || exit 0
emit '{"type":"user","message":{"role":"user","content":[{"tool_use_id":"toolu_1","type":"tool_result","content":"done"}]},"session_id":"s1"}'
emit '{"type":"user","isReplay":true,"message":{"role":"user","content":[{"type":"text","text":"a human message"}]},"session_id":"s1"}'
emit '{"type":"assistant","message":{"id":"m3","role":"assistant","content":[{"type":"text","text":"FINISHED"}]},"session_id":"s1"}'
emit '{"type":"result","subtype":"success","result":"FINISHED","origin":{"kind":"task-notification"},"session_id":"s1"}'
sleep 30
"#;

const CLAUDE_CLI_TURN_ON_THE_RESULTS_HEELS: &str = r#"read_user || exit 0
printf '%s\n%s\n%s\n%s\n' \
  '{"type":"assistant","message":{"id":"m1","role":"assistant","content":[{"type":"text","text":"STARTED"}]},"session_id":"s1"}' \
  '{"type":"result","subtype":"success","result":"STARTED","session_id":"s1"}' \
  '{"type":"system","subtype":"task_notification","task_id":"t1","status":"completed","summary":"done","session_id":"s1"}' \
  '{"type":"assistant","message":{"id":"m2","role":"assistant","content":[{"type":"text","text":"FINISHED"}]},"session_id":"s1"}'
sleep 1
printf '%s\n' '{"type":"result","subtype":"success","result":"FINISHED","origin":{"kind":"task-notification"},"session_id":"s1"}'
sleep 30
"#;

const CLAUDE_WAITING_SCRIPT: &str = r#"emit() { printf '%s\n' "$1"; }
read_user || exit 0
emit '{"type":"system","subtype":"init","session_id":"s1","model":"claude-test"}'
emit '{"type":"assistant","message":{"id":"m1","role":"assistant","content":[{"type":"tool_use","id":"tu1","name":"Bash","input":{"command":"gh pr checks 7 --watch","description":"Wait for CI on PR #7"}}]},"session_id":"s1"}'
sleep 1
emit '{"type":"user","message":{"role":"user","content":[{"type":"tool_result","tool_use_id":"tu1","content":"all checks passed"}]},"session_id":"s1"}'
emit '{"type":"system","subtype":"task_started","task_id":"bg1","description":"Tail the deploy log","session_id":"s1"}'
emit '{"type":"assistant","message":{"id":"m2","role":"assistant","content":[{"type":"text","text":"WATCHING"}]},"session_id":"s1"}'
emit '{"type":"result","subtype":"success","result":"WATCHING","session_id":"s1"}'
sleep 1
emit '{"type":"system","subtype":"task_notification","task_id":"bg1","status":"completed","summary":"done","session_id":"s1"}'
emit '{"type":"result","subtype":"success","result":"DONE","origin":{"kind":"task-notification"},"session_id":"s1"}'
sleep 30
"#;

#[cfg(unix)]
#[tokio::test]
async fn claude_self_started_turn_publication_queuing_absorption_and_back_to_back() {
    // 1. Self-started turn traces retry + completion + busy/idle presence; next submit succeeds.
    let mut f =
        ClaudeCliTurnFixture::start(&format!("{CLAUDE_CLI_TURN_PRELUDE}{CLAUDE_CLI_TURN_WORKS}"))
            .await;
    let first = f.submit("start the suite").await;
    assert!(matches!(first.status, ClaudeTurnStatus::Completed) && first.answer == "STARTED");
    let started = f
        .wait_for_trace(0, |e| claude_cli_turn_trace(e, "turn_started"))
        .await;
    let retry = f
        .wait_for_trace(started, |e| {
            e["metadata"]["payload"]["phase"] == "runtime_event"
                && e["metadata"]["payload"]["payload"]["category"] == "connection"
                && e["metadata"]["payload"]["payload"]["status"] == "retrying"
        })
        .await;
    let completed = f
        .wait_for_trace(started, |e| claude_cli_turn_trace(e, "turn_completed"))
        .await;
    assert!(started < retry && retry < completed);
    let events = f.traces.lock().unwrap().clone();
    assert!(
        events[started..completed]
            .iter()
            .any(|e| e.to_string().contains("FINISHED"))
    );
    assert_eq!(
        events[completed]["metadata"]["payload"]["payload"]["text"],
        "FINISHED"
    );
    assert_eq!(
        events[retry]["metadata"]["payload"]["payload"]["message"],
        "Claude API error 529 (overloaded); retry 1/10 in 1s"
    );
    let busy = f
        .wait_for(0, |fr| claude_cli_turn_presence(fr, "busy"))
        .await;
    f.wait_for(busy, |fr| claude_cli_turn_presence(fr, "idle"))
        .await;
    assert_eq!(f.submit("next").await.answer, "SECOND");
    f.finish().await;

    // 2. Queued channel turn during self-started turn gets SECOND; absorbed input gets FINISHED.
    for (body, expected) in [
        (CLAUDE_CLI_TURN_WORKS, "SECOND"),
        (CLAUDE_CLI_TURN_ABSORBS_INPUT, "FINISHED"),
    ] {
        let mut f = ClaudeCliTurnFixture::start(&format!("{CLAUDE_CLI_TURN_PRELUDE}{body}")).await;
        f.submit("start").await;
        f.wait_for_trace(0, |e| claude_cli_turn_trace(e, "turn_started"))
            .await;
        let out = f.submit("a human message").await;
        assert!(matches!(out.status, ClaudeTurnStatus::Completed));
        assert_eq!(out.answer, expected);
        f.wait_for_trace(0, |e| claude_cli_turn_trace(e, "turn_completed"))
            .await;
        f.finish().await;
    }

    // 3. Task notification right behind result is not dropped.
    let mut f = ClaudeCliTurnFixture::start(CLAUDE_CLI_TURN_ON_THE_RESULTS_HEELS).await;
    assert_eq!(f.submit("start").await.answer, "STARTED");
    let started = f
        .wait_for_trace(0, |e| claude_cli_turn_trace(e, "turn_started"))
        .await;
    let written = f
        .wait_for_trace(started, |e| e.to_string().contains("FINISHED"))
        .await;
    assert!(started < written);
    f.finish().await;
}

#[cfg(unix)]
#[tokio::test]
async fn claude_watchdog_failures_usage_limits_waits_and_session_quota() {
    // 1. Watchdog recovers hung self-started turn and respawns on next message.
    let mut f = ClaudeCliTurnFixture::start(&format!("{CLAUDE_CLI_TURN_PRELUDE}sleep 30\n")).await;
    f.session.set_watchdog_timings(
        crate::runtime_claude_stream_session::ClaudeWatchdogTimings {
            tick: Duration::from_millis(100),
            idle_limit: Duration::from_millis(500),
            probe_grace: Duration::from_millis(500),
            ..Default::default()
        },
    );
    f.submit("start").await;
    let started = f
        .wait_for_trace(0, |e| claude_cli_turn_trace(e, "turn_started"))
        .await;
    f.wait_for_trace(started, |e| claude_cli_turn_trace(e, "turn_failed"))
        .await;
    let busy = f
        .wait_for(0, |fr| claude_cli_turn_presence(fr, "busy"))
        .await;
    f.wait_for(busy, |fr| claude_cli_turn_presence(fr, "idle"))
        .await;
    assert_eq!(f.submit("are you there").await.answer, "SECOND");
    assert_eq!(
        std::fs::read_to_string(f.root.join("runs")).unwrap().trim(),
        "2"
    );
    f.finish().await;

    // 2. Interrupted background tasks report blocked without leaking private descriptions.
    let mut f = ClaudeCliTurnFixture::start(
        r#"read_user || exit 0
printf '%s\n' '{"type":"system","subtype":"init","session_id":"s1"}'
printf '%s\n' '{"type":"system","subtype":"task_started","task_id":"bg-1","description":"PRIVATE_TASK_INPUT"}'
printf '%s\n' '{"type":"result","subtype":"success","is_error":false,"result":"waiting","session_id":"s1"}'
exit 0
"#,
    ).await;
    let _ = f.submit("start").await;
    let idx = f
        .wait_for(0, |fr| {
            fr["type"] == "agent_lifecycle" && fr["reason"] == "background_tasks_interrupted"
        })
        .await;
    let fr = f.frames.lock().unwrap()[idx].clone();
    assert_eq!(
        (
            fr["channelId"].as_str(),
            fr["status"].as_str(),
            fr["pendingTasks"].as_u64()
        ),
        (Some("channel-1"), Some("blocked"), Some(1))
    );
    assert!(fr.get("detail").is_none() && !fr.to_string().contains("PRIVATE_TASK_INPUT"));
    assert!(uuid::Uuid::parse_str(fr["requestId"].as_str().unwrap()).is_ok());
    f.finish().await;

    // 3. Rejected usage window applies only to that turn; self-started turn failure preserves provider error and ignores <synthetic>.
    let mut f = ClaudeCliTurnFixture::start(
        r#"emit() { printf '%s\n' "$1"; }
read_user || exit 0
emit '{"type":"system","subtype":"init","session_id":"s1","model":"claude-test"}'
emit '{"type":"rate_limit_event","rate_limit_info":{"status":"rejected","rateLimitType":"five_hour","resetsAt":1790000000},"session_id":"s1"}'
emit '{"type":"result","subtype":"success","is_error":true,"result":"You have hit your limit","session_id":"s1"}'
read_user || exit 0
emit '{"type":"rate_limit_event","rate_limit_info":{"status":"allowed"},"session_id":"s1"}'
emit '{"type":"result","subtype":"success","result":"BACK","session_id":"s1"}'
sleep 30
"#,
    ).await;
    let limited = f.submit("work").await;
    assert!(matches!(limited.status, ClaudeTurnStatus::Failed));
    assert_eq!(
        limited.usage_limit,
        Some(crate::runtime_usage_limit::UsageLimit {
            resets_at: Some("2026-09-21T14:13:20Z".into())
        })
    );
    let next = f.submit("again").await;
    assert!(
        matches!(next.status, ClaudeTurnStatus::Completed)
            && next.answer == "BACK"
            && next.usage_limit.is_none()
    );
    f.finish().await;

    let mut f = ClaudeCliTurnFixture::start(&format!(
        "{CLAUDE_CLI_TURN_PRELUDE}{}",
        r#"emit '{"type":"assistant","message":{"id":"m2","model":"<synthetic>","role":"assistant","content":[{"type":"text","text":"You have hit your weekly limit · resets Oct 4, 11pm (UTC)"}]},"session_id":"s1"}'
emit '{"type":"result","subtype":"success","is_error":true,"result":"You have hit your weekly limit · resets Oct 4, 11pm (UTC)","session_id":"s1"}'
sleep 30
"#
    )).await;
    f.submit("start").await;
    let idx = f
        .wait_for(0, |fr| {
            fr["type"] == "agent_lifecycle" && fr["reason"] == "turn_failed"
        })
        .await;
    let fr = f.frames.lock().unwrap()[idx].clone();
    assert_eq!(
        (fr["channelId"].as_str(), fr["status"].as_str()),
        (Some("channel-1"), Some("failed"))
    );
    assert!(
        fr["detail"]
            .as_str()
            .unwrap()
            .ends_with("You have hit your weekly limit · resets Oct 4, 11pm (UTC)")
    );
    assert!(
        !f.frames
            .lock()
            .unwrap()
            .iter()
            .any(|fr| fr.to_string().contains("<synthetic>"))
    );
    f.finish().await;

    // 4. Long tool call + background task wait lifecycle.
    let mut f = ClaudeCliTurnFixture::start(CLAUDE_WAITING_SCRIPT).await;
    f.session.set_watchdog_timings(
        crate::runtime_claude_stream_session::ClaudeWatchdogTimings {
            tool_wait: Duration::from_millis(200),
            ..Default::default()
        },
    );
    assert_eq!(f.submit("merge when green").await.answer, "WATCHING");
    let tool = f
        .wait_for(0, |fr| {
            claude_waiting_report(fr) && fr["runtimeState"]["waiting"]["kind"] == "tool"
        })
        .await;
    {
        let frs = f.frames.lock().unwrap();
        assert_eq!(
            frs[tool]["runtimeState"]["waiting"]["label"],
            "Wait for CI on PR #7"
        );
        assert_eq!(
            frs[tool]["runtimeState"]["waiting"]["details"],
            serde_json::json!(["gh pr checks 7 --watch"])
        );
        assert!(frs[tool]["status"].is_null());
    }
    f.wait_for(tool + 1, |fr| {
        claude_waiting_report(fr) && fr["runtimeState"]["waiting"].is_null()
    })
    .await;
    let between = f
        .session
        .runtime_state
        .waiting_snapshot()
        .unwrap()
        .waiting
        .unwrap();
    assert_eq!(
        (between.kind.as_str(), between.count),
        ("background", Some(1))
    );
    assert_eq!(between.details, ["Tail the deploy log"]);
    let busy = f
        .wait_for(tool, |fr| claude_cli_turn_presence(fr, "busy"))
        .await;
    f.wait_for(busy, |fr| {
        claude_waiting_report(fr) && fr["runtimeState"]["waiting"].is_null()
    })
    .await;
    let idle = f
        .wait_for(busy, |fr| claude_cli_turn_presence(fr, "idle"))
        .await;
    assert!(
        f.frames.lock().unwrap()[idle]["runtimeState"].is_null()
            && f.session.runtime_state.waiting_snapshot().is_none()
    );
    f.finish().await;

    // 5. Detached get_usage control_request over session stdin.
    let mut f = ClaudeCliTurnFixture::start(
        r#"root="$1"
emit() { printf '%s\n' "$1"; }
read_user || exit 0
emit '{"type":"system","subtype":"init","session_id":"s1","model":"claude-test","claude_code_version":"2.1.331"}'
emit '{"type":"result","subtype":"success","result":"DONE","session_id":"s1"}'
IFS= read -r line || exit 0
printf '%s\n' "$line" > "$root/usage-request"
rid=$(printf '%s' "$line" | sed 's/.*"request_id":"\([^"]*\)".*/\1/')
emit "{\"type\":\"control_response\",\"response\":{\"subtype\":\"success\",\"request_id\":\"$rid\",\"response\":{\"subscription_type\":\"pro\",\"rate_limits_available\":true,\"rate_limits\":{\"five_hour\":{\"utilization\":30,\"resets_at\":\"2030-01-01T05:00:00Z\"},\"seven_day\":{\"utilization\":60,\"resets_at\":\"2030-01-03T18:00:00Z\"},\"model_scoped\":[]}}}}"
sleep 30
"#,
    ).await;
    assert!(matches!(
        f.submit("work").await.status,
        ClaudeTurnStatus::Completed
    ));
    let usage = tokio::time::timeout(
        f.patience,
        f.session.interrupter().account_usage(true, false, false),
    )
    .await
    .unwrap()
    .unwrap();
    let windows = usage.quota_usages.unwrap();
    assert_eq!(
        (windows[0].label.as_deref(), windows[1].percent),
        (Some("5h"), Some(60.0))
    );
    assert!(usage.scoped_quota_usages.is_some_and(|s| s.is_empty()));
    let req: serde_json::Value = serde_json::from_str(
        std::fs::read_to_string(f.root.join("usage-request"))
            .unwrap()
            .trim(),
    )
    .unwrap();
    assert_eq!(req["type"], "control_request");
    assert_eq!(
        req["request"],
        serde_json::json!({ "subtype": "get_usage", "skip_behaviors": true, "detached": true })
    );
    f.finish().await;
}

#[tokio::test]
async fn claude_first_turn_publishes_observed_model_and_transcript_effort_without_slash_overlay() {
    use crate::runtime_claude_stream_session::{ActiveStreamTurn, ClaudeSessionControls};
    for scenario in ["delayed", "buffered", "absent"] {
        let buffered = scenario == "buffered";
        let fixture = ClaudeCliTurnFixture::start("read_user || exit 0\nsleep 30\n").await;
        let transcript = fixture.root.join("first.jsonl");
        std::fs::write(&transcript, "{\"type\":\"assistant\",\"effort\":\"low\"}\n").unwrap();
        let mut effort_transcript =
            crate::runtime_agent_goal_status::ClaudeTranscriptWatcher::bound_to(
                fixture.root.clone(),
                "first",
                transcript.clone(),
            );
        effort_transcript.poll(Some("first"));
        if buffered {
            std::fs::write(&transcript, "{\"type\":\"assistant\",\"effort\":\"low\"}\n{\"type\":\"assistant\",\"effort\":\"high\"}\n").unwrap();
        }
        let mut child = tokio::process::Command::new("sh")
            .args([
                "-c",
                r#"printf '%s\n' '{"type":"system","subtype":"init","session_id":"first","model":"claude-test"}'
sleep 1
printf '%s\n' '{"type":"assistant","session_id":"first","message":{"id":"first-answer","model":"claude-test","content":[{"type":"text","text":"READY"}]}}'
sleep 0.16
if [ "$2" != absent ]; then printf '%s\n' '{"type":"assistant","effort":"high"}' >> "$1"; fi
sleep 1"#,
                "fixture", transcript.to_str().unwrap(), scenario,
            ])
            .stdout(std::process::Stdio::piped())
            .kill_on_drop(true)
            .spawn().unwrap();
        let controls = Arc::new(ClaudeSessionControls::new(None, None));
        let active = Arc::new(tokio::sync::Mutex::new(Some(ActiveStreamTurn {
            channel_id: "channel-1".into(),
            ..Default::default()
        })));
        let reader = tokio::spawn(crate::runtime_claude_stream_io::claude_stream_reader(
            Box::new(child.stdout.take().unwrap()),
            fixture.relay.clone(),
            fixture.agent.clone(),
            active,
            Arc::new(std::sync::atomic::AtomicBool::new(true)),
            Arc::new(std::sync::Mutex::new(std::time::Instant::now())),
            claude_presentation_read_context(controls.clone(), effort_transcript, false),
        ));
        let initial = fixture
            .wait_for(0, |fr| {
                fr["type"] == "presence_update" && fr["model"] == "claude-test"
            })
            .await;
        if buffered {
            assert_eq!(fixture.frames.lock().unwrap()[initial]["effort"], "high");
        } else {
            assert!(fixture.frames.lock().unwrap()[initial]["effort"].is_null());
            if scenario != "absent" {
                fixture
                    .wait_for(initial + 1, |fr| {
                        fr["type"] == "presence_update"
                            && fr["model"] == "claude-test"
                            && fr["effort"] == "high"
                    })
                    .await;
            }
        }
        assert_eq!(controls.current().as_deref(), Some("claude-test"));
        assert_eq!(
            controls.current_effort().as_deref(),
            if scenario == "absent" {
                None
            } else {
                Some("high")
            }
        );
        tokio::time::timeout(Duration::from_secs(5), reader)
            .await
            .unwrap()
            .unwrap();
        child.wait().await.unwrap();
        if scenario == "absent" {
            assert!(
                fixture
                    .frames
                    .lock()
                    .unwrap()
                    .iter()
                    .filter(|fr| fr["type"] == "presence_update")
                    .all(|fr| fr["effort"].is_null())
            );
        }
        fixture.finish().await;
    }
}

#[cfg(unix)]
#[tokio::test]
async fn claude_first_tool_send_waits_for_native_effort_and_hub_commit() {
    const CHILD: &str = "XMATRIX_TEST_CLAUDE_PRESENTATION_CHILD";
    if xmatrix_cli_core::run_env::var_os(CHILD).is_none() {
        run_isolated_claude_test(
            "tests::claude_first_tool_send_waits_for_native_effort_and_hub_commit",
            CHILD,
        )
        .await;
        return;
    }
    use crate::runtime_claude_stream_session::{ActiveStreamTurn, ClaudeSessionControls};
    let fixture = ClaudeCliTurnFixture::start("read_user || exit 0\nsleep 30\n").await;
    let (release_commit, commit) = tokio::sync::oneshot::channel();
    *fixture.commit_gate.lock().unwrap() = Some(commit);
    let marker = fixture.root.join("run.status.json");
    crate::write_daemon_run_status_marker_to_path(&marker, "turn_running", false, None);
    unsafe { std::env::set_var("XMATRIX_RUN_STATUS_FILE", &marker) };
    assert!(crate::write_current_run_presentation_pending(true));
    let transcript = fixture.root.join("first.jsonl");
    std::fs::write(&transcript, "").unwrap();
    let mut effort_transcript = crate::runtime_agent_goal_status::ClaudeTranscriptWatcher::bound_to(
        fixture.root.clone(),
        "first",
        transcript.clone(),
    );
    effort_transcript.poll(Some("first"));
    let started = fixture.root.join("tool-started");
    let mut child = tokio::process::Command::new("sh").args([
        "-c",
        r#"printf '%s\n' '{"type":"system","subtype":"init","session_id":"first","model":"claude-test"}'
printf '%s\n' '{"type":"assistant","session_id":"first","message":{"id":"tool-1","model":"claude-test","content":[{"type":"tool_use","id":"send-1","name":"Bash","input":{}}]}}'
: > "$2"; sleep 0.16; printf '%s\n' '{"type":"assistant","effort":"medium"}' >> "$1"; sleep 1"#,
        "fixture", transcript.to_str().unwrap(), started.to_str().unwrap(),
    ]).stdout(std::process::Stdio::piped()).kill_on_drop(true).spawn().unwrap();
    let controls = Arc::new(ClaudeSessionControls::new(None, None));
    let reader = tokio::spawn(crate::runtime_claude_stream_io::claude_stream_reader(
        Box::new(child.stdout.take().unwrap()),
        fixture.relay.clone(),
        fixture.agent.clone(),
        Arc::new(tokio::sync::Mutex::new(Some(ActiveStreamTurn {
            channel_id: "channel-1".into(),
            ..Default::default()
        }))),
        Arc::new(std::sync::atomic::AtomicBool::new(true)),
        Arc::new(std::sync::Mutex::new(std::time::Instant::now())),
        claude_presentation_read_context(controls.clone(), effort_transcript, true),
    ));
    let tool_marker = marker.clone();
    let (tool_started, waiting_tool) = tokio::sync::oneshot::channel();
    let tool = tokio::spawn(async move {
        while !started.exists() {
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
        tool_started.send(()).unwrap();
        xmatrix_cli_core::presentation_barrier::wait_for_path(&tool_marker, Duration::from_secs(10))
            .await
    });
    let ping = fixture
        .wait_for(0, |fr| fr["type"] == "ping" && fr["requestId"].is_string())
        .await;
    waiting_tool.await.unwrap();
    assert!(!tool.is_finished());
    tokio::time::sleep(Duration::from_millis(250)).await;
    assert!(!tool.is_finished());
    release_commit.send(()).unwrap();
    assert!(tool.await.unwrap());
    {
        let frs = fixture.frames.lock().unwrap();
        let p = frs[..ping]
            .iter()
            .rev()
            .find(|f| f["type"] == "presence_update" && f["requestId"].is_string())
            .unwrap();
        assert_eq!(
            (
                p["model"].as_str(),
                p["effort"].as_str(),
                p["requestId"].as_str()
            ),
            (
                Some("claude-test"),
                Some("medium"),
                frs[ping]["requestId"].as_str()
            )
        );
    }
    reader.await.unwrap();
    child.wait().await.unwrap();
    unsafe { std::env::remove_var("XMATRIX_RUN_STATUS_FILE") };
    fixture.finish().await;
}

#[cfg(unix)]
#[tokio::test]
async fn claude_self_started_turn_marks_run_status_busy_before_clearing_background_tasks() {
    const CHILD: &str = "XMATRIX_TEST_CLAUDE_CLI_TURN_STATUS_CHILD";
    if xmatrix_cli_core::run_env::var_os(CHILD).is_none() {
        run_isolated_claude_test("tests::claude_self_started_turn_marks_run_status_busy_before_clearing_background_tasks", CHILD).await;
        return;
    }
    let mut f = ClaudeCliTurnFixture::start(
        r#"root="$1"
emit() { printf '%s\n' "$1"; }
read_user || exit 0
emit '{"type":"system","subtype":"init","session_id":"s1","model":"claude-test"}'
emit '{"type":"system","subtype":"task_started","task_id":"bg1","description":"watch deploy","session_id":"s1"}'
emit '{"type":"result","subtype":"success","result":"STARTED","session_id":"s1"}'
while [ ! -f "$root/trigger-notify" ]; do sleep 0.05; done
emit '{"type":"system","subtype":"task_notification","task_id":"bg1","status":"completed","summary":"deploy done","session_id":"s1"}'
while [ ! -f "$root/finish-turn" ]; do sleep 0.05; done
emit '{"type":"result","subtype":"success","result":"FINISHED","origin":{"kind":"task-notification"},"session_id":"s1"}'
sleep 30
"#,
    ).await;
    let marker = f.root.join("run.status.json");
    crate::write_daemon_run_status_marker_to_path(&marker, "turn_completed", false, None);
    unsafe { std::env::set_var("XMATRIX_RUN_STATUS_FILE", &marker) };
    assert!(matches!(
        f.submit("start watch").await.status,
        ClaudeTurnStatus::Completed
    ));
    crate::write_daemon_run_status_marker_to_path(&marker, "turn_completed", false, None);
    let before = crate::read_daemon_run_status_marker(Some(&marker)).unwrap();
    assert_eq!(
        (before.phase.as_str(), before.background_tasks),
        ("turn_completed", Some(1))
    );

    std::fs::write(f.root.join("trigger-notify"), "1").unwrap();
    let started = f
        .wait_for_trace(0, |e| claude_cli_turn_trace(e, "turn_started"))
        .await;
    let during = crate::read_daemon_run_status_marker(Some(&marker)).unwrap();
    assert_eq!(
        (during.phase.as_str(), during.background_tasks),
        ("turn_running", Some(0))
    );

    std::fs::write(f.root.join("finish-turn"), "1").unwrap();
    f.wait_for_trace(started, |e| claude_cli_turn_trace(e, "turn_completed"))
        .await;
    let after = crate::read_daemon_run_status_marker(Some(&marker)).unwrap();
    assert_eq!(
        (after.phase.as_str(), after.background_tasks),
        ("turn_completed", Some(0))
    );
    unsafe { std::env::remove_var("XMATRIX_RUN_STATUS_FILE") };
    f.finish().await;
}

#[cfg(unix)]
#[tokio::test]
async fn claude_print_external_terminates_child_tree_on_sigterm() {
    const CHILD: &str = "XMATRIX_TEST_CLAUDE_SIGTERM_WRAPPER_CHILD";
    const ROOT_ENV: &str = "XMATRIX_TEST_CLAUDE_SIGTERM_ROOT";
    if xmatrix_cli_core::run_env::var_os(CHILD).is_some() {
        let root = std::path::PathBuf::from(xmatrix_cli_core::run_env::var_os(ROOT_ENV).unwrap());
        let mut agent = test_serialized_agent("claude-sigterm");
        agent.agent_type = "claude_code".into();
        let (url, frames, _, _) = trace_fixture_hub(agent.clone()).await;
        let mut relay = AgentInstanceConnectionClient::new(
            url.clone(),
            "token".into(),
            "claude-sigterm".into(),
            "claude_code".into(),
            None,
        );
        let event_rx = relay.event_rx.take().unwrap();
        relay.register().await.unwrap();
        let ready_path = root.join("wrapper.ready");
        let ready_watcher = tokio::spawn(async move {
            loop {
                if frames
                    .lock()
                    .unwrap()
                    .iter()
                    .any(|f| claude_cli_turn_presence(f, "idle"))
                {
                    let _ = std::fs::write(&ready_path, "1");
                    break;
                }
                tokio::time::sleep(Duration::from_millis(15)).await;
            }
        });
        let args = vec![
            root.join("fake-claude.sh").to_string_lossy().into_owned(),
            root.join("claude.pid").to_string_lossy().into_owned(),
        ];
        let res = crate::runtime_headless_runs::run_claude_print_external(crate::ExternalRun {
            tool: "claude",
            cmd: "sh",
            cmd_args: &args,
            hub_url: &url,
            cwd: root.to_str(),
            relay: Arc::new(relay),
            event_rx,
            agent,
        })
        .await;
        ready_watcher.abort();
        res.expect("exits cleanly on SIGTERM");
        return;
    }

    let root =
        std::env::temp_dir().join(format!("xmatrix-claude-sigterm-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&root).unwrap();
    std::fs::write(
        root.join("fake-claude.sh"),
        r#"pid_file="$1"; echo $$ > "$pid_file"
while IFS= read -r line; do
  case "$line" in *'"subtype":"initialize"'*)
    rid=$(printf '%s' "$line" | sed 's/.*"request_id":"\([^"]*\)".*/\1/')
    printf '{"type":"control_response","response":{"subtype":"success","request_id":"%s","response":{"models":[]}}}\n' "$rid" ;;
  esac
done; sleep 60
"#,
    ).unwrap();
    let mut cmd = tokio::process::Command::new(std::env::current_exe().unwrap());
    for (k, _) in std::env::vars_os() {
        if k.to_str().is_some_and(|s| s.starts_with("XMATRIX_")) {
            cmd.env_remove(k);
        }
    }
    let wrapper = cmd
        .args([
            "--exact",
            "tests::claude_print_external_terminates_child_tree_on_sigterm",
            "--nocapture",
            "--test-threads=1",
        ])
        .env(CHILD, "1")
        .env(ROOT_ENV, &root)
        .env("XMATRIX_DISABLE_QUOTA_PROBES", "1")
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .kill_on_drop(true)
        .spawn()
        .unwrap();
    let wrapper_pid = wrapper.id().unwrap();
    let deadline = std::time::Instant::now() + Duration::from_secs(15);
    let child_pid = loop {
        if root.join("wrapper.ready").exists()
            && let Ok(raw) = std::fs::read_to_string(root.join("claude.pid"))
            && let Ok(pid) = raw.trim().parse::<u32>()
            && pid > 0
        {
            break pid;
        }
        assert!(
            std::time::Instant::now() < deadline,
            "wrapper never reached idle"
        );
        tokio::time::sleep(Duration::from_millis(20)).await;
    };
    assert!(crate::process_tree::process_alive(child_pid));
    crate::process_tree::terminate_single_process(wrapper_pid).unwrap();
    let out = tokio::time::timeout(Duration::from_secs(10), wrapper.wait_with_output())
        .await
        .unwrap()
        .unwrap();
    assert!(out.status.success(), "status={:?}", out.status);
    let deadline = std::time::Instant::now() + Duration::from_secs(5);
    while crate::process_tree::process_alive(child_pid) {
        if std::time::Instant::now() >= deadline {
            let _ = crate::process_tree::terminate_process_tree(child_pid);
            panic!("claude child pid {child_pid} survived wrapper SIGTERM");
        }
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
    let _ = std::fs::remove_dir_all(&root);
}
