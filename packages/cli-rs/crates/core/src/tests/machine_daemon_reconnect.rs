//! The Machine Daemon reconnect loop against a scripted Hub, on paused time.
//!
//! Each test drops an established session the way a lost network path does
//! (the Hub goes silent, so only the heartbeat notices) and then fails the next
//! attempt at one step. The daemon host must be told what the connection is
//! stuck on, and the loop must reach the next session by itself.
use std::collections::VecDeque;
use std::pin::Pin;
use std::sync::atomic::AtomicUsize;
use std::task::{Context, Poll};

use super::*;

/// What the scripted Hub does with one credential enrollment.
enum Enroll {
    Answer,
    /// The request is accepted and no reply ever arrives.
    Stall,
}

/// What the scripted Hub does with one dial.
enum Dialed {
    /// Authenticates the socket and answers liveness until told to go silent.
    Session,
    /// The Hub has read the connect frame, but has not yet admitted this socket.
    SlowAdmission,
    /// Accepts the socket and never answers the connect frame.
    SilentHandshake,
    /// Answers the connect frame with a refusal it does not call retryable.
    Refuse(&'static str),
    /// The network does not reach the Hub.
    Unreachable,
    /// The dial itself never returns.
    Hang,
}

struct ScriptedSocket {
    incoming: mpsc::UnboundedReceiver<std::result::Result<Message, MachineDaemonSocketError>>,
    outgoing: mpsc::UnboundedSender<Message>,
}

impl futures_util::Stream for ScriptedSocket {
    type Item = std::result::Result<Message, MachineDaemonSocketError>;

    fn poll_next(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Option<Self::Item>> {
        self.incoming.poll_recv(cx)
    }
}

impl futures_util::Sink<Message> for ScriptedSocket {
    type Error = MachineDaemonSocketError;

    fn poll_ready(
        self: Pin<&mut Self>,
        _: &mut Context<'_>,
    ) -> Poll<std::result::Result<(), Self::Error>> {
        Poll::Ready(Ok(()))
    }

    fn start_send(self: Pin<&mut Self>, item: Message) -> std::result::Result<(), Self::Error> {
        // A half-open socket keeps accepting writes; only silence gives it away.
        let _ = self.outgoing.send(item);
        Ok(())
    }

    fn poll_flush(
        self: Pin<&mut Self>,
        _: &mut Context<'_>,
    ) -> Poll<std::result::Result<(), Self::Error>> {
        Poll::Ready(Ok(()))
    }

    fn poll_close(
        self: Pin<&mut Self>,
        _: &mut Context<'_>,
    ) -> Poll<std::result::Result<(), Self::Error>> {
        Poll::Ready(Ok(()))
    }
}

#[derive(Default)]
struct HubScript {
    enrollments: Mutex<VecDeque<Enroll>>,
    dials: Mutex<VecDeque<Dialed>>,
    /// Sessions the Hub has authenticated so far; also the connection epoch.
    sessions: AtomicUsize,
    reports: Mutex<Vec<(usize, serde_json::Value)>>,
    /// The live session answers liveness while this is false.
    silent: Arc<AtomicBool>,
}

#[derive(Clone)]
struct ScriptedHub(Arc<HubScript>);

impl ScriptedHub {
    /// A Hub that follows the scripts and then answers everything normally.
    fn new(enrollments: Vec<Enroll>, dials: Vec<Dialed>) -> Self {
        Self(Arc::new(HubScript {
            enrollments: Mutex::new(enrollments.into()),
            dials: Mutex::new(dials.into()),
            ..HubScript::default()
        }))
    }

    /// The network path under the live session is lost without a close.
    fn lose_the_network_path(&self) {
        self.0.silent.store(true, Ordering::Release);
    }

    fn sessions(&self) -> usize {
        self.0.sessions.load(Ordering::Acquire)
    }
}

fn daemon_json() -> serde_json::Value {
    serde_json::json!({
        "id": "daemon-1", "userId": "user-1", "name": "daemon", "email": "u@example.com",
        "metadata": {}, "connectedAt": "2026-10-13T00:00:00Z",
        "lastSeenAt": "2026-10-13T00:00:00Z", "status": "online",
    })
}

impl MachineDaemonDial for ScriptedHub {
    type Socket = ScriptedSocket;

    async fn enroll(
        &self,
        _enrollment_token: &str,
        _identity: &MachineDaemonIdentity,
    ) -> Result<MachineDaemonCredentialResponse> {
        let step = self.0.enrollments.lock().unwrap().pop_front();
        if matches!(step, Some(Enroll::Stall)) {
            std::future::pending::<()>().await;
        }
        Ok(MachineDaemonCredentialResponse {
            credential: "machine-credential".into(),
            daemon: Some(serde_json::from_value(daemon_json()).unwrap()),
            adopted_machine_ids: Vec::new(),
        })
    }

    async fn connect(
        &self,
    ) -> std::result::Result<Self::Socket, crate::websocket::ConnectionFailure> {
        let step = self
            .0
            .dials
            .lock()
            .unwrap()
            .pop_front()
            .unwrap_or(Dialed::Session);
        if matches!(step, Dialed::Hang) {
            std::future::pending::<()>().await;
        }
        if matches!(step, Dialed::Unreachable) {
            return Err(crate::websocket::ConnectionFailure {
                reason: "Machine Daemon connection timed out".into(),
                upgrade_required: false,
                transient: true,
            });
        }
        let (incoming_tx, incoming) = mpsc::unbounded_channel();
        let (outgoing, mut outgoing_rx) = mpsc::unbounded_channel::<Message>();
        let hub = self.0.clone();
        hub.silent.store(false, Ordering::Release);
        tokio::spawn(async move {
            // The first frame is the connect frame.
            if outgoing_rx.recv().await.is_none() {
                return;
            }
            match step {
                Dialed::SlowAdmission => tokio::time::sleep(Duration::from_secs(5)).await,
                Dialed::SilentHandshake => {
                    // Hold the socket open and say nothing.
                    while outgoing_rx.recv().await.is_some() {}
                    drop(incoming_tx);
                    return;
                }
                Dialed::Refuse(message) => {
                    let _ = incoming_tx.send(Ok(Message::Text(
                        serde_json::json!({
                            "type": "error",
                            "message": message,
                            "failure": {
                                "code": "runtime.session_failed",
                                "diagnosticId": "diag_1",
                                "retryable": false,
                            },
                        })
                        .to_string()
                        .into(),
                    )));
                    while outgoing_rx.recv().await.is_some() {}
                    return;
                }
                _ => {}
            }
            let epoch = hub.sessions.fetch_add(1, Ordering::AcqRel) + 1;
            let _ = incoming_tx.send(Ok(Message::Text(
                serde_json::json!({
                    "type": "machine_daemon_connected",
                    "daemon": daemon_json(),
                    "connectionEpoch": epoch,
                })
                .to_string()
                .into(),
            )));
            while let Some(frame) = outgoing_rx.recv().await {
                if hub.silent.load(Ordering::Acquire) {
                    continue;
                }
                match frame {
                    Message::Ping(payload) => {
                        let _ = incoming_tx.send(Ok(Message::Pong(payload)));
                    }
                    Message::Text(text) => {
                        let value: serde_json::Value = serde_json::from_str(&text).unwrap();
                        if value["type"] != "ping" {
                            hub.reports.lock().unwrap().push((epoch, value));
                        }
                        let _ = incoming_tx
                            .send(Ok(Message::Text(r#"{"type":"pong"}"#.to_string().into())));
                    }
                    _ => {}
                }
            }
        });
        Ok(ScriptedSocket { incoming, outgoing })
    }
}

fn client() -> MachineDaemonConnectionClient {
    MachineDaemonConnectionClient::new(
        "wss://example.test/ws".to_string(),
        "token".to_string(),
        "daemon".to_string(),
        "machine-1".to_string(),
        "host-1".to_string(),
        None,
        Vec::new(),
    )
}

/// Registers against `hub` and waits for the first session.
async fn connected_client(
    hub: &ScriptedHub,
) -> (
    MachineDaemonConnectionClient,
    mpsc::UnboundedReceiver<MachineDaemonConnectionEvent>,
) {
    let mut client = client();
    client.register_with(hub.clone()).await.expect("registered");
    let mut events = client.event_rx.take().expect("event stream");
    assert_connected(next_event(&mut events).await);
    assert!(client.is_connected());
    (client, events)
}

/// The next connection event, or a failure once the loop has plainly stopped.
async fn next_event(
    events: &mut mpsc::UnboundedReceiver<MachineDaemonConnectionEvent>,
) -> MachineDaemonConnectionEvent {
    // Twenty minutes of silence is past every bound in the loop, including the
    // operating system's own fifteen-minute retransmission timeout.
    tokio::time::timeout(Duration::from_secs(20 * 60), events.recv())
        .await
        .expect("the reconnect loop reports within twenty minutes")
        .expect("the connection actor is alive")
}

fn disconnected(event: MachineDaemonConnectionEvent) -> String {
    match event {
        MachineDaemonConnectionEvent::Disconnected { reason } => reason,
        other => panic!("expected a disconnect, got {other:?}"),
    }
}

fn assert_connected(event: MachineDaemonConnectionEvent) {
    assert!(
        matches!(event, MachineDaemonConnectionEvent::Connected { .. }),
        "expected a connection, got {event:?}"
    );
}

/// Connects to `hub`, loses the session's network path, and expects the
/// heartbeat to notice, the next attempt to fail for `reason`, and the attempt
/// after that to connect.
async fn recovers_after_one_failed_attempt(
    hub: &ScriptedHub,
    reason: &str,
) -> MachineDaemonConnectionClient {
    let (client, mut events) = connected_client(hub).await;
    hub.lose_the_network_path();
    assert!(disconnected(next_event(&mut events).await).contains("heartbeat timed out"));
    assert_eq!(disconnected(next_event(&mut events).await), reason);
    assert_connected(next_event(&mut events).await);
    assert!(client.is_connected(), "{reason}");
    client
}

// A stop or restart can cancel registration during an outage. A detached
// enrollment must never acquire a new epoch behind the replacement's back.
#[tokio::test(start_paused = true)]
async fn cancelled_enrollment_cannot_reconnect_after_shutdown() {
    let hub = ScriptedHub::new(vec![Enroll::Stall], Vec::new());
    let mut client = client();
    assert!(
        tokio::time::timeout(Duration::from_secs(1), client.register_with(hub.clone()))
            .await
            .is_err()
    );
    drop(client);
    tokio::time::sleep(Duration::from_secs(90)).await;
    assert_eq!(hub.sessions(), 0);
}

// The first inventory probe can finish between sending the connect frame
// and receiving its reply. The host needs a signal to start discovery on a
// usable socket even when there was never a disconnect.
#[tokio::test(start_paused = true)]
async fn first_admission_wakes_discovery_and_the_connection_stays_up() {
    let hub = ScriptedHub::new(vec![Enroll::Stall], vec![Dialed::SlowAdmission]);
    let mut client = client();
    client.register_with(hub.clone()).await.unwrap();
    let mut events = client.event_rx.take().unwrap();
    assert_eq!(client.connection_epoch(), None);
    assert!(
        tokio::time::timeout(Duration::from_secs(1), events.recv())
            .await
            .is_err()
    );
    let admitted = tokio::time::timeout(Duration::from_secs(10), events.recv())
        .await
        .expect("first authenticated connection wakes the host")
        .unwrap();
    assert_connected(admitted);
    assert_eq!(client.connection_epoch(), Some(1));
    let inventory = serde_json::json!({"schemaVersion":1, "capturedAt":"2026-12-01T00:00:00Z",
        "items":[{"id":"codex","installed":true,"probeStatus":"ok","login":"signed_in"}]});
    client.report_harness_inventory(inventory.clone()).unwrap();
    tokio::time::sleep(Duration::from_secs(180)).await;
    assert_eq!(hub.sessions(), 1);
    assert!(client.is_connected());
    assert!(events.try_recv().is_err());
    let reports = hub.0.reports.lock().unwrap();
    assert_eq!(reports.len(), 1);
    assert_eq!(reports[0].1["harnessInventory"], inventory);
    assert_eq!(reports[0].1["registryConnectionEpoch"], 1);
}

#[tokio::test(start_paused = true)]
async fn a_credential_reply_that_never_arrives_does_not_hold_the_reconnect_loop() {
    // The first enrollment registers the daemon; the one that follows the lost
    // session is written onto a dead connection and never answered.
    let hub = ScriptedHub::new(vec![Enroll::Answer, Enroll::Stall], Vec::new());
    let started = Instant::now();
    let client = recovers_after_one_failed_attempt(
        &hub,
        "Machine Daemon credential enrollment failed: the Hub did not answer within 20s",
    )
    .await;
    assert_eq!(client.connection_epoch(), Some(2));
    // Heartbeat detection, one enrollment bound and one backoff: about a
    // minute, where the unbounded request used to wait on the socket itself.
    assert!(
        started.elapsed() < Duration::from_secs(90),
        "{:?}",
        started.elapsed()
    );
}

#[tokio::test(start_paused = true)]
async fn every_failed_dial_step_is_reported_with_its_reason_and_retried() {
    let steps = [
        // Used to back off in silence, leaving the host on the heartbeat
        // reason for as long as the handshake kept timing out.
        (
            Dialed::SilentHandshake,
            "Machine Daemon handshake timed out; the Hub did not answer the connect frame within 15s",
        ),
        // Used to raise an error without changing the reported state.
        (
            Dialed::Refuse("The Hub could not complete this Machine Daemon connect"),
            "Hub refused the Machine Daemon connection: The Hub could not complete this Machine Daemon connect (code=runtime.session_failed, diagnosticId=diag_1)",
        ),
        // No step bound covers a dial that never returns; the attempt bound does.
        (
            Dialed::Hang,
            "Machine Daemon connection attempt did not finish within 45s",
        ),
    ];
    for (step, reason) in steps {
        let hub = ScriptedHub::new(Vec::new(), vec![Dialed::Session, step]);
        recovers_after_one_failed_attempt(&hub, reason).await;
    }
}

#[tokio::test(start_paused = true)]
async fn a_first_session_that_follows_a_failed_dial_is_announced_as_restored() {
    // Enrollment starts the host, but it must see the failed dial before
    // the first successful connection.
    let hub = ScriptedHub::new(Vec::new(), vec![Dialed::Unreachable]);
    let mut client = client();
    client.register_with(hub.clone()).await.expect("registered");
    let mut events = client.event_rx.take().expect("event stream");

    assert_eq!(
        disconnected(next_event(&mut events).await),
        "Machine Daemon connection timed out"
    );
    // Without this the host stayed on `reconnecting` while connected.
    assert_connected(next_event(&mut events).await);
    assert!(client.is_connected());
    assert_eq!(hub.sessions(), 1);
}

#[tokio::test(start_paused = true)]
async fn an_outage_of_any_length_ends_with_the_next_session() {
    // Twelve failed attempts across every step, then the Hub is back.
    let dials = (0..4).flat_map(|_| {
        [
            Dialed::Unreachable,
            Dialed::SilentHandshake,
            Dialed::Refuse("refused"),
        ]
    });
    let hub = ScriptedHub::new(
        Vec::new(),
        std::iter::once(Dialed::Session).chain(dials).collect(),
    );
    let (client, mut events) = connected_client(&hub).await;

    hub.lose_the_network_path();
    let mut reported = 0;
    loop {
        match next_event(&mut events).await {
            MachineDaemonConnectionEvent::Disconnected { .. } => reported += 1,
            MachineDaemonConnectionEvent::Connected { .. } => break,
            other => panic!("unexpected event {other:?}"),
        }
    }
    // The lost session and each failed attempt were all reported.
    assert_eq!(reported, 13);
    assert!(client.is_connected());
    assert_eq!(hub.sessions(), 2);
}

// The Hub fence is already covered at its port. This exercises the missing
// sender boundary: an observation queued at epoch 1 must never reach epoch 2,
// where even an empty full snapshot could terminalize a newly admitted Run.
#[tokio::test(start_paused = true)]
async fn reconnect_discards_queued_snapshots_without_rebinding_effect_results() {
    let hub = ScriptedHub::new(Vec::new(), Vec::new());
    let (client, mut events) = connected_client(&hub).await;
    let snapshots = || {
        [false, true].map(|complete| {
            client
                .bind_registry_causality(
                    serde_json::from_value(serde_json::json!({
                        "type": "machine_run_snapshot", "snapshotComplete": complete, "runs": [],
                    }))
                    .unwrap(),
                )
                .unwrap()
        })
    };
    let old_snapshots = snapshots();
    let spawn: MachineDaemonReport = serde_json::from_value(serde_json::json!({
        "type": "machine_spawn_result", "requestId": "spawn-before-reconnect",
        "machineId": "machine-1", "canonicalCwd": "/workspace", "channelId": "channel-1",
        "agentName": "agent-1", "ok": true,
        "registryConnectionEpoch": 1, "registrySequence": 3,
    }))
    .unwrap();
    hub.lose_the_network_path();
    assert!(disconnected(next_event(&mut events).await).contains("heartbeat timed out"));
    // The actor is now in backoff. These instructions were already stamped by
    // their producer; its queue survives the socket that stamped them.
    for report in old_snapshots {
        client
            .instruction_tx
            .send(ConnectionInstruction::Report(report))
            .unwrap();
    }
    client
        .instruction_tx
        .send(ConnectionInstruction::Report(spawn.clone()))
        .unwrap();
    assert_connected(next_event(&mut events).await);
    assert_eq!(client.connection_epoch(), Some(2));
    let fresh = snapshots();
    for report in &fresh {
        client.send_report(report.clone()).unwrap();
    }
    tokio::time::timeout(Duration::from_secs(1), async {
        loop {
            if hub
                .0
                .reports
                .lock()
                .unwrap()
                .last()
                .is_some_and(|(_, value)| {
                    value["registryConnectionEpoch"] == 2 && value["snapshotComplete"] == true
                })
            {
                break;
            }
            tokio::time::sleep(Duration::from_millis(1)).await;
        }
    })
    .await
    .expect("current snapshots and the durable spawn result reach the new socket");
    let reports = hub.0.reports.lock().unwrap().clone();
    assert_eq!(
        reports,
        vec![
            (2, serde_json::to_value(spawn).unwrap()),
            (2, serde_json::to_value(&fresh[0]).unwrap()),
            (2, serde_json::to_value(&fresh[1]).unwrap()),
        ],
        "old full and partial snapshots are discarded; current evidence and historical effects are unchanged"
    );
}

// A refresh can finish minting while its socket is offline. Reconnect already
// enrolled a fresh credential, so draining that queued refresh must never roll
// the socket or HTTP credential cache back to the previous connection's token.
#[tokio::test(start_paused = true)]
async fn reconnect_discards_old_auth_refreshes_and_keeps_current_refreshes() {
    let hub = ScriptedHub::new(Vec::new(), Vec::new());
    let (client, mut events) = connected_client(&hub).await;
    hub.lose_the_network_path();
    assert!(disconnected(next_event(&mut events).await).contains("heartbeat timed out"));
    client
        .instruction_tx
        .send(ConnectionInstruction::RefreshAuthCredential {
            credential: "old-credential".into(),
            connection_epoch: Some(1),
        })
        .unwrap();
    client
        .instruction_tx
        .send(ConnectionInstruction::RefreshAuthCredential {
            credential: "offline-credential".into(),
            connection_epoch: None,
        })
        .unwrap();
    assert_connected(next_event(&mut events).await);
    // An enrollment that began before reconnect can also finish afterwards.
    client
        .instruction_tx
        .send(ConnectionInstruction::RefreshAuthCredential {
            credential: "late-old-credential".into(),
            connection_epoch: Some(1),
        })
        .unwrap();
    client
        .instruction_tx
        .send(ConnectionInstruction::RefreshAuthCredential {
            credential: "current-credential".into(),
            connection_epoch: Some(2),
        })
        .unwrap();
    tokio::time::timeout(Duration::from_secs(1), async {
        loop {
            if hub
                .0
                .reports
                .lock()
                .unwrap()
                .last()
                .is_some_and(|(_, value)| {
                    value["type"] == "refresh_auth" && value["token"] == "current-credential"
                })
            {
                break;
            }
            tokio::time::sleep(Duration::from_millis(1)).await;
        }
    })
    .await
    .expect("the current connection's refresh reaches the Hub");
    let reports = hub.0.reports.lock().unwrap();
    assert_eq!(
        reports.len(),
        1,
        "a refresh from the old connection is discarded"
    );
    assert_eq!(reports[0].0, 2);
    assert_eq!(reports[0].1["token"], "current-credential");
    assert_eq!(client.machine_credential().unwrap(), "current-credential");
}
