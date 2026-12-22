//! Machine Daemon reconnect loop against a scripted Hub on paused time.
use std::collections::VecDeque;
use std::pin::Pin;
use std::sync::Mutex;
use std::sync::atomic::AtomicUsize;
use std::task::{Context, Poll};

use serde_json::{Value, json};

use super::{MachineDaemonConnectionEvent as Ev, *};

enum Enroll {
    Answer,
    Stall,
}

enum Dialed {
    Session,
    SlowAdmission,
    SilentHandshake,
    Refuse(&'static str),
    Unreachable,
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
    sessions: AtomicUsize,
    reports: Mutex<Vec<(usize, Value)>>,
    silent: Arc<AtomicBool>,
}

#[derive(Clone)]
struct ScriptedHub(Arc<HubScript>);

impl ScriptedHub {
    fn new(enrollments: Vec<Enroll>, dials: Vec<Dialed>) -> Self {
        Self(Arc::new(HubScript {
            enrollments: Mutex::new(enrollments.into()),
            dials: Mutex::new(dials.into()),
            ..HubScript::default()
        }))
    }
    fn lose_network(&self) {
        self.0.silent.store(true, Ordering::Release);
    }
    fn sessions(&self) -> usize {
        self.0.sessions.load(Ordering::Acquire)
    }
    async fn wait_for_report(&self, pred: impl Fn(&Value) -> bool) {
        tokio::time::timeout(Duration::from_secs(1), async {
            while !self
                .0
                .reports
                .lock()
                .unwrap()
                .last()
                .is_some_and(|(_, v)| pred(v))
            {
                tokio::time::sleep(Duration::from_millis(1)).await;
            }
        })
        .await
        .expect("expected report");
    }
}

fn daemon_json() -> Value {
    json!({"id":"daemon-1","userId":"user-1","name":"daemon","email":"u@example.com","metadata":{},"connectedAt":"2026-10-13T00:00:00Z","lastSeenAt":"2026-10-13T00:00:00Z","status":"online"})
}

impl MachineDaemonDial for ScriptedHub {
    type Socket = ScriptedSocket;

    async fn enroll(
        &self,
        _: &str,
        _: &MachineDaemonIdentity,
    ) -> Result<MachineDaemonCredentialResponse> {
        if matches!(
            self.0.enrollments.lock().unwrap().pop_front(),
            Some(Enroll::Stall)
        ) {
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
        let (in_tx, incoming) = mpsc::unbounded_channel();
        let (outgoing, mut out_rx) = mpsc::unbounded_channel::<Message>();
        let hub = self.0.clone();
        hub.silent.store(false, Ordering::Release);
        tokio::spawn(async move {
            if out_rx.recv().await.is_none() {
                return;
            }
            match step {
                Dialed::SlowAdmission => tokio::time::sleep(Duration::from_secs(5)).await,
                Dialed::SilentHandshake => {
                    while out_rx.recv().await.is_some() {}
                    return;
                }
                Dialed::Refuse(msg) => {
                    let frame = json!({"type":"error","message":msg,"failure":{"code":"runtime.session_failed","diagnosticId":"diag_1","retryable":false}});
                    let _ = in_tx.send(Ok(Message::Text(frame.to_string().into())));
                    while out_rx.recv().await.is_some() {}
                    return;
                }
                _ => {}
            }
            let epoch = hub.sessions.fetch_add(1, Ordering::AcqRel) + 1;
            let conn = json!({"type":"machine_daemon_connected","daemon":daemon_json(),"connectionEpoch":epoch});
            let _ = in_tx.send(Ok(Message::Text(conn.to_string().into())));
            while let Some(frame) = out_rx.recv().await {
                if hub.silent.load(Ordering::Acquire) {
                    continue;
                }
                match frame {
                    Message::Ping(p) => {
                        let _ = in_tx.send(Ok(Message::Pong(p)));
                    }
                    Message::Text(t) => {
                        let v: Value = serde_json::from_str(&t).unwrap();
                        if v["type"] != "ping" {
                            hub.reports.lock().unwrap().push((epoch, v));
                        }
                        let _ = in_tx.send(Ok(Message::Text(r#"{"type":"pong"}"#.into())));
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
        "wss://example.test/ws".into(),
        "token".into(),
        "daemon".into(),
        "machine-1".into(),
        "host-1".into(),
        None,
        Vec::new(),
    )
}

async fn next_ev(ev: &mut mpsc::UnboundedReceiver<Ev>) -> Ev {
    tokio::time::timeout(Duration::from_secs(20 * 60), ev.recv())
        .await
        .unwrap()
        .unwrap()
}

fn disc(ev: Ev) -> String {
    match ev {
        Ev::Disconnected { reason } => reason,
        other => panic!("expected disconnect, got {other:?}"),
    }
}

fn assert_conn(ev: Ev) {
    assert!(matches!(ev, Ev::Connected { .. }), "got {ev:?}");
}

async fn connected(
    hub: &ScriptedHub,
) -> (MachineDaemonConnectionClient, mpsc::UnboundedReceiver<Ev>) {
    let mut c = client();
    c.register_with(hub.clone()).await.unwrap();
    let mut ev = c.event_rx.take().unwrap();
    assert_conn(next_ev(&mut ev).await);
    assert!(c.is_connected());
    (c, ev)
}

async fn recover_after_fail(hub: &ScriptedHub, reason: &str) -> MachineDaemonConnectionClient {
    let (c, mut ev) = connected(hub).await;
    hub.lose_network();
    assert!(disc(next_ev(&mut ev).await).contains("heartbeat timed out"));
    assert_eq!(disc(next_ev(&mut ev).await), reason);
    assert_conn(next_ev(&mut ev).await);
    assert!(c.is_connected(), "{reason}");
    c
}

#[tokio::test(start_paused = true)]
async fn cancelled_enrollment_and_slow_first_admission() {
    let hub = ScriptedHub::new(vec![Enroll::Stall], Vec::new());
    let mut c = client();
    assert!(
        tokio::time::timeout(Duration::from_secs(1), c.register_with(hub.clone()))
            .await
            .is_err()
    );
    drop(c);
    tokio::time::sleep(Duration::from_secs(90)).await;
    assert_eq!(hub.sessions(), 0);

    let hub = ScriptedHub::new(vec![Enroll::Stall], vec![Dialed::SlowAdmission]);
    let mut c = client();
    c.register_with(hub.clone()).await.unwrap();
    let mut ev = c.event_rx.take().unwrap();
    assert_eq!(c.connection_epoch(), None);
    assert!(
        tokio::time::timeout(Duration::from_secs(1), ev.recv())
            .await
            .is_err()
    );
    assert_conn(
        tokio::time::timeout(Duration::from_secs(10), ev.recv())
            .await
            .unwrap()
            .unwrap(),
    );
    assert_eq!(c.connection_epoch(), Some(1));
    let inv = json!({"schemaVersion":1,"capturedAt":"2026-12-01T00:00:00Z","items":[{"id":"codex","installed":true,"probeStatus":"ok","login":"signed_in"}]});
    c.report_harness_inventory(inv.clone()).unwrap();
    tokio::time::sleep(Duration::from_secs(180)).await;
    assert!(c.is_connected() && hub.sessions() == 1 && ev.try_recv().is_err());
    let reports = hub.0.reports.lock().unwrap();
    assert_eq!(reports.len(), 1);
    assert_eq!(
        (
            &reports[0].1["harnessInventory"],
            &reports[0].1["registryConnectionEpoch"]
        ),
        (&inv, &json!(1))
    );
}

#[tokio::test(start_paused = true)]
async fn failed_enrollment_dial_steps_initial_dial_and_long_outage_recover() {
    let hub = ScriptedHub::new(vec![Enroll::Answer, Enroll::Stall], Vec::new());
    let started = Instant::now();
    let c = recover_after_fail(
        &hub,
        "Machine Daemon credential enrollment failed: the Hub did not answer within 20s",
    )
    .await;
    assert!(c.connection_epoch() == Some(2) && started.elapsed() < Duration::from_secs(90));

    for (step, reason) in [
        (
            Dialed::SilentHandshake,
            "Machine Daemon handshake timed out; the Hub did not answer the connect frame within 15s",
        ),
        (
            Dialed::Refuse("The Hub could not complete this Machine Daemon connect"),
            "Hub refused the Machine Daemon connection: The Hub could not complete this Machine Daemon connect (code=runtime.session_failed, diagnosticId=diag_1)",
        ),
        (
            Dialed::Hang,
            "Machine Daemon connection attempt did not finish within 45s",
        ),
    ] {
        let hub = ScriptedHub::new(Vec::new(), vec![Dialed::Session, step]);
        recover_after_fail(&hub, reason).await;
    }

    let hub = ScriptedHub::new(Vec::new(), vec![Dialed::Unreachable]);
    let mut c = client();
    c.register_with(hub.clone()).await.unwrap();
    let mut ev = c.event_rx.take().unwrap();
    assert_eq!(
        disc(next_ev(&mut ev).await),
        "Machine Daemon connection timed out"
    );
    assert_conn(next_ev(&mut ev).await);
    assert!(c.is_connected() && hub.sessions() == 1);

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
    let (c, mut ev) = connected(&hub).await;
    hub.lose_network();
    let mut reported = 0;
    loop {
        match next_ev(&mut ev).await {
            Ev::Disconnected { .. } => reported += 1,
            Ev::Connected { .. } => break,
            other => panic!("unexpected {other:?}"),
        }
    }
    assert!(reported == 13 && c.is_connected() && hub.sessions() == 2);
}

#[tokio::test(start_paused = true)]
async fn reconnect_discards_stale_snapshots_and_old_auth_refreshes() {
    let hub = ScriptedHub::new(Vec::new(), Vec::new());
    let (c, mut ev) = connected(&hub).await;
    let snaps = || {
        [false, true].map(|complete| {
            let rep = serde_json::from_value(
                json!({"type":"machine_run_snapshot","snapshotComplete":complete,"runs":[]}),
            )
            .unwrap();
            c.bind_registry_causality(rep).unwrap()
        })
    };
    let old = snaps();
    let spawn: MachineDaemonReport = serde_json::from_value(json!({"type":"machine_spawn_result","requestId":"spawn-before-reconnect","machineId":"machine-1","canonicalCwd":"/workspace","channelId":"channel-1","agentName":"agent-1","ok":true,"registryConnectionEpoch":1,"registrySequence":3})).unwrap();
    hub.lose_network();
    assert!(disc(next_ev(&mut ev).await).contains("heartbeat timed out"));
    for r in old {
        c.instruction_tx
            .send(ConnectionInstruction::Report(r))
            .unwrap();
    }
    c.instruction_tx
        .send(ConnectionInstruction::Report(spawn.clone()))
        .unwrap();
    assert_conn(next_ev(&mut ev).await);
    assert_eq!(c.connection_epoch(), Some(2));
    let fresh = snaps();
    for r in &fresh {
        c.send_report(r.clone()).unwrap();
    }
    hub.wait_for_report(|v| v["registryConnectionEpoch"] == 2 && v["snapshotComplete"] == true)
        .await;
    let want: Vec<_> = [&spawn, &fresh[0], &fresh[1]]
        .into_iter()
        .map(|r| (2, serde_json::to_value(r).unwrap()))
        .collect();
    assert_eq!(*hub.0.reports.lock().unwrap(), want);

    let hub = ScriptedHub::new(Vec::new(), Vec::new());
    let (c, mut ev) = connected(&hub).await;
    hub.lose_network();
    assert!(disc(next_ev(&mut ev).await).contains("heartbeat timed out"));
    let send_auth = |cred: &str, epoch: Option<u64>| {
        c.instruction_tx
            .send(ConnectionInstruction::RefreshAuthCredential {
                credential: cred.into(),
                connection_epoch: epoch,
            })
            .unwrap();
    };
    send_auth("old-credential", Some(1));
    send_auth("offline-credential", None);
    assert_conn(next_ev(&mut ev).await);
    send_auth("late-old-credential", Some(1));
    send_auth("current-credential", Some(2));
    hub.wait_for_report(|v| v["type"] == "refresh_auth" && v["token"] == "current-credential")
        .await;
    let reports = hub.0.reports.lock().unwrap();
    assert_eq!((reports.len(), reports[0].0), (1, 2));
    assert_eq!(reports[0].1["token"], "current-credential");
    assert_eq!(c.machine_credential().unwrap(), "current-credential");
}
