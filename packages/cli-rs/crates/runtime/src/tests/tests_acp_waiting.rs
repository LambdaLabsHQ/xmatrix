fn acp_waiting_fixture_path() -> String {
    PathBuf::from(test_manifest_dir())
        .join("tests/fixtures/mock-acp-waiting.mjs")
        .to_string_lossy()
        .into_owned()
}

fn acp_waiting_report(frame: &Value) -> bool {
    frame["type"] == "presence_update" && frame["runtimeState"].is_object()
}

async fn wait_for_frame(
    frames: &TraceFixtureLog,
    from: usize,
    predicate: impl Fn(&Value) -> bool,
) -> usize {
    let deadline = tokio::time::Instant::now() + Duration::from_secs(5);
    loop {
        if let Some(idx) = frames
            .lock()
            .unwrap()
            .iter()
            .enumerate()
            .skip(from)
            .find_map(|(i, f)| predicate(f).then_some(i))
        {
            return idx;
        }
        assert!(
            tokio::time::Instant::now() < deadline,
            "timed out waiting for expected frame; seen: {:#?}",
            frames.lock().unwrap()
        );
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
}

async fn wait_until_wait_clears(
    frames: &TraceFixtureLog,
    from: usize,
    runtime_state: &AgentRuntimeStateTracker,
) {
    wait_for_frame(frames, from, |f| {
        acp_waiting_report(f) && f["runtimeState"]["waiting"].is_null()
    })
    .await;
    assert!(runtime_state.waiting_snapshot().is_none());
}

async fn wait_for_background_wait(frames: &TraceFixtureLog, expected_count: u64) -> usize {
    let idx = wait_for_frame(frames, 0, |f| {
        acp_waiting_report(f) && f["runtimeState"]["waiting"]["kind"] == "background"
    })
    .await;
    assert_eq!(
        frames.lock().unwrap()[idx]["runtimeState"]["waiting"]["count"],
        expected_count
    );
    idx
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
    let relay = Arc::new(test_relay_client(url, name, tool));
    relay.register().await.expect("register relay");
    let mut app = AcpSession::spawn_stdio_with_prefix_args(
        "node",
        &[acp_waiting_fixture_path(), mode.into()],
        &[],
        Some(test_manifest_dir()),
        config,
    )
    .await
    .expect("spawn ACP waiting fixture");
    app.set_wait_timings(Duration::from_millis(150), Duration::from_millis(200));
    app.initialize(Some(test_manifest_dir()), None, false, None)
        .await
        .expect("initialize ACP waiting fixture");
    (agent, relay, frames, traces, app)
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
        cwd: Some(test_manifest_dir()),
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
        signed_out_since_last_reply: false,
    }
}

async fn try_execute_test_acp_turn(
    run: &mut super::AcpRun<'_>,
    events: &mut crate::RunLoopEvents<'_>,
    runtime_state: &AgentRuntimeStateTracker,
    prompt: &str,
) -> super::error::Result<bool> {
    let mut runtime_turn = runtime_state.begin_turn(Some("channel-1"), None);
    let mut images = Vec::new();
    Box::pin(run.execute_turn_with_recovery(
        events,
        Some("channel-1"),
        None,
        prompt,
        vec![serde_json::json!({"type":"text","text":prompt})],
        None,
        true,
        Some(&mut runtime_turn),
        &mut images,
    ))
    .await
}

async fn execute_test_acp_turn(
    run: &mut super::AcpRun<'_>,
    events: &mut crate::RunLoopEvents<'_>,
    runtime_state: &AgentRuntimeStateTracker,
    prompt: &str,
) {
    let cancelled = try_execute_test_acp_turn(run, events, runtime_state, prompt)
        .await
        .expect("ACP test turn should complete");
    assert!(!cancelled);
}

fn run_with_acp_env<F, Fut>(label: &str, turn_timeout_secs: Option<u64>, timeout_secs: u64, f: F)
where
    F: FnOnce() -> Fut,
    Fut: std::future::Future<Output = ()>,
{
    let app_data = TempDir::new(label);
    let mut env = EnvGuard::new().set("ANTIGRAVITY_APP_DATA_DIR", app_data.path());
    if let Some(secs) = turn_timeout_secs {
        env.set_var("XMATRIX_ACP_TURN_TIMEOUT_SECS", secs.to_string());
    }
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap()
        .block_on(async {
            tokio::time::timeout(Duration::from_secs(timeout_secs), f())
                .await
                .unwrap_or_else(|_| panic!("{label} must not hang"));
        });
}

async fn drain_acp_background(run: &mut super::AcpRun<'_>) {
    use crate::ChannelControlledRuntime as _;
    while run.has_active_background_work() {
        if run.next_background_ready().await {
            run.handle_background_ready().await;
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
    TraceFixtureLog,
    Arc<AgentInstanceConnectionClient>,
) {
    let config = AcpVendorConfig::generic(tool);
    let (agent, relay, frames, traces, mut app) =
        spawn_acp_waiting_fixture_with_traces(name, tool, mode, config).await;
    let rs = AgentRuntimeStateTracker::new("acp");
    let _g = rs.begin_turn(Some("channel-1"), None);
    let turn = submit_acp_waiting_turn(&mut app, &agent, &relay, &rs)
        .await
        .unwrap();
    app.shutdown().await;
    (turn, frames, traces, relay)
}

#[test]
fn acp_waiting_tool_calls_background_tasks_subagents_and_pr_activity() {
    run_with_acp_env("acp-waiting-core", None, 40, || async {
        // 1. Antigravity long tool call + background schedule + reactive wakeup.
        let cfg = AcpVendorConfig::generic("antigravity");
        assert!(cfg.supports_background_tasks);
        let (agent, relay, frames, _, app) = spawn_acp_waiting_fixture_with_traces(
            "agy-wait",
            "antigravity",
            "antigravity",
            cfg.clone(),
        )
        .await;
        let rs = AgentRuntimeStateTracker::new("antigravity_acp");
        let mut run = build_test_acp_run(app, &cfg, &relay, &agent, &rs);
        let mut rt = rs.begin_turn(Some("channel-1"), None);
        let turn = submit_acp_waiting_turn(&mut run.app, &agent, &relay, &rs).await;
        assert!(
            !run.settle_turn(turn, Some("channel-1"), None, Some(&mut rt), false)
                .await
                .unwrap()
        );

        let tool = wait_for_frame(&frames, 0, |f| {
            acp_waiting_report(f) && f["runtimeState"]["waiting"]["kind"] == "tool"
        })
        .await;
        {
            let rec = frames.lock().unwrap();
            assert_eq!(rec[tool]["runtimeState"]["waiting"]["label"], "Wait for CI");
            assert_eq!(
                rec[tool]["runtimeState"]["waiting"]["details"],
                serde_json::json!(["gh pr checks 7 --watch"])
            );
            assert!(rec[tool]["status"].is_null());
            assert!(!rec.iter().any(|f| {
                f["runtimeState"]["waiting"]["label"]
                    .as_str()
                    .is_some_and(|l| l.contains("invoke_subagent"))
            }));
        }
        let cleared = wait_for_frame(&frames, tool + 1, |f| {
            acp_waiting_report(f) && f["runtimeState"]["waiting"].is_null()
        })
        .await;
        let bg_idle = wait_for_frame(&frames, cleared + 1, |f| {
            acp_waiting_report(f)
                && f["status"] == "idle"
                && f["runtimeState"]["waiting"]["kind"] == "background"
        })
        .await;
        assert_eq!(
            frames.lock().unwrap()[bg_idle]["runtimeState"]["waiting"]["count"],
            1
        );
        assert_eq!(
            frames.lock().unwrap()[bg_idle]["runtimeState"]["waiting"]["details"],
            serde_json::json!(["Check PR #1816 CI"])
        );
        assert!(rs.waiting_snapshot().is_some());
        drain_acp_background(&mut run).await;
        let busy = wait_for_frame(&frames, bg_idle + 1, |f| {
            acp_waiting_report(f) && f["status"] == "busy" && f["runtimeState"]["waiting"].is_null()
        })
        .await;
        wait_for_frame(&frames, busy + 1, |f| {
            acp_waiting_report(f) && f["status"] == "idle" && f["runtimeState"]["waiting"].is_null()
        })
        .await;
        assert!(rs.waiting_snapshot().is_none());
        run.app.shutdown().await;

        // 2. Non-Antigravity (Grok) reports tool wait and clears unclosed tools at end_turn.
        let grok_cfg = AcpVendorConfig::grok();
        assert!(!grok_cfg.supports_background_tasks);
        let (ga, gr, gf, _, mut gapp) =
            spawn_acp_waiting_fixture_with_traces("grok-wait", "grok", "unclosed-tool", grok_cfg)
                .await;
        let grs = AgentRuntimeStateTracker::new("grok_acp");
        let _gg = grs.begin_turn(Some("channel-1"), None);
        assert!(
            !submit_acp_waiting_turn(&mut gapp, &ga, &gr, &grs)
                .await
                .unwrap()
                .failed
        );
        let gt = wait_for_frame(&gf, 0, |f| {
            acp_waiting_report(f) && f["runtimeState"]["waiting"]["kind"] == "tool"
        })
        .await;
        assert_eq!(
            gf.lock().unwrap()[gt]["runtimeState"]["waiting"]["label"],
            "gh pr checks 9 --watch"
        );
        wait_until_wait_clears(&gf, gt + 1, &grs).await;
        gapp.shutdown().await;

        // 3. Antigravity subagents: stays busy across end_turn (woken & killed) + in-turn wait.
        for (mode, exact_statuses) in [
            ("antigravity-subagent", None),
            ("antigravity-subagent-killed", Some(vec!["busy", "idle"])),
        ] {
            let _sub_app_data = TempDir::new(mode);
            unsafe {
                std::env::set_var("ANTIGRAVITY_APP_DATA_DIR", _sub_app_data.path());
            }
            let (sa, sr, sf, _, sapp) =
                spawn_acp_waiting_fixture_with_traces(mode, "antigravity", mode, cfg.clone()).await;
            let srs = AgentRuntimeStateTracker::new("antigravity_acp");
            let mut srun = build_test_acp_run(sapp, &cfg, &sr, &sa, &srs);
            {
                let mut srt = srs.begin_turn(Some("channel-1"), None);
                let sturn = submit_acp_waiting_turn(&mut srun.app, &sa, &sr, &srs).await;
                assert!(
                    !srun
                        .settle_turn(sturn, Some("channel-1"), None, Some(&mut srt), false)
                        .await
                        .unwrap()
                );
            }
            let b_idx = wait_for_frame(&sf, 0, |f| {
                acp_waiting_report(f)
                    && f["status"] == "busy"
                    && f["runtimeState"]["waiting"].is_null()
            })
            .await;
            assert!(
                srun.should_poll_background()
                    && srun.has_active_background_work()
                    && srs.waiting_snapshot().is_none()
            );
            drain_acp_background(&mut srun).await;
            wait_for_frame(&sf, b_idx + 1, |f| {
                acp_waiting_report(f)
                    && f["status"] == "idle"
                    && f["runtimeState"]["waiting"].is_null()
            })
            .await;
            srun.app.shutdown().await;
            let statuses: Vec<String> = sf
                .lock()
                .unwrap()
                .iter()
                .filter(|f| acp_waiting_report(f))
                .filter_map(|f| f["status"].as_str().map(str::to_string))
                .collect();
            if let Some(exact) = exact_statuses {
                assert_eq!(statuses, exact);
            } else {
                assert!(statuses.len() >= 2 && statuses.last().map(String::as_str) == Some("idle"));
                assert!(statuses[..statuses.len() - 1].iter().all(|s| s == "busy"));
            }
        }

        let (ia, ir, ifr, _, mut iapp) = spawn_acp_waiting_fixture_with_traces(
            "agy-in-turn",
            "antigravity",
            "antigravity-subagent-in-turn",
            cfg.clone(),
        )
        .await;
        let irs = AgentRuntimeStateTracker::new("antigravity_acp");
        let _ig = irs.begin_turn(Some("channel-1"), None);
        assert!(
            !submit_acp_waiting_turn(&mut iapp, &ia, &ir, &irs)
                .await
                .unwrap()
                .failed
        );
        let w = wait_for_background_wait(&ifr, 1).await;
        assert_eq!(ifr.lock().unwrap()[w]["runtimeState"]["status"], "running");
        wait_until_wait_clears(&ifr, w + 1, &irs).await;
        iapp.shutdown().await;

        // 4. PR activity emitted for `gh pr create` only.
        let (pa, pr, pf, _, mut papp) =
            spawn_acp_waiting_fixture_with_traces("agy-pr", "antigravity", "pr-activity", cfg)
                .await;
        let prs = AgentRuntimeStateTracker::new("antigravity_acp");
        let _pg = prs.begin_turn(Some("channel-1"), None);
        assert!(
            !submit_acp_waiting_turn(&mut papp, &pa, &pr, &prs)
                .await
                .unwrap()
                .failed
        );
        let pidx = wait_for_frame(&pf, 0, |f| f["type"] == "channel_activity").await;
        let rec = pf.lock().unwrap();
        assert_eq!(
            rec.iter()
                .filter(|f| f["type"] == "channel_activity")
                .count(),
            1
        );
        assert_eq!(
            (
                rec[pidx]["channelId"].as_str(),
                rec[pidx]["activity"]["kind"].as_str(),
                rec[pidx]["activity"]["url"].as_str()
            ),
            (
                Some("channel-1"),
                Some("pull_request"),
                Some("https://github.com/LambdaLabsHQ/xmatrix/pull/1969")
            )
        );
        papp.shutdown().await;
    });
}

#[test]
fn acp_silent_turn_timeout_cancel_disk_progress_and_cursor_waits() {
    // 1. Outliving turn timeout: background command, open tool, disk progress, undelivered wakeup.
    for (name, tool, mode, expected_substr) in [
        (
            "agy-bg-cmd",
            "antigravity",
            "antigravity-background-command",
            None,
        ),
        ("generic-long-tool", "copilot", "long-open-tool", None),
        (
            "agy-disk",
            "antigravity",
            "antigravity-disk-progress",
            Some("Workflow completed via disk progress."),
        ),
        (
            "agy-wakeup",
            "antigravity",
            "antigravity-undelivered-wakeup",
            Some("Woke up after undelivered task."),
        ),
    ] {
        run_with_acp_env(mode, Some(1), 20, || async {
            let (turn, _, _, _relay) = run_silent_turn_with_traces(name, tool, mode).await;
            assert!(!turn.failed, "{mode}: {:?}", turn.failure_detail);
            if let Some(sub) = expected_substr {
                assert!(
                    turn.local_output.contains(sub),
                    "{mode}: {}",
                    turn.local_output
                );
            }
        });
    }

    // Background command count resets to 0 at turn end so handoff is not blocked.
    run_with_acp_env("acp-bg-clear", Some(1), 20, || async {
        let cfg = AcpVendorConfig::generic("antigravity");
        let (a, r, _, _, mut app) = spawn_acp_waiting_fixture_with_traces(
            "agy-bg-clear",
            "antigravity",
            "antigravity-background-command",
            cfg,
        )
        .await;
        let rs = AgentRuntimeStateTracker::new("antigravity_acp");
        let _g = rs.begin_turn(Some("channel-1"), None);
        assert!(
            !submit_acp_waiting_turn(&mut app, &a, &r, &rs)
                .await
                .unwrap()
                .failed
        );
        assert_eq!(app.running_background_commands, 0);
        app.shutdown().await;
    });

    // 2. Truly silent turns time out (copilot + cursor).
    for (name, tool) in [
        ("generic-silent", "copilot"),
        ("cursor-silent", "cursor-agent"),
    ] {
        run_with_acp_env(name, Some(1), 20, || async {
            let (turn, _, _, _relay) =
                run_silent_turn_with_traces(name, tool, "silent-no-tool").await;
            assert!(
                turn.failed
                    && turn
                        .failure_detail
                        .as_deref()
                        .is_some_and(|d| d.contains("without agent events"))
            );
        });
    }

    // 3. Graceful cancel unwind vs unresponsive restart escalation.
    run_with_acp_env("acp-unwind", Some(1), 20, || async {
        let (unwound, _, traces, _relay) =
            run_silent_turn_with_traces("acp-unwind", "copilot", "silent-cancel-unwind").await;
        assert!(unwound.failed && !unwound.restart_after_turn);
        assert_eq!(
            unwound.acp_recovery.as_ref().map(|h| h.kind),
            Some(super::AcpRecoveryKind::TimedOutUnwound)
        );
        assert!(
            unwound
                .failure_detail
                .as_deref()
                .is_some_and(|d| d.contains("unwound cleanly after session/cancel"))
        );
        wait_for_frame(&traces, 0, |f| {
            f["metadata"]["payload"]["payload"]["category"] == "stall"
        })
        .await;
    });

    run_with_acp_env("acp-unresp", Some(1), 20, || async {
        let (esc, _, _, _relay) =
            run_silent_turn_with_traces("acp-unresp", "copilot", "silent-cancel-unresponsive")
                .await;
        assert!(esc.failed && esc.restart_after_turn);
        assert_eq!(
            esc.acp_recovery.as_ref().map(|h| h.kind),
            Some(super::AcpRecoveryKind::TimedOutRestarted)
        );
        let d = esc.failure_detail.as_deref().unwrap_or("");
        assert!(
            d.contains("did not respond to session/cancel")
                && d.contains("mock unresponsive stderr detail")
        );
    });

    // 4. Cursor background shell reports wait and outlives timeout.
    run_with_acp_env("cursor-bg", Some(1), 20, || async {
        let ccfg = AcpVendorConfig::generic("cursor-agent");
        assert!(ccfg.tracks_child_process_waits && !ccfg.supports_mid_turn_steer);
        let (ca, cr, cf, _, mut capp) = spawn_acp_waiting_fixture_with_traces(
            "cursor-bg",
            "cursor-agent",
            "cursor-background-shell",
            ccfg,
        )
        .await;
        let crs = AgentRuntimeStateTracker::new("cursor_acp");
        let _cg = crs.begin_turn(Some("channel-1"), None);
        let cturn = submit_acp_waiting_turn(&mut capp, &ca, &cr, &crs)
            .await
            .unwrap();
        assert!(!cturn.failed && cturn.local_output.contains("Cursor AwaitShell finished."));
        let w = wait_for_background_wait(&cf, 1).await;
        assert_eq!(
            cf.lock().unwrap()[w]["runtimeState"]["waiting"]["details"],
            serde_json::json!(["xmatrix channel subscribe pr --wait"])
        );
        wait_until_wait_clears(&cf, w + 1, &crs).await;
        capp.shutdown().await;
    });
}

#[test]
fn acp_dead_child_open_stdout_and_cursor_empty_turns_fail_fast() {
    run_with_acp_env("acp-dead-child", Some(30), 30, || async {
        // Dead child with open stdout detected fast (<4s) despite 30s turn timeout.
        let (a, r, _, _, mut app) = spawn_acp_waiting_fixture_with_traces(
            "dead-child",
            "copilot",
            "child-exit-open-stdout",
            AcpVendorConfig::generic("copilot"),
        )
        .await;
        let rs = AgentRuntimeStateTracker::new("acp");
        let _g = rs.begin_turn(Some("channel-1"), None);
        let started = Instant::now();
        let turn = submit_acp_waiting_turn(&mut app, &a, &r, &rs)
            .await
            .unwrap();
        assert!(started.elapsed() < Duration::from_secs(4));
        assert!(turn.failed && turn.restart_after_turn);
        assert_eq!(
            turn.acp_recovery.as_ref().map(|h| h.kind),
            Some(super::AcpRecoveryKind::ChildExitedWithOpenStdout)
        );
        let detail = turn.failure_detail.as_deref().unwrap_or("");
        assert!(
            detail.contains("while stdout remained open")
                && detail.contains("mock child exited leaving stdout open")
        );
        app.shutdown().await;

        // Cursor empty end_turn on Norn request & with stderr error both fail and restart.
        for (name, mode, msg_id, needle) in [
            (
                "cursor-empty-norn",
                "empty-end-turn",
                Some("norn:r7zrsj9qt7e:1"),
                "no output or tool calls",
            ),
            (
                "cursor-empty-stderr",
                "empty-end-turn-stderr-error",
                None,
                "[resource_exhausted] Error",
            ),
        ] {
            let (ca, cr, _, _, mut capp) = spawn_acp_waiting_fixture_with_traces(
                name,
                "cursor-agent",
                mode,
                AcpVendorConfig::generic("cursor-agent"),
            )
            .await;
            let crs = AgentRuntimeStateTracker::new("cursor_acp");
            let _cg = match msg_id {
                Some(id) => crs.begin_message_turn(Some("channel-1"), Some(id), 1, vec![]),
                None => crs.begin_turn(Some("channel-1"), None),
            };
            let t = submit_acp_waiting_turn(&mut capp, &ca, &cr, &crs)
                .await
                .unwrap();
            capp.shutdown().await;
            assert!(
                t.failed
                    && t.restart_after_turn
                    && t.failure_detail
                        .as_deref()
                        .is_some_and(|d| d.contains(needle)),
                "{mode}: {:?}",
                t.failure_detail
            );
        }
    });
}

#[test]
fn acp_auto_recovery_and_non_final_doc_continuation_end_to_end() {
    run_with_acp_env("acp-recovery-e2e", Some(1), 60, || async {
        let cfg = AcpVendorConfig::generic("antigravity");

        // 1. Recovery after timeout (both empty queue and passive GitHub app notification queued).
        let app_msg: protocol::ChannelMessage = serde_json::from_value(serde_json::json!({
            "messageId": "app:github:commit:test", "channelId": "channel-1",
            "from": { "kind": "app", "label": "GitHub" }, "body": "CI passed", "sentAt": "2026-12-07T14:00:00Z"
        }))
        .unwrap();
        let app_ev = channel_live_event(app_msg, Some(false), Some(false));
        for (name, queued, check_stall_code) in [
            ("recover-once", Vec::new(), false),
            ("recover-app-queued", vec![app_ev], true),
        ] {
            let (a, r, frames, traces, app) = spawn_acp_waiting_fixture_with_traces(
                name,
                "antigravity",
                "recover-after-timeout",
                cfg.clone(),
            )
            .await;
            let rs = AgentRuntimeStateTracker::new("antigravity_acp");
            let (tx, rx) = tokio::sync::mpsc::unbounded_channel();
            for ev in queued {
                tx.send(ev).unwrap();
            }
            let mut events =
                crate::RunLoopEvents::with_termination(rx, &r, Some("channel-1"), &a, false);
            assert!(!events.has_queued_interactive_channel_delivery());
            let mut run = build_test_acp_run(app, &cfg, &r, &a, &rs);
            execute_test_acp_turn(&mut run, &mut events, &rs, "do long task").await;
            wait_for_frame(&traces, 0, |f| {
                f["metadata"]["payload"]["payload"]["category"] == "recovery"
            })
            .await;
            wait_for_frame(&traces, 0, |f| {
                f["metadata"]["payload"]["payload"]["category"] == "connection"
                    && f["metadata"]["payload"]["payload"]["status"] == "retrying"
            })
            .await;
            wait_for_frame(&traces, 0, |f| {
                f["metadata"]["payload"]["phase"] == "assistant_delta"
                    && f["metadata"]["payload"]["payload"]["delta"] == "recovered cleanly"
            })
            .await;
            assert!(
                !traces
                    .lock()
                    .unwrap()
                    .iter()
                    .any(|f| f["metadata"]["payload"]["phase"] == "turn_failed"),
                "{name}: recoverable turn must not emit premature turn_failed trace"
            );
            assert!(
                !frames
                    .lock()
                    .unwrap()
                    .iter()
                    .any(|f| f["type"] == "agent_lifecycle" && f["reason"] == "turn_failed")
            );
            assert!(
                !frames
                    .lock()
                    .unwrap()
                    .iter()
                    .any(|f| f["runtimeState"]["issue"]["kind"] == "failed"),
                "{name}: recoverable turn must never publish Failed runtime issue"
            );
            if check_stall_code {
                let sidx = wait_for_frame(&traces, 0, |f| {
                    f["metadata"]["payload"]["payload"]["category"] == "stall"
                })
                .await;
                assert_eq!(
                    traces.lock().unwrap()[sidx]["metadata"]["payload"]["payload"]["details"]["stallCode"],
                    "acp_turn_stalled"
                );
            }
            run.app.shutdown().await;
        }

        // 2. Non-final doc turn continues in place without premature idle.
        crate::runtime_marked_reply::remember_channel_block(
            "channel-1",
            "msg-root-1",
            Some(1),
            Some("root"),
        );
        let (a, r, frames, traces, app) = spawn_acp_waiting_fixture_with_traces(
            "non-final-continue",
            "antigravity",
            "non-final-progress-then-final",
            cfg.clone(),
        )
        .await;
        let rs = AgentRuntimeStateTracker::new("antigravity_acp");
        let (_tx, rx) = tokio::sync::mpsc::unbounded_channel();
        let mut events =
            crate::RunLoopEvents::with_termination(rx, &r, Some("channel-1"), &a, false);
        let mut run = build_test_acp_run(app, &cfg, &r, &a, &rs);
        execute_test_acp_turn(&mut run, &mut events, &rs, "implement the approved plan").await;
        wait_for_frame(&traces, 0, |f| {
            f["metadata"]["payload"]["payload"]["details"]["reason"] == "non_final_doc_turn_ended"
        })
        .await;
        wait_for_frame(&traces, 0, |f| {
            f["metadata"]["payload"]["phase"] == "assistant_delta"
                && f["metadata"]["payload"]["payload"]["delta"]
                    .as_str()
                    .is_some_and(|d| d.contains("Branch created and verified."))
        })
        .await;
        wait_for_frame(&frames, 0, |f| {
            f["type"] == "presence_update" && f["status"] == "idle"
        })
        .await;
        crate::runtime_marked_reply::settle().await;
        let rec = frames.lock().unwrap();
        let statuses: Vec<&str> = rec
            .iter()
            .filter(|f| f["type"] == "presence_update")
            .filter_map(|f| f["status"].as_str())
            .collect();
        assert_eq!(
            (
                statuses.iter().filter(|s| **s == "idle").count(),
                statuses.last().copied()
            ),
            (1, Some("idle"))
        );
        let closed: Vec<&str> = rec
            .iter()
            .filter(|f| f["type"] == "block_stream_close")
            .filter_map(|f| f["blockId"].as_str())
            .collect();
        assert_eq!(closed.len(), 2);
        assert_eq!(closed[0], closed[1]);
        drop(rec);
        run.app.shutdown().await;
    });
}

#[tokio::test]
async fn startup_quota_read_and_acp_recovery_continuation_policies() {
    // 1. Startup quota read: lands once, survives cancelled wait, folds mid-turn, stays pending on fast turn.
    let mut slot = Some(tokio::spawn(async {
        Some(protocol::LlmUsage {
            output_tokens: Some(7),
            ..Default::default()
        })
    }));
    assert_eq!(
        super::landed_quota_usage(&mut slot)
            .await
            .and_then(|u| u.output_tokens),
        Some(7)
    );
    assert!(slot.is_none());
    assert!(
        tokio::time::timeout(
            Duration::from_millis(50),
            super::landed_quota_usage(&mut slot)
        )
        .await
        .is_err()
    );

    let (rel, released) = tokio::sync::oneshot::channel::<()>();
    let mut slot = Some(tokio::spawn(async move {
        let _ = released.await;
        Some(protocol::LlmUsage {
            input_tokens: Some(3),
            ..Default::default()
        })
    }));
    assert!(
        tokio::time::timeout(
            Duration::from_millis(20),
            super::landed_quota_usage(&mut slot)
        )
        .await
        .is_err()
            && slot.is_some()
    );
    rel.send(()).unwrap();
    assert_eq!(
        super::landed_quota_usage(&mut slot)
            .await
            .and_then(|u| u.input_tokens),
        Some(3)
    );

    let (finish, done) = tokio::sync::oneshot::channel::<&'static str>();
    let (seed_tx, seed_rx) = tokio::sync::oneshot::channel::<Option<u64>>();
    let mut slot = Some(tokio::spawn(async {
        Some(protocol::LlmUsage {
            output_tokens: Some(42),
            ..Default::default()
        })
    }));
    let mut seed_tx = Some(seed_tx);
    let (res, ()) = tokio::join!(
        super::await_turn_folding_seed_usage(async move { done.await.unwrap() }, &mut slot, |u| {
            if let Some(tx) = seed_tx.take() {
                let _ = tx.send(u.output_tokens);
            }
        }),
        async {
            assert_eq!(
                tokio::time::timeout(Duration::from_secs(2), seed_rx)
                    .await
                    .unwrap()
                    .unwrap(),
                Some(42)
            );
            let _ = finish.send("turn-finished");
        },
    );
    assert_eq!((res, slot.is_none()), ("turn-finished", true));

    let (rel2, released2) = tokio::sync::oneshot::channel::<()>();
    let mut slot = Some(tokio::spawn(async move {
        let _ = released2.await;
        Some(protocol::LlmUsage {
            input_tokens: Some(11),
            ..Default::default()
        })
    }));
    let mut folded = false;
    assert_eq!(
        super::await_turn_folding_seed_usage(async { "fast-turn" }, &mut slot, |_| folded = true)
            .await,
        "fast-turn"
    );
    assert!(!folded && slot.is_some());
    rel2.send(()).unwrap();
    assert_eq!(
        super::landed_quota_usage(&mut slot)
            .await
            .and_then(|u| u.input_tokens),
        Some(11)
    );

    // 2. Recovery policy bounds & guards.
    let hint = |kind, out, tool, ext| super::AcpTurnRecoveryHint {
        kind,
        saw_output: out,
        saw_tool_call: tool,
        externally_terminated: ext,
        deferred_turn_failed: None,
    };
    assert_eq!(
        super::decide_acp_turn_recovery(
            Some(&hint(
                super::AcpRecoveryKind::TimedOutUnwound,
                false,
                false,
                false
            )),
            0,
            false,
            false,
            Some("timed out")
        ),
        super::AcpRecoveryAction::ContinueOnce {
            verify_side_effects: false
        }
    );
    assert_eq!(
        super::decide_acp_turn_recovery(
            Some(&hint(
                super::AcpRecoveryKind::StreamClosed,
                true,
                false,
                false
            )),
            0,
            false,
            false,
            Some("closed")
        ),
        super::AcpRecoveryAction::ContinueOnce {
            verify_side_effects: true
        }
    );
    assert_eq!(
        super::decide_acp_turn_recovery(
            Some(&hint(
                super::AcpRecoveryKind::TimedOutRestarted,
                false,
                true,
                false
            )),
            super::ACP_MAX_AUTO_RECOVERY_ATTEMPTS,
            false,
            false,
            Some("timed out")
        ),
        super::AcpRecoveryAction::StopAndReport
    );
    for (h, cancelled, queued, detail) in [
        (
            Some(hint(
                super::AcpRecoveryKind::TimedOutUnwound,
                false,
                false,
                false,
            )),
            true,
            false,
            None,
        ),
        (
            Some(hint(
                super::AcpRecoveryKind::TimedOutUnwound,
                false,
                false,
                false,
            )),
            false,
            true,
            None,
        ),
        (
            Some(hint(
                super::AcpRecoveryKind::ChildExitedWithOpenStdout,
                false,
                false,
                true,
            )),
            false,
            false,
            None,
        ),
        (None, false, false, Some("generic error")),
        (
            Some(hint(
                super::AcpRecoveryKind::StreamClosed,
                false,
                false,
                false,
            )),
            false,
            false,
            Some("401 Unauthorized"),
        ),
        (
            Some(hint(
                super::AcpRecoveryKind::StreamClosed,
                false,
                false,
                false,
            )),
            false,
            false,
            Some("ECONNRESET"),
        ),
    ] {
        assert_eq!(
            super::decide_acp_turn_recovery(h.as_ref(), 0, cancelled, queued, detail),
            super::AcpRecoveryAction::StopAndReport
        );
    }

    // 3. Non-final continuation policy bounds & safety guards.
    let no_prog = crate::runtime_live_output::PendingNonFinalContinuation {
        made_tool_progress: false,
        last_channel_say_at: None,
    };
    let with_prog = crate::runtime_live_output::PendingNonFinalContinuation {
        made_tool_progress: true,
        last_channel_say_at: None,
    };
    let mut budget = crate::runtime_marked_reply::NonFinalContinuationBudget::default();
    for expected_n in 1..=super::ACP_MAX_CONSECUTIVE_NO_PROGRESS_NON_FINAL_CONTINUATIONS {
        assert!(super::should_continue_non_final_acp_turn(
            Some(no_prog),
            budget,
            false,
            false,
            false
        ));
        budget.record_continuation(no_prog);
        assert_eq!(
            (budget.total_continuations, budget.consecutive_no_progress),
            (expected_n, expected_n)
        );
    }
    assert!(!super::should_continue_non_final_acp_turn(
        Some(no_prog),
        budget,
        false,
        false,
        false
    ));
    assert!(super::should_continue_non_final_acp_turn(
        Some(with_prog),
        budget,
        false,
        false,
        false
    ));
    budget.record_continuation(with_prog);
    assert_eq!(
        (budget.total_continuations, budget.consecutive_no_progress),
        (3, 0)
    );
    assert!(super::should_continue_non_final_acp_turn(
        Some(no_prog),
        budget,
        false,
        false,
        false
    ));
    let exhausted = crate::runtime_marked_reply::NonFinalContinuationBudget {
        total_continuations: super::ACP_MAX_NON_FINAL_CONTINUATIONS,
        consecutive_no_progress: 0,
    };
    assert!(!super::should_continue_non_final_acp_turn(
        Some(with_prog),
        exhausted,
        false,
        false,
        false
    ));
    let fresh = crate::runtime_marked_reply::NonFinalContinuationBudget::default();
    for (p, bg, q, page) in [
        (None, false, false, false),
        (Some(with_prog), true, false, false),
        (Some(with_prog), false, true, false),
        (Some(with_prog), false, false, true),
    ] {
        assert!(!super::should_continue_non_final_acp_turn(
            p, fresh, bg, q, page
        ));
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
        .settle_turn(
            turn,
            Some("channel-1"),
            None,
            Some(&mut runtime_turn),
            false,
        )
        .await
        .expect("settle turn");
    assert!(!cancelled);
    run
}

async fn run_antigravity_reactive_failure_fixture(
    mode: &str,
) -> (TraceFixtureLog, TraceFixtureLog) {
    let config = AcpVendorConfig::generic("antigravity");
    let (agent, relay, frames, traces, app) =
        spawn_acp_waiting_fixture_with_traces(mode, "antigravity", mode, config.clone()).await;
    let runtime_state = AgentRuntimeStateTracker::new("antigravity_acp");
    let mut run = start_settled_acp_run(app, &config, &relay, &agent, &runtime_state).await;

    drain_acp_background(&mut run).await;

    let wakeup_busy = wait_for_frame(&frames, 0, |frame| {
        acp_waiting_report(frame)
            && frame["status"] == "busy"
            && frame["runtimeState"]["waiting"].is_null()
    })
    .await;
    wait_for_frame(&frames, wakeup_busy + 1, |frame| {
        frame["type"] == "presence_update" && frame["status"] == "idle"
    })
    .await;
    run.app.shutdown().await;
    (frames, traces)
}

#[test]
fn antigravity_reactive_wakeup_quota_refusal_without_usage_update_fails_and_goes_idle() {
    run_with_acp_env("antigravity-reactive-quota", None, 15, || async {
        let (frames, traces) =
            run_antigravity_reactive_failure_fixture("antigravity-reactive-quota").await;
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
    });
}

#[test]
fn antigravity_reactive_wakeup_silence_without_usage_update_times_out_to_idle() {
    run_with_acp_env("antigravity-reactive-stall", Some(1), 15, || async {
        let (frames, traces) =
            run_antigravity_reactive_failure_fixture("antigravity-reactive-stall").await;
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
    });
}

async fn run_deferred_acp_failure_case(
    name: &str,
    mode: &str,
    queued_user_body: Option<&str>,
    override_cmd: Option<&'static str>,
) -> (super::error::Result<bool>, TraceFixtureLog, TraceFixtureLog) {
    let cfg = AcpVendorConfig::generic("copilot");
    let (agent, relay, frames, traces, app) =
        spawn_acp_waiting_fixture_with_traces(name, "copilot", mode, cfg.clone()).await;
    let runtime_state = AgentRuntimeStateTracker::new("acp");
    let (_tx, rx) = tokio::sync::mpsc::unbounded_channel();
    let mut events =
        crate::RunLoopEvents::with_termination(rx, &relay, Some("channel-1"), &agent, false);
    if let Some(body) = queued_user_body {
        let msg: protocol::ChannelMessage = serde_json::from_value(serde_json::json!({
            "messageId": "msg-user-interrupt",
            "channelId": "channel-1",
            "from": { "kind": "user", "label": "Daniel" },
            "body": body,
            "sentAt": "2026-12-29T17:40:00Z"
        }))
        .unwrap();
        events
            .pending
            .push_back(channel_live_event(msg, Some(false), Some(false)));
        assert!(events.has_queued_interactive_channel_delivery());
    }
    let mut run = build_test_acp_run(app, &cfg, &relay, &agent, &runtime_state);
    if let Some(cmd) = override_cmd {
        run.cmd = cmd;
    }
    let outcome = try_execute_test_acp_turn(&mut run, &mut events, &runtime_state, name).await;
    wait_for_frame(&frames, 0, |f| {
        f["type"] == "agent_lifecycle" && f["reason"] == "turn_failed"
    })
    .await;
    run.app.shutdown().await;
    (outcome, frames, traces)
}

#[test]
fn acp_deferred_turn_failed_emits_on_stop_and_report_or_restart_failure() {
    run_with_acp_env("acp-deferred-turn-failed", Some(1), 40, || async {
        // 1. StopAndReport (queued interactive user message blocks recovery):
        // deferred `turn_failed` trace must be emitted during settlement.
        let (outcome, _frames, traces) = run_deferred_acp_failure_case(
            "stop-and-report",
            "silent-cancel-unwind",
            Some("stop and do this instead"),
            None,
        )
        .await;
        assert!(!outcome.expect("StopAndReport settles cleanly"));
        wait_for_frame(&traces, 0, |f| {
            f["metadata"]["payload"]["phase"] == "turn_failed"
                && f["metadata"]["payload"]["payload"]["turnId"].is_string()
        })
        .await;

        // 2. ContinueOnce whose restart() fails: emits connection/retrying first,
        // then emits the deferred turn_failed trace and agent_lifecycle turn_failed.
        let (outcome, _frames, traces) = run_deferred_acp_failure_case(
            "restart-fails",
            "silent-cancel-unresponsive",
            None,
            Some("__xmatrix_nonexistent_acp_binary__"),
        )
        .await;
        assert!(outcome.is_err(), "restart failure must return Err");
        let retry_idx = wait_for_frame(&traces, 0, |f| {
            f["metadata"]["payload"]["payload"]["category"] == "connection"
                && f["metadata"]["payload"]["payload"]["status"] == "retrying"
        })
        .await;
        let failed_idx = wait_for_frame(&traces, retry_idx + 1, |f| {
            f["metadata"]["payload"]["phase"] == "turn_failed"
                && f["metadata"]["payload"]["payload"]["error"]
                    .as_str()
                    .is_some_and(|e| e.contains("automatic recovery restart also failed"))
        })
        .await;
        assert!(failed_idx > retry_idx);
    });
}
