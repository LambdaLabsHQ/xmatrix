fn test_machine_daemon_client() -> super::MachineDaemonConnectionClient {
    super::MachineDaemonConnectionClient::new(
        "wss://example.test/ws".to_string(),
        "token".to_string(),
        "daemon".to_string(),
        "machine-1".to_string(),
        "host-1".to_string(),
        None,
        Vec::new(),
    )
}

use super::*;

#[test]
fn only_the_hub_refusal_for_a_removed_machine_stops_the_daemon() {
    assert!(machine_retired(&CliError::Http(
        "This Machine was removed from its owner's xMatrix account. Run `xmatrix login` on it to add it back."
            .into()
    )));
    assert!(!machine_retired(&CliError::Http(
        "Machine not found".into()
    )));
    assert!(!machine_retired(&CliError::Relay(
        "This Machine was removed from its owner's xMatrix account.".into()
    )));
}

fn pending_report(
    sender: oneshot::Sender<std::result::Result<(), String>>,
) -> PendingRunReports {
    PendingRunReports::from([(
        "run-1".into(),
        PendingRunReport {
            request_id: "request-1".into(),
            waiters: vec![sender],
            acked: false,
        },
    )])
}

#[tokio::test]
async fn terminal_receipt_requires_exact_request_and_run() {
    let (sender, receiver) = oneshot::channel();
    let mut pending = pending_report(sender);
    for frame in [
        r#"{"type":"machine_run_report_acked","requestId":"other","runId":"run-1"}"#,
        r#"{"type":"machine_run_report_acked","requestId":"request-1","runId":"other"}"#,
        r#"{"type":"machine_command_completion_acked","requestId":"request-1","controlId":"run-1"}"#,
    ] {
        assert!(!resolve_pending_run_report(&mut pending, frame));
        assert_eq!(pending.len(), 1);
    }
    assert!(resolve_pending_run_report(
        &mut pending,
        r#"{"type":"machine_run_report_acked","requestId":"request-1","runId":"run-1"}"#
    ));
    assert_eq!(receiver.await.unwrap(), Ok(()));
    assert!(pending.is_empty());
}

#[tokio::test]
async fn terminal_finalization_error_is_retryable_not_a_receipt() {
    let (sender, receiver) = oneshot::channel();
    let mut pending = pending_report(sender);
    assert!(resolve_pending_run_report(
        &mut pending,
        r#"{"type":"error","requestId":"request-1","message":"Router unavailable"}"#
    ));
    assert_eq!(receiver.await.unwrap(), Err("Router unavailable".into()));
    assert!(pending.is_empty());
}

#[tokio::test]
async fn a_retry_while_the_report_is_in_flight_waits_for_it_instead_of_resending() {
    let (first, first_receiver) = oneshot::channel();
    let mut pending = pending_report(first);
    // The first caller gave up waiting; its report is still queued at Hub.
    drop(first_receiver);
    let (second, second_receiver) = oneshot::channel();
    assert!(join_pending_run_report(&mut pending, "run-1", second).is_none());
    assert_eq!(pending.len(), 1);
    assert!(resolve_pending_run_report(
        &mut pending,
        r#"{"type":"machine_run_report_acked","requestId":"request-1","runId":"run-1"}"#
    ));
    assert_eq!(second_receiver.await.unwrap(), Ok(()));
    assert!(pending.is_empty());
    // Another Run still sends its own report.
    let (other, _other_receiver) = oneshot::channel();
    assert!(join_pending_run_report(&mut pending, "run-2", other).is_some());
}

#[tokio::test]
async fn a_receipt_that_arrives_after_every_caller_gave_up_settles_the_next_call() {
    let (first, first_receiver) = oneshot::channel();
    let mut pending = pending_report(first);
    drop(first_receiver);
    assert!(resolve_pending_run_report(
        &mut pending,
        r#"{"type":"machine_run_report_acked","requestId":"request-1","runId":"run-1"}"#
    ));
    assert_eq!(pending.len(), 1);
    let (next, next_receiver) = oneshot::channel();
    assert!(join_pending_run_report(&mut pending, "run-1", next).is_none());
    assert_eq!(next_receiver.await.unwrap(), Ok(()));
    assert!(pending.is_empty());
}

#[tokio::test]
async fn a_failure_nobody_waits_for_lets_the_next_call_send_again() {
    let (first, first_receiver) = oneshot::channel();
    let mut pending = pending_report(first);
    drop(first_receiver);
    assert!(resolve_pending_run_report(
        &mut pending,
        r#"{"type":"error","requestId":"request-1","message":"Router unavailable"}"#
    ));
    assert!(pending.is_empty());
    let (next, _next_receiver) = oneshot::channel();
    assert!(join_pending_run_report(&mut pending, "run-1", next).is_some());
}

#[test]
fn disconnected_retry_reads_the_rotated_enrollment_token() {
    let token = Arc::new(RwLock::new("expired".to_string()));
    assert_eq!(machine_daemon_enrollment_token(&token).unwrap(), "expired");

    *token.write().unwrap() = "refreshed".to_string();

    assert_eq!(
        machine_daemon_enrollment_token(&token).unwrap(),
        "refreshed"
    );
}

#[test]
fn machine_heartbeat_uses_websocket_protocol_ping() {
    assert!(matches!(machine_daemon_heartbeat_frame(), Message::Ping(_)));
}

#[test]
fn liveness_probe_is_the_ping_the_hub_answers() {
    let Message::Text(text) = machine_daemon_liveness_probe_frame() else {
        panic!("liveness probe must be a text frame the Durable Object parses");
    };
    let value: serde_json::Value =
        serde_json::from_str(text.as_str()).expect("liveness probe must be JSON");
    // The Hub replies `pong` to exactly this type, which is what makes the
    // absence of a reply evidence rather than ambiguity.
    assert_eq!(value["type"], "ping");
    assert!(
        value["requestId"].as_str().is_some_and(|id| !id.is_empty()),
        "the Hub echoes requestId on its pong",
    );
}

#[tokio::test]
async fn command_admission_waits_for_the_exact_acknowledgement() {
    let (reply_tx, reply_rx) = oneshot::channel();
    let mut pending = HashMap::from([("admit:spawn-1".to_string(), reply_tx)]);
    assert!(!resolve_pending_command_admission(
        &mut pending,
        r#"{"type":"pong","requestId":"other"}"#,
    ));
    assert!(resolve_pending_command_admission(
        &mut pending,
        r#"{"type":"machine_command_admission_acked","requestId":"admit:spawn-1","controlId":"spawn-1","leaseUntil":"2026-09-04T01:00:00.000Z"}"#,
    ));
    assert_eq!(reply_rx.await.unwrap().unwrap(), "2026-09-04T01:00:00.000Z");
}

#[test]
fn probe_escalation_stays_off_the_steady_state_path() {
    // A protocol ping that Cloudflare answers below the Durable Object keeps
    // edge silence under the fast threshold. The edge heartbeat runs on its
    // own slower clock, and the Hub closes a daemon after three misses.
    assert!(HEARTBEAT_PROBE_AFTER > HEARTBEAT_INTERVAL);
    assert!(EDGE_HEARTBEAT_EVERY > HEARTBEAT_PROBE_AFTER);
    assert_eq!(EDGE_HEARTBEAT_EVERY, Duration::from_secs(15));
    let hub = std::fs::read_to_string(
        std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../../hub/src/runtime-transport/machine-daemon-port.ts"),
    )
    .unwrap();
    assert!(hub.contains("MACHINE_DAEMON_EDGE_HEARTBEAT_MS = 15_000"));
    assert!(hub.contains(&format!(
        "MACHINE_DAEMON_EDGE_HEARTBEAT_CAPABILITY = \"{MACHINE_DAEMON_EDGE_HEARTBEAT_CAPABILITY}\""
    )));
}

#[test]
fn the_liveness_probe_is_the_frame_the_relay_runtime_auto_answers() {
    // Any other text frame would wake the Durable Object on every probe.
    assert_eq!(
        machine_daemon_liveness_probe_frame(),
        Message::Text(crate::agent_instance_connection::EDGE_HEARTBEAT_FRAME.into())
    );
}

#[test]
fn an_edge_pong_does_not_prove_the_hub_session() {
    assert!(!frame_proves_hub_session(
        &Message::Ping(Default::default())
    ));
    assert!(!frame_proves_hub_session(
        &Message::Pong(Default::default())
    ));
    assert!(frame_proves_hub_session(&Message::Text(
        r#"{"type":"pong","requestId":"probe-1"}"#.into(),
    )));
}

#[test]
fn write_timeout_matches_the_half_open_bound() {
    assert_eq!(WRITE_TIMEOUT, Duration::from_secs(10));
    assert_eq!(WRITE_QUEUE_CAPACITY, 64);
}

#[tokio::test]
async fn a_full_write_queue_pauses_instructions_instead_of_disconnecting() {
    // #3208: a backlog replayed on reconnect filled the queue, the Full
    // error dropped the connection, and the backlog was replayed again.
    let (tx, mut rx) = mpsc::channel(WRITE_QUEUE_CAPACITY);
    let mut queued = 0;
    while machine_daemon_accepts_instruction(&tx) {
        enqueue_machine_daemon_write(&tx, machine_daemon_heartbeat_frame())
            .expect("an accepted instruction always finds room");
        queued += 1;
    }
    assert_eq!(queued, WRITE_QUEUE_CAPACITY - HEARTBEAT_WRITE_RESERVE);
    // The reserved slot still takes the heartbeat; after that it is skipped,
    // not a disconnect.
    assert_eq!(
        enqueue_machine_daemon_heartbeat(&tx, machine_daemon_heartbeat_frame().into()),
        Ok(true)
    );
    assert_eq!(
        enqueue_machine_daemon_heartbeat(&tx, machine_daemon_heartbeat_frame().into()),
        Ok(false)
    );
    // As the writer drains, instructions flow again.
    rx.recv().await.expect("queued frame");
    rx.recv().await.expect("queued frame");
    assert!(machine_daemon_accepts_instruction(&tx));
    drop(rx);
    assert!(
        enqueue_machine_daemon_heartbeat(&tx, machine_daemon_heartbeat_frame().into()).is_err()
    );
}

#[tokio::test]
async fn enqueue_fails_when_the_writer_channel_is_closed() {
    let (tx, rx) = mpsc::channel(1);
    drop(rx);
    let error = enqueue_machine_daemon_write(&tx, machine_daemon_heartbeat_frame())
        .expect_err("closed writer must not accept frames");
    assert!(error.contains("writer closed"), "{error}");
}

struct ProbeWriterFixture {
    tx: mpsc::Sender<MachineDaemonWrite>,
    probe: MachineDaemonProbe,
    writer: tokio::task::JoinHandle<std::result::Result<(), String>>,
}

async fn probe_writer_fixture(delay: Option<Duration>) -> ProbeWriterFixture {
    let (tx, rx) = mpsc::channel(1);
    let (frame, probe) = MachineDaemonProbe::queued();
    enqueue_machine_daemon_heartbeat(&tx, frame).expect("queue probe");
    let sink = Box::pin(futures_util::sink::unfold(
        (),
        move |(), _frame: Message| async move {
            match delay {
                Some(delay) => tokio::time::sleep(delay).await,
                None => std::future::pending::<()>().await,
            }
            Ok::<(), std::convert::Infallible>(())
        },
    ));
    let writer = tokio::spawn(run_machine_daemon_writer(sink, rx));
    tokio::task::yield_now().await;
    ProbeWriterFixture { tx, probe, writer }
}

async fn assert_probe_deadline(probe: &mut MachineDaemonProbe, budget: Duration, reason: &str) {
    tokio::time::advance(budget - Duration::from_secs(1)).await;
    assert_eq!(probe.failure(Instant::now()), None);
    tokio::time::advance(Duration::from_secs(1)).await;
    assert!(
        probe
            .failure(Instant::now())
            .expect("probe expires")
            .contains(reason)
    );
}

#[tokio::test(start_paused = true)]
async fn probe_response_deadline_starts_after_a_delayed_write_flushes() {
    let ProbeWriterFixture {
        tx,
        mut probe,
        writer,
    } = probe_writer_fixture(Some(Duration::from_secs(6))).await;

    // The old four-second clock began at enqueue, while this healthy write
    // is still flushing. There is no unanswered Hub probe yet.
    tokio::time::advance(Duration::from_secs(5)).await;
    assert_eq!(probe.failure(Instant::now()), None);
    assert!(probe.sent_at.is_none());
    tokio::time::advance(Duration::from_secs(1)).await;
    tokio::task::yield_now().await;
    assert_eq!(probe.failure(Instant::now()), None);
    assert!(probe.sent_at.is_some());

    assert_probe_deadline(&mut probe, HEARTBEAT_PROBE_TIMEOUT, "written 15s ago").await;
    drop(tx);
    writer.await.expect("writer task").expect("healthy writer");
}

#[tokio::test(start_paused = true)]
async fn an_unwritten_probe_has_a_separate_bounded_queue_deadline() {
    let (_frame, mut probe) = MachineDaemonProbe::queued();
    assert_probe_deadline(&mut probe, HEARTBEAT_QUEUE_TIMEOUT, "queue deadline").await;
}

#[tokio::test(start_paused = true)]
async fn a_stalled_probe_write_still_fails_at_the_write_deadline() {
    let ProbeWriterFixture {
        mut probe, writer, ..
    } = probe_writer_fixture(None).await;
    tokio::time::advance(WRITE_TIMEOUT).await;
    assert!(
        writer
            .await
            .expect("writer task")
            .expect_err("stalled writer")
            .contains("write timed out after 10s")
    );
    assert!(
        probe
            .failure(Instant::now())
            .expect("failed writer")
            .contains("writer closed")
    );
}

#[test]
fn half_open_detection_remains_bounded_with_queue_and_response_budgets() {
    // Both thresholds are only ever sampled on the heartbeat tick, so the
    // bound is not their plain sum.
    //
    // Escalation: tick phase is unrelated to when the last frame arrived, so
    // the first sample at or past HEARTBEAT_PROBE_AFTER can be a whole
    // interval late.
    let escalation = HEARTBEAT_PROBE_AFTER + HEARTBEAT_INTERVAL;
    // Probe timeout: the probe leaves on a tick, so the deadline is reached
    // on the first tick multiple at or past HEARTBEAT_PROBE_TIMEOUT.
    let interval_secs = HEARTBEAT_INTERVAL.as_secs();
    let probe = Duration::from_secs(
        HEARTBEAT_PROBE_TIMEOUT.as_secs().div_ceil(interval_secs) * interval_secs,
    );
    // Derived from the constants rather than hard-coded, so retuning any
    // threshold moves this bound instead of silently invalidating it. The
    // defect this replaces let a half-open socket survive for tens of
    // minutes, until TCP writes finally failed.
    let queue = HEARTBEAT_QUEUE_TIMEOUT + HEARTBEAT_INTERVAL;
    assert_eq!(escalation + queue + probe, Duration::from_secs(44));
}

#[test]
fn machine_connection_url_discards_agent_paths() {
    assert_eq!(
        derive_connection_url("wss://hub.example.com/ws/agent-instances?stale=1"),
        "wss://hub.example.com/ws/machine-daemons"
    );
    assert_eq!(
        derive_connection_url_for_owner(
            "wss://hub.example.com/ws/agent-instances?stale=1",
            "user_1",
        ),
        "wss://hub.example.com/ws/machine-daemons?owner=user_1"
    );
    assert_eq!(
        derive_connection_url_for_owner("https://hub.example.com", "not a user"),
        "wss://hub.example.com/ws/machine-daemons"
    );
}

#[test]
fn lease_renew_reply_completes_the_pending_socket_request() {
    let mut pending = HashMap::new();
    let (tx, rx) = oneshot::channel();
    pending.insert("r1".to_string(), tx);
    assert!(resolve_pending_lease_renew(
        &mut pending,
        r#"{"type":"machine_command_lease_renewed","requestId":"r1","controlId":"spawn-1","leaseUntil":"2026-08-16T07:00:00.000Z"}"#,
    ));
    assert!(pending.is_empty());
    assert_eq!(
        rx.blocking_recv().unwrap().unwrap(),
        "2026-08-16T07:00:00.000Z"
    );
}

#[test]
fn lease_renew_error_with_request_id_completes_pending() {
    let mut pending = HashMap::new();
    let (tx, rx) = oneshot::channel();
    pending.insert("r1".to_string(), tx);
    assert!(resolve_pending_lease_renew(
        &mut pending,
        r#"{"type":"error","requestId":"r1","message":"Unsupported Machine Daemon connection message"}"#,
    ));
    assert!(
        rx.blocking_recv()
            .unwrap()
            .unwrap_err()
            .contains("Unsupported")
    );
}

#[test]
fn lease_renew_error_without_pending_request_is_ignored() {
    let mut pending =
        HashMap::<String, oneshot::Sender<std::result::Result<String, String>>>::new();
    assert!(!resolve_pending_lease_renew(
        &mut pending,
        r#"{"type":"error","requestId":"other","message":"nope"}"#,
    ));
}

#[test]
fn machine_parser_does_not_accept_human_or_agent_messages() {
    assert!(
        parse_machine_daemon_server_event(r#"{"type":"human_connected","user":{}}"#).is_none()
    );
    assert!(
        parse_machine_daemon_server_event(
            r#"{"type":"channel_message_received","channelId":"c1"}"#
        )
        .is_none()
    );
    assert!(
        parse_machine_daemon_server_event(r#"{"type":"agent_instance_connected","agent":{}}"#)
            .is_none()
    );
}

#[test]
fn machine_parser_reads_cli_release_notices() {
    match parse_machine_daemon_server_event(
        r#"{"type":"machine_cli_release","channel":"stable","version":"2.3.0"}"#,
    ) {
        Some(MachineDaemonConnectionEvent::CliRelease { channel, version }) => {
            assert_eq!(channel, "stable");
            assert_eq!(version, "2.3.0");
        }
        other => panic!("expected a CLI release notice, got {other:?}"),
    }
    assert!(matches!(
        parse_machine_daemon_server_event(
            r#"{"type":"machine_cli_release","channel":"stable"}"#
        ),
        Some(MachineDaemonConnectionEvent::Error { .. })
    ));
}

#[test]
fn machine_parser_reads_cli_update_checks() {
    match parse_machine_daemon_server_event(
        r#"{"type":"machine_cli_update_check","requestId":"cli-update:1"}"#,
    ) {
        Some(MachineDaemonConnectionEvent::CliUpdateCheck { request_id }) => {
            assert_eq!(request_id, "cli-update:1");
        }
        other => panic!("expected a CLI update check, got {other:?}"),
    }
    assert!(matches!(
        parse_machine_daemon_server_event(r#"{"type":"machine_cli_update_check"}"#),
        Some(MachineDaemonConnectionEvent::Error { .. })
    ));
}

#[test]
fn machine_parser_reads_warm_standby_and_serializes_standby_status() {
    match parse_machine_daemon_server_event(
        r#"{"type":"machine_warm_standby","requestId":"warm:1","spaceId":"s1","ownerUserId":"u1","machineId":"m1","agentName":"antigravity","runtime":"agy","agentPresetId":"antigravity","prewarmInference":true}"#,
    ) {
        Some(MachineDaemonConnectionEvent::WarmStandby(cmd)) => {
            assert_eq!(cmd.request_id, "warm:1");
            assert_eq!(cmd.agent_name, "antigravity");
            assert!(cmd.prewarm_inference);
        }
        other => panic!("expected WarmStandby event, got {other:?}"),
    }
    let report = MachineDaemonReport::MachineStandbyStatus {
        slots: vec![MachineStandbySlotSummary {
            space_id: Some("space-1".into()),
            harness: "antigravity".into(),
            agent_name: "antigravity".into(),
            agent_preset_id: Some("antigravity".into()),
            model: None,
            effort: None,
            phase: "ready".into(),
            started_at: Some("1700000000000".into()),
        }],
    };
    let encoded = serde_json::to_value(&report).unwrap();
    assert_eq!(encoded["type"], "machine_standby_status");
    assert_eq!(encoded["slots"][0]["agentName"], "antigravity");
    assert_eq!(encoded["slots"][0]["phase"], "ready");
}

#[test]
fn machine_parser_reads_log_excerpt_requests_and_their_result_is_the_protocol_shape() {
    match parse_machine_daemon_server_event(
        r#"{"type":"machine_log_excerpt","requestId":"logs:1","relayLease":{"leaseOwner":"o","leaseGeneration":1,"entityVersion":2,"daemonEpoch":3}}"#,
    ) {
        Some(MachineDaemonConnectionEvent::Command(
            command @ MachineDaemonCommand::MachineLogExcerpt { .. },
        )) => {
            assert!(command.relay_lease().is_some());
        }
        other => panic!("expected a log excerpt request, got {other:?}"),
    }
    let report = MachineDaemonReport::MachineLogExcerptResult {
        request_id: "logs:1".into(),
        result: MachineLogExcerptOutcome {
            status: "failed".into(),
            excerpt: None,
            error: Some("none".into()),
        },
        relay_lease: None,
    };
    assert_eq!(
        serde_json::to_value(report).unwrap(),
        serde_json::json!({"type": "machine_log_excerpt_result", "requestId": "logs:1",
            "result": {"status": "failed", "error": "none"}})
    );
}

#[test]
fn machine_cli_update_status_rides_a_partial_snapshot() {
    let report = MachineDaemonReport::MachineRunSnapshot {
        request_id: None,
        snapshot_complete: Some(false),
        registry_connection_epoch: None,
        registry_sequence: None,
        captured_at: None,
        machine_resources: None,
        machine_resource_history: Vec::new(),
        harness_inventory: None,
        cli_update: Some(
            serde_json::json!({ "state": "checking", "at": "2026-10-31T14:00:00Z" }),
        ),
        runs: Vec::new(),
    };
    let value = serde_json::to_value(&report).expect("snapshot serializes");
    assert_eq!(value["type"], "machine_run_snapshot");
    assert_eq!(value["cliUpdate"]["state"], "checking");
    assert!(value.get("harnessInventory").is_none());
}

#[test]
fn machine_runtime_reset_error_requires_a_fresh_reverse_delivery_socket() {
    assert!(frame_hub_restarting(
        r#"{"type":"error","message":"Request failed","failure":{"code":"service_restarting","diagnosticId":"diag_1","retryable":true,"stage":"runtime.session"}}"#
    ));
    assert!(!frame_hub_restarting(
        r#"{"type":"error","message":"Machine Daemon report payload type mismatch","failure":{"code":"runtime.session_failed","diagnosticId":"diag_1","retryable":false,"stage":"runtime.session"}}"#
    ));
}

#[test]
fn a_transient_handshake_failure_is_retried_and_a_refusal_is_not() {
    let restarting = parse_machine_daemon_connected(
        r#"{"type":"error","message":"Registration failed","failure":{"code":"service_restarting","retryable":true}}"#,
    )
    .expect_err("not connected");
    assert!(restarting.retryable);
    assert_eq!(restarting.message, "Registration failed");
    assert_eq!(
        restarting.described(),
        "Registration failed (code=service_restarting)"
    );
    // The Hub's generic copy alone names no cause; its failure does.
    let unclassified = parse_machine_daemon_connected(
        r#"{"type":"error","message":"The Hub could not complete this Machine Daemon connect","failure":{"code":"runtime.session_failed","diagnosticId":"diag_7","retryable":false}}"#,
    )
    .expect_err("not connected");
    assert_eq!(
        unclassified.described(),
        "The Hub could not complete this Machine Daemon connect (code=runtime.session_failed, diagnosticId=diag_7)"
    );
    for refused in [
        r#"{"type":"error","message":"Machine Daemon credential does not match its enrolled identity","failure":{"code":"machine_credential_mismatch","retryable":false}}"#,
        r#"{"type":"error","message":"Durable Object reset because its code was updated."}"#,
        r#"{"type":"shutdown_requested","reason":"retired"}"#,
        "not json",
    ] {
        assert!(
            !parse_machine_daemon_connected(refused)
                .expect_err("not connected")
                .retryable,
            "{refused}"
        );
    }
}

#[test]
fn only_an_outage_during_first_enrollment_is_waited_out() {
    let outage = crate::error::CliError::HttpStatus(Box::new(crate::error::HttpStatusError {
        status: 503,
        code: Some("service_restarting".into()),
        retryable: true,
        message: "xMatrix is restarting; try again".into(),
    }));
    assert!(super::enrollment_retry_waits_out(&outage, true));
    // Once registered, the reconnect loop handles it with its own events.
    assert!(!super::enrollment_retry_waits_out(&outage, false));
    let refused = crate::error::CliError::HttpStatus(Box::new(crate::error::HttpStatusError {
        status: 403,
        code: None,
        retryable: false,
        message: "forbidden".into(),
    }));
    assert!(!super::enrollment_retry_waits_out(&refused, true));
    assert!(!super::enrollment_retry_waits_out(
        &crate::error::CliError::UpgradeRequired("update".into()),
        true
    ));
    assert!(super::enrollment_retry_waits_out(
        &crate::error::CliError::RelayTransient("offline".into()),
        true
    ));
}

#[test]
fn machine_handshake_requires_a_positive_connection_epoch() {
    let daemon = r#"{
      "id":"daemon-1","userId":"user-1","name":"daemon","email":"u@example.com",
      "metadata":{},"connectedAt":"2026-08-04T00:00:00Z",
      "lastSeenAt":"2026-08-04T00:00:00Z","status":"online"
    }"#;
    let valid = format!(
        r#"{{"type":"machine_daemon_connected","daemon":{daemon},"connectionEpoch":7}}"#
    );
    let (_, epoch, activation) =
        parse_machine_daemon_connected(&valid).expect("valid daemon epoch");
    assert_eq!(epoch, 7);
    assert!(activation.is_none());
    let missing = format!(r#"{{"type":"machine_daemon_connected","daemon":{daemon}}}"#);
    assert!(parse_machine_daemon_connected(&missing).is_err());
    let zero = format!(
        r#"{{"type":"machine_daemon_connected","daemon":{daemon},"connectionEpoch":0}}"#
    );
    assert!(parse_machine_daemon_connected(&zero).is_err());
}

#[test]
fn recovery_connect_and_receipt_bind_exact_transaction_evidence() {
    let mut client = MachineDaemonConnectionClient::new(
        "wss://example.test/ws/machine-daemons".into(),
        "token".into(),
        "Workstation".into(),
        "machine-1".into(),
        "host-1".into(),
        None,
        Vec::new(),
    );
    client.set_activation(MachineDaemonActivationConnect {
        mode: "recovering".into(),
        transaction_id: "tx-1".into(),
        transaction_nonce: "n".repeat(32),
        artifact_sha256: "a".repeat(64),
        source_connection_epoch: 7,
    });
    let connect = machine_daemon_connect_message("credential", &client.identity);
    assert_eq!(connect["hostname"], "host-1");
    assert!(connect.get("hostId").is_none());
    assert!(connect.get("hostName").is_none());
    assert_eq!(connect["activation"]["transactionId"], "tx-1");
    assert_eq!(connect["activation"]["sourceConnectionEpoch"], 7);

    let daemon = serde_json::json!({
        "id":"d","userId":"u","name":"n","email":"e","metadata":{},
        "connectedAt":"c","lastSeenAt":"l","status":"online"
    });
    let handshake = serde_json::json!({
        "type": "machine_daemon_connected",
        "daemon": daemon,
        "connectionEpoch": 8,
        "activation": {
            "type": "machine_activation_receipt",
            "requestId": "connect-1",
            "transactionId": "tx-1",
            "artifactSha256": "a".repeat(64),
            "connectionEpoch": 8,
            "phase": "recovering",
            "receiptId": "recovering:tx-1",
            "runSetDigest": "b".repeat(64),
            "expectedRunIds": ["run-1"]
        }
    });
    let (_, epoch, receipt) = parse_machine_daemon_connected(&handshake.to_string()).unwrap();
    assert_eq!(epoch, 8);
    let receipt = receipt.unwrap();
    assert_eq!(receipt.transaction_id, "tx-1");
    assert_eq!(receipt.expected_run_ids.unwrap(), vec!["run-1"]);
}

#[test]
fn quota_probe_reverse_delivery_is_not_silently_dropped() {
    let event = parse_machine_daemon_server_event(
        &serde_json::json!({
            "type": "machine_quota_probe", "requestId": "quota:1",
            "probe": { "requestId": "quota:1", "connectionEpoch": 7,
                "targets": [{"targetId": "registration:codex", "configurationDigest": "a".repeat(64)}] }
        })
        .to_string(),
    );
    let Some(MachineDaemonConnectionEvent::Command(MachineDaemonCommand::MachineQuotaProbe {
        request_id,
        probe,
        ..
    })) = event
    else {
        panic!("quota probe must reach command execution");
    };
    assert_eq!(request_id, "quota:1");
    assert_eq!(probe.connection_epoch, 7);
    assert_eq!(probe.targets[0].target_id, "registration:codex");
}

#[test]
fn harness_action_reverse_delivery_is_not_silently_dropped() {
    let event = parse_machine_daemon_server_event(
        &serde_json::json!({
            "type": "machine_harness_action",
            "requestId": "harness:00000000-0000-4000-8000-000000000000",
            "presetId": "codex", "action": "auto_update_off"
        })
        .to_string(),
    );
    let Some(MachineDaemonConnectionEvent::Command(
        command @ MachineDaemonCommand::MachineHarnessAction { .. },
    )) = event
    else {
        panic!("harness action must reach command execution");
    };
    assert!(command.relay_lease().is_none());
    let MachineDaemonCommand::MachineHarnessAction {
        request_id,
        preset_id,
        action,
        ..
    } = command
    else {
        unreachable!()
    };
    assert_eq!(request_id, "harness:00000000-0000-4000-8000-000000000000");
    assert_eq!(preset_id, "codex");
    assert_eq!(action, HarnessAction::AutoUpdateOff);
    // An action outside the closed set is rejected, not guessed.
    let unknown = parse_machine_daemon_server_event(
        r#"{"type":"machine_harness_action","requestId":"r","presetId":"codex","action":"purge"}"#,
    );
    assert!(matches!(
        unknown,
        Some(MachineDaemonConnectionEvent::Error { .. })
    ));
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
    let report = serde_json::to_value(MachineDaemonReport::MachineHarnessActionResult {
        request_id: "harness:1".into(),
        result: HarnessActionResult {
            preset_id: "codex".into(),
            action: HarnessAction::Update,
            status: HarnessActionStatus::Succeeded,
            exit_code: Some(0),
            output_tail: None,
            item: None,
            inventory: None,
            login: None,
        },
        relay_lease: None,
    })
    .unwrap();
    assert_eq!(
        report,
        serde_json::json!({
            "type": "machine_harness_action_result", "requestId": "harness:1",
            "result": {"presetId": "codex", "action": "update", "status": "succeeded", "exitCode": 0}
        })
    );
}

#[test]
fn reply_recovery_reverse_delivery_is_not_silently_dropped() {
    let event = parse_machine_daemon_server_event(
        r#"{"type":"machine_recover_reply","requestId":"recover:1",
          "runId":"run:1","instanceId":"instance:1","executionKey":"key:1",
          "channelId":"channel:1","executionId":"execution:1"}"#,
    );
    assert!(matches!(
        event,
        Some(MachineDaemonConnectionEvent::Command(
            MachineDaemonCommand::MachineRecoverReply { .. }
        ))
    ));
}

#[test]
fn machine_stop_command_has_an_independent_wire_type() {
    let event = parse_machine_daemon_server_event(
        r#"{
          "type":"machine_stop_agent",
          "requestId":"stop-1",
          "runId":"run-1",
          "executionKey":"exec-1",
          "instanceId":"instance-1",
          "resumeSessionKey":"session-1",
          "repoIdentity":"github.com/lambdalabshq/xmatrix",
          "repoKeyId":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "slotId":"cccccccccccccccccccccccccccccccc",
          "worktreeDisposition":"abandon",
          "pid":42,
          "reason":"owner request"
        }"#,
    );
    let Some(MachineDaemonConnectionEvent::Command(MachineDaemonCommand::MachineStopAgent {
        request_id,
        run_id,
        execution_key,
        instance_id,
        resume_session_key,
        repo_identity,
        repo_key_id,
        slot_id,
        worktree_disposition,
        pid,
        ..
    })) = event
    else {
        panic!("expected Machine Daemon stop command");
    };
    assert_eq!(request_id, "stop-1");
    assert_eq!(run_id.as_deref(), Some("run-1"));
    assert_eq!(execution_key.as_deref(), Some("exec-1"));
    assert_eq!(instance_id.as_deref(), Some("instance-1"));
    assert_eq!(resume_session_key.as_deref(), Some("session-1"));
    assert_eq!(
        repo_identity.as_deref(),
        Some("github.com/lambdalabshq/xmatrix")
    );
    assert_eq!(
        repo_key_id.as_deref(),
        Some("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")
    );
    assert_eq!(slot_id.as_deref(), Some("cccccccccccccccccccccccccccccccc"));
    assert_eq!(
        worktree_disposition.map(MachineWorktreeDisposition::as_str),
        Some("abandon")
    );
    assert_eq!(pid, Some(42));
}

#[test]
fn machine_spawn_command_carries_the_summoning_message_when_the_hub_sends_one() {
    let spawn = |source: &str| {
        parse_machine_daemon_server_event(&format!(
            r#"{{
              "type":"machine_spawn_agent",
              "requestId":"spawn-1",
              "spaceId":"space-1",
              "workspace":{{
                "ownerUserId":"user-1",
                "machineId":"machine-1",
                "hostId":"host-1",
                "canonicalCwd":"C:/repo",
                "displayName":"repo",
                "runtimesSeen":[],
                "boundChannelIds":[],
                "visibility":"private",
                "createdAt":"2026-01-01T00:00:00Z",
                "updatedAt":"2026-01-01T00:00:00Z",
                "lastSeenAt":"2026-01-01T00:00:00Z",
                "metadata":{{}}
              }},
              "channelId":"channel-1",
              "runtime":"codex",
              "agentName":"codex",
              {source}
              "prompt":"investigate"
            }}"#
        ))
    };
    let Some(MachineDaemonConnectionEvent::Command(MachineDaemonCommand::MachineSpawnAgent {
        source_message_id,
        ..
    })) = spawn("\"sourceMessageId\":\"message-1\",")
    else {
        panic!("expected Machine Daemon spawn command");
    };
    assert_eq!(source_message_id.as_deref(), Some("message-1"));

    let Some(MachineDaemonConnectionEvent::Command(legacy_command)) = spawn("") else {
        panic!("expected legacy spawn command");
    };
    assert!(
        serde_json::to_value(legacy_command)
            .unwrap()
            .get("registration")
            .is_none(),
        "an upgrade must not change persisted legacy command fingerprints by adding a null binding"
    );

    // A hub that predates the field still spawns; the run simply has no
    // summoning message to acknowledge.
    let Some(MachineDaemonConnectionEvent::Command(MachineDaemonCommand::MachineSpawnAgent {
        source_message_id,
        ..
    })) = spawn("")
    else {
        panic!("expected Machine Daemon spawn command");
    };
    assert_eq!(source_message_id, None);
}

#[test]
fn machine_spawn_command_parses_exact_repo_pool_resume_authority() {
    let event = parse_machine_daemon_server_event(
        r#"{
          "type":"machine_spawn_agent",
          "requestId":"spawn-1",
          "spaceId":"space-1",
          "runId":"run-2",
          "instanceId":"instance-1",
          "executionKey":"exec-2",
          "workspace":{
            "managedKey":"managed:repo",
            "ownerUserId":"user-1",
            "machineId":"machine-1",
            "hostId":"host-1",
            "canonicalCwd":"C:/repo",
            "displayName":"repo",
            "runtimesSeen":[],
            "boundChannelIds":[],
            "visibility":"private",
            "createdAt":"2026-01-01T00:00:00Z",
            "updatedAt":"2026-01-01T00:00:00Z",
            "lastSeenAt":"2026-01-01T00:00:00Z",
            "metadata":{}
          },
          "channelId":"channel-1",
          "runtime":"codex",
          "agentName":"codex",
          "resume":true,
          "resumeInstanceId":"instance-1",
          "resumeSessionKey":"session-1",
          "repoIdentity":"github.com/lambdalabshq/xmatrix",
          "repoKeyId":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "slotId":"cccccccccccccccccccccccccccccccc",
          "runWorktree":true,
          "remoteRepo":"LambdaLabsHQ/xmatrix",
          "relayLease":{
            "leaseOwner":"machine:user:epoch:7",
            "leaseGeneration":1,
            "entityVersion":2,
            "daemonEpoch":7
          },
          "prompt":"continue"
        }"#,
    );
    let Some(MachineDaemonConnectionEvent::Command(MachineDaemonCommand::MachineSpawnAgent {
        repo_identity,
        repo_key_id,
        slot_id,
        relay_lease,
        ..
    })) = event
    else {
        panic!("expected Machine Daemon spawn command");
    };
    assert_eq!(
        repo_identity.as_deref(),
        Some("github.com/lambdalabshq/xmatrix")
    );
    assert_eq!(
        repo_key_id.as_deref(),
        Some("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")
    );
    assert_eq!(slot_id.as_deref(), Some("cccccccccccccccccccccccccccccccc"));
    assert_eq!(relay_lease.expect("lease").daemon_epoch, 7);
}

#[test]
fn machine_spawn_command_ignores_retired_role_fields() {
    let event = parse_machine_daemon_server_event(
        r#"{
          "type":"machine_spawn_agent",
          "requestId":"spawn-3",
          "spaceId":"space-1",
          "runId":"run-4",
          "instanceId":"instance-3",
          "executionKey":"exec-4",
          "workspace":{
            "ownerUserId":"user-1",
            "machineId":"machine-1",
            "hostId":"host-1",
            "canonicalCwd":"C:/repo",
            "displayName":"repo",
            "runtimesSeen":[],
            "boundChannelIds":[],
            "visibility":"private",
            "createdAt":"2026-01-01T00:00:00Z",
            "updatedAt":"2026-01-01T00:00:00Z",
            "lastSeenAt":"2026-01-01T00:00:00Z",
            "metadata":{}
          },
          "channelId":"channel-1",
          "runtime":"codex",
          "agentName":"codex",
          "roleInitialPrompt":"Follow the registration instructions.",
          "workingMode":"cautious",
          "spaceRulesPageId":"page-rules",
          "roleReminder":"Stay within the reviewer role.",
          "roleSkills":[{
            "id":"skill:review",
            "name":"review",
            "version":"1.0.0",
            "digest":"sha256:abc",
            "description":"Review code",
            "skillMarkdown":"Review code carefully.",
            "source":"role"
          }],
          "roleAppRequirements":[{"providerId":"github","scopes":["repo"]}],
          "agentAvatarUrl":"https://example.com/role.png",
          "prompt":"continue"
        }"#,
    );
    let Some(MachineDaemonConnectionEvent::Command(command)) = event else {
        panic!("an older Hub's spawn with retired Role fields must still parse");
    };
    let MachineDaemonCommand::MachineSpawnAgent {
        ref request_id,
        ref role_initial_prompt,
        ref working_mode,
        ref space_rules_page_id,
        ..
    } = command
    else {
        panic!("expected Machine Daemon spawn command");
    };
    assert_eq!(request_id, "spawn-3");
    assert_eq!(working_mode.as_deref(), Some("cautious"));
    assert_eq!(space_rules_page_id.as_deref(), Some("page-rules"));
    assert_eq!(
        role_initial_prompt.as_deref(),
        Some("Follow the registration instructions.")
    );
    let reserialized = serde_json::to_value(&command).expect("serialize spawn");
    for retired in [
        "roleReminder",
        "roleSkills",
        "roleAppRequirements",
        "agentAvatarUrl",
    ] {
        assert!(
            reserialized.get(retired).is_none(),
            "{retired} must be dropped"
        );
    }
}

#[test]
fn machine_spawn_command_parses_handoff_transfer_fields() {
    let event = parse_machine_daemon_server_event(
        r#"{
          "type":"machine_spawn_agent",
          "requestId":"spawn-2",
          "spaceId":"space-1",
          "runId":"run-3",
          "instanceId":"instance-2",
          "executionKey":"exec-3",
          "workspace":{
            "ownerUserId":"user-1",
            "machineId":"machine-1",
            "hostId":"host-1",
            "canonicalCwd":"C:/repo",
            "displayName":"repo",
            "runtimesSeen":[],
            "boundChannelIds":[],
            "visibility":"private",
            "createdAt":"2026-01-01T00:00:00Z",
            "updatedAt":"2026-01-01T00:00:00Z",
            "lastSeenAt":"2026-01-01T00:00:00Z",
            "metadata":{}
          },
          "channelId":"channel-1",
          "runtime":"grok",
          "agentName":"grok",
          "resume":false,
          "resumeSessionKey":"session-new",
          "handoffTransfer":true,
          "handoffSourceInstanceId":"instance-1",
          "handoffSourceResumeSessionKey":"session-old",
          "repoIdentity":"github.com/lambdalabshq/xmatrix",
          "repoKeyId":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "slotId":"cccccccccccccccccccccccccccccccc",
          "runWorktree":true,
          "remoteRepo":"LambdaLabsHQ/xmatrix",
          "prompt":"continue"
        }"#,
    );
    let Some(MachineDaemonConnectionEvent::Command(MachineDaemonCommand::MachineSpawnAgent {
        handoff_transfer,
        handoff_source_instance_id,
        handoff_source_resume_session_key,
        resume,
        ..
    })) = event
    else {
        panic!("expected Machine Daemon spawn command");
    };
    assert_eq!(handoff_transfer, Some(true));
    assert_eq!(handoff_source_instance_id.as_deref(), Some("instance-1"));
    assert_eq!(
        handoff_source_resume_session_key.as_deref(),
        Some("session-old")
    );
    assert_eq!(resume, Some(false));
}

#[test]
fn machine_stop_result_echoes_exact_abandon_authority() {
    let report = MachineDaemonReport::MachineStopResult {
        request_id: "stop-1".to_string(),
        run_id: Some("run-1".to_string()),
        execution_key: Some("exec-1".to_string()),
        agent_id: Some("agent-1".to_string()),
        instance_id: Some("instance-1".to_string()),
        resume_session_key: Some("session-1".to_string()),
        repo_identity: Some("github.com/lambdalabshq/xmatrix".to_string()),
        repo_key_id: Some("a".repeat(64)),
        slot_id: Some("c".repeat(32)),
        worktree_disposition: Some(MachineWorktreeDisposition::Abandon),
        ok: true,
        pid: Some(42),
        cleanup_reason: Some("process_terminated".to_string()),
        error: None,
        handoff_context: None,
        handoff_package: None,
        relay_lease: None,
    };
    let value = serde_json::to_value(report).expect("serialize stop result");
    assert_eq!(value["type"], "machine_stop_result");
    assert_eq!(value["instanceId"], "instance-1");
    assert_eq!(value["resumeSessionKey"], "session-1");
    assert_eq!(value["worktreeDisposition"], "abandon");
    assert_eq!(value["cleanupReason"], "process_terminated");
    assert_eq!(value["slotId"], "c".repeat(32));
}

#[test]
fn machine_stop_ignores_legacy_handoff_export_field_from_older_hubs() {
    let command: MachineDaemonCommand = serde_json::from_value(serde_json::json!({
        "type": "machine_stop_agent", "requestId": "stop-1", "runId": "run-1",
        "worktreeDisposition": "retain",
        "handoffExport": { "branch": "xmatrix/handoff/abc", "channelId": "channel-1" },
        "handoffContext": { "maxChars": 60000 },
    }))
    .expect("parse stop with legacy handoffExport");
    let MachineDaemonCommand::MachineStopAgent {
        run_id,
        handoff_context,
        ..
    } = command
    else {
        panic!("not a stop");
    };
    assert_eq!(run_id.as_deref(), Some("run-1"));
    assert_eq!(
        handoff_context,
        Some(MachineHandoffContextRequest { max_chars: 60000 })
    );
}

#[test]
fn a_handoff_stop_asks_for_and_returns_the_conversation_and_a_spawn_carries_it() {
    let command: MachineDaemonCommand = serde_json::from_value(serde_json::json!({
        "type": "machine_stop_agent", "requestId": "stop-1", "runId": "run-1",
        "resumeSessionKey": "resume:a", "handoffContext": { "maxChars": 60000 },
    }))
    .expect("parse stop with a context request");
    let MachineDaemonCommand::MachineStopAgent {
        handoff_context, ..
    } = command
    else {
        panic!("not a stop");
    };
    assert_eq!(
        handoff_context,
        Some(MachineHandoffContextRequest { max_chars: 60_000 })
    );
    let context = MachineHandoffContext {
        format: "xmatrix.handoff-context.v1".to_string(),
        harness: Some("claude".to_string()),
        session_id: Some("s-1".to_string()),
        entries: vec![MachineHandoffContextEntry {
            role: "tool_call".to_string(),
            tool: Some("Bash".to_string()),
            text: "ls".to_string(),
        }],
        omitted_entries: 2,
        error: None,
    };
    let value = serde_json::to_value(&context).expect("serialize context");
    assert_eq!(value["omittedEntries"], 2);
    assert_eq!(value["sessionId"], "s-1");
    assert_eq!(value["entries"][0]["tool"], "Bash");
    let spawn: MachineDaemonCommand = serde_json::from_value(serde_json::json!({
        "type": "machine_spawn_agent", "requestId": "spawn-1", "spaceId": "space-1", "channelId": "channel-1",
        "runtime": "grok", "agentName": "grok", "prompt": "continue",
        "workspace": { "ownerUserId": "u", "machineId": "m", "hostId": "h", "canonicalCwd": "/tmp/w",
            "displayName": "w", "visibility": "private", "createdAt": "t", "updatedAt": "t", "lastSeenAt": "t" },
        "handoffContext": value,
    }))
    .expect("parse spawn with a context");
    let MachineDaemonCommand::MachineSpawnAgent {
        handoff_context, ..
    } = spawn
    else {
        panic!("not a spawn");
    };
    assert_eq!(handoff_context, Some(context));
}

#[test]
fn machine_report_does_not_serialize_agent_or_human_envelopes() {
    let report = MachineDaemonReport::MachineRunSnapshot {
        request_id: None,
        snapshot_complete: Some(true),
        registry_connection_epoch: Some(7),
        registry_sequence: Some(11),
        captured_at: Some("2026-09-05T00:00:00Z".to_string()),
        machine_resources: None,
        machine_resource_history: Vec::new(),
        harness_inventory: None,
        cli_update: None,
        runs: Vec::new(),
    };
    let value = serde_json::to_value(report).expect("serialize machine report");
    assert_eq!(value["type"], "machine_run_snapshot");
    assert_eq!(value["registryConnectionEpoch"], 7);
    assert_eq!(value["registrySequence"], 11);
    assert!(value.get("agent").is_none());
    assert!(value.get("user").is_none());
    assert!(value.get("harnessInventory").is_none());
}

#[test]
fn harness_observation_is_cached_offline_and_reconnect_preserves_other_metadata() {
    let client = MachineDaemonConnectionClient::new(
        "wss://example.test/ws".into(),
        "token".into(),
        "daemon".into(),
        "machine-1".into(),
        "host-1".into(),
        Some(serde_json::json!({"xmatrixCliVersion": "1", "hostname": "host"})),
        Vec::new(),
    );
    let observation = serde_json::json!({ "schemaVersion": 1,
        "capturedAt": "2026-09-30T12:00:00Z", "items": [],
    });
    client
        .report_harness_inventory(observation.clone())
        .unwrap();
    let connect = machine_daemon_connect_message("token", &client.identity);
    assert_eq!(connect["machineMetadata"]["harnesses"], observation);
    assert_eq!(connect["machineMetadata"]["xmatrixCliVersion"], "1");
    assert_eq!(connect["machineMetadata"]["hostname"], "host");
}

#[test]
fn online_harness_report_is_partial_and_uses_the_authenticated_epoch() {
    let mut client = MachineDaemonConnectionClient::new(
        "wss://example.test/ws".into(),
        "token".into(),
        "daemon".into(),
        "machine-1".into(),
        "host-1".into(),
        None,
        Vec::new(),
    );
    let (tx, mut rx) = mpsc::unbounded_channel();
    client.instruction_tx = tx;
    client.connected.store(true, Ordering::Release);
    client.connection_epoch.store(7, Ordering::Release);
    let observation = serde_json::json!({"schemaVersion": 1,
        "capturedAt": "2026-09-30T12:00:00Z", "items": []});
    client
        .report_harness_inventory(observation.clone())
        .unwrap();
    let ConnectionInstruction::Report(report) = rx.try_recv().unwrap() else {
        panic!("expected report");
    };
    let value = serde_json::to_value(report).unwrap();
    assert_eq!(value["harnessInventory"], observation);
    assert_eq!(value["snapshotComplete"], false);
    assert_eq!(value["registryConnectionEpoch"], 7);
    assert_eq!(value["runs"], serde_json::json!([]));
}

#[test]
fn single_harness_item_update_refreshes_cached_reconnect_inventory_and_ignores_older_scans() {
    let mut client = MachineDaemonConnectionClient::new(
        "wss://example.test/ws".into(),
        "token".into(),
        "daemon".into(),
        "machine-1".into(),
        "host-1".into(),
        Some(serde_json::json!({"xmatrixCliVersion": "5.1.36"})),
        Vec::new(),
    );
    let (tx, mut rx) = mpsc::unbounded_channel();
    client.instruction_tx = tx;
    client.connected.store(true, Ordering::Release);
    client.connection_epoch.store(1, Ordering::Release);

    let initial = serde_json::json!({
        "schemaVersion": 1,
        "capturedAt": "2026-12-21T08:00:00Z",
        "items": [
            {"id": "claude", "installed": true, "probeStatus": "ok", "version": "2.0.0"},
            {"id": "codex", "installed": false, "probeStatus": "missing"}
        ]
    });
    client.report_harness_inventory(initial).unwrap();
    assert!(rx.try_recv().is_ok());

    // A single-harness install action updates only codex in the cached reconnect metadata.
    client
        .record_harness_inventory_item(serde_json::json!({
            "id": "codex",
            "installed": true,
            "probeStatus": "ok",
            "version": "0.180.0",
            "login": "signed_in"
        }))
        .unwrap();
    // Adding an item that was not yet in the initial list appends it cleanly.
    client
        .record_harness_inventory_item(serde_json::json!({
            "id": "opencode",
            "installed": true,
            "probeStatus": "ok",
            "version": "2.3.0"
        }))
        .unwrap();

    let connect = machine_daemon_connect_message("token", &client.identity);
    let cached = &connect["machineMetadata"]["harnesses"];
    assert_eq!(cached["capturedAt"], "2026-12-21T08:00:00Z");
    assert_eq!(cached["items"].as_array().unwrap().len(), 3);
    assert_eq!(cached["items"][0]["id"], "claude");
    assert_eq!(cached["items"][0]["version"], "2.0.0");
    assert_eq!(cached["items"][1]["id"], "codex");
    assert_eq!(cached["items"][1]["installed"], true);
    assert_eq!(cached["items"][1]["version"], "0.180.0");
    assert_eq!(cached["items"][2]["id"], "opencode");

    // An older or same-timestamp full scan cannot regress the cached inventory.
    let stale_scan = serde_json::json!({
        "schemaVersion": 1,
        "capturedAt": "2026-12-21T08:00:00Z",
        "items": [
            {"id": "codex", "installed": false, "probeStatus": "missing"}
        ]
    });
    client.report_harness_inventory(stale_scan).unwrap();
    assert!(rx.try_recv().is_err(), "stale scan should not emit a report");
    let connect_after_stale = machine_daemon_connect_message("token", &client.identity);
    assert_eq!(
        connect_after_stale["machineMetadata"]["harnesses"]["items"][1]["installed"],
        true
    );

    // A genuinely newer full scan replaces the cached inventory and reports it.
    let fresh_scan = serde_json::json!({
        "schemaVersion": 1,
        "capturedAt": "2026-12-21T08:05:00Z",
        "items": [
            {"id": "codex", "installed": true, "probeStatus": "ok", "version": "0.181.0"}
        ]
    });
    client.report_harness_inventory(fresh_scan.clone()).unwrap();
    assert!(rx.try_recv().is_ok());
    let connect_after_fresh = machine_daemon_connect_message("token", &client.identity);
    assert_eq!(
        connect_after_fresh["machineMetadata"]["harnesses"],
        fresh_scan
    );
}

#[test]
fn registry_causality_is_stable_across_effect_replay() {
    let client = test_machine_daemon_client();
    client.connected.store(true, Ordering::Release);
    client.connection_epoch.store(7, Ordering::Release);
    let snapshot = || MachineDaemonReport::MachineRunSnapshot {
        request_id: None,
        snapshot_complete: Some(true),
        registry_connection_epoch: None,
        registry_sequence: None,
        captured_at: None,
        machine_resources: None,
        machine_resource_history: Vec::new(),
        harness_inventory: None,
        cli_update: None,
        runs: Vec::new(),
    };
    let first = client.bind_registry_causality(snapshot()).unwrap();
    let first_value = serde_json::to_value(&first).unwrap();
    let replay = client.bind_registry_causality(first).unwrap();
    let replay_value = serde_json::to_value(replay).unwrap();
    assert_eq!(first_value, replay_value);
    assert_eq!(first_value["registryConnectionEpoch"], 7);
    assert_eq!(first_value["registrySequence"], 1);

    let later = client.bind_registry_causality(snapshot()).unwrap();
    assert_eq!(serde_json::to_value(later).unwrap()["registrySequence"], 2);
}

#[test]
fn polled_spawn_result_uses_its_claim_epoch_while_socket_is_offline() {
    let client = test_machine_daemon_client();
    // A reconnect may advance the current epoch before an HTTP-polled
    // command finishes. The result must still carry the epoch that leased
    // its physical side effect, so Hub can reconcile or fence it exactly.
    client.connection_epoch.store(8, Ordering::Release);
    let report = MachineDaemonReport::MachineSpawnResult {
        request_id: "spawn-1".to_string(),
        launch_id: Some("launch-1".to_string()),
        run_id: Some("run-1".to_string()),
        execution_key: Some("exec-1".to_string()),
        instance_id: Some("instance-1".to_string()),
        machine_id: "machine-1".to_string(),
        canonical_cwd: "/workspace".to_string(),
        channel_id: "channel-1".to_string(),
        agent_name: "agent-1".to_string(),
        identity_id: Some("profile-1".to_string()),
        ok: true,
        spawned_at: Some("2026-09-05T00:00:00Z".to_string()),
        registry_connection_epoch: None,
        registry_sequence: None,
        pid: Some(42),
        error: None,
        metadata: None,
        relay_lease: Some(MachineDaemonCommandLease {
            lease_owner: "daemon-1".to_string(),
            lease_generation: 1,
            entity_version: 1,
            daemon_epoch: 7,
        }),
    };
    let first = client
        .bind_claimed_command_registry_causality(report)
        .expect("offline HTTP completion keeps the authenticated claim epoch");
    let first_value = serde_json::to_value(&first).unwrap();
    assert_eq!(first_value["registryConnectionEpoch"], 7);
    assert_eq!(first_value["registrySequence"], 1);
    let replay = client
        .bind_claimed_command_registry_causality(first)
        .expect("effect replay keeps the original causal tuple");
    assert_eq!(serde_json::to_value(replay).unwrap(), first_value);
}

#[test]
fn transient_socket_outage_retains_the_authenticated_claim_epoch() {
    let client = test_machine_daemon_client();
    client.connected.store(true, Ordering::Release);
    client.connection_epoch.store(7, Ordering::Release);

    mark_machine_daemon_transport_offline(&client.connected);

    assert!(!client.is_connected());
    assert_eq!(client.connection_epoch(), None);
    assert_eq!(client.claim_connection_epoch(), Some(7));
    assert!(client.owns_connection_epoch(7));
    assert!(!client.owns_connection_epoch(6));
}

#[tokio::test]
async fn offline_exact_epoch_lease_renewal_falls_back_without_socket_timeout() {
    let client = test_machine_daemon_client();
    client.connection_epoch.store(7, Ordering::Release);
    let lease = MachineDaemonCommandLease {
        lease_owner: "daemon-1".to_string(),
        lease_generation: 1,
        entity_version: 1,
        daemon_epoch: 7,
    };

    let error = client
        .renew_command_lease_over_socket("spawn-1", &lease)
        .await
        .unwrap_err();

    assert!(matches!(error, CliError::RelayTransient(message) if message.contains("offline")));
}

#[tokio::test(start_paused = true)]
async fn a_silent_socket_admission_gives_up_inside_the_pushed_lease() {
    let mut client = MachineDaemonConnectionClient::new(
        "wss://example.test/ws".to_string(),
        "token".to_string(),
        "daemon".to_string(),
        "machine-1".to_string(),
        "host-1".to_string(),
        None,
        Vec::new(),
    );
    let (instruction_tx, mut instruction_rx) = mpsc::unbounded_channel();
    client.instruction_tx = instruction_tx;
    client.connected.store(true, Ordering::Release);
    client.connection_epoch.store(7, Ordering::Release);
    let report = MachineDaemonReport::MachineCommandAdmitted {
        request_id: "admit:stop-1".to_string(),
        control_id: "stop-1".to_string(),
        launch_id: None,
        channel_id: None,
        admitted_at: None,
        relay_lease: MachineDaemonCommandLease {
            lease_owner: "daemon-1".to_string(),
            lease_generation: 1,
            entity_version: 2,
            daemon_epoch: 7,
        },
    };

    let started = tokio::time::Instant::now();
    let error = client.admit_command(report).await.unwrap_err();
    // The writer task never answers; the caller must fall back to HTTP
    // while the Hub's ten-second lease is still live.
    assert!(started.elapsed() < Duration::from_secs(10));
    assert_eq!(started.elapsed(), COMMAND_ADMISSION_SOCKET_TIMEOUT);
    assert!(matches!(
        &error,
        CliError::RelayTransient(message) if message == "command admission timed out after 3s"
    ));
    assert!(matches!(
        instruction_rx.try_recv(),
        Ok(ConnectionInstruction::AdmitCommand { request_id, .. }) if request_id == "admit:stop-1"
    ));
}

#[test]
fn approval_card_verdicts_reach_the_broker_and_other_errors_keep_their_correlation() {
    let accepted = parse_machine_daemon_server_event(
        r#"{"type":"machine_request_notice_accepted","requestId":"machine-request-notice:req:1:pending","channelId":"c","messageId":"m-1"}"#,
    );
    assert!(matches!(
        accepted,
        Some(MachineDaemonConnectionEvent::RequestNoticeDelivery { request_id, result: Ok(message_id) })
            if request_id == "machine-request-notice:req:1:pending" && message_id == "m-1"
    ));

    let rejected = parse_machine_daemon_server_event(
        r#"{"type":"error","requestId":"machine-request-notice:req:1:pending","message":"The Machine request could not be processed. (code=runtime.authority_rejected, retryable=false, status=409)","failure":{"code":"runtime.authority_rejected","diagnosticId":"diag_1"}}"#,
    );
    assert!(matches!(
        rejected,
        Some(MachineDaemonConnectionEvent::RequestNoticeDelivery { result: Err(error), .. })
            if error.contains("status=409") && error.ends_with("(diagnosticId=diag_1)")
    ));

    let other = parse_machine_daemon_server_event(
        r#"{"type":"error","requestId":"report-7","message":"nope","failure":{"diagnosticId":"diag_2","retryable":false}}"#,
    );
    assert!(matches!(
        other,
        Some(MachineDaemonConnectionEvent::Error { message, correlation: Some(correlation), terminal_request_id: Some(req_id) })
            if message == "nope" && correlation == "requestId=report-7, diagnosticId=diag_2" && req_id == "report-7"
    ));
}
