use std::{
    collections::HashMap,
    sync::{
        Arc, Mutex, RwLock,
        atomic::{AtomicBool, AtomicU64, Ordering},
    },
    time::Duration,
};

use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use tokio::sync::{mpsc, oneshot, watch};
use tokio::time::Instant;
use tokio_tungstenite::tungstenite::Message;

use crate::backoff::Backoff;
use crate::connection_error::frame_hub_restarting;
use crate::error::{CliError, Result};
use crate::http::{self, CLIENT_COMPATIBILITY_PROTOCOL_VERSION, ClientComponent};
use crate::protocol::{HubRoutes, with_route};

const CONNECT_TIMEOUT: Duration = Duration::from_secs(15);
const INITIAL_HANDSHAKE_TIMEOUT: Duration = Duration::from_secs(15);
const INITIAL_READY_TIMEOUT: Duration = Duration::from_secs(60);
const HEARTBEAT_INTERVAL: Duration = Duration::from_secs(2);
/// Silence that makes the cheap protocol ping inconclusive, so liveness has to
/// be settled by a reply this repository actually guarantees.
const HEARTBEAT_PROBE_AFTER: Duration = Duration::from_secs(4);
/// How often the edge heartbeat is written however busy the socket is. The
/// Relay Runtime auto-answers it without waking, and the platform records when
/// it did: that timestamp is how the Hub tells a socket that vanished without a
/// close from a live idle one, so it must keep moving even while other frames
/// flow. Must equal the Hub's `MACHINE_DAEMON_EDGE_HEARTBEAT_MS`, which allows
/// three misses before it closes the connection.
const EDGE_HEARTBEAT_EVERY: Duration = Duration::from_secs(15);
/// Tells the Hub this daemon writes the edge heartbeat, so its silence counts.
pub const MACHINE_DAEMON_EDGE_HEARTBEAT_CAPABILITY: &str = "machine_daemon_edge_heartbeat_v1";
/// A written probe gets the same response budget as connection admission.
/// Four seconds mistook brief network/edge delays for a dead control socket.
const HEARTBEAT_PROBE_TIMEOUT: Duration = CONNECT_TIMEOUT;
const COMMAND_LEASE_RENEW_SOCKET_TIMEOUT: Duration = Duration::from_secs(10);
/// Hub leases a pushed command for ten seconds when this daemon advertises
/// `machine_command_admission_ack_v1`. Socket admission and its HTTP fallback
/// both have to land inside that lease, so the socket may only take a third of
/// it: waiting the full lease made every fallback arrive stale and dropped the
/// stop or kill-all it carried.
const COMMAND_ADMISSION_SOCKET_TIMEOUT: Duration = Duration::from_secs(3);
const RECONNECT_BASE: Duration = Duration::from_secs(1);
const RECONNECT_MAX: Duration = Duration::from_secs(30);
/// Bound for a single socket write. A hung send used to stall the same select
/// that runs heartbeats, so a half-open Hub link could sit silent for minutes.
const WRITE_TIMEOUT: Duration = Duration::from_secs(10);
const WRITE_QUEUE_CAPACITY: usize = 64;
/// Bound queueing separately from waiting for the Hub's response. A probe may
/// follow an in-flight write, but a backed-up writer cannot postpone recovery.
const HEARTBEAT_QUEUE_TIMEOUT: Duration = Duration::from_secs(20);

struct MachineDaemonWrite {
    frame: Message,
    probe_written: Option<oneshot::Sender<Instant>>,
}

impl From<Message> for MachineDaemonWrite {
    fn from(frame: Message) -> Self {
        Self {
            frame,
            probe_written: None,
        }
    }
}

struct MachineDaemonProbe {
    queued_at: Instant,
    written: oneshot::Receiver<Instant>,
    sent_at: Option<Instant>,
}

impl MachineDaemonProbe {
    fn queued() -> (MachineDaemonWrite, Self) {
        let (written_tx, written) = oneshot::channel();
        (
            MachineDaemonWrite {
                frame: machine_daemon_liveness_probe_frame(),
                probe_written: Some(written_tx),
            },
            Self {
                queued_at: Instant::now(),
                written,
                sent_at: None,
            },
        )
    }

    fn failure(&mut self, now: Instant) -> Option<String> {
        if self.sent_at.is_none() {
            match self.written.try_recv() {
                Ok(sent_at) => self.sent_at = Some(sent_at),
                Err(oneshot::error::TryRecvError::Empty) => {
                    return (now.duration_since(self.queued_at) >= HEARTBEAT_QUEUE_TIMEOUT).then(|| {
                        "Machine Daemon heartbeat could not be written before its queue deadline".into()
                    });
                }
                Err(oneshot::error::TryRecvError::Closed) => {
                    return Some("Machine Daemon heartbeat writer closed".into());
                }
            }
        }
        let waited = now.duration_since(self.sent_at?);
        (waited >= HEARTBEAT_PROBE_TIMEOUT).then(|| format!(
            "Machine Daemon heartbeat timed out; the Hub did not answer a liveness probe written {}s ago",
            waited.as_secs()
        ))
    }
}

fn machine_report_at_rfc3339() -> String {
    time::OffsetDateTime::now_utc()
        .format(&time::format_description::well_known::Rfc3339)
        .unwrap_or_else(|_| "1970-01-01T00:00:00Z".to_string())
}

/// A text frame comes from the Durable Object that holds this socket, or from
/// its auto-response to the edge heartbeat, which the platform only gives a
/// socket that object still holds. Protocol ping and pong are the edge alone.
/// The Hub never leaves a held socket offline in its catalog: every offline it
/// writes for a live route closes that socket, so a held socket is a session.
fn frame_proves_hub_session(message: &Message) -> bool {
    !message.is_ping() && !message.is_pong()
}

fn machine_daemon_heartbeat_frame() -> Message {
    // Cloudflare handles protocol ping/pong below the Durable Object and does
    // not wake a hibernated Relay Runtime for this liveness traffic.
    Message::Ping(Default::default())
}

/// Application-level liveness probe: the edge heartbeat. It is written every
/// [`EDGE_HEARTBEAT_EVERY`], and sooner once the cheap protocol ping has left
/// this connection silent past [`HEARTBEAT_PROBE_AFTER`].
///
/// Whether Cloudflare surfaces a protocol pong back to this client is not
/// established anywhere in this repository, so protocol-ping silence alone
/// cannot separate a dead socket from a healthy idle one. This frame always gets
/// a text answer: the Relay Runtime's auto-response, or on a Hub without one its
/// daemon port's `pong`. Silence after it is real evidence, and on a current Hub
/// it never wakes the Durable Object.
fn machine_daemon_liveness_probe_frame() -> Message {
    Message::Text(crate::agent_instance_connection::EDGE_HEARTBEAT_FRAME.into())
}

/// Write-queue slots kept free for the heartbeat, so a burst of instructions
/// cannot starve the liveness frame that keeps the connection honest.
const HEARTBEAT_WRITE_RESERVE: usize = 1;

/// Whether the connection may take its next instruction. Every instruction
/// writes at most one frame, so while this holds its write cannot find the
/// queue full. When it does not, instructions wait in their own queue until
/// the writer drains: a backlog built up while offline is backpressure, not a
/// reason to drop the connection and rebuild the same backlog (#3208).
fn machine_daemon_accepts_instruction(out_tx: &mpsc::Sender<MachineDaemonWrite>) -> bool {
    out_tx.capacity() > HEARTBEAT_WRITE_RESERVE
}

/// Queue a heartbeat unless the queue is full. A full queue means frames are
/// already on their way; a writer that is actually stuck is ended by
/// `WRITE_TIMEOUT`, not here. Returns whether the frame was queued.
fn enqueue_machine_daemon_heartbeat(
    out_tx: &mpsc::Sender<MachineDaemonWrite>,
    frame: MachineDaemonWrite,
) -> std::result::Result<bool, String> {
    match out_tx.try_send(frame) {
        Ok(()) => Ok(true),
        Err(mpsc::error::TrySendError::Full(_)) => Ok(false),
        Err(mpsc::error::TrySendError::Closed(_)) => Err("Machine Daemon writer closed".into()),
    }
}

fn enqueue_machine_daemon_write(
    out_tx: &mpsc::Sender<MachineDaemonWrite>,
    frame: Message,
) -> std::result::Result<(), String> {
    out_tx.try_send(frame.into()).map_err(|error| match error {
        mpsc::error::TrySendError::Full(_) => "Machine Daemon write queue is backed up".to_string(),
        mpsc::error::TrySendError::Closed(_) => "Machine Daemon writer closed".to_string(),
    })
}

fn enqueue_machine_daemon_request<T>(
    out_tx: &mpsc::Sender<MachineDaemonWrite>,
    request_id: String,
    message: serde_json::Value,
    reply: oneshot::Sender<std::result::Result<T, String>>,
    pending: &mut HashMap<String, oneshot::Sender<std::result::Result<T, String>>>,
) -> std::result::Result<(), String> {
    if let Err(error) =
        enqueue_machine_daemon_write(out_tx, Message::Text(message.to_string().into()))
    {
        let _ = reply.send(Err(error.clone()));
        return Err(error);
    }
    pending.insert(request_id, reply);
    Ok(())
}

fn enqueue_replied_write<T>(
    out_tx: &mpsc::Sender<MachineDaemonWrite>,
    text: String,
    reply: oneshot::Sender<std::result::Result<T, String>>,
) -> std::result::Result<oneshot::Sender<std::result::Result<T, String>>, String> {
    if let Err(error) = enqueue_machine_daemon_write(out_tx, Message::Text(text.into())) {
        let _ = reply.send(Err(error.clone()));
        return Err(error);
    }
    Ok(reply)
}

async fn run_machine_daemon_writer<Write>(
    mut write: Write,
    mut out_rx: mpsc::Receiver<MachineDaemonWrite>,
) -> std::result::Result<(), String>
where
    Write: futures_util::Sink<Message> + Unpin,
    Write::Error: std::fmt::Display,
{
    while let Some(frame) = out_rx.recv().await {
        match tokio::time::timeout(WRITE_TIMEOUT, write.send(frame.frame)).await {
            Ok(Ok(())) => {
                if let Some(written) = frame.probe_written {
                    let _ = written.send(Instant::now());
                }
            }
            Ok(Err(error)) => return Err(format!("Machine Daemon write failed: {error}")),
            Err(_) => {
                return Err(format!(
                    "Machine Daemon write timed out after {}s",
                    WRITE_TIMEOUT.as_secs()
                ));
            }
        }
    }
    let _ = tokio::time::timeout(WRITE_TIMEOUT, write.close()).await;
    Ok(())
}

async fn abort_machine_daemon_writer(writer: tokio::task::JoinHandle<()>) {
    writer.abort();
    let _ = writer.await;
}

pub(crate) fn derive_connection_url(hub_url: &str) -> String {
    crate::websocket::domain_connection_url(hub_url, "/ws/machine-daemons")
}

pub fn derive_connection_url_for_owner(hub_url: &str, owner_user_id: &str) -> String {
    crate::websocket::with_runtime_owner(derive_connection_url(hub_url), owner_user_id)
}

#[path = "machine_daemon_protocol.rs"]
mod daemon_protocol;
pub use daemon_protocol::*;

#[derive(Clone)]
struct MachineDaemonIdentity {
    display_name: String,
    machine_id: String,
    hostname: String,
    metadata: Arc<RwLock<Option<serde_json::Value>>>,
    capabilities: Vec<String>,
    activation: Arc<RwLock<Option<MachineDaemonActivationConnect>>>,
}

enum ConnectionInstruction {
    Report(MachineDaemonReport),
    ConfirmRunReport {
        report: MachineDaemonReport,
        request_id: String,
        run_id: String,
        reply: oneshot::Sender<std::result::Result<(), String>>,
    },
    AdmitCommand {
        request_id: String,
        report: MachineDaemonReport,
        reply: oneshot::Sender<std::result::Result<String, String>>,
    },
    RefreshAuthCredential {
        credential: String,
        connection_epoch: Option<u64>,
    },
    /// The owner removed this Machine; Hub refused its credential refresh.
    Retired(String),
    RenewLease {
        request_id: String,
        control_id: String,
        relay_lease: MachineDaemonCommandLease,
        reply: oneshot::Sender<std::result::Result<String, String>>,
    },
    PrepareActivation {
        request_id: String,
        transaction_id: String,
        artifact_sha256: String,
        connection_epoch: u64,
        run_set_digest: String,
        expected_run_ids: Vec<String>,
        adopted_run_ids: Vec<String>,
        natural_terminal_run_ids: Vec<String>,
        adopted_runs: Vec<MachineDaemonAdoptedRunEvidence>,
        reply: oneshot::Sender<std::result::Result<MachineDaemonActivationReceipt, String>>,
    },
    BeginActivation {
        request_id: String,
        transaction_id: String,
        transaction_nonce: String,
        artifact_sha256: String,
        connection_epoch: u64,
        reply: oneshot::Sender<std::result::Result<MachineDaemonActivationReceipt, String>>,
    },
    AdvanceActivation {
        request_id: String,
        transaction_id: String,
        artifact_sha256: String,
        connection_epoch: u64,
        phase: String,
        reply: oneshot::Sender<std::result::Result<MachineDaemonActivationReceipt, String>>,
    },
    Close,
}

/// Independent, actor-owned Machine Daemon control connection.
///
/// All socket writes are serialized by one task. Callers compose with the
/// connection through an MPSC queue and an atomic health bit; no shared socket
/// mutex or Agent Instance connection object is exposed.
pub struct MachineDaemonConnectionClient {
    instruction_tx: mpsc::UnboundedSender<ConnectionInstruction>,
    connected: Arc<AtomicBool>,
    connection_epoch: Arc<AtomicU64>,
    registry_sequence: Arc<AtomicU64>,
    pub event_rx: Option<mpsc::UnboundedReceiver<MachineDaemonConnectionEvent>>,
    task: Arc<Mutex<Option<tokio::task::JoinHandle<()>>>>,
    connection_url: String,
    enrollment_token: Arc<RwLock<String>>,
    machine_credential_rx: watch::Receiver<Option<String>>,
    activation_receipt: Arc<RwLock<Option<MachineDaemonActivationReceipt>>>,
    identity: MachineDaemonIdentity,
}

fn mark_machine_daemon_transport_offline(connected: &AtomicBool) {
    // Keep the last authenticated epoch while reconnecting. HTTP command pull
    // is allowed to use it until Hub accepts a newer connection epoch, which
    // atomically replaces the retained value. Explicit shutdown and protocol
    // upgrade rejection still clear the epoch at their call sites.
    connected.store(false, Ordering::Release);
}

impl MachineDaemonConnectionClient {
    #[allow(clippy::too_many_arguments)]
    pub fn new(
        connection_url: String,
        token: String,
        display_name: String,
        machine_id: String,
        hostname: String,
        metadata: Option<serde_json::Value>,
        capabilities: Vec<String>,
    ) -> Self {
        let (instruction_tx, _) = mpsc::unbounded_channel();
        let (_, machine_credential_rx) = watch::channel(None);
        Self {
            instruction_tx,
            connected: Arc::new(AtomicBool::new(false)),
            connection_epoch: Arc::new(AtomicU64::new(0)),
            registry_sequence: Arc::new(AtomicU64::new(0)),
            event_rx: None,
            task: Arc::new(Mutex::new(None)),
            connection_url,
            enrollment_token: Arc::new(RwLock::new(token)),
            machine_credential_rx,
            activation_receipt: Arc::new(RwLock::new(None)),
            identity: MachineDaemonIdentity {
                display_name,
                machine_id,
                hostname,
                metadata: Arc::new(RwLock::new(metadata)),
                capabilities: capabilities
                    .into_iter()
                    .map(|value| value.trim().to_string())
                    .filter(|value| !value.is_empty())
                    .collect(),
                activation: Arc::new(RwLock::new(None)),
            },
        }
    }

    pub fn set_activation(&mut self, activation: MachineDaemonActivationConnect) {
        if let Ok(mut slot) = self.identity.activation.write() {
            *slot = Some(activation);
        }
    }

    pub async fn register(&mut self) -> Result<SerializedMachineDaemon> {
        let dial = HubDial {
            connection_url: self.connection_url.clone(),
        };
        self.register_with(dial).await
    }

    async fn register_with<Dial: MachineDaemonDial>(
        &mut self,
        dial: Dial,
    ) -> Result<SerializedMachineDaemon> {
        self.disconnect();
        if let Ok(mut receipt) = self.activation_receipt.write() {
            *receipt = None;
        }
        let (instruction_tx, instruction_rx) = mpsc::unbounded_channel();
        let (event_tx, event_rx) = mpsc::unbounded_channel();
        let (machine_credential_tx, machine_credential_rx) = watch::channel(None);
        let (ready_tx, ready_rx) = oneshot::channel();
        let connected = Arc::new(AtomicBool::new(false));
        let connection_epoch = Arc::new(AtomicU64::new(0));
        let task = tokio::spawn(run_machine_daemon_connection(
            dial,
            self.enrollment_token.clone(),
            self.identity.clone(),
            instruction_rx,
            event_tx,
            ready_tx,
            connected.clone(),
            connection_epoch.clone(),
            machine_credential_tx,
            self.activation_receipt.clone(),
        ));

        match tokio::time::timeout(INITIAL_READY_TIMEOUT, ready_rx).await {
            Ok(Ok(Ok(daemon))) => {
                self.instruction_tx = instruction_tx;
                self.connected = connected;
                self.connection_epoch = connection_epoch;
                self.event_rx = Some(event_rx);
                self.machine_credential_rx = machine_credential_rx;
                if let Ok(mut slot) = self.task.lock() {
                    *slot = Some(task);
                }
                Ok(daemon)
            }
            Ok(Ok(Err(message))) => {
                task.abort();
                Err(CliError::Relay(message))
            }
            Ok(Err(_)) => {
                task.abort();
                Err(CliError::Relay(
                    "Machine Daemon connection stopped before authentication completed".into(),
                ))
            }
            Err(_) => {
                task.abort();
                Err(CliError::RelayTransient(
                    "Timed out waiting for Machine Daemon authentication".into(),
                ))
            }
        }
    }

    pub fn bind_registry_causality(
        &self,
        report: MachineDaemonReport,
    ) -> Result<MachineDaemonReport> {
        if !self.is_connected() {
            return Err(CliError::RelayTransient(
                "Machine Daemon control connection is offline".into(),
            ));
        }
        let epoch = self.connection_epoch().ok_or_else(|| {
            CliError::RelayTransient("Machine Daemon connection epoch is unavailable".into())
        })?;
        Ok(self.bind_registry_causality_at_epoch(report, epoch))
    }

    /// Bind a polled command result to the exact lease epoch that authorized its
    /// physical side effect. The socket may be offline by definition, so this
    /// cannot use `connection_epoch()`. A newer reconnect is allowed to have
    /// advanced the locally known epoch; Hub authority will fence a stale lease,
    /// while the journal retains the causally stamped result for reconciliation.
    pub fn bind_claimed_command_registry_causality(
        &self,
        report: MachineDaemonReport,
    ) -> Result<MachineDaemonReport> {
        let MachineDaemonReport::MachineSpawnResult {
            ok: true,
            relay_lease: Some(relay_lease),
            ..
        } = &report
        else {
            return Ok(report);
        };
        let known_epoch = self.claim_connection_epoch().ok_or_else(|| {
            CliError::RelayTransient("Machine Daemon claim epoch is unavailable".into())
        })?;
        if relay_lease.daemon_epoch > known_epoch {
            return Err(CliError::Relay(
                "Machine Daemon command lease is newer than the authenticated claim epoch".into(),
            ));
        }
        let claim_epoch = relay_lease.daemon_epoch;
        Ok(self.bind_registry_causality_at_epoch(report, claim_epoch))
    }

    fn bind_registry_causality_at_epoch(
        &self,
        mut report: MachineDaemonReport,
        epoch: u64,
    ) -> MachineDaemonReport {
        match &mut report {
            MachineDaemonReport::MachineRunSnapshot {
                registry_connection_epoch,
                registry_sequence,
                captured_at,
                ..
            } => {
                if registry_connection_epoch.is_none()
                    || registry_sequence.is_none()
                    || captured_at.is_none()
                {
                    let sequence = self.registry_sequence.fetch_add(1, Ordering::AcqRel) + 1;
                    *registry_connection_epoch = Some(epoch);
                    *registry_sequence = Some(sequence);
                    *captured_at = Some(machine_report_at_rfc3339());
                }
            }
            MachineDaemonReport::MachineSpawnResult {
                ok: true,
                registry_connection_epoch,
                registry_sequence,
                ..
            } if (registry_connection_epoch.is_none() || registry_sequence.is_none()) => {
                let sequence = self.registry_sequence.fetch_add(1, Ordering::AcqRel) + 1;
                *registry_connection_epoch = Some(epoch);
                *registry_sequence = Some(sequence);
            }
            _ => {}
        }
        report
    }

    pub fn send_report(&self, report: MachineDaemonReport) -> Result<()> {
        let report = self.bind_registry_causality(report)?;
        self.instruction_tx
            .send(ConnectionInstruction::Report(report))
            .map_err(|_| CliError::Relay("Machine Daemon control connection is closed".into()))
    }

    /// Cache the latest observation for reconnect and send an additive partial snapshot.
    pub fn report_harness_inventory(&self, inventory: serde_json::Value) -> Result<()> {
        {
            let mut slot = self
                .identity
                .metadata
                .write()
                .map_err(|_| CliError::Relay("Machine metadata lock is poisoned".into()))?;
            let metadata = slot.get_or_insert_with(|| serde_json::json!({}));
            metadata["harnesses"] = inventory.clone();
        }
        if !self.is_connected() {
            return Ok(());
        }
        self.send_report(MachineDaemonReport::MachineRunSnapshot {
            request_id: None,
            snapshot_complete: Some(false),
            registry_connection_epoch: None,
            registry_sequence: None,
            captured_at: None,
            machine_resources: None,
            machine_resource_history: Vec::new(),
            harness_inventory: Some(inventory),
            cli_update: None,
            runs: Vec::new(),
        })
    }

    /// Tell the Hub what this daemon's CLI update is doing (`MachineCliUpdateStatus`),
    /// stamped now. Offline, the status is dropped: a reconnect starts from fresh metadata.
    pub fn report_cli_update(&self, mut status: serde_json::Value) -> Result<()> {
        if !self.is_connected() {
            return Ok(());
        }
        status["at"] = serde_json::json!(machine_report_at_rfc3339());
        self.send_report(MachineDaemonReport::MachineRunSnapshot {
            request_id: None,
            snapshot_complete: Some(false),
            registry_connection_epoch: None,
            registry_sequence: None,
            captured_at: None,
            machine_resources: None,
            machine_resource_history: Vec::new(),
            harness_inventory: None,
            cli_update: Some(status),
            runs: Vec::new(),
        })
    }

    /// Keep terminal recovery records until Hub confirms lifecycle and lease finalization.
    /// Older Hubs omit this additive receipt: timeout must preserve the record.
    pub async fn confirm_run_report(&self, mut report: MachineDaemonReport) -> Result<()> {
        // Legacy observations without a Run id cannot own an AI lease.
        if matches!(
            &report,
            MachineDaemonReport::MachineRunExited { run_id: None, .. }
        ) {
            return self.send_report(report);
        }
        if !self.is_connected() {
            return Err(CliError::RelayTransient(
                "Machine Daemon control connection is offline".into(),
            ));
        }
        let request_id = uuid::Uuid::new_v4().to_string();
        let run_id = match &mut report {
            MachineDaemonReport::MachineRunExited {
                request_id: id,
                run_id: Some(run),
                ..
            } => {
                *id = Some(request_id.clone());
                run.clone()
            }
            _ => {
                return Err(CliError::Relay(
                    "Confirmed terminal report requires a Run id".into(),
                ));
            }
        };
        let (reply, receive) = oneshot::channel();
        self.instruction_tx
            .send(ConnectionInstruction::ConfirmRunReport {
                report,
                request_id,
                run_id,
                reply,
            })
            .map_err(|_| CliError::RelayTransient("Machine Daemon connection is closed".into()))?;
        tokio::time::timeout(Duration::from_secs(30), receive)
            .await
            .map_err(|_| {
                CliError::RelayTransient("Timed out awaiting terminal Run finalization".into())
            })?
            .map_err(|_| {
                CliError::RelayTransient("Disconnected before terminal Run finalization".into())
            })?
            .map_err(CliError::RelayTransient)
    }

    /// Persistently admit a command and wait until Authority has extended its
    /// short pre-admission lease. Callers must not execute the side effect
    /// before this acknowledgement arrives.
    pub async fn admit_command(&self, report: MachineDaemonReport) -> Result<String> {
        if !self.is_connected() {
            return Err(CliError::RelayTransient(
                "Machine Daemon control connection is offline".into(),
            ));
        }
        let request_id = match &report {
            MachineDaemonReport::MachineCommandAdmitted { request_id, .. } => request_id.clone(),
            _ => {
                return Err(CliError::Relay(
                    "Invalid Machine Daemon admission report".into(),
                ));
            }
        };
        let (reply_tx, reply_rx) = oneshot::channel();
        self.instruction_tx
            .send(ConnectionInstruction::AdmitCommand {
                request_id,
                report,
                reply: reply_tx,
            })
            .map_err(|_| CliError::Relay("Machine Daemon control connection is closed".into()))?;
        match tokio::time::timeout(COMMAND_ADMISSION_SOCKET_TIMEOUT, reply_rx).await {
            Ok(Ok(Ok(lease_until))) => Ok(lease_until),
            Ok(Ok(Err(error))) => Err(CliError::RelayTransient(error)),
            Ok(Err(_)) => Err(CliError::RelayTransient(
                "Machine Daemon command admission was cancelled".into(),
            )),
            Err(_) => Err(CliError::RelayTransient(format!(
                "command admission timed out after {}s",
                COMMAND_ADMISSION_SOCKET_TIMEOUT.as_secs(),
            ))),
        }
    }

    /// Prove the exact spawn lease on the live control socket.
    ///
    /// HTTP `/api/daemon/command-lease/renew` is the fallback when this socket
    /// cannot complete the same Authority renew.
    pub async fn renew_command_lease_over_socket(
        &self,
        control_id: &str,
        relay_lease: &MachineDaemonCommandLease,
    ) -> Result<String> {
        if !self.owns_connection_epoch(relay_lease.daemon_epoch) {
            return Err(CliError::Relay(
                "Machine Daemon command lease belongs to a stale connection epoch".into(),
            ));
        }
        if !self.is_connected() {
            return Err(CliError::RelayTransient(
                "Machine Daemon control connection is offline".into(),
            ));
        }
        let request_id = uuid::Uuid::new_v4().to_string();
        let (reply_tx, reply_rx) = oneshot::channel();
        self.instruction_tx
            .send(ConnectionInstruction::RenewLease {
                request_id,
                control_id: control_id.to_string(),
                relay_lease: relay_lease.clone(),
                reply: reply_tx,
            })
            .map_err(|_| {
                CliError::RelayTransient("Machine Daemon control connection is closed".into())
            })?;
        match tokio::time::timeout(COMMAND_LEASE_RENEW_SOCKET_TIMEOUT, reply_rx).await {
            Ok(Ok(Ok(lease_until))) => Ok(lease_until),
            Ok(Ok(Err(error))) => Err(map_socket_lease_renew_error(&error)),
            Ok(Err(_)) => Err(CliError::RelayTransient(
                "Machine Daemon lease renewal was cancelled".into(),
            )),
            Err(_) => Err(CliError::RelayTransient(format!(
                "command lease renewal timed out after {}s",
                COMMAND_LEASE_RENEW_SOCKET_TIMEOUT.as_secs(),
            ))),
        }
    }

    /// Mint the replacement Machine credential outside the socket actor, then
    /// enqueue only the bounded WebSocket write. Credential enrollment is an
    /// HTTP request and may stall on a transient proxy/TLS failure; awaiting it
    /// inside the actor would also stall heartbeats and let Hub presence expire
    /// even though the daemon process and control socket were still alive.
    pub async fn refresh_auth(&self, token: String) -> Result<()> {
        // Bind before enrollment awaits the network: this socket can be
        // replaced while the replacement credential is being minted.
        let connection_epoch = self.connection_epoch();
        *self
            .enrollment_token
            .write()
            .map_err(|_| CliError::Relay("Machine Daemon auth state poisoned".into()))? =
            token.clone();
        let enrollment = match mint_machine_daemon_credential(
            &self.connection_url,
            &token,
            &self.identity,
        )
        .await
        {
            Ok(enrollment) => enrollment,
            Err(error) => {
                if machine_retired(&error) {
                    let _ = self
                        .instruction_tx
                        .send(ConnectionInstruction::Retired(error.to_string()));
                }
                return Err(error);
            }
        };
        self.instruction_tx
            .send(ConnectionInstruction::RefreshAuthCredential {
                credential: enrollment.credential,
                connection_epoch,
            })
            .map_err(|_| CliError::Relay("Machine Daemon control connection is closed".into()))
    }

    pub fn is_connected(&self) -> bool {
        self.connected.load(Ordering::Acquire)
    }

    /// True while this daemon process owns the exact Hub-issued epoch. A
    /// transient socket outage does not surrender the epoch: HTTP pull may use
    /// it until Hub accepts a reconnect/replacement and changes the value.
    pub fn owns_connection_epoch(&self, epoch: u64) -> bool {
        epoch > 0 && self.connection_epoch.load(Ordering::Acquire) == epoch
    }

    pub fn connection_epoch(&self) -> Option<u64> {
        let epoch = self.connection_epoch.load(Ordering::Acquire);
        (epoch > 0 && self.is_connected()).then_some(epoch)
    }

    pub(crate) fn claim_connection_epoch(&self) -> Option<u64> {
        let epoch = self.connection_epoch.load(Ordering::Acquire);
        (epoch > 0).then_some(epoch)
    }

    pub fn activation_receipt(&self) -> Option<MachineDaemonActivationReceipt> {
        self.activation_receipt
            .read()
            .ok()
            .and_then(|receipt| receipt.clone())
    }

    fn activation_connection_epoch(&self) -> Result<u64> {
        self.connection_epoch().ok_or_else(|| {
            CliError::RelayTransient("Machine Daemon activation connection is offline".into())
        })
    }

    async fn send_activation_request(
        &self,
        instruction: impl FnOnce(
            String,
            oneshot::Sender<std::result::Result<MachineDaemonActivationReceipt, String>>,
        ) -> ConnectionInstruction,
    ) -> Result<MachineDaemonActivationReceipt> {
        let request_id = uuid::Uuid::new_v4().to_string();
        let (reply, receive) = oneshot::channel();
        self.instruction_tx
            .send(instruction(request_id, reply))
            .map_err(|_| {
                CliError::Relay("Machine Daemon activation connection is closed".into())
            })?;
        activation_reply(receive).await
    }

    #[allow(clippy::too_many_arguments)]
    pub async fn prepare_activation(
        &self,
        transaction_id: String,
        artifact_sha256: String,
        run_set_digest: String,
        expected_run_ids: Vec<String>,
        adopted_run_ids: Vec<String>,
        natural_terminal_run_ids: Vec<String>,
        adopted_runs: Vec<MachineDaemonAdoptedRunEvidence>,
    ) -> Result<MachineDaemonActivationReceipt> {
        let connection_epoch = self.activation_connection_epoch()?;
        self.send_activation_request(
            |request_id, reply| ConnectionInstruction::PrepareActivation {
                request_id,
                transaction_id,
                artifact_sha256,
                connection_epoch,
                run_set_digest,
                expected_run_ids,
                adopted_run_ids,
                natural_terminal_run_ids,
                adopted_runs,
                reply,
            },
        )
        .await
    }

    pub async fn begin_activation(
        &self,
        transaction_id: String,
        transaction_nonce: String,
        artifact_sha256: String,
    ) -> Result<MachineDaemonActivationReceipt> {
        let connection_epoch = self.activation_connection_epoch()?;
        self.send_activation_request(|request_id, reply| ConnectionInstruction::BeginActivation {
            request_id,
            transaction_id,
            transaction_nonce,
            artifact_sha256,
            connection_epoch,
            reply,
        })
        .await
    }

    pub async fn advance_activation(
        &self,
        transaction_id: String,
        artifact_sha256: String,
        phase: &str,
    ) -> Result<MachineDaemonActivationReceipt> {
        let connection_epoch = self.activation_connection_epoch()?;
        self.advance_activation_at_epoch(transaction_id, artifact_sha256, connection_epoch, phase)
            .await
    }

    pub async fn advance_activation_at_epoch(
        &self,
        transaction_id: String,
        artifact_sha256: String,
        connection_epoch: u64,
        phase: &str,
    ) -> Result<MachineDaemonActivationReceipt> {
        let receipt = self
            .send_activation_request(
                |request_id, reply| ConnectionInstruction::AdvanceActivation {
                    request_id,
                    transaction_id,
                    artifact_sha256,
                    connection_epoch,
                    phase: phase.to_string(),
                    reply,
                },
            )
            .await?;
        if receipt.phase == "stable_granted"
            && let Ok(mut activation) = self.identity.activation.write()
        {
            *activation = None;
        }
        Ok(receipt)
    }

    /// Returns the current short-lived Machine principal used by this actor.
    ///
    /// The Human enrollment token never leaves the connection actor. Machine
    /// control-plane HTTP callers compose with the actor through this rotated
    /// credential snapshot instead of borrowing Human session authority.
    pub fn machine_credential(&self) -> Result<String> {
        self.machine_credential_rx
            .borrow()
            .clone()
            .ok_or_else(|| {
                CliError::Auth(
                    "Machine Daemon credential is unavailable until the machine connection authenticates"
                        .into(),
                )
            })
    }

    pub async fn wait_for_machine_credential_change(&self, previous: &str) -> Result<String> {
        let mut receiver = self.machine_credential_rx.clone();
        let wait = async {
            loop {
                if let Some(current) = receiver.borrow().clone()
                    && current != previous
                {
                    return Ok(current);
                }
                receiver.changed().await.map_err(|_| {
                    CliError::Auth("Machine Daemon credential rotation stopped".into())
                })?;
            }
        };
        tokio::time::timeout(INITIAL_HANDSHAKE_TIMEOUT, wait)
            .await
            .map_err(|_| CliError::Auth("Timed out rotating Machine Daemon credential".into()))?
    }

    pub fn disconnect(&self) {
        self.connected.store(false, Ordering::Release);
        self.connection_epoch.store(0, Ordering::Release);
        let _ = self.instruction_tx.send(ConnectionInstruction::Close);
        if let Ok(mut slot) = self.task.lock()
            && let Some(task) = slot.take()
        {
            task.abort();
        }
    }
}

impl Drop for MachineDaemonConnectionClient {
    fn drop(&mut self) {
        self.disconnect();
    }
}

/// The Hub's answer to the name check and credential mint that open every
/// connection attempt. Those requests carry no bound of their own, so a reply
/// that never arrives would hold the reconnect loop for as long as the
/// operating system keeps the socket.
const ENROLLMENT_TIMEOUT: Duration = Duration::from_secs(20);
/// One dial, connect frame and handshake reply. Each step is bounded on its
/// own (15 s, 10 s, 15 s); this holds whatever a later change puts between
/// them, so no attempt can outlive it.
const DIAL_ATTEMPT_TIMEOUT: Duration = Duration::from_secs(45);

type MachineDaemonSocketError = tokio_tungstenite::tungstenite::Error;

/// How the connection actor reaches the Hub. Production dials the network; a
/// test supplies a scripted Hub so every reconnect path runs on paused time.
trait MachineDaemonDial: Send + Sync + 'static {
    type Socket: futures_util::Stream<Item = std::result::Result<Message, MachineDaemonSocketError>>
        + futures_util::Sink<Message, Error = MachineDaemonSocketError>
        + Send
        + Unpin
        + 'static;

    fn enroll(
        &self,
        enrollment_token: &str,
        identity: &MachineDaemonIdentity,
    ) -> impl std::future::Future<Output = Result<MachineDaemonCredentialResponse>> + Send;

    fn connect(
        &self,
    ) -> impl std::future::Future<
        Output = std::result::Result<Self::Socket, crate::websocket::ConnectionFailure>,
    > + Send;
}

struct HubDial {
    connection_url: String,
}

impl MachineDaemonDial for HubDial {
    type Socket = crate::websocket::ClientWebSocket;

    async fn enroll(
        &self,
        enrollment_token: &str,
        identity: &MachineDaemonIdentity,
    ) -> Result<MachineDaemonCredentialResponse> {
        // A reconnect usually follows a lost network path, and the pooled Hub
        // connections were on that path too.
        http::on_fresh_connections(mint_machine_daemon_credential(
            &self.connection_url,
            enrollment_token,
            identity,
        ))
        .await?
    }

    async fn connect(
        &self,
    ) -> std::result::Result<Self::Socket, crate::websocket::ConnectionFailure> {
        crate::websocket::connect_domain(
            &self.connection_url,
            ClientComponent::Daemon,
            CONNECT_TIMEOUT,
            "Machine Daemon connection timed out",
        )
        .await
    }
}

enum AttemptFailureKind {
    /// The network or the Hub may recover on its own.
    Transient,
    /// The Hub answered and refused this daemon.
    Refused,
    /// This CLI is too old for the Hub; another attempt repeats the refusal.
    UpgradeRequired,
}

/// Why one connection attempt did not produce a session.
struct AttemptFailure {
    reason: String,
    kind: AttemptFailureKind,
}

impl AttemptFailure {
    fn transient(reason: impl Into<String>) -> Self {
        Self {
            reason: reason.into(),
            kind: AttemptFailureKind::Transient,
        }
    }
}

type OpenedMachineDaemonSession<Socket> = (
    Socket,
    SerializedMachineDaemon,
    u64,
    Option<MachineDaemonActivationReceipt>,
);

/// Dials the Hub and authenticates one socket, each step under its own bound.
async fn open_machine_daemon_session<Dial: MachineDaemonDial>(
    dial: &Dial,
    machine_credential: &str,
    identity: &MachineDaemonIdentity,
) -> std::result::Result<OpenedMachineDaemonSession<Dial::Socket>, AttemptFailure> {
    let mut socket = dial.connect().await.map_err(|failure| AttemptFailure {
        kind: if failure.upgrade_required {
            AttemptFailureKind::UpgradeRequired
        } else if failure.transient {
            AttemptFailureKind::Transient
        } else {
            AttemptFailureKind::Refused
        },
        reason: failure.reason,
    })?;
    let connect_message = machine_daemon_connect_message(machine_credential, identity);
    match tokio::time::timeout(
        WRITE_TIMEOUT,
        socket.send(Message::Text(connect_message.to_string().into())),
    )
    .await
    {
        Ok(Ok(())) => {}
        Ok(Err(error)) => {
            return Err(AttemptFailure::transient(format!(
                "Failed to authenticate Machine Daemon: {error}"
            )));
        }
        Err(_) => {
            return Err(AttemptFailure::transient(format!(
                "Failed to authenticate Machine Daemon: write timed out after {}s",
                WRITE_TIMEOUT.as_secs()
            )));
        }
    }
    let first_text = match tokio::time::timeout(INITIAL_HANDSHAKE_TIMEOUT, socket.next()).await {
        Ok(Some(Ok(message))) => {
            message
                .into_text()
                .map(|text| text.to_string())
                .map_err(|error| {
                    AttemptFailure::transient(format!(
                        "Machine Daemon returned a non-text handshake: {error}"
                    ))
                })?
        }
        Ok(Some(Err(error))) => {
            return Err(AttemptFailure::transient(format!(
                "Machine Daemon handshake failed: {error}"
            )));
        }
        Ok(None) => {
            return Err(AttemptFailure::transient(
                "Machine Daemon connection closed before authentication completed",
            ));
        }
        Err(_) => {
            return Err(AttemptFailure::transient(format!(
                "Machine Daemon handshake timed out; the Hub did not answer the connect frame within {}s",
                INITIAL_HANDSHAKE_TIMEOUT.as_secs()
            )));
        }
    };
    match parse_machine_daemon_connected(&first_text) {
        Ok((daemon, epoch, receipt)) => Ok((socket, daemon, epoch, receipt)),
        Err(refusal) if refusal.retryable => Err(AttemptFailure::transient(format!(
            "Machine Daemon Hub briefly unavailable: {}",
            refusal.described()
        ))),
        Err(refusal) => Err(AttemptFailure {
            reason: refusal.described(),
            kind: AttemptFailureKind::Refused,
        }),
    }
}

/// Reports a failed attempt and waits out the backoff. Returns true when the
/// actor must stop: the first registration was refused, or this CLI is too old.
///
/// Before the first registration completes a transient failure is waited out
/// instead of failing it; `register`'s ready timeout bounds that. Afterwards
/// every failure is reported with its own reason, so the daemon host always
/// shows what the connection is stuck on now rather than what broke it first.
async fn after_failed_attempt(
    ready: &mut Option<oneshot::Sender<std::result::Result<SerializedMachineDaemon, String>>>,
    events: &mpsc::UnboundedSender<MachineDaemonConnectionEvent>,
    failure: AttemptFailure,
    backoff: &mut Backoff,
    offline_announced: &mut bool,
) -> bool {
    if ready.is_some() {
        if matches!(failure.kind, AttemptFailureKind::Transient) {
            crate::websocket::retry_initial_transient(&failure.reason, backoff).await;
            return false;
        }
        crate::websocket::fail_initial_ready(ready, &failure.reason);
        return true;
    }
    let reason = match failure.kind {
        AttemptFailureKind::UpgradeRequired => {
            let _ = events.send(MachineDaemonConnectionEvent::Error {
                message: failure.reason,
                correlation: None,
                terminal_request_id: None,
            });
            return true;
        }
        AttemptFailureKind::Refused => {
            format!(
                "Hub refused the Machine Daemon connection: {}",
                failure.reason
            )
        }
        AttemptFailureKind::Transient => failure.reason,
    };
    let _ = events.send(MachineDaemonConnectionEvent::Disconnected { reason });
    *offline_announced = true;
    backoff.wait().await;
    false
}

#[allow(clippy::too_many_arguments)]
async fn run_machine_daemon_connection<Dial: MachineDaemonDial>(
    dial: Dial,
    enrollment_token: Arc<RwLock<String>>,
    identity: MachineDaemonIdentity,
    mut instruction_rx: mpsc::UnboundedReceiver<ConnectionInstruction>,
    event_tx: mpsc::UnboundedSender<MachineDaemonConnectionEvent>,
    ready_tx: oneshot::Sender<std::result::Result<SerializedMachineDaemon, String>>,
    connected: Arc<AtomicBool>,
    connection_epoch: Arc<AtomicU64>,
    machine_credential_tx: watch::Sender<Option<String>>,
    activation_receipt: Arc<RwLock<Option<MachineDaemonActivationReceipt>>>,
) {
    let mut ready_tx = Some(ready_tx);
    // Whether the daemon host has been told the connection is down. Every
    // session ends with such a report, so this only stays false for a first
    // session that no failure preceded: any other session is announced as
    // restored, including a first one that followed a failed attempt.
    let mut offline_announced = false;
    let mut backoff = Backoff::new(RECONNECT_BASE, RECONNECT_MAX);

    loop {
        let current_enrollment_token = match machine_daemon_enrollment_token(&enrollment_token) {
            Ok(token) => token,
            Err(error) => {
                let reason = error.to_string();
                if let Some(sender) = ready_tx.take() {
                    let _ = sender.send(Err(reason));
                } else {
                    let _ = event_tx.send(MachineDaemonConnectionEvent::Error {
                        message: reason,
                        correlation: None,
                        terminal_request_id: None,
                    });
                }
                return;
            }
        };
        let enrolled = tokio::time::timeout(
            ENROLLMENT_TIMEOUT,
            dial.enroll(&current_enrollment_token, &identity),
        )
        .await
        .unwrap_or_else(|_| {
            Err(CliError::RelayTransient(format!(
                "the Hub did not answer within {}s",
                ENROLLMENT_TIMEOUT.as_secs()
            )))
        });
        let enrollment = match enrolled {
            Ok(value) => value,
            Err(error) => {
                let upgrade_required = matches!(&error, CliError::UpgradeRequired(_));
                let retired = machine_retired(&error);
                let reason = format!("Machine Daemon credential enrollment failed: {error}");
                if enrollment_retry_waits_out(&error, ready_tx.is_some()) {
                    crate::websocket::retry_initial_transient(&reason, &mut backoff).await;
                    continue;
                }
                if crate::websocket::fail_initial_ready(&mut ready_tx, &reason) {
                    return;
                }
                // A removed Machine stays removed until its owner logs in on
                // it again: stop this profile instead of retrying.
                if retired {
                    let _ = event_tx.send(MachineDaemonConnectionEvent::ShutdownRequested {
                        reason: Some(error.to_string()),
                    });
                    return;
                }
                if upgrade_required {
                    let _ = event_tx.send(MachineDaemonConnectionEvent::Error {
                        message: reason,
                        correlation: None,
                        terminal_request_id: None,
                    });
                    return;
                }
                let _ = event_tx.send(MachineDaemonConnectionEvent::Disconnected { reason });
                offline_announced = true;
                backoff.wait().await;
                continue;
            }
        };
        let machine_credential = enrollment.credential;
        let _ = machine_credential_tx.send(Some(machine_credential.clone()));
        // Enrollment is enough to start the daemon and its reconnect actor.
        // Command claims remain fenced until the socket handshake supplies a
        // live Hub epoch; credential issuance must not fabricate one.
        let recovering = identity
            .activation
            .read()
            .ok()
            .is_some_and(|activation| activation.is_some());
        if !recovering
            && let Some(daemon) = enrollment.daemon
            && let Some(sender) = ready_tx.take()
        {
            let _ = sender.send(Ok(daemon));
        }

        let opened = tokio::time::timeout(
            DIAL_ATTEMPT_TIMEOUT,
            open_machine_daemon_session(&dial, &machine_credential, &identity),
        )
        .await
        .unwrap_or_else(|_| {
            Err(AttemptFailure::transient(format!(
                "Machine Daemon connection attempt did not finish within {}s",
                DIAL_ATTEMPT_TIMEOUT.as_secs()
            )))
        });
        let (socket, daemon, epoch, receipt) = match opened {
            Ok(session) => session,
            Err(failure) => {
                if after_failed_attempt(
                    &mut ready_tx,
                    &event_tx,
                    failure,
                    &mut backoff,
                    &mut offline_announced,
                )
                .await
                {
                    return;
                }
                continue;
            }
        };
        let (write, mut read) = socket.split();

        connection_epoch.store(epoch, Ordering::Release);
        connected.store(true, Ordering::Release);
        if let Ok(mut slot) = activation_receipt.write() {
            *slot = receipt.clone();
        }
        if let Some(receipt) = receipt {
            let _ = event_tx.send(MachineDaemonConnectionEvent::ActivationReceipt(receipt));
        }
        // The backoff starts over only once this session proves healthy; a Hub
        // that admits the handshake and drops the socket keeps it growing.
        let connected_at = Instant::now();
        if let Some(sender) = ready_tx.take() {
            let _ = sender.send(Ok(daemon.clone()));
        } else if offline_announced {
            let _ = event_tx.send(MachineDaemonConnectionEvent::Reconnected {
                daemon: daemon.clone(),
            });
        }

        let (out_tx, out_rx) = mpsc::channel(WRITE_QUEUE_CAPACITY);
        let (fail_tx, mut fail_rx) = mpsc::channel(1);
        let mut writer = tokio::spawn(async move {
            if let Err(reason) = run_machine_daemon_writer(write, out_rx).await {
                let _ = fail_tx.send(reason).await;
            }
        });
        let mut heartbeat = tokio::time::interval(HEARTBEAT_INTERVAL);
        heartbeat.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        // A half-open socket delivers neither a close frame nor a read error, so
        // `read.next()` blocks forever and buffered writes keep succeeding. Only
        // inbound traffic proves the Hub is still there. Writes run on a dedicated
        // task so a hung send cannot stall that read/heartbeat select.
        let mut last_server_activity = Instant::now();
        let mut last_edge_heartbeat = Instant::now();
        let mut pending_probe: Option<MachineDaemonProbe> = None;
        let mut pending_renews: HashMap<
            String,
            oneshot::Sender<std::result::Result<String, String>>,
        > = HashMap::new();
        let mut pending_run_reports: PendingRunReports = HashMap::new();
        let mut pending_admissions: HashMap<
            String,
            oneshot::Sender<std::result::Result<String, String>>,
        > = HashMap::new();
        let mut pending_activations: HashMap<
            String,
            oneshot::Sender<std::result::Result<MachineDaemonActivationReceipt, String>>,
        > = HashMap::new();
        let disconnect_reason = loop {
            tokio::select! {
                writer_error = fail_rx.recv() => {
                    break writer_error.unwrap_or_else(|| "Machine Daemon writer closed".into());
                }
                instruction = instruction_rx.recv(), if machine_daemon_accepts_instruction(&out_tx) => {
                    match instruction {
                        Some(ConnectionInstruction::ConfirmRunReport { report, request_id, run_id, reply }) => {
                            let Some(reply) = join_pending_run_report(&mut pending_run_reports, &run_id, reply) else {
                                continue;
                            };
                            if pending_run_reports.len() >= MAX_PENDING_RUN_REPORTS {
                                let _ = reply.send(Err("Too many pending terminal Run reports".into()));
                                continue;
                            }
                            let text = match serde_json::to_string(&report) {
                                Ok(text) => text,
                                Err(error) => { let _ = reply.send(Err(error.to_string())); continue; }
                            };
                            let reply = match enqueue_replied_write(&out_tx, text, reply) {
                                Ok(reply) => reply,
                                Err(error) => break error,
                            };
                            pending_run_reports.insert(run_id, PendingRunReport {
                                request_id, waiters: vec![reply], acked: false,
                            });
                        }
                        Some(ConnectionInstruction::Report(report)) => {
                            // Instructions survive reconnect; observations do not. Never
                            // restamp an old snapshot as current absence evidence. The
                            // host takes a fresh full snapshot after Reconnected. Spawn
                            // results retain their causal tuple for reconciliation.
                            if matches!(&report, MachineDaemonReport::MachineRunSnapshot {
                                registry_connection_epoch: Some(captured_epoch), ..
                            } if *captured_epoch != epoch) {
                                continue;
                            }
                            let text = match serde_json::to_string(&report) {
                                Ok(value) => value,
                                Err(error) => {
                                    let _ = event_tx.send(MachineDaemonConnectionEvent::Error {
                                        message: format!("Machine Daemon report serialization failed: {error}"),
                                        correlation: None,
                                        terminal_request_id: None,
                                    });
                                    continue;
                                }
                            };
                            if let Err(error) = enqueue_machine_daemon_write(&out_tx, Message::Text(text.into())) {
                                break error;
                            }
                        }
                        Some(ConnectionInstruction::AdmitCommand { request_id, report, reply }) => {
                            let text = match serde_json::to_string(&report) {
                                Ok(value) => value,
                                Err(error) => {
                                    let _ = reply.send(Err(format!(
                                        "Machine Daemon admission serialization failed: {error}"
                                    )));
                                    continue;
                                }
                            };
                            let reply = match enqueue_replied_write(&out_tx, text, reply) {
                                Ok(reply) => reply,
                                Err(error) => break error,
                            };
                            pending_admissions.insert(request_id, reply);
                        }
                        Some(ConnectionInstruction::RenewLease {
                            request_id,
                            control_id,
                            relay_lease,
                            reply,
                        }) => {
                            let message = serde_json::json!({
                                "type": "machine_command_lease_renew",
                                "requestId": request_id,
                                "controlId": control_id,
                                "relayLease": relay_lease,
                            });
                            if let Err(error) = enqueue_machine_daemon_request(
                                &out_tx, request_id, message, reply, &mut pending_renews,
                            ) {
                                break error;
                            }
                        }
                        Some(ConnectionInstruction::PrepareActivation {
                            request_id,
                            transaction_id,
                            artifact_sha256,
                            connection_epoch,
                            run_set_digest,
                            expected_run_ids,
                            adopted_run_ids,
                            natural_terminal_run_ids,
                            adopted_runs,
                            reply,
                        }) => {
                            let message = serde_json::json!({
                                "type": "machine_activation_prepare",
                                "requestId": request_id,
                                "transactionId": transaction_id,
                                "artifactSha256": artifact_sha256,
                                "connectionEpoch": connection_epoch,
                                "runSetDigest": run_set_digest,
                                "expectedRunIds": expected_run_ids,
                                "adoptedRunIds": adopted_run_ids,
                                "naturalTerminalRunIds": natural_terminal_run_ids,
                                "adoptedRuns": adopted_runs,
                            });
                            if let Err(error) = enqueue_machine_daemon_request(
                                &out_tx, request_id, message, reply, &mut pending_activations,
                            ) {
                                break error;
                            }
                        }
                        Some(ConnectionInstruction::BeginActivation {
                            request_id,
                            transaction_id,
                            transaction_nonce,
                            artifact_sha256,
                            connection_epoch,
                            reply,
                        }) => {
                            let message = serde_json::json!({
                                "type": "machine_activation_begin",
                                "requestId": request_id,
                                "transactionId": transaction_id,
                                "transactionNonce": transaction_nonce,
                                "artifactSha256": artifact_sha256,
                                "sourceConnectionEpoch": connection_epoch,
                            });
                            if let Err(error) = enqueue_machine_daemon_request(
                                &out_tx, request_id, message, reply, &mut pending_activations,
                            ) {
                                break error;
                            }
                        }
                        Some(ConnectionInstruction::AdvanceActivation {
                            request_id,
                            transaction_id,
                            artifact_sha256,
                            connection_epoch,
                            phase,
                            reply,
                        }) => {
                            let message = serde_json::json!({
                                "type": "machine_activation_advance",
                                "requestId": request_id,
                                "transactionId": transaction_id,
                                "artifactSha256": artifact_sha256,
                                "connectionEpoch": connection_epoch,
                                "phase": phase,
                            });
                            if let Err(error) = enqueue_machine_daemon_request(
                                &out_tx, request_id, message, reply, &mut pending_activations,
                            ) {
                                break error;
                            }
                        }
                        Some(ConnectionInstruction::RefreshAuthCredential { credential, connection_epoch }) => {
                            // Reconnect enrolled its own fresh credential. A refresh
                            // queued before or during that reconnect belongs to no
                            // current socket and must not roll its HTTP cache back.
                            if connection_epoch != Some(epoch) {
                                continue;
                            }
                            let message = serde_json::json!({
                                "type": "refresh_auth",
                                "requestId": uuid::Uuid::new_v4().to_string(),
                                "token": credential.clone(),
                            });
                            if let Err(error) = enqueue_machine_daemon_write(
                                &out_tx,
                                Message::Text(message.to_string().into()),
                            ) {
                                break error;
                            }
                            let _ = machine_credential_tx.send(Some(credential));
                        }
                        Some(ConnectionInstruction::Retired(reason)) => {
                            let _ = event_tx.send(MachineDaemonConnectionEvent::ShutdownRequested {
                                reason: Some(reason),
                            });
                            connected.store(false, Ordering::Release);
                            abort_machine_daemon_writer(writer).await;
                            return;
                        }
                        Some(ConnectionInstruction::Close) | None => {
                            let unregister = serde_json::json!({
                                "type": "unregister",
                                "requestId": uuid::Uuid::new_v4().to_string(),
                            });
                            let _ = enqueue_machine_daemon_write(
                                &out_tx,
                                Message::Text(unregister.to_string().into()),
                            );
                            drop(out_tx);
                            match tokio::time::timeout(WRITE_TIMEOUT, &mut writer).await {
                                Ok(_) => {}
                                Err(_) => {
                                    writer.abort();
                                    let _ = writer.await;
                                }
                            }
                            connected.store(false, Ordering::Release);
                            connection_epoch.store(0, Ordering::Release);
                            fail_pending_requests(
                                &mut pending_renews,
                                "Machine Daemon control connection closed",
                            );
                            fail_pending_requests(
                                &mut pending_admissions,
                                "Machine Daemon control connection closed",
                            );
                            fail_pending_requests(
                                &mut pending_activations,
                                "Machine Daemon control connection closed",
                            );
                            return;
                        }
                    }
                }
                incoming = read.next() => {
                    match incoming {
                        Some(Ok(message)) => {
                            // Any frame proves the TCP path. Only a Hub frame
                            // proves the Durable Object still has this session.
                            // An edge pong must not cancel a probe that is
                            // waiting on that session.
                            last_server_activity = Instant::now();
                            if frame_proves_hub_session(&message) {
                                pending_probe = None;
                            }
                            if let Message::Close(frame) = &message
                                && http::is_upgrade_required_close(frame.as_ref())
                            {
                                connected.store(false, Ordering::Release);
                                connection_epoch.store(0, Ordering::Release);
                                let reason = frame
                                    .as_ref()
                                    .map(|frame| frame.reason.to_string())
                                    .filter(|reason| !reason.is_empty())
                                    .unwrap_or_else(|| "This xMatrix daemon must be updated before reconnecting.".into());
                                let _ = event_tx.send(MachineDaemonConnectionEvent::Error { message: reason, correlation: None, terminal_request_id: None });
                                abort_machine_daemon_writer(writer).await;
                                return;
                            }
                            if message.is_close() {
                                break "Machine Daemon connection closed by Hub".to_string();
                            }
                            if let Ok(text) = message.into_text() {
                                if resolve_pending_run_report(&mut pending_run_reports, text.as_ref()) {
                                    continue;
                                }
                                if resolve_pending_command_admission(
                                    &mut pending_admissions,
                                    text.as_ref(),
                                ) {
                                    continue;
                                }
                                if resolve_pending_lease_renew(&mut pending_renews, text.as_ref()) {
                                    continue;
                                }
                                if let Some(receipt) = resolve_pending_activation(
                                    &mut pending_activations,
                                    text.as_ref(),
                                ) {
                                    if let Ok(mut slot) = activation_receipt.write() {
                                        *slot = Some(receipt.clone());
                                    }
                                    let _ = event_tx.send(
                                        MachineDaemonConnectionEvent::ActivationReceipt(receipt),
                                    );
                                    continue;
                                }
                                if let Some(event) = parse_machine_daemon_server_event(text.as_ref())
                            {
                                if let MachineDaemonConnectionEvent::Error { message, .. } = &event
                                    && frame_hub_restarting(text.as_ref())
                                {
                                    break format!(
                                        "Machine Daemon Hub restarting: {message}"
                                    );
                                }
                                let shutdown = matches!(event, MachineDaemonConnectionEvent::ShutdownRequested { .. });
                                let _ = event_tx.send(event);
                                if shutdown {
                                    connected.store(false, Ordering::Release);
                                    abort_machine_daemon_writer(writer).await;
                                    return;
                                }
                            }
                            }
                        }
                        Some(Err(error)) => break format!("Machine Daemon read failed: {error}"),
                        None => break "Machine Daemon connection ended".to_string(),
                    }
                }
                _ = heartbeat.tick() => {
                    if let Some(probe) = pending_probe.as_mut() {
                        if let Some(reason) = probe.failure(Instant::now()) {
                            break reason;
                        }
                        continue;
                    }
                    let silence = last_server_activity.elapsed();
                    let probe = silence >= HEARTBEAT_PROBE_AFTER
                        || last_edge_heartbeat.elapsed() >= EDGE_HEARTBEAT_EVERY;
                    let (frame, queued_probe) = if probe {
                        let (frame, queued) = MachineDaemonProbe::queued();
                        (frame, Some(queued))
                    } else {
                        (machine_daemon_heartbeat_frame().into(), None)
                    };
                    match enqueue_machine_daemon_heartbeat(&out_tx, frame) {
                        Ok(true) => {
                            if queued_probe.is_some() {
                                last_edge_heartbeat = Instant::now();
                            }
                            pending_probe = queued_probe;
                        }
                        Ok(_) => {}
                        Err(error) => break format!("Machine Daemon heartbeat failed: {error}"),
                    }
                }
            }
        };

        abort_machine_daemon_writer(writer).await;
        mark_machine_daemon_transport_offline(&connected);
        fail_pending_requests(&mut pending_renews, &disconnect_reason);
        fail_pending_requests(&mut pending_admissions, &disconnect_reason);
        fail_pending_requests(&mut pending_activations, &disconnect_reason);
        let _ = event_tx.send(MachineDaemonConnectionEvent::Disconnected {
            reason: disconnect_reason,
        });
        offline_announced = true;
        backoff.reset_if_healthy(connected_at.elapsed());
        backoff.wait().await;
    }
}

/// Whether a failed credential enrollment is waited out and retried rather
/// than failing the first registration: only an outage, never the Hub's
/// refusal. Once registered, every non-terminal failure reconnects anyway.
fn enrollment_retry_waits_out(error: &CliError, initial: bool) -> bool {
    initial && error.is_transient()
}

/// A first frame that was not `machine_daemon_connected`.
#[derive(Debug)]
struct HandshakeRefusal {
    message: String,
    /// The Hub's failure code and diagnostic id, when its refusal carried them.
    cause: Option<String>,
    /// The Hub's error frame said a later attempt may succeed.
    retryable: bool,
}

impl From<String> for HandshakeRefusal {
    fn from(message: String) -> Self {
        Self {
            message,
            cause: None,
            retryable: false,
        }
    }
}

impl HandshakeRefusal {
    /// The refusal as a person reads it: the Hub's copy, then what identifies
    /// the failure on the Hub.
    fn described(&self) -> String {
        match &self.cause {
            Some(cause) => format!("{} ({cause})", self.message),
            None => self.message.clone(),
        }
    }
}

/// `code=…, diagnosticId=…` from a Hub error frame's `failure`, naming whichever
/// of the two it carries.
fn hub_failure_cause(code: Option<&str>, diagnostic_id: Option<&str>) -> Option<String> {
    let parts: Vec<String> = [("code", code), ("diagnosticId", diagnostic_id)]
        .into_iter()
        .filter_map(|(name, value)| Some(format!("{name}={}", value?)))
        .collect();
    (!parts.is_empty()).then(|| parts.join(", "))
}

fn machine_daemon_enrollment_token(source: &Arc<RwLock<String>>) -> Result<String> {
    source
        .read()
        .map(|token| token.clone())
        .map_err(|_| CliError::Relay("Machine Daemon auth state poisoned".into()))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MachineDaemonCredentialResponse {
    credential: String,
    #[serde(default)]
    daemon: Option<SerializedMachineDaemon>,
    /// Legacy Machine ids the Hub adopted (or had already adopted) into this Machine.
    #[serde(default, rename = "adoptedMachineIds")]
    adopted_machine_ids: Vec<String>,
}

fn machine_daemon_hub_url(connection_url: &str) -> Result<String> {
    let trimmed = connection_url.trim();
    let (scheme, remainder) = if let Some(value) = trimmed.strip_prefix("wss://") {
        ("https", value)
    } else if let Some(value) = trimmed.strip_prefix("ws://") {
        ("http", value)
    } else {
        return Err(CliError::Relay(
            "Machine Daemon connection URL must use ws:// or wss://".into(),
        ));
    };
    let authority = remainder
        .split(['/', '?', '#'])
        .next()
        .filter(|value| !value.is_empty())
        .ok_or_else(|| CliError::Relay("Machine Daemon connection URL has no host".into()))?;
    Ok(format!("{scheme}://{authority}"))
}

/// Hub's refusal for a Machine its owner removed; the daemon stops on it
/// instead of retrying. Matches `MACHINE_RETIRED_MESSAGE` in packages/db.
const MACHINE_RETIRED_MARKER: &str = "This Machine was removed from its owner's xMatrix account.";

fn machine_retired(error: &CliError) -> bool {
    error
        .http_message()
        .is_some_and(|message| message.contains(MACHINE_RETIRED_MARKER))
}

async fn mint_machine_daemon_credential(
    connection_url: &str,
    enrollment_token: &str,
    identity: &MachineDaemonIdentity,
) -> Result<MachineDaemonCredentialResponse> {
    let hub_url = machine_daemon_hub_url(connection_url)?;
    crate::machine_naming::require_machine_name(&hub_url, enrollment_token, &identity.machine_id)
        .await?;
    let url = with_route(&hub_url, HubRoutes::MACHINE_DAEMON_CREDENTIALS);
    // Hostname is an observation; enrollment identity is owner + machineId.
    let body = serde_json::json!({
        "machineId": identity.machine_id,
        "hostname": identity.hostname,
    });
    // Ids earlier CLIs minted in this config directory: the Hub moves their
    // records to this Machine before enrolling it. They are forgotten only once
    // the Hub names them adopted; a Hub without adoption names none.
    let legacy = crate::config::pending_legacy_machine_ids(&identity.machine_id).await;
    let response: MachineDaemonCredentialResponse = if legacy.is_empty() {
        crate::http::request_json(&url, "POST", Some(enrollment_token), Some(body)).await?
    } else {
        let mut adopting = body.clone();
        adopting["legacyMachineIds"] = serde_json::json!(legacy);
        match crate::http::request_json::<MachineDaemonCredentialResponse>(
            &url,
            "POST",
            Some(enrollment_token),
            Some(adopting),
        )
        .await
        {
            Ok(response) => {
                if let Err(error) =
                    crate::config::forget_legacy_machine_ids(&response.adopted_machine_ids).await
                {
                    eprintln!("Warning: could not forget adopted legacy Machine ids: {error}");
                }
                response
            }
            Err(error @ CliError::UpgradeRequired(_)) => return Err(error),
            Err(error) => {
                // Adoption is retried at the next mint; the daemon still starts.
                eprintln!("Warning: legacy Machine ids were not adopted: {error}");
                crate::http::request_json(&url, "POST", Some(enrollment_token), Some(body)).await?
            }
        }
    };
    if response.credential.trim().is_empty() {
        return Err(CliError::Relay(
            "Hub returned an empty Machine Daemon credential".into(),
        ));
    }
    Ok(response)
}

fn machine_daemon_connect_message(
    token: &str,
    identity: &MachineDaemonIdentity,
) -> serde_json::Value {
    let mut message = serde_json::json!({
        "type": "machine_daemon_connect",
        "requestId": uuid::Uuid::new_v4().to_string(),
        "token": token,
        "displayName": identity.display_name,
        "machineId": identity.machine_id,
        "hostname": identity.hostname,
        "clientVersion": crate::version::current(),
        "protocolVersion": CLIENT_COMPATIBILITY_PROTOCOL_VERSION,
        "capabilities": identity.capabilities,
        "machineMetadata": identity.metadata.read().ok().and_then(|slot| slot.clone()),
    });
    if identity
        .capabilities
        .iter()
        .any(|capability| capability == crate::hub_harness_registry::CAPABILITY)
        && let Some(held) = crate::hub_harness_registry::held_sha256()
    {
        message["harnessRegistrySha256"] = serde_json::json!(held);
    }
    if let Ok(activation) = identity.activation.read()
        && let Some(activation) = activation.as_ref()
    {
        message["activation"] = serde_json::json!(activation);
    }
    message
}

fn parse_machine_daemon_connected(
    text: &str,
) -> std::result::Result<
    (
        SerializedMachineDaemon,
        u64,
        Option<MachineDaemonActivationReceipt>,
    ),
    HandshakeRefusal,
> {
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct FailureVerdict {
        #[serde(default)]
        retryable: bool,
        #[serde(default)]
        code: Option<String>,
        #[serde(default)]
        diagnostic_id: Option<String>,
    }
    #[derive(Deserialize)]
    #[serde(tag = "type", rename_all = "snake_case")]
    enum Handshake {
        MachineDaemonConnected {
            daemon: SerializedMachineDaemon,
            #[serde(rename = "connectionEpoch")]
            connection_epoch: u64,
            #[serde(default)]
            activation: Option<MachineDaemonActivationReceipt>,
            /// The Hub's harness registry, sent when it differs from the
            /// one this machine holds (`hub_harness_registry`).
            #[serde(default, rename = "harnessRegistry")]
            harness_registry: Option<String>,
        },
        Error {
            message: String,
            #[serde(default)]
            failure: Option<FailureVerdict>,
        },
        ShutdownRequested {
            reason: Option<String>,
        },
    }

    match serde_json::from_str::<Handshake>(text) {
        Ok(Handshake::MachineDaemonConnected {
            daemon,
            connection_epoch,
            activation,
            harness_registry,
        }) if connection_epoch > 0 => {
            if let Some(registry) = harness_registry {
                crate::hub_harness_registry::record(&registry);
            }
            Ok((daemon, connection_epoch, activation))
        }
        Ok(Handshake::MachineDaemonConnected { .. }) => {
            Err("Invalid Machine Daemon connection epoch".to_string().into())
        }
        Ok(Handshake::Error { message, failure }) => Err(HandshakeRefusal {
            message,
            cause: failure.as_ref().and_then(|failure| {
                hub_failure_cause(failure.code.as_deref(), failure.diagnostic_id.as_deref())
            }),
            retryable: failure.is_some_and(|failure| failure.retryable),
        }),
        Ok(Handshake::ShutdownRequested { reason }) => Err(reason
            .map(|value| format!("Machine Daemon shutdown requested: {value}"))
            .unwrap_or_else(|| "Machine Daemon shutdown requested".to_string())
            .into()),
        Err(error) => Err(format!("Invalid Machine Daemon handshake: {error}").into()),
    }
}

fn map_socket_lease_renew_error(error: &str) -> CliError {
    let lower = error.to_ascii_lowercase();
    if lower.contains("stale")
        || lower.contains("not found")
        || lower.contains("does not own")
        || lower.contains("epoch")
        || lower.contains("fence")
        || lower.contains("upgrade required")
    {
        CliError::Launch(error.to_string())
    } else {
        CliError::RelayTransient(error.to_string())
    }
}

async fn activation_reply(
    receive: oneshot::Receiver<std::result::Result<MachineDaemonActivationReceipt, String>>,
) -> Result<MachineDaemonActivationReceipt> {
    match tokio::time::timeout(INITIAL_HANDSHAKE_TIMEOUT, receive).await {
        Ok(Ok(Ok(receipt))) => Ok(receipt),
        Ok(Ok(Err(error))) => Err(CliError::Relay(error)),
        Ok(Err(_)) => Err(CliError::RelayTransient(
            "Machine Daemon activation request was cancelled".into(),
        )),
        Err(_) => Err(CliError::RelayTransient(
            "Machine Daemon activation request timed out".into(),
        )),
    }
}

fn fail_pending_requests<T>(
    pending: &mut HashMap<String, oneshot::Sender<std::result::Result<T, String>>>,
    reason: &str,
) {
    for (_, reply) in pending.drain() {
        let _ = reply.send(Err(reason.to_string()));
    }
}

fn resolve_pending_activation(
    pending: &mut HashMap<
        String,
        oneshot::Sender<std::result::Result<MachineDaemonActivationReceipt, String>>,
    >,
    text: &str,
) -> Option<MachineDaemonActivationReceipt> {
    let value = serde_json::from_str::<serde_json::Value>(text).ok()?;
    let request_id = value.get("requestId")?.as_str()?;
    if !pending.contains_key(request_id) {
        return None;
    }
    match value.get("type")?.as_str()? {
        "machine_activation_receipt" => {
            let reply = pending.remove(request_id)?;
            match serde_json::from_value::<MachineDaemonActivationReceipt>(value) {
                Ok(receipt) => {
                    let _ = reply.send(Ok(receipt.clone()));
                    Some(receipt)
                }
                Err(error) => {
                    let _ = reply.send(Err(format!(
                        "Invalid Machine Daemon activation receipt: {error}"
                    )));
                    None
                }
            }
        }
        "error" => {
            let reply = pending.remove(request_id)?;
            let message = value
                .get("message")
                .and_then(serde_json::Value::as_str)
                .unwrap_or("Machine Daemon activation failed")
                .to_string();
            let _ = reply.send(Err(message));
            None
        }
        _ => None,
    }
}

fn parse_correlated_reply(text: &str) -> Option<(serde_json::Value, String)> {
    let value: serde_json::Value = serde_json::from_str(text).ok()?;
    let request_id = value.get("requestId")?.as_str()?.to_string();
    Some((value, request_id))
}

type PendingStringReplies = HashMap<String, oneshot::Sender<std::result::Result<String, String>>>;

fn resolve_pending_lease_renew(pending: &mut PendingStringReplies, text: &str) -> bool {
    let Some((value, request_id)) = parse_correlated_reply(text) else {
        return false;
    };
    let Some(kind) = value.get("type").and_then(serde_json::Value::as_str) else {
        return false;
    };

    match kind {
        "machine_command_lease_renewed" => {
            let Some(reply) = pending.remove(&request_id) else {
                return false;
            };
            let lease_until = value
                .get("leaseUntil")
                .and_then(serde_json::Value::as_str)
                .unwrap_or_default()
                .to_string();
            if lease_until.is_empty() {
                let _ = reply.send(Err("Machine Daemon lease renewal omitted leaseUntil".into()));
            } else {
                let _ = reply.send(Ok(lease_until));
            }
            true
        }
        "error" if pending.contains_key(&request_id) => {
            let reply = pending.remove(&request_id).expect("contains_key");
            let message = value
                .get("message")
                .and_then(serde_json::Value::as_str)
                .unwrap_or("Machine Daemon lease renewal failed")
                .to_string();
            let _ = reply.send(Err(message));
            true
        }
        _ => false,
    }
}

/// Terminal reports in flight on this connection, one per Run. A caller that
/// stops waiting (its 30 s bound) leaves the report in flight: sending another
/// copy of the same exit would only lengthen the queue that delayed the first
/// receipt, and a receipt that arrives late still settles the Run for the next
/// caller instead of being dropped.
type PendingRunReports = HashMap<String, PendingRunReport>;

struct PendingRunReport {
    request_id: String,
    waiters: Vec<oneshot::Sender<std::result::Result<(), String>>>,
    /// Hub acknowledged the report after every waiter had given up.
    acked: bool,
}

/// Runs, each with at most one report in flight: bounded by the Hub's live
/// Run capacity per Machine.
const MAX_PENDING_RUN_REPORTS: usize = 1024;

/// Joins `reply` to the report already in flight for `run_id`, or answers it
/// from a receipt that arrived late. Returns `reply` when a new report must be
/// sent.
fn join_pending_run_report(
    pending: &mut PendingRunReports,
    run_id: &str,
    reply: oneshot::Sender<std::result::Result<(), String>>,
) -> Option<oneshot::Sender<std::result::Result<(), String>>> {
    let Some(entry) = pending.get_mut(run_id) else {
        return Some(reply);
    };
    if entry.acked {
        pending.remove(run_id);
        let _ = reply.send(Ok(()));
        return None;
    }
    entry.waiters.retain(|waiter| !waiter.is_closed());
    entry.waiters.push(reply);
    None
}

fn resolve_pending_run_report(pending: &mut PendingRunReports, text: &str) -> bool {
    let Some((value, request_id)) = parse_correlated_reply(text) else {
        return false;
    };

    let Some(run_id) = pending
        .iter()
        .find(|(_, entry)| entry.request_id == request_id && !entry.acked)
        .map(|(run_id, _)| run_id.clone())
    else {
        return false;
    };
    let result = match value.get("type").and_then(serde_json::Value::as_str) {
        Some("machine_run_report_acked")
            if value.get("runId").and_then(serde_json::Value::as_str) == Some(run_id.as_str()) =>
        {
            Ok(())
        }
        Some("error") => Err(value
            .get("message")
            .and_then(serde_json::Value::as_str)
            .unwrap_or("Terminal Run finalization failed")
            .to_string()),
        _ => return false,
    };
    let Some(mut entry) = pending.remove(&run_id) else {
        return true;
    };
    entry.waiters.retain(|waiter| !waiter.is_closed());
    if entry.waiters.is_empty() {
        // Nobody is waiting: keep a receipt for the next caller; a failure
        // simply lets that caller send the report again.
        if result.is_ok() {
            entry.acked = true;
            pending.insert(run_id, entry);
        }
        return true;
    }
    for waiter in entry.waiters {
        let _ = waiter.send(result.clone());
    }
    true
}

fn resolve_pending_command_admission(pending: &mut PendingStringReplies, text: &str) -> bool {
    let Some((value, request_id)) = parse_correlated_reply(text) else {
        return false;
    };

    let Some(reply) = pending.remove(&request_id) else {
        return false;
    };
    if value.get("type").and_then(serde_json::Value::as_str)
        == Some("machine_command_admission_acked")
    {
        let lease_until = value
            .get("leaseUntil")
            .and_then(serde_json::Value::as_str)
            .unwrap_or_default()
            .to_string();
        let _ = if lease_until.is_empty() {
            reply.send(Err("Machine Daemon admission omitted leaseUntil".into()))
        } else {
            reply.send(Ok(lease_until))
        };
    } else {
        let message = value
            .get("message")
            .and_then(serde_json::Value::as_str)
            .unwrap_or("Machine Daemon admission failed")
            .to_string();
        let _ = reply.send(Err(message));
    }
    true
}

fn parse_machine_daemon_server_event(text: &str) -> Option<MachineDaemonConnectionEvent> {
    let value = serde_json::from_str::<serde_json::Value>(text).ok()?;
    match value.get("type")?.as_str()? {
        "machine_spawn_agent"
        | "machine_stop_agent"
        | "machine_request_resolve"
        | "machine_quota_probe"
        | "machine_harness_action"
        | "machine_text_task"
        | "machine_sleep_agent"
        | "machine_log_excerpt"
        | "machine_worktree_action"
        | "machine_recover_reply"
        | "machine_worktree_cleanup" => Some(
            match serde_json::from_value::<MachineDaemonCommand>(value) {
                Ok(command) => MachineDaemonConnectionEvent::Command(command),
                Err(error) => MachineDaemonConnectionEvent::Error {
                    message: format!("Invalid Machine Daemon command: {error}"),
                    correlation: None,
                    terminal_request_id: None,
                },
            },
        ),
        "machine_cli_update_check" => Some(
            match value
                .get("requestId")
                .and_then(serde_json::Value::as_str)
                .filter(|text| !text.is_empty() && text.len() <= 200)
            {
                Some(request_id) => MachineDaemonConnectionEvent::CliUpdateCheck {
                    request_id: request_id.to_string(),
                },
                None => MachineDaemonConnectionEvent::Error {
                    message: "Invalid CLI update check".into(),
                    correlation: None,
                    terminal_request_id: None,
                },
            },
        ),
        "machine_handoff_relay" => {
            let field = |name: &str, max: usize| {
                value
                    .get(name)
                    .and_then(serde_json::Value::as_str)
                    .filter(|text| !text.is_empty() && text.len() <= max)
                    .map(str::to_string)
            };
            Some(
                match (
                    field("transferId", 128),
                    field("pipePath", 512),
                    field("pipeToken", 256),
                ) {
                    (Some(transfer_id), Some(pipe_path), Some(pipe_token)) => {
                        MachineDaemonConnectionEvent::HandoffRelay {
                            transfer_id,
                            pipe_path,
                            pipe_token,
                        }
                    }
                    _ => MachineDaemonConnectionEvent::Error {
                        message: "Invalid handoff relay signal".into(),
                        correlation: None,
                        terminal_request_id: None,
                    },
                },
            )
        }
        "machine_cli_release" => {
            let field = |name: &str| {
                value
                    .get(name)
                    .and_then(serde_json::Value::as_str)
                    .filter(|text| !text.is_empty() && text.len() <= 64)
                    .map(str::to_string)
            };
            Some(match (field("channel"), field("version")) {
                (Some(channel), Some(version)) => {
                    MachineDaemonConnectionEvent::CliRelease { channel, version }
                }
                _ => MachineDaemonConnectionEvent::Error {
                    message: "Invalid CLI release notice".into(),
                    correlation: None,
                    terminal_request_id: None,
                },
            })
        }
        "error" => {
            let message = value
                .get("message")
                .and_then(serde_json::Value::as_str)
                .unwrap_or("Machine Daemon connection error")
                .to_string();
            let request_id = value.get("requestId").and_then(serde_json::Value::as_str);
            let diagnostic_id = value
                .pointer("/failure/diagnosticId")
                .and_then(serde_json::Value::as_str);
            let code = value
                .pointer("/failure/code")
                .and_then(serde_json::Value::as_str);
            let retryable = value
                .pointer("/failure/retryable")
                .and_then(serde_json::Value::as_bool);
            let correlation = match (request_id, diagnostic_id) {
                (None, None) => code.map(|code| format!("code={code}")),
                (request_id, diagnostic_id) => Some(format!(
                    "requestId={}, diagnosticId={}{}",
                    request_id.unwrap_or("-"),
                    diagnostic_id.unwrap_or("-"),
                    code.map(|code| format!(", code={code}"))
                        .unwrap_or_default()
                )),
            };
            Some(match request_id {
                Some(request_id)
                    if request_id.starts_with(MACHINE_REQUEST_NOTICE_REPORT_PREFIX) =>
                {
                    MachineDaemonConnectionEvent::RequestNoticeDelivery {
                        request_id: request_id.to_string(),
                        result: Err(match diagnostic_id {
                            Some(diagnostic_id) => {
                                format!("{message} (diagnosticId={diagnostic_id})")
                            }
                            None => message,
                        }),
                    }
                }
                _ => MachineDaemonConnectionEvent::Error {
                    message,
                    correlation,
                    terminal_request_id: if retryable == Some(false) {
                        request_id.map(str::to_string)
                    } else {
                        None
                    },
                },
            })
        }
        "machine_request_notice_accepted" => {
            let request_id = value.get("requestId").and_then(serde_json::Value::as_str)?;
            let message_id = value.get("messageId").and_then(serde_json::Value::as_str)?;
            Some(MachineDaemonConnectionEvent::RequestNoticeDelivery {
                request_id: request_id.to_string(),
                result: Ok(message_id.to_string()),
            })
        }
        "shutdown_requested" => Some(MachineDaemonConnectionEvent::ShutdownRequested {
            reason: value
                .get("reason")
                .and_then(serde_json::Value::as_str)
                .map(str::to_string),
        }),
        "machine_command_completion_acked" => value
            .get("controlId")
            .and_then(serde_json::Value::as_str)
            .map(
                |control_id| MachineDaemonConnectionEvent::CommandCompletionAcked {
                    control_id: control_id.to_string(),
                },
            ),
        "pong" | "auth_refreshed" | "unregistered" => None,
        _ => None,
    }
}

#[cfg(test)]
#[path = "tests/machine_daemon_reconnect.rs"]
mod reconnect_tests;

#[cfg(test)]
#[path = "tests/machine_daemon_connection.rs"]
mod tests;
