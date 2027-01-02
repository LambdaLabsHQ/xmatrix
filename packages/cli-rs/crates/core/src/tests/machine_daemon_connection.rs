use serde_json::{Value, json};

use crate::test_support::assert_json_subset;

use super::*;

fn test_client(metadata: Option<Value>) -> MachineDaemonConnectionClient {
    MachineDaemonConnectionClient::new(
        "wss://example.test/ws".into(),
        "token".into(),
        "daemon".into(),
        "machine-1".into(),
        "host-1".into(),
        metadata,
        Vec::new(),
    )
}

fn online_client(
    epoch: u64,
    metadata: Option<Value>,
) -> (
    MachineDaemonConnectionClient,
    mpsc::UnboundedReceiver<ConnectionInstruction>,
) {
    let mut client = test_client(metadata);
    let (tx, rx) = mpsc::unbounded_channel();
    client.instruction_tx = tx;
    client.connected.store(true, Ordering::Release);
    client.connection_epoch.store(epoch, Ordering::Release);
    (client, rx)
}

fn pending_report(tx: oneshot::Sender<std::result::Result<(), String>>) -> PendingRunReports {
    PendingRunReports::from([(
        "run-1".into(),
        PendingRunReport {
            request_id: "request-1".into(),
            waiters: vec![tx],
            acked: false,
        },
    )])
}

fn spawn_json(extra: Value) -> String {
    let mut obj = json!({
        "type":"machine_spawn_agent","requestId":"spawn-1","spaceId":"space-1",
        "workspace":{"ownerUserId":"user-1","machineId":"machine-1","hostId":"host-1","canonicalCwd":"C:/repo","displayName":"repo","runtimesSeen":[],"boundChannelIds":[],"visibility":"private","createdAt":"2026-01-01T00:00:00Z","updatedAt":"2026-01-01T00:00:00Z","lastSeenAt":"2026-01-01T00:00:00Z","metadata":{}},
        "channelId":"channel-1","runtime":"codex","agentName":"codex","prompt":"continue"
    });
    for (k, v) in extra.as_object().unwrap() {
        obj[k] = v.clone();
    }
    obj.to_string()
}

fn parse_cmd(raw: &str) -> Value {
    let Some(MachineDaemonConnectionEvent::Command(cmd)) = parse_machine_daemon_server_event(raw)
    else {
        panic!("expected command from {raw}");
    };
    serde_json::to_value(cmd).unwrap()
}

fn sample_lease(epoch: u64) -> MachineDaemonCommandLease {
    MachineDaemonCommandLease {
        lease_owner: "daemon-1".into(),
        lease_generation: 1,
        entity_version: 1,
        daemon_epoch: epoch,
    }
}

#[test]
fn retirement_tokens_urls_and_enrollment_retry_rules() {
    assert!(machine_retired(&CliError::Http(
        "This Machine was removed from its owner's xMatrix account. Run `xmatrix login` on it to add it back.".into()
    )));
    assert!(!machine_retired(&CliError::Http(
        "Machine not found".into()
    )));
    assert!(!machine_retired(&CliError::Relay(
        "This Machine was removed from its owner's xMatrix account.".into()
    )));

    let token = Arc::new(RwLock::new("expired".to_string()));
    assert_eq!(machine_daemon_enrollment_token(&token).unwrap(), "expired");
    *token.write().unwrap() = "refreshed".into();
    assert_eq!(
        machine_daemon_enrollment_token(&token).unwrap(),
        "refreshed"
    );

    assert_eq!(
        derive_connection_url("wss://hub.example.com/ws/agent-instances?stale=1"),
        "wss://hub.example.com/ws/machine-daemons"
    );
    assert_eq!(
        derive_connection_url_for_owner(
            "wss://hub.example.com/ws/agent-instances?stale=1",
            "user_1"
        ),
        "wss://hub.example.com/ws/machine-daemons?owner=user_1"
    );
    assert_eq!(
        derive_connection_url_for_owner("https://hub.example.com", "not a user"),
        "wss://hub.example.com/ws/machine-daemons"
    );

    let mk_status = |status, code: Option<&str>, retryable| {
        CliError::HttpStatus(Box::new(crate::error::HttpStatusError {
            status,
            code: code.map(str::to_string),
            retryable,
            message: "msg".into(),
        }))
    };
    let outage = mk_status(503, Some("service_restarting"), true);
    assert!(enrollment_retry_waits_out(&outage, true));
    assert!(!enrollment_retry_waits_out(&outage, false));
    assert!(!enrollment_retry_waits_out(
        &mk_status(403, None, false),
        true
    ));
    assert!(!enrollment_retry_waits_out(
        &CliError::UpgradeRequired("u".into()),
        true
    ));
    assert!(enrollment_retry_waits_out(
        &CliError::RelayTransient("offline".into()),
        true
    ));
}

#[tokio::test]
async fn pending_reports_admissions_and_lease_renew_correlation() {
    let ack = r#"{"type":"machine_run_report_acked","requestId":"request-1","runId":"run-1"}"#;
    let err_frame = r#"{"type":"error","requestId":"request-1","message":"Router unavailable"}"#;

    let (tx, rx) = oneshot::channel();
    let mut pending = pending_report(tx);
    for wrong in [
        r#"{"type":"machine_run_report_acked","requestId":"other","runId":"run-1"}"#,
        r#"{"type":"machine_run_report_acked","requestId":"request-1","runId":"other"}"#,
        r#"{"type":"machine_command_completion_acked","requestId":"request-1","controlId":"run-1"}"#,
    ] {
        assert!(!resolve_pending_run_report(&mut pending, wrong));
        assert_eq!(pending.len(), 1);
    }
    assert!(resolve_pending_run_report(&mut pending, ack));
    assert_eq!(rx.await.unwrap(), Ok(()));
    assert!(pending.is_empty());

    let (tx, rx) = oneshot::channel();
    let mut pending = pending_report(tx);
    assert!(resolve_pending_run_report(&mut pending, err_frame));
    assert_eq!(rx.await.unwrap(), Err("Router unavailable".into()));

    // In-flight retry joins waiter; orphan receipt settles next call; orphan failure lets next send.
    let (first, first_rx) = oneshot::channel();
    let mut pending = pending_report(first);
    drop(first_rx);
    let (second, second_rx) = oneshot::channel();
    assert!(join_pending_run_report(&mut pending, "run-1", second).is_none());
    assert!(resolve_pending_run_report(&mut pending, ack));
    assert_eq!(second_rx.await.unwrap(), Ok(()));
    let (other, _other_rx) = oneshot::channel();
    assert!(join_pending_run_report(&mut pending, "run-2", other).is_some());

    let (first, first_rx) = oneshot::channel();
    let mut pending = pending_report(first);
    drop(first_rx);
    assert!(resolve_pending_run_report(&mut pending, ack));
    let (next, next_rx) = oneshot::channel();
    assert!(join_pending_run_report(&mut pending, "run-1", next).is_none());
    assert_eq!(next_rx.await.unwrap(), Ok(()));

    let (first, first_rx) = oneshot::channel();
    let mut pending = pending_report(first);
    drop(first_rx);
    assert!(resolve_pending_run_report(&mut pending, err_frame));
    assert!(pending.is_empty());
    let (next, _next_rx) = oneshot::channel();
    assert!(join_pending_run_report(&mut pending, "run-1", next).is_some());

    // Command admission & lease renew.
    let (tx, rx) = oneshot::channel();
    let mut adm = PendingMap::default();
    adm.insert("admit:spawn-1".to_string(), tx);
    assert!(!resolve_pending_command_admission(
        &mut adm,
        r#"{"type":"pong","requestId":"other"}"#
    ));
    assert!(resolve_pending_command_admission(
        &mut adm,
        r#"{"type":"machine_command_admission_acked","requestId":"admit:spawn-1","controlId":"spawn-1","leaseUntil":"2026-09-04T01:00:00.000Z"}"#
    ));
    assert_eq!(rx.await.unwrap().unwrap(), "2026-09-04T01:00:00.000Z");

    let mut leases = PendingMap::default();
    let (tx, rx) = oneshot::channel();
    leases.insert("r1".to_string(), tx);
    assert!(resolve_pending_lease_renew(
        &mut leases,
        r#"{"type":"machine_command_lease_renewed","requestId":"r1","controlId":"spawn-1","leaseUntil":"2026-08-16T07:00:00.000Z"}"#
    ));
    assert_eq!(rx.await.unwrap().unwrap(), "2026-08-16T07:00:00.000Z");
    let (tx, rx) = oneshot::channel();
    leases.insert("r1".to_string(), tx);
    assert!(resolve_pending_lease_renew(
        &mut leases,
        r#"{"type":"error","requestId":"r1","message":"Unsupported"}"#
    ));
    assert!(rx.await.unwrap().unwrap_err().contains("Unsupported"));
    assert!(!resolve_pending_lease_renew(
        &mut leases,
        r#"{"type":"error","requestId":"other","message":"nope"}"#
    ));
}

#[tokio::test]
async fn heartbeat_probe_and_write_queue_backpressure_contracts() {
    assert!(matches!(machine_daemon_heartbeat_frame(), Message::Ping(_)));
    let probe = machine_daemon_liveness_probe_frame();
    assert_eq!(
        probe,
        Message::Text(crate::agent_instance_connection::EDGE_HEARTBEAT_FRAME.into())
    );
    let Message::Text(text) = probe else { panic!() };
    let val: Value = serde_json::from_str(text.as_str()).unwrap();
    assert_eq!(val["type"], "ping");
    assert!(val["requestId"].as_str().is_some_and(|s| !s.is_empty()));

    assert!(HEARTBEAT_PROBE_AFTER > HEARTBEAT_INTERVAL);
    assert!(EDGE_HEARTBEAT_EVERY > HEARTBEAT_PROBE_AFTER);
    assert_eq!(EDGE_HEARTBEAT_EVERY, Duration::from_secs(15));
    assert_eq!(WRITE_TIMEOUT, Duration::from_secs(10));
    assert_eq!(WRITE_QUEUE_CAPACITY, 64);
    let hub_port_path = std::path::Path::new(xmatrix_test_support::crate_manifest_dir())
        .join("../../../hub/src/runtime-transport/machine-daemon-port.ts");
    if hub_port_path.exists() {
        let hub = std::fs::read_to_string(hub_port_path).unwrap();
        assert!(hub.contains("MACHINE_DAEMON_EDGE_HEARTBEAT_MS = 15_000"));
        assert!(hub.contains(&format!(
            "MACHINE_DAEMON_EDGE_HEARTBEAT_CAPABILITY = \"{MACHINE_DAEMON_EDGE_HEARTBEAT_CAPABILITY}\""
        )));
    }

    assert!(!frame_proves_hub_session(
        &Message::Ping(Default::default())
    ));
    assert!(!frame_proves_hub_session(
        &Message::Pong(Default::default())
    ));
    assert!(frame_proves_hub_session(&Message::Text(
        r#"{"type":"pong","requestId":"probe-1"}"#.into()
    )));

    let iv = HEARTBEAT_INTERVAL.as_secs();
    let bound = (HEARTBEAT_PROBE_AFTER + HEARTBEAT_INTERVAL)
        + (HEARTBEAT_QUEUE_TIMEOUT + HEARTBEAT_INTERVAL)
        + Duration::from_secs(HEARTBEAT_PROBE_TIMEOUT.as_secs().div_ceil(iv) * iv);
    assert_eq!(bound, Duration::from_secs(44));

    let (tx, mut rx) = mpsc::channel(WRITE_QUEUE_CAPACITY);
    let mut queued = 0;
    while machine_daemon_accepts_instruction(&tx) {
        enqueue_machine_daemon_write(&tx, machine_daemon_heartbeat_frame()).unwrap();
        queued += 1;
    }
    assert_eq!(queued, WRITE_QUEUE_CAPACITY - HEARTBEAT_WRITE_RESERVE);
    assert_eq!(
        enqueue_machine_daemon_heartbeat(&tx, machine_daemon_heartbeat_frame().into()),
        Ok(true)
    );
    assert_eq!(
        enqueue_machine_daemon_heartbeat(&tx, machine_daemon_heartbeat_frame().into()),
        Ok(false)
    );
    rx.recv().await.unwrap();
    rx.recv().await.unwrap();
    assert!(machine_daemon_accepts_instruction(&tx));
    drop(rx);
    assert!(
        enqueue_machine_daemon_heartbeat(&tx, machine_daemon_heartbeat_frame().into()).is_err()
    );
    assert!(
        enqueue_machine_daemon_write(&tx, machine_daemon_heartbeat_frame())
            .unwrap_err()
            .contains("writer closed")
    );
}

async fn probe_writer_fixture(
    delay: Option<Duration>,
) -> (
    mpsc::Sender<MachineDaemonWrite>,
    MachineDaemonProbe,
    tokio::task::JoinHandle<std::result::Result<(), String>>,
) {
    let (tx, rx) = mpsc::channel(1);
    let (frame, probe) = MachineDaemonProbe::queued();
    enqueue_machine_daemon_heartbeat(&tx, frame).unwrap();
    let sink = Box::pin(futures_util::sink::unfold(
        (),
        move |(), _: Message| async move {
            match delay {
                Some(d) => tokio::time::sleep(d).await,
                None => std::future::pending::<()>().await,
            }
            Ok::<(), std::convert::Infallible>(())
        },
    ));
    let writer = tokio::spawn(run_machine_daemon_writer(sink, rx));
    tokio::task::yield_now().await;
    (tx, probe, writer)
}

async fn assert_probe_deadline(probe: &mut MachineDaemonProbe, budget: Duration, reason: &str) {
    tokio::time::advance(budget - Duration::from_secs(1)).await;
    assert_eq!(probe.failure(Instant::now()), None);
    tokio::time::advance(Duration::from_secs(1)).await;
    assert!(probe.failure(Instant::now()).unwrap().contains(reason));
}

#[tokio::test(start_paused = true)]
async fn probe_deadlines_and_silent_admission_timeout() {
    let (tx, mut probe, writer) = probe_writer_fixture(Some(Duration::from_secs(6))).await;
    tokio::time::advance(Duration::from_secs(5)).await;
    assert!(probe.failure(Instant::now()).is_none() && probe.sent_at.is_none());
    tokio::time::advance(Duration::from_secs(1)).await;
    tokio::task::yield_now().await;
    assert!(probe.failure(Instant::now()).is_none() && probe.sent_at.is_some());
    assert_probe_deadline(&mut probe, HEARTBEAT_PROBE_TIMEOUT, "written 15s ago").await;
    drop(tx);
    writer.await.unwrap().unwrap();

    let (_frame, mut probe) = MachineDaemonProbe::queued();
    assert_probe_deadline(&mut probe, HEARTBEAT_QUEUE_TIMEOUT, "queue deadline").await;

    let (_tx, mut probe, writer) = probe_writer_fixture(None).await;
    tokio::time::advance(WRITE_TIMEOUT).await;
    assert!(
        writer
            .await
            .unwrap()
            .unwrap_err()
            .contains("write timed out after 10s")
    );
    assert!(
        probe
            .failure(Instant::now())
            .unwrap()
            .contains("writer closed")
    );

    let (client, mut rx) = online_client(7, None);
    let started = Instant::now();
    let err = client
        .admit_command(MachineDaemonReport::MachineCommandAdmitted {
            request_id: "admit:stop-1".into(),
            control_id: "stop-1".into(),
            launch_id: None,
            channel_id: None,
            admitted_at: None,
            relay_lease: sample_lease(7),
        })
        .await
        .unwrap_err();
    assert!(started.elapsed() < Duration::from_secs(10));
    assert_eq!(started.elapsed(), COMMAND_ADMISSION_SOCKET_TIMEOUT);
    assert!(
        matches!(&err, CliError::RelayTransient(m) if m == "command admission timed out after 3s")
    );
    assert!(
        matches!(rx.try_recv(), Ok(ConnectionInstruction::AdmitCommand { request_id, .. }) if request_id == "admit:stop-1")
    );
}

#[test]
fn handshake_parsing_epochs_restarts_and_recovery_activation() {
    assert!(frame_hub_restarting(
        r#"{"type":"error","message":"x","failure":{"code":"service_restarting","diagnosticId":"d1","retryable":true,"stage":"runtime.session"}}"#
    ));
    assert!(!frame_hub_restarting(
        r#"{"type":"error","message":"x","failure":{"code":"runtime.session_failed","diagnosticId":"d1","retryable":false,"stage":"runtime.session"}}"#
    ));

    let restarting = parse_machine_daemon_connected(r#"{"type":"error","message":"Registration failed","failure":{"code":"service_restarting","retryable":true}}"#).unwrap_err();
    assert!(
        restarting.retryable
            && restarting.described() == "Registration failed (code=service_restarting)"
    );
    let unclassified = parse_machine_daemon_connected(r#"{"type":"error","message":"Connect failed","failure":{"code":"runtime.session_failed","diagnosticId":"diag_7","retryable":false}}"#).unwrap_err();
    assert_eq!(
        unclassified.described(),
        "Connect failed (code=runtime.session_failed, diagnosticId=diag_7)"
    );
    for refused in [
        r#"{"type":"error","message":"mismatch","failure":{"code":"machine_credential_mismatch","retryable":false}}"#,
        r#"{"type":"error","message":"Durable Object reset because its code was updated."}"#,
        r#"{"type":"shutdown_requested","reason":"retired"}"#,
        "not json",
    ] {
        assert!(
            !parse_machine_daemon_connected(refused)
                .unwrap_err()
                .retryable,
            "{refused}"
        );
    }

    let daemon = json!({"id":"d","userId":"u","name":"n","email":"e","metadata":{},"connectedAt":"c","lastSeenAt":"l","status":"online"});
    let (_, epoch, act) = parse_machine_daemon_connected(
        &json!({"type":"machine_daemon_connected","daemon":daemon,"connectionEpoch":7}).to_string(),
    )
    .unwrap();
    assert_eq!(epoch, 7);
    assert!(act.is_none());
    assert!(
        parse_machine_daemon_connected(
            &json!({"type":"machine_daemon_connected","daemon":daemon}).to_string()
        )
        .is_err()
    );
    assert!(
        parse_machine_daemon_connected(
            &json!({"type":"machine_daemon_connected","daemon":daemon,"connectionEpoch":0})
                .to_string()
        )
        .is_err()
    );

    let mut client = test_client(None);
    client.set_activation(MachineDaemonActivationConnect {
        mode: "recovering".into(),
        transaction_id: "tx-1".into(),
        transaction_nonce: "n".repeat(32),
        artifact_sha256: "a".repeat(64),
        source_connection_epoch: 7,
    });
    let connect = machine_daemon_connect_message("credential", &client.identity);
    assert_json_subset(
        &connect,
        &json!({"hostname":"host-1","activation":{"transactionId":"tx-1","sourceConnectionEpoch":7}}),
    );
    assert!(connect.get("hostId").is_none() && connect.get("hostName").is_none());

    let (_, epoch, receipt) = parse_machine_daemon_connected(&json!({
        "type":"machine_daemon_connected","daemon":daemon,"connectionEpoch":8,
        "activation":{"type":"machine_activation_receipt","requestId":"c-1","transactionId":"tx-1","artifactSha256":"a".repeat(64),"connectionEpoch":8,"phase":"recovering","receiptId":"recovering:tx-1","runSetDigest":"b".repeat(64),"expectedRunIds":["run-1"]}
    }).to_string()).unwrap();
    let receipt = receipt.unwrap();
    assert_eq!(epoch, 8);
    assert_eq!(receipt.transaction_id, "tx-1");
    assert_eq!(receipt.expected_run_ids.unwrap(), vec!["run-1"]);
}

#[test]
fn server_event_parser_spawn_stop_and_report_wire_contracts() {
    use MachineDaemonConnectionEvent as Ev;
    let parse = parse_machine_daemon_server_event;

    for ignored in [
        r#"{"type":"human_connected","user":{}}"#,
        r#"{"type":"channel_message_received","channelId":"c1"}"#,
        r#"{"type":"agent_instance_connected","agent":{}}"#,
    ] {
        assert!(parse(ignored).is_none());
    }
    for bad in [
        r#"{"type":"machine_cli_release","channel":"stable"}"#,
        r#"{"type":"machine_cli_update_check"}"#,
        r#"{"type":"machine_harness_action","requestId":"r","presetId":"codex","action":"purge"}"#,
    ] {
        assert!(matches!(parse(bad), Some(Ev::Error { .. })));
    }

    assert!(matches!(
        parse(r#"{"type":"machine_cli_release","channel":"stable","version":"2.3.0"}"#),
        Some(Ev::CliRelease { channel, version }) if channel == "stable" && version == "2.3.0"
    ));
    assert!(matches!(
        parse(r#"{"type":"machine_cli_update_check","requestId":"cli-update:1"}"#),
        Some(Ev::CliUpdateCheck { request_id }) if request_id == "cli-update:1"
    ));
    assert!(matches!(
        parse(r#"{"type":"machine_warm_standby","requestId":"warm:1","spaceId":"s1","ownerUserId":"u1","machineId":"m1","agentName":"antigravity","runtime":"agy","agentPresetId":"antigravity","prewarmInference":true}"#),
        Some(Ev::WarmStandby(cmd)) if cmd.request_id == "warm:1" && cmd.agent_name == "antigravity" && cmd.prewarm_inference
    ));
    assert!(matches!(
        parse(r#"{"type":"machine_log_excerpt","requestId":"logs:1","relayLease":{"leaseOwner":"o","leaseGeneration":1,"entityVersion":2,"daemonEpoch":3}}"#),
        Some(Ev::Command(cmd @ MachineDaemonCommand::MachineLogExcerpt { .. })) if cmd.relay_lease().is_some()
    ));
    assert!(matches!(
        parse(
            r#"{"type":"machine_recover_reply","requestId":"r:1","runId":"run:1","instanceId":"i:1","executionKey":"k:1","channelId":"c:1","executionId":"e:1"}"#
        ),
        Some(Ev::Command(
            MachineDaemonCommand::MachineRecoverReply { .. }
        ))
    ));

    let probe_raw = json!({"type":"machine_quota_probe","requestId":"quota:1","probe":{"requestId":"quota:1","connectionEpoch":7,"targets":[{"targetId":"registration:codex","configurationDigest":"a".repeat(64)}]}}).to_string();
    assert_json_subset(
        &parse_cmd(&probe_raw),
        &json!({"requestId":"quota:1","probe":{"connectionEpoch":7,"targets":[{"targetId":"registration:codex"}]}}),
    );
    let ha_raw = r#"{"type":"machine_harness_action","requestId":"harness:1","presetId":"codex","action":"auto_update_off"}"#;
    assert_json_subset(
        &parse_cmd(ha_raw),
        &json!({"requestId":"harness:1","presetId":"codex","action":"auto_update_off"}),
    );

    for action in [
        HarnessAction::Install,
        HarnessAction::Update,
        HarnessAction::Uninstall,
        HarnessAction::AutoUpdateOn,
        HarnessAction::AutoUpdateOff,
        HarnessAction::Refresh,
        HarnessAction::Release,
        HarnessAction::LoginStart,
        HarnessAction::LoginStartAccount,
        HarnessAction::LoginFinish,
        HarnessAction::LoginCancel,
        HarnessAction::Logout,
        HarnessAction::Check,
        HarnessAction::QuotaAccessOn,
        HarnessAction::QuotaAccessOff,
        HarnessAction::QuotaReset,
    ] {
        assert_eq!(HarnessAction::parse(action.as_str()), Some(action));
    }

    // Report wire shapes (roundtrip through MachineDaemonReport).
    for (raw, want) in [
        (
            json!({"type":"machine_standby_status","slots":[{"spaceId":"s1","harness":"agy","agentName":"antigravity","agentPresetId":"antigravity","phase":"ready","startedAt":"1700000000000"}]}),
            json!({"type":"machine_standby_status","slots":[{"agentName":"antigravity","phase":"ready"}]}),
        ),
        (
            json!({"type":"machine_log_excerpt_result","requestId":"logs:1","result":{"status":"failed","error":"none"}}),
            json!({"type":"machine_log_excerpt_result","requestId":"logs:1","result":{"status":"failed","error":"none"}}),
        ),
        (
            json!({"type":"machine_harness_action_result","requestId":"h:1","result":{"presetId":"codex","action":"update","status":"succeeded","exitCode":0}}),
            json!({"type":"machine_harness_action_result","requestId":"h:1","result":{"presetId":"codex","action":"update","status":"succeeded","exitCode":0}}),
        ),
    ] {
        let rep: MachineDaemonReport = serde_json::from_value(raw).unwrap();
        assert_json_subset(&serde_json::to_value(rep).unwrap(), &want);
    }

    // Approval card verdicts & correlated errors.
    assert!(matches!(
        parse(r#"{"type":"machine_request_notice_accepted","requestId":"machine-request-notice:req:1:pending","channelId":"c","messageId":"m-1"}"#),
        Some(Ev::RequestNoticeDelivery { request_id, result: Ok(mid) }) if request_id == "machine-request-notice:req:1:pending" && mid == "m-1"
    ));
    assert!(matches!(
        parse(r#"{"type":"error","requestId":"machine-request-notice:req:1:pending","message":"refused (status=409)","failure":{"code":"runtime.authority_rejected","diagnosticId":"diag_1"}}"#),
        Some(Ev::RequestNoticeDelivery { result: Err(e), .. }) if e.contains("status=409") && e.ends_with("(diagnosticId=diag_1)")
    ));
    assert!(matches!(
        parse(r#"{"type":"error","requestId":"report-7","message":"nope","failure":{"diagnosticId":"diag_2","retryable":false}}"#),
        Some(Ev::Error { message, correlation: Some(c), terminal_request_id: Some(r) }) if message == "nope" && c == "requestId=report-7, diagnosticId=diag_2" && r == "report-7"
    ));

    // Spawn & stop command contracts (summon, repo pool, retired roles, handoff, stop result).
    let (key_id, slot) = ("a".repeat(64), "c".repeat(32));
    assert_eq!(
        parse_cmd(&spawn_json(json!({"sourceMessageId":"message-1"})))["sourceMessageId"],
        "message-1"
    );
    let legacy = parse_cmd(&spawn_json(json!({})));
    assert!(legacy["registration"].is_null() && legacy["sourceMessageId"].is_null());

    let pool_spawn = spawn_json(
        json!({"runId":"r2","instanceId":"i1","executionKey":"e2","resume":true,"resumeInstanceId":"i1","resumeSessionKey":"s1","repoIdentity":"github.com/lambdalabshq/xmatrix","repoKeyId":key_id,"slotId":slot,"runWorktree":true,"remoteRepo":"LambdaLabsHQ/xmatrix","relayLease":{"leaseOwner":"o","leaseGeneration":1,"entityVersion":2,"daemonEpoch":7}}),
    );
    assert_json_subset(
        &parse_cmd(&pool_spawn),
        &json!({"repoIdentity":"github.com/lambdalabshq/xmatrix","repoKeyId":key_id,"slotId":slot,"relayLease":{"daemonEpoch":7}}),
    );

    let roles_raw = spawn_json(
        json!({"requestId":"spawn-3","roleInitialPrompt":"Follow.","workingMode":"cautious","spaceRulesPageId":"page-rules","roleReminder":"old","roleSkills":[],"roleAppRequirements":[{"providerId":"github","scopes":["repo"]}],"agentAvatarUrl":"https://e/a.png"}),
    );
    let with_roles = parse_cmd(&roles_raw);
    assert_json_subset(
        &with_roles,
        &json!({"requestId":"spawn-3","workingMode":"cautious","spaceRulesPageId":"page-rules","roleInitialPrompt":"Follow."}),
    );
    for retired in [
        "roleReminder",
        "roleSkills",
        "roleAppRequirements",
        "agentAvatarUrl",
    ] {
        assert!(with_roles.get(retired).is_none(), "{retired}");
    }
    let handoff = spawn_json(
        json!({"runtime":"grok","agentName":"grok","resume":false,"resumeSessionKey":"s-new","handoffTransfer":true,"handoffSourceInstanceId":"i1","handoffSourceResumeSessionKey":"s-old"}),
    );
    assert_json_subset(
        &parse_cmd(&handoff),
        &json!({"handoffTransfer":true,"handoffSourceInstanceId":"i1","handoffSourceResumeSessionKey":"s-old","resume":false}),
    );

    let stop_raw = json!({"type":"machine_stop_agent","requestId":"stop-1","runId":"run-1","executionKey":"exec-1","instanceId":"i1","resumeSessionKey":"s1","repoIdentity":"github.com/lambdalabshq/xmatrix","repoKeyId":key_id,"slotId":slot,"worktreeDisposition":"abandon","pid":42,"reason":"owner","handoffExport":{"branch":"legacy","channelId":"c1"},"handoffContext":{"maxChars":60_000}}).to_string();
    assert_json_subset(
        &parse_cmd(&stop_raw),
        &json!({"requestId":"stop-1","runId":"run-1","executionKey":"exec-1","instanceId":"i1","resumeSessionKey":"s1","repoIdentity":"github.com/lambdalabshq/xmatrix","repoKeyId":key_id,"slotId":slot,"worktreeDisposition":"abandon","pid":42,"handoffContext":{"maxChars":60_000}}),
    );

    let stop_res: MachineDaemonReport = serde_json::from_value(json!({"type":"machine_stop_result","requestId":"stop-1","runId":"run-1","instanceId":"i1","resumeSessionKey":"s1","repoIdentity":"github.com/lambdalabshq/xmatrix","repoKeyId":key_id,"slotId":slot,"worktreeDisposition":"abandon","ok":true,"pid":42,"cleanupReason":"process_terminated"})).unwrap();
    assert_json_subset(
        &serde_json::to_value(stop_res).unwrap(),
        &json!({"type":"machine_stop_result","worktreeDisposition":"abandon","cleanupReason":"process_terminated","slotId":slot}),
    );

    let ctx_v = json!({"format":"xmatrix.handoff-context.v1","harness":"claude","sessionId":"s-1","entries":[{"role":"tool_call","tool":"Bash","text":"ls"}],"omittedEntries":2});
    let ctx: MachineHandoffContext = serde_json::from_value(ctx_v.clone()).unwrap();
    assert_eq!(serde_json::to_value(&ctx).unwrap(), ctx_v);
    assert_eq!(
        parse_cmd(&spawn_json(json!({"handoffContext":ctx_v})))["handoffContext"],
        ctx_v
    );
}

#[tokio::test]
async fn snapshots_harness_inventory_causality_and_offline_epochs() {
    let to_val = |r: &MachineDaemonReport| serde_json::to_value(r).unwrap();
    let partial: MachineDaemonReport = serde_json::from_value(json!({"type":"machine_run_snapshot","snapshotComplete":false,"cliUpdate":{"state":"checking","at":"2026-10-31T14:00:00Z"},"runs":[]})).unwrap();
    let pv = to_val(&partial);
    assert_json_subset(
        &pv,
        &json!({"type":"machine_run_snapshot","cliUpdate":{"state":"checking"}}),
    );
    assert!(
        pv.get("harnessInventory").is_none()
            && pv.get("agent").is_none()
            && pv.get("user").is_none()
    );

    let offline = test_client(Some(json!({"xmatrixCliVersion":"1","hostname":"host"})));
    let obs = json!({"schemaVersion":1,"capturedAt":"2026-09-30T12:00:00Z","items":[]});
    offline.report_harness_inventory(obs.clone()).unwrap();
    let conn_v = machine_daemon_connect_message("token", &offline.identity);
    assert_json_subset(
        &conn_v,
        &json!({"machineMetadata":{"harnesses":obs,"xmatrixCliVersion":"1","hostname":"host"}}),
    );

    let (online, mut rx) = online_client(7, None);
    online.report_harness_inventory(obs.clone()).unwrap();
    let ConnectionInstruction::Report(report) = rx.try_recv().unwrap() else {
        panic!()
    };
    assert_json_subset(
        &to_val(&report),
        &json!({"harnessInventory":obs,"snapshotComplete":false,"registryConnectionEpoch":7,"runs":[]}),
    );

    let (client, mut rx) = online_client(1, Some(json!({"xmatrixCliVersion":"5.1.36"})));
    let inv = |at: &str, items: Value| json!({"schemaVersion":1,"capturedAt":at,"items":items});
    client.report_harness_inventory(inv("2026-12-21T08:00:00Z", json!([{"id":"claude","installed":true,"probeStatus":"ok","version":"2.0.0"},{"id":"codex","installed":false,"probeStatus":"missing"}]))).unwrap();
    assert!(rx.try_recv().is_ok());
    client.record_harness_inventory_item(json!({"id":"codex","installed":true,"probeStatus":"ok","version":"0.180.0","login":"signed_in"})).unwrap();
    client
        .record_harness_inventory_item(
            json!({"id":"opencode","installed":true,"probeStatus":"ok","version":"2.3.0"}),
        )
        .unwrap();
    let harnesses = || {
        machine_daemon_connect_message("token", &client.identity)["machineMetadata"]["harnesses"]
            .clone()
    };
    let cached = harnesses();
    assert_eq!(cached["items"].as_array().unwrap().len(), 3);
    assert_eq!(
        (&cached["items"][1]["installed"], &cached["items"][2]["id"]),
        (&json!(true), &json!("opencode"))
    );

    client
        .report_harness_inventory(inv(
            "2026-12-21T08:00:00Z",
            json!([{"id":"codex","installed":false,"probeStatus":"missing"}]),
        ))
        .unwrap();
    assert!(rx.try_recv().is_err());
    assert_eq!(harnesses()["items"][1]["installed"], true);
    let fresh = inv(
        "2026-12-21T08:05:00Z",
        json!([{"id":"codex","installed":true,"probeStatus":"ok","version":"0.181.0"}]),
    );
    client.report_harness_inventory(fresh.clone()).unwrap();
    assert!(rx.try_recv().is_ok());
    assert_eq!(harnesses(), fresh);

    let (client, _) = online_client(7, None);
    let snap = || {
        serde_json::from_value::<MachineDaemonReport>(
            json!({"type":"machine_run_snapshot","snapshotComplete":true,"runs":[]}),
        )
        .unwrap()
    };
    let first = client.bind_registry_causality(snap()).unwrap();
    let first_v = to_val(&first);
    assert_eq!(
        to_val(&client.bind_registry_causality(first).unwrap()),
        first_v
    );
    assert_json_subset(
        &first_v,
        &json!({"registryConnectionEpoch":7,"registrySequence":1}),
    );
    assert_eq!(
        to_val(&client.bind_registry_causality(snap()).unwrap())["registrySequence"],
        2
    );

    mark_machine_daemon_transport_offline(&client.connected);
    assert!(!client.is_connected() && client.connection_epoch().is_none());
    assert_eq!(client.claim_connection_epoch(), Some(7));
    assert!(client.owns_connection_epoch(7) && !client.owns_connection_epoch(6));
    let err = client
        .renew_command_lease_over_socket("spawn-1", &sample_lease(7))
        .await
        .unwrap_err();
    assert!(matches!(err, CliError::RelayTransient(m) if m.contains("offline")));

    let polled = test_client(None);
    polled.connection_epoch.store(8, Ordering::Release);
    let spawn_rep: MachineDaemonReport = serde_json::from_value(json!({"type":"machine_spawn_result","requestId":"s1","machineId":"m1","canonicalCwd":"/w","channelId":"c1","agentName":"a1","ok":true,"relayLease":{"leaseOwner":"d1","leaseGeneration":1,"entityVersion":1,"daemonEpoch":7}})).unwrap();
    let bound = polled
        .bind_claimed_command_registry_causality(spawn_rep)
        .unwrap();
    let bound_v = to_val(&bound);
    assert_json_subset(
        &bound_v,
        &json!({"registryConnectionEpoch":7,"registrySequence":1}),
    );
    assert_eq!(
        to_val(
            &polled
                .bind_claimed_command_registry_causality(bound)
                .unwrap()
        ),
        bound_v
    );
}
