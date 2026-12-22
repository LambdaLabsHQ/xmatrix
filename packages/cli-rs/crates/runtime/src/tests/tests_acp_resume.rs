fn acp_resume_fixture_path() -> String {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("tests/fixtures/mock-acp-resume.mjs")
        .to_string_lossy()
        .into_owned()
}

fn remove_resume_pointer(key: &str) {
    match std::fs::remove_file(grok_resume_session_path(key)) {
        Ok(()) => {}
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
        Err(e) => panic!("remove resume pointer: {e}"),
    }
}

async fn spawn_acp_resume_fixture(mode: &str) -> (String, AcpSession) {
    let key = format!("acp-resume-test-{}", uuid::Uuid::new_v4());
    super::save_acp_resume_session_id("grok-resume", Some(&key), Some("loaded-session")).unwrap();
    let session = AcpSession::spawn_stdio_with_prefix_args(
        "node",
        &[acp_resume_fixture_path(), mode.into()],
        &[],
        Some(env!("CARGO_MANIFEST_DIR")),
        AcpVendorConfig::grok(),
    )
    .await
    .unwrap();
    (key, session)
}

async fn submit_acp_resume_new_work(session: &mut AcpSession) -> super::CodexTurnResult {
    session
        .submit_turn(
            "new work",
            vec![serde_json::json!({"type":"text","text":"new work"})],
            None,
            None,
            &test_serialized_agent("grok-resume"),
            None,
            None,
            None,
        )
        .await
        .unwrap()
}

#[test]
fn acp_resume_replay_backlog_fallback_timeout_traces_and_trusted_rules() {
    // 1. Replay filter only consumes target session notifications.
    let req = serde_json::json!({"method":"session/load","params":{"sessionId":"target"}});
    let notif = serde_json::json!({"method":"session/update","params":{"sessionId":"target"}});
    assert!(super::acp_is_session_load_replay(&req, &notif));
    for (k, v) in [
        ("id", serde_json::json!(null)),
        ("id", serde_json::json!("permission")),
        ("method", serde_json::json!("vendor/notice")),
        ("params", serde_json::json!({"sessionId":"other"})),
        ("params", serde_json::json!({})),
    ] {
        let mut o = notif.clone();
        o[k] = v;
        assert!(!super::acp_is_session_load_replay(&req, &o));
    }
    assert!(!super::acp_is_session_load_replay(
        &serde_json::json!({"method":"session/new","params":{"sessionId":"target"}}),
        &notif
    ));

    let _guard = test_process_env_lock();
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap()
        .block_on(async {
            let cwd = env!("CARGO_MANIFEST_DIR");

            // 2. Streams >1024 history updates, restores presentation/usage/goal, keeps unrelated deferred.
            tokio::time::timeout(Duration::from_secs(30), async {
                let (key, mut s) = spawn_acp_resume_fixture("resume").await;
                let pres = s
                    .initialize(Some(cwd), Some(&key), true, None)
                    .await
                    .unwrap();
                remove_resume_pointer(&key);
                assert_eq!(
                    (
                        s.session_id.as_deref(),
                        pres.model.as_deref(),
                        pres.effort.as_deref()
                    ),
                    (Some("loaded-session"), Some("restored-model"), Some("high"))
                );
                assert!(
                    pres.commands
                        .unwrap()
                        .iter()
                        .any(|c| c.token == "/restored")
                );
                let u = pres.usage.unwrap();
                assert_eq!(
                    (u.context_used_tokens, u.context_window_tokens, u.cost_usd),
                    (Some(8192), Some(131072), Some(0.0042))
                );
                let g = s.loaded_goal.as_ref().unwrap();
                assert_eq!(
                    (g.objective.as_deref(), g.status.as_deref(), g.active),
                    (Some("Restored goal"), Some("paused"), Some(false))
                );
                let pending: Vec<_> = s.inbox.pending().cloned().collect();
                assert_eq!(
                    (
                        pending.len(),
                        pending[0]["method"].as_str(),
                        pending[1]["id"].as_u64(),
                        pending[2]["params"]["sessionId"].as_str()
                    ),
                    (3, Some("vendor/notice"), Some(999), Some("other-session"))
                );
                let turn = submit_acp_resume_new_work(&mut s).await;
                assert!(!turn.failed && turn.local_output == "live reply");
                s.shutdown().await;

                // 3. Unrelated/new-session backlog overflow fails closed.
                for mode in ["foreign-overflow", "new-overflow"] {
                    let (key, mut s) = spawn_acp_resume_fixture(mode).await;
                    let err = s
                        .initialize(Some(cwd), Some(&key), mode != "new-overflow", None)
                        .await
                        .unwrap_err();
                    remove_resume_pointer(&key);
                    assert!(
                        err.to_string().contains("notification backlog full")
                            && s.inbox.has_failure()
                            && !s.inbox.retryable()
                    );
                    s.shutdown().await;
                }

                // 4. Failed load falls back to new session without restoring stale goal.
                let (key, mut s) = spawn_acp_resume_fixture("load-error").await;
                s.initialize(Some(cwd), Some(&key), true, None)
                    .await
                    .unwrap();
                let saved = super::load_acp_resume_session_id("grok-resume", Some(&key));
                remove_resume_pointer(&key);
                assert_eq!(
                    (s.session_id.as_deref(), saved.as_deref()),
                    (Some("new-session"), Some("new-session"))
                );
                assert!(s.loaded_goal.is_none());
                let turn = submit_acp_resume_new_work(&mut s).await;
                assert!(!turn.failed && turn.local_output == "live reply" && turn.goal.is_none());
                s.shutdown().await;

                // 5. Wedged session/load times out and restart respawns cleanly into fresh session.
                let key = format!("acp-resume-timeout-{}", uuid::Uuid::new_v4());
                let cfg = AcpVendorConfig::generic("cursor");
                super::save_acp_resume_session_id(
                    &cfg.resume_namespace,
                    Some(&key),
                    Some("loaded-session"),
                )
                .unwrap();
                let args = vec![acp_resume_fixture_path(), "load-hang".into()];
                let mut s = AcpSession::spawn("node", &args, Some(cwd), cfg.clone())
                    .await
                    .unwrap();
                s.set_control_request_timeout(Duration::from_millis(300));
                let err = s
                    .initialize(Some(cwd), Some(&key), true, None)
                    .await
                    .unwrap_err();
                assert!(
                    super::acp_session_load_timed_out(&err)
                        && err.to_string().contains("mock session/load wedged")
                );
                super::restart_acp_app_session(&mut s, "node", &args, Some(cwd), Some(&key), None)
                    .await
                    .unwrap();
                assert_eq!(s.session_id.as_deref(), Some("new-session"));
                assert_eq!(
                    submit_acp_resume_new_work(&mut s).await.local_output,
                    "live reply"
                );
                let _ = super::save_acp_resume_session_id(&cfg.resume_namespace, Some(&key), None);
                s.shutdown().await;

                // 6. Trace preserves upstream messageIds & monotonic sequence order.
                let agent = test_serialized_agent("acp-trace");
                let (url, _, traces, _) = trace_fixture_hub(agent.clone()).await;
                let relay = Arc::new(test_relay_client(url, "acp-trace", "grok"));
                relay.register().await.unwrap();
                let (key, mut s) = spawn_acp_resume_fixture("trace-identities").await;
                s.initialize(Some(cwd), Some(&key), true, None)
                    .await
                    .unwrap();
                remove_resume_pointer(&key);
                let turn = s
                    .submit_turn(
                        "work",
                        vec![serde_json::json!({"type":"text","text":"work"})],
                        None,
                        None,
                        &agent,
                        Some(&relay),
                        Some("channel-1"),
                        None,
                    )
                    .await
                    .unwrap();
                assert_eq!(turn.local_output, "firstsecond");
                let events = completed_trace_events(&traces).await;
                let ids: Vec<_> = events
                    .iter()
                    .filter_map(|e| e["metadata"]["payload"]["payload"]["messageId"].as_str())
                    .collect();
                assert_eq!(ids, ["message-1", "thought-1", "message-2", "thought-2"]);
                let seqs: Vec<_> = events
                    .iter()
                    .map(|e| e["traceOrder"]["sequence"].as_u64().unwrap())
                    .collect();
                assert!(seqs.windows(2).all(|p| p[0] < p[1]));
                s.shutdown().await;
                relay.disconnect();

                // 7. Antigravity resume omits _meta on session/load; fallback session/new keeps trusted rules.
                let rules = acp_trusted_rules_for(
                    Some("channel-1"),
                    AcpTrustedRules::AntigravitySystemPrompt,
                )
                .unwrap();
                for (mode, expect_new) in [("rules-echo", false), ("load-error-rules", true)] {
                    let key = format!("acp-resume-rules-{}", uuid::Uuid::new_v4());
                    super::save_acp_resume_session_id(
                        "acp-resume-antigravity",
                        Some(&key),
                        Some("loaded-session"),
                    )
                    .unwrap();
                    let mut s = AcpSession::spawn_stdio_with_prefix_args(
                        "node",
                        &[acp_resume_fixture_path(), mode.into()],
                        &[],
                        Some(cwd),
                        AcpVendorConfig::generic("antigravity"),
                    )
                    .await
                    .unwrap();
                    s.initialize(Some(cwd), Some(&key), true, Some(&rules))
                        .await
                        .unwrap();
                    let _ = super::save_acp_resume_session_id(
                        "acp-resume-antigravity",
                        Some(&key),
                        None,
                    );
                    let echoed: serde_json::Value = serde_json::from_str(
                        &submit_acp_resume_new_work(&mut s).await.local_output,
                    )
                    .unwrap();
                    assert!(echoed["loadMeta"].is_null());
                    if expect_new {
                        assert_eq!(
                            echoed["newMeta"]["antigravity"]["systemPrompt"]["append"].as_str(),
                            Some(rules.trim())
                        );
                    } else {
                        assert!(echoed["newMeta"].is_null());
                    }
                    s.shutdown().await;
                }
            })
            .await
            .unwrap();
        });
}
