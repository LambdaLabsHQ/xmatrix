//! Peer-to-peer, end-to-end encrypted (E2EE) handoff workspace packaging and
//! transfer between two xMatrix daemons.
//!
//! Privacy invariants:
//! - Source code, uncommitted diffs, untracked files, commit messages, and
//!   filenames are packed strictly into local owner-only files and streamed
//!   directly peer-to-peer with ephemeral X25519 + HKDF-SHA256 +
//!   ChaCha20-Poly1305 encryption.
//! - Zero workspace bytes ever enter Hub PostgreSQL, Hub R2, or GitHub.
//! - Direct TCP (loopback on same machine, LAN/Tailscale/public IP across
//!   machines) is tried first. Only when NAT/firewall blocks direct TCP do both
//!   peers attach to Hub's zero-storage in-memory WebSocket pipe and run the
//!   exact same E2EE protocol over it.
//! - Once the receiver verifies the archive SHA-256 and returns an encrypted
//!   ACK (or when TTL expires), the source closes its listener, drops key
//!   material from RAM, and deletes the temporary local package.

use std::collections::HashMap;
use std::io::{Read, Write};
use std::net::{IpAddr, SocketAddr, UdpSocket};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, Instant};

use base64::Engine as _;
use futures_util::{SinkExt, StreamExt};
use ring::aead::{Aad, CHACHA20_POLY1305, LessSafeKey, Nonce, UnboundKey};
use ring::agreement::{self, EphemeralPrivateKey, UnparsedPublicKey, X25519};
use ring::hkdf::{self, HKDF_SHA256};
use ring::hmac;
use ring::rand::{SecureRandom, SystemRandom};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::{Mutex as AsyncMutex, Notify};
use tokio_tungstenite::tungstenite::Message as WsMessage;
use xmatrix_cli_core::machine_daemon_connection::{
    MachineHandoffContext, MachineHandoffPackageOffer,
};

use crate::config;
use crate::runtime_private_journal::{private, write_bytes};

pub(crate) const HANDOFF_PACKAGE_FORMAT: &str = "xmatrix.handoff-package.v1";
const ARCHIVE_MAGIC: &[u8; 5] = b"XMHP\x01";
const MAX_MANIFEST_BYTES: usize = 4 * 1024 * 1024;
const MAX_PACKAGE_BYTES: u64 = 128 * 1024 * 1024;
const CHUNK_PLAINTEXT_BYTES: usize = 64 * 1024;
const MAX_WIRE_FRAME_BYTES: usize = CHUNK_PLAINTEXT_BYTES + 128;
const HANDOFF_TRANSFER_TTL: Duration = Duration::from_secs(10 * 60);
const MAX_ACTIVE_TRANSFERS: usize = 16;
const DIRECT_TCP_CONNECT_TIMEOUT: Duration = Duration::from_secs(2);
const TRANSFER_IO_TIMEOUT: Duration = Duration::from_secs(60);

const MSG_CLIENT_HELLO: u8 = 0x01;
const MSG_SERVER_HELLO: u8 = 0x02;
const MSG_DATA_CHUNK: u8 = 0x03;
const MSG_FINAL_CHUNK: u8 = 0x04;
const MSG_ACK: u8 = 0x05;

/// Metadata stored *inside* the E2EE archive (never persisted in Hub Postgres).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct HandoffPackageManifest {
    pub format: String,
    pub transfer_id: String,
    /// Full conversation chain carried end-to-end across nested handoffs.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub conversation: Option<MachineHandoffContext>,
    #[serde(default)]
    pub workspaces: Vec<HandoffPackageWorkspaceMeta>,
}

/// Metadata for one packaged git repository inside the E2EE archive.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct HandoffPackageWorkspaceMeta {
    pub repository: String,
    pub canonical_repo_identity: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub branch: Option<String>,
    pub base_commit: String,
    pub head_commit: String,
    pub dirty: bool,
    #[serde(default)]
    pub unpushed_commits: Vec<String>,
    #[serde(default)]
    pub changed_files: Vec<String>,
    /// Exact byte length of this workspace's git bundle in the archive body.
    pub bundle_size: u64,
    /// SHA-256 hex of this workspace's git bundle bytes.
    pub bundle_sha256: String,
}

/// Local per-session state saved on the receiving machine so `xmatrix repo checkout`
/// can auto-restore bundles and nested handoffs can carry unconsumed bundles forward.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct InheritedHandoffState {
    pub transfer_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub conversation: Option<MachineHandoffContext>,
    #[serde(default)]
    pub workspaces: Vec<InheritedHandoffWorkspace>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct InheritedHandoffWorkspace {
    pub meta: HandoffPackageWorkspaceMeta,
    /// Filename relative to the session's inherited directory (e.g. `workspace-0.bundle`).
    pub bundle_file: String,
    /// Set to true once `xmatrix repo checkout` (or spawn worktree restore) has applied it.
    #[serde(default)]
    pub applied: bool,
}

/// Input to build a local handoff archive.
pub(crate) struct PackageWorkspaceInput {
    pub meta: HandoffPackageWorkspaceMeta,
    pub bundle_path: PathBuf,
}

/// Outcome of unpacking a received handoff package into the successor's private store.
#[derive(Debug, Clone)]
pub(crate) struct ReceivedHandoffPackage {
    pub via: &'static str,
    pub state: InheritedHandoffState,
    pub store_dir: PathBuf,
}

fn ensure_private_dir(path: &Path) -> Result<(), String> {
    if !path.exists() {
        #[cfg(unix)]
        {
            use std::os::unix::fs::DirBuilderExt as _;
            std::fs::DirBuilder::new()
                .recursive(true)
                .mode(0o700)
                .create(path)
                .map_err(|error| format!("could not create private directory: {error}"))?;
        }
        #[cfg(not(unix))]
        {
            std::fs::create_dir_all(path)
                .map_err(|error| format!("could not create private directory: {error}"))?;
        }
    }
    private(path, true)
}

pub(crate) fn inherited_handoff_dir(session_key: &str) -> PathBuf {
    config::profile_state_dir()
        .join("handoff-inherited")
        .join(crate::resume_session_digest(session_key))
}

fn outgoing_transfers_dir() -> PathBuf {
    config::profile_state_dir().join("handoff-transfers")
}

/// Load a session's locally saved inherited handoff state (if this session came
/// from a handoff).
pub(crate) fn load_inherited_handoff_state(
    session_key: &str,
) -> Option<(PathBuf, InheritedHandoffState)> {
    let key = session_key.trim();
    if key.is_empty() {
        return None;
    }
    let dir = inherited_handoff_dir(key);
    let raw = std::fs::read_to_string(dir.join("state.json")).ok()?;
    let state = serde_json::from_str::<InheritedHandoffState>(&raw).ok()?;
    Some((dir, state))
}

pub(crate) fn save_inherited_handoff_state(
    session_key: &str,
    state: &InheritedHandoffState,
) -> Result<PathBuf, String> {
    let dir = inherited_handoff_dir(session_key);
    ensure_private_dir(&dir)?;
    let bytes = serde_json::to_vec_pretty(state)
        .map_err(|error| format!("could not serialize inherited handoff state: {error}"))?;
    write_bytes(&dir.join("state.json"), &bytes)?;
    Ok(dir)
}

/// Remove a session's local inherited handoff store (e.g., on Instance abandon).
pub(crate) fn remove_inherited_handoff_state(session_key: &str) {
    let key = session_key.trim();
    if key.is_empty() {
        return;
    }
    let _ = std::fs::remove_dir_all(inherited_handoff_dir(key));
}

/// Compute SHA-256 hex and byte length of a file in streaming chunks.
pub(crate) fn sha256_file(path: &Path) -> Result<(String, u64), String> {
    let mut file =
        std::fs::File::open(path).map_err(|error| format!("could not open file: {error}"))?;
    let mut hasher = Sha256::new();
    let mut buf = vec![0u8; CHUNK_PLAINTEXT_BYTES];
    let mut total = 0u64;
    loop {
        let n = file
            .read(&mut buf)
            .map_err(|error| format!("could not read file: {error}"))?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
        total += n as u64;
    }
    Ok((hex_lower(&hasher.finalize()), total))
}

fn hex_lower(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        use std::fmt::Write as _;
        let _ = write!(&mut out, "{byte:02x}");
    }
    out
}

/// Pack `manifest` + git bundles into an owner-only local archive file (`XMHP\x01`).
pub(crate) fn write_handoff_package_file(
    out_path: &Path,
    transfer_id: &str,
    conversation: Option<MachineHandoffContext>,
    workspaces: &[PackageWorkspaceInput],
) -> Result<(String, u64), String> {
    if let Some(parent) = out_path.parent() {
        ensure_private_dir(parent)?;
    }
    let manifest = HandoffPackageManifest {
        format: HANDOFF_PACKAGE_FORMAT.to_string(),
        transfer_id: transfer_id.to_string(),
        conversation,
        workspaces: workspaces.iter().map(|ws| ws.meta.clone()).collect(),
    };
    let manifest_bytes = serde_json::to_vec(&manifest)
        .map_err(|error| format!("could not encode handoff manifest: {error}"))?;
    if manifest_bytes.len() > MAX_MANIFEST_BYTES {
        return Err("handoff manifest exceeds size bound".into());
    }
    let total_bundles: u64 = workspaces.iter().map(|ws| ws.meta.bundle_size).sum();
    let expected_total = 5u64 + 4u64 + manifest_bytes.len() as u64 + total_bundles;
    if expected_total > MAX_PACKAGE_BYTES {
        return Err(format!(
            "handoff package ({expected_total} bytes) exceeds {} MiB limit",
            MAX_PACKAGE_BYTES / (1024 * 1024)
        ));
    }

    let tmp_path = out_path.with_extension("pkg.tmp");
    let mut file = create_private_file(&tmp_path)?;
    let mut hasher = Sha256::new();
    let mut written = 0u64;

    let mut write_hashed = |slice: &[u8]| -> Result<(), String> {
        file.write_all(slice)
            .map_err(|error| format!("could not write handoff package: {error}"))?;
        hasher.update(slice);
        written += slice.len() as u64;
        Ok(())
    };

    write_hashed(ARCHIVE_MAGIC)?;
    write_hashed(&(manifest_bytes.len() as u32).to_be_bytes())?;
    write_hashed(&manifest_bytes)?;

    let mut buf = vec![0u8; CHUNK_PLAINTEXT_BYTES];
    for ws in workspaces {
        let mut src = std::fs::File::open(&ws.bundle_path)
            .map_err(|error| format!("could not open bundle {}: {error}", ws.meta.repository))?;
        let mut copied = 0u64;
        loop {
            let n = src
                .read(&mut buf)
                .map_err(|error| format!("could not read bundle: {error}"))?;
            if n == 0 {
                break;
            }
            write_hashed(&buf[..n])?;
            copied += n as u64;
        }
        if copied != ws.meta.bundle_size {
            let _ = std::fs::remove_file(&tmp_path);
            return Err("workspace bundle changed while packing".into());
        }
    }
    file.flush()
        .map_err(|error| format!("could not flush handoff package: {error}"))?;
    drop(file);
    private(&tmp_path, false)?;
    std::fs::rename(&tmp_path, out_path)
        .map_err(|error| format!("could not finalize handoff package: {error}"))?;
    Ok((hex_lower(&hasher.finalize()), written))
}

/// Unpack a verified local archive file into `dest_dir` (owner-only), writing
/// `workspace-<i>.bundle` files and `state.json`.
pub(crate) fn unpack_handoff_package_file(
    archive_path: &Path,
    dest_dir: &Path,
    expected_transfer_id: &str,
) -> Result<InheritedHandoffState, String> {
    ensure_private_dir(dest_dir)?;
    let mut file = std::fs::File::open(archive_path)
        .map_err(|error| format!("could not open received package: {error}"))?;
    let mut magic = [0u8; 5];
    file.read_exact(&mut magic)
        .map_err(|error| format!("truncated handoff package header: {error}"))?;
    if &magic != ARCHIVE_MAGIC {
        return Err("invalid handoff package magic".into());
    }
    let mut len_buf = [0u8; 4];
    file.read_exact(&mut len_buf)
        .map_err(|error| format!("truncated handoff manifest length: {error}"))?;
    let manifest_len = u32::from_be_bytes(len_buf) as usize;
    if manifest_len == 0 || manifest_len > MAX_MANIFEST_BYTES {
        return Err("handoff manifest length out of bounds".into());
    }
    let mut manifest_bytes = vec![0u8; manifest_len];
    file.read_exact(&mut manifest_bytes)
        .map_err(|error| format!("truncated handoff manifest: {error}"))?;
    let manifest: HandoffPackageManifest = serde_json::from_slice(&manifest_bytes)
        .map_err(|error| format!("invalid handoff manifest JSON: {error}"))?;
    if manifest.format != HANDOFF_PACKAGE_FORMAT {
        return Err(format!("unsupported handoff package format {}", manifest.format));
    }
    if manifest.transfer_id != expected_transfer_id {
        return Err("handoff package transfer id mismatch".into());
    }

    let mut workspaces = Vec::with_capacity(manifest.workspaces.len());
    let mut buf = vec![0u8; CHUNK_PLAINTEXT_BYTES];
    for (idx, meta) in manifest.workspaces.into_iter().enumerate() {
        let bundle_file = format!("workspace-{idx}.bundle");
        let target_path = dest_dir.join(&bundle_file);
        let mut out = create_private_file(&target_path)?;
        let mut hasher = Sha256::new();
        let mut remaining = meta.bundle_size;
        while remaining > 0 {
            let take = (remaining as usize).min(buf.len());
            file.read_exact(&mut buf[..take])
                .map_err(|error| format!("truncated workspace bundle {idx}: {error}"))?;
            out.write_all(&buf[..take])
                .map_err(|error| format!("could not write workspace bundle {idx}: {error}"))?;
            hasher.update(&buf[..take]);
            remaining -= take as u64;
        }
        out.flush()
            .map_err(|error| format!("could not flush workspace bundle {idx}: {error}"))?;
        drop(out);
        private(&target_path, false)?;
        let actual_sha = hex_lower(&hasher.finalize());
        if actual_sha != meta.bundle_sha256 {
            return Err(format!("workspace bundle {idx} SHA-256 verification failed"));
        }
        workspaces.push(InheritedHandoffWorkspace {
            meta,
            bundle_file,
            applied: false,
        });
    }

    let state = InheritedHandoffState {
        transfer_id: manifest.transfer_id,
        conversation: manifest.conversation,
        workspaces,
    };
    let state_bytes = serde_json::to_vec_pretty(&state)
        .map_err(|error| format!("could not encode inherited handoff state: {error}"))?;
    write_bytes(&dest_dir.join("state.json"), &state_bytes)?;
    Ok(state)
}

fn create_private_file(path: &Path) -> Result<std::fs::File, String> {
    let mut options = std::fs::OpenOptions::new();
    options.create(true).truncate(true).write(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt as _;
        options.mode(0o600);
    }
    options
        .open(path)
        .map_err(|error| format!("could not create private file: {error}"))
}

// ── Cryptography (X25519 + HKDF-SHA256 + ChaCha20-Poly1305 + HMAC-SHA256) ───

fn random_bytes_32() -> Result<[u8; 32], String> {
    let rng = SystemRandom::new();
    let mut out = [0u8; 32];
    rng.fill(&mut out)
        .map_err(|_| "OS CSPRNG unavailable".to_string())?;
    Ok(out)
}

fn compute_auth_mac(
    access_token: &[u8],
    domain: &str,
    transfer_id: &str,
    source_machine_id: &str,
    binding_salt: &[u8],
    receiver_pk: &[u8],
    sender_pk: Option<&[u8]>,
) -> [u8; 32] {
    let key = hmac::Key::new(hmac::HMAC_SHA256, access_token);
    let mut ctx = hmac::Context::with_key(&key);
    ctx.update(domain.as_bytes());
    ctx.update(b"\0");
    ctx.update(transfer_id.as_bytes());
    ctx.update(b"\0");
    ctx.update(source_machine_id.as_bytes());
    ctx.update(b"\0");
    ctx.update(binding_salt);
    ctx.update(receiver_pk);
    if let Some(pk) = sender_pk {
        ctx.update(pk);
    }
    let tag = ctx.sign();
    let mut out = [0u8; 32];
    out.copy_from_slice(tag.as_ref());
    out
}

fn verify_auth_mac(
    access_token: &[u8],
    domain: &str,
    transfer_id: &str,
    source_machine_id: &str,
    binding_salt: &[u8],
    receiver_pk: &[u8],
    sender_pk: Option<&[u8]>,
    claimed_mac: &[u8],
) -> Result<(), String> {
    let key = hmac::Key::new(hmac::HMAC_SHA256, access_token);
    let mut msg = Vec::with_capacity(256);
    msg.extend_from_slice(domain.as_bytes());
    msg.push(0);
    msg.extend_from_slice(transfer_id.as_bytes());
    msg.push(0);
    msg.extend_from_slice(source_machine_id.as_bytes());
    msg.push(0);
    msg.extend_from_slice(binding_salt);
    msg.extend_from_slice(receiver_pk);
    if let Some(pk) = sender_pk {
        msg.extend_from_slice(pk);
    }
    hmac::verify(&key, &msg, claimed_mac)
        .map_err(|_| "handoff peer authentication failed".to_string())
}

struct ChaChaKeyLen;
impl hkdf::KeyType for ChaChaKeyLen {
    fn len(&self) -> usize {
        32
    }
}

fn derive_session_key(
    my_private: EphemeralPrivateKey,
    peer_public: &[u8],
    transfer_id: &str,
    source_machine_id: &str,
    binding_salt: &[u8],
    receiver_pk: &[u8],
    sender_pk: &[u8],
) -> Result<LessSafeKey, String> {
    let peer = UnparsedPublicKey::new(&X25519, peer_public);
    agreement::agree_ephemeral(my_private, &peer, |shared_secret| {
        let mut salt_bytes = Vec::with_capacity(128);
        salt_bytes.extend_from_slice(b"xmatrix-handoff-p2p-v1:");
        salt_bytes.extend_from_slice(transfer_id.as_bytes());
        salt_bytes.push(b':');
        salt_bytes.extend_from_slice(source_machine_id.as_bytes());
        salt_bytes.extend_from_slice(binding_salt);
        let salt = hkdf::Salt::new(HKDF_SHA256, &salt_bytes);
        let prk = salt.extract(shared_secret);
        let info = [receiver_pk, sender_pk];
        let mut raw_key = [0u8; 32];
        prk.expand(&info, ChaChaKeyLen)
            .and_then(|okm| okm.fill(&mut raw_key))
            .map_err(|_| "HKDF expansion failed".to_string())?;
        let unbound = UnboundKey::new(&CHACHA20_POLY1305, &raw_key)
            .map_err(|_| "AEAD key initialization failed".to_string())?;
        Ok(LessSafeKey::new(unbound))
    })
    .map_err(|_| "X25519 key agreement failed".to_string())?
}

fn chunk_nonce(seq: u64) -> Nonce {
    let mut bytes = [0u8; 12];
    bytes[4..12].copy_from_slice(&seq.to_be_bytes());
    Nonce::assume_unique_for_key(bytes)
}

fn chunk_aad(transfer_id: &str, kind: u8, seq: u64) -> Vec<u8> {
    let mut aad = Vec::with_capacity(transfer_id.len() + 9);
    aad.extend_from_slice(transfer_id.as_bytes());
    aad.push(kind);
    aad.extend_from_slice(&seq.to_be_bytes());
    aad
}

// ── Transport Abstraction (Direct TCP or Blind WebSocket Pipe) ──────────────

enum P2pStream {
    Tcp(TcpStream),
    WebSocket(Box<tokio_tungstenite::WebSocketStream<tokio_tungstenite::MaybeTlsStream<TcpStream>>>),
}

impl P2pStream {
    async fn send_frame(&mut self, data: &[u8]) -> Result<(), String> {
        if data.len() > MAX_WIRE_FRAME_BYTES {
            return Err("wire frame exceeds maximum size".into());
        }
        match self {
            Self::Tcp(stream) => {
                let len = (data.len() as u32).to_be_bytes();
                stream
                    .write_all(&len)
                    .await
                    .map_err(|error| format!("TCP write len failed: {error}"))?;
                stream
                    .write_all(data)
                    .await
                    .map_err(|error| format!("TCP write frame failed: {error}"))?;
                stream
                    .flush()
                    .await
                    .map_err(|error| format!("TCP flush failed: {error}"))
            }
            Self::WebSocket(ws) => ws
                .send(WsMessage::Binary(data.to_vec().into()))
                .await
                .map_err(|error| format!("WebSocket pipe send failed: {error}")),
        }
    }

    async fn recv_frame(&mut self, max_bytes: usize) -> Result<Vec<u8>, String> {
        let cap = max_bytes.min(MAX_WIRE_FRAME_BYTES);
        match self {
            Self::Tcp(stream) => {
                let mut len_buf = [0u8; 4];
                stream
                    .read_exact(&mut len_buf)
                    .await
                    .map_err(|error| format!("TCP read len failed: {error}"))?;
                let len = u32::from_be_bytes(len_buf) as usize;
                if len == 0 || len > cap {
                    return Err(format!("TCP wire frame size {len} out of bounds"));
                }
                let mut buf = vec![0u8; len];
                stream
                    .read_exact(&mut buf)
                    .await
                    .map_err(|error| format!("TCP read frame failed: {error}"))?;
                Ok(buf)
            }
            Self::WebSocket(ws) => loop {
                match ws.next().await {
                    Some(Ok(WsMessage::Binary(bytes))) => {
                        if bytes.is_empty() || bytes.len() > cap {
                            return Err(format!(
                                "WebSocket pipe frame size {} out of bounds",
                                bytes.len()
                            ));
                        }
                        return Ok(bytes.to_vec());
                    }
                    Some(Ok(WsMessage::Ping(payload))) => {
                        let _ = ws.send(WsMessage::Pong(payload)).await;
                    }
                    Some(Ok(WsMessage::Pong(_))) => {}
                    Some(Ok(WsMessage::Close(_))) | None => {
                        return Err("WebSocket pipe closed before transfer completed".into());
                    }
                    Some(Ok(_)) => {
                        return Err("unexpected non-binary frame on E2EE handoff pipe".into());
                    }
                    Some(Err(error)) => {
                        return Err(format!("WebSocket pipe read failed: {error}"));
                    }
                }
            },
        }
    }
}

// ── Sender Side (Source Machine Daemon) ─────────────────────────────────────

struct ActiveHandoffTransfer {
    transfer_id: String,
    source_machine_id: String,
    binding_salt: [u8; 32],
    access_token: [u8; 32],
    package_path: PathBuf,
    expires_at: Instant,
    shutdown: Arc<Notify>,
}

impl Drop for ActiveHandoffTransfer {
    fn drop(&mut self) {
        self.shutdown.notify_waiters();
        let _ = std::fs::remove_file(&self.package_path);
        self.access_token.fill(0);
        self.binding_salt.fill(0);
    }
}

#[derive(Clone, Default)]
pub(crate) struct HandoffTransferServer {
    entries: Arc<AsyncMutex<HashMap<String, Arc<ActiveHandoffTransfer>>>>,
}

impl HandoffTransferServer {
    pub(crate) fn new() -> Self {
        Self::default()
    }

    /// Register a locally packed handoff archive, open an ephemeral TCP
    /// listener for direct P2P transfer, and return the opaque offer (zero code
    /// or filenames inside).
    pub(crate) async fn publish(
        &self,
        transfer_id: String,
        source_machine_id: String,
        package_path: PathBuf,
        package_sha256: String,
        package_bytes: u64,
        workspace_count: usize,
    ) -> Result<MachineHandoffPackageOffer, String> {
        let binding_salt = random_bytes_32()?;
        let access_token = random_bytes_32()?;
        let shutdown = Arc::new(Notify::new());

        let listener = TcpListener::bind(("0.0.0.0", 0))
            .await
            .map_err(|error| format!("could not open ephemeral P2P listener: {error}"))?;
        let port = listener
            .local_addr()
            .map_err(|error| format!("could not read P2P listener port: {error}"))?
            .port();
        let direct_endpoints = collect_direct_endpoints(port);

        let expires_at = Instant::now() + HANDOFF_TRANSFER_TTL;
        let expires_at_rfc3339 = (time::OffsetDateTime::now_utc()
            + time::Duration::seconds(HANDOFF_TRANSFER_TTL.as_secs() as i64))
        .format(&time::format_description::well_known::Rfc3339)
        .unwrap_or_default();

        let entry = Arc::new(ActiveHandoffTransfer {
            transfer_id: transfer_id.clone(),
            source_machine_id: source_machine_id.clone(),
            binding_salt,
            access_token,
            package_path,
            expires_at,
            shutdown: shutdown.clone(),
        });

        {
            let mut map = self.entries.lock().await;
            let now = Instant::now();
            map.retain(|_, existing| existing.expires_at > now);
            while map.len() >= MAX_ACTIVE_TRANSFERS {
                if let Some(oldest_key) = map
                    .iter()
                    .min_by_key(|(_, value)| value.expires_at)
                    .map(|(key, _)| key.clone())
                {
                    map.remove(&oldest_key);
                } else {
                    break;
                }
            }
            map.insert(transfer_id.clone(), entry.clone());
        }

        // Spawn the bounded direct TCP acceptor for this single transfer.
        let server = self.clone();
        let tid = transfer_id.clone();
        tokio::spawn(async move {
            let deadline = tokio::time::Instant::from_std(expires_at);
            loop {
                tokio::select! {
                    _ = shutdown.notified() => break,
                    _ = tokio::time::sleep_until(deadline) => {
                        server.evict(&tid).await;
                        break;
                    }
                    accepted = listener.accept() => {
                        let Ok((stream, _peer)) = accepted else {
                            break;
                        };
                        let _ = stream.set_nodelay(true);
                        let transfer = entry.clone();
                        let server_for_conn = server.clone();
                        tokio::spawn(async move {
                            let mut transport = P2pStream::Tcp(stream);
                            if tokio::time::timeout(
                                TRANSFER_IO_TIMEOUT,
                                serve_over_transport(&mut transport, &transfer),
                            )
                            .await
                            .is_ok_and(|res| res.is_ok())
                            {
                                server_for_conn.evict(&transfer.transfer_id).await;
                            }
                        });
                    }
                }
            }
        });

        let b64 = base64::engine::general_purpose::STANDARD;
        Ok(MachineHandoffPackageOffer {
            transfer_id,
            source_machine_id,
            sender_public_key: b64.encode(binding_salt),
            access_token: b64.encode(access_token),
            direct_endpoints,
            package_sha256,
            package_bytes,
            workspace_count,
            expires_at: expires_at_rfc3339,
        })
    }

    pub(crate) async fn evict(&self, transfer_id: &str) {
        let removed = {
            let mut map = self.entries.lock().await;
            map.remove(transfer_id)
        };
        if let Some(entry) = removed {
            entry.shutdown.notify_waiters();
            let _ = std::fs::remove_file(&entry.package_path);
        }
    }

    /// Join a Hub blind E2EE rendezvous WebSocket pipe after direct TCP failed
    /// through NAT/firewall. Runs the exact same E2EE protocol over the pipe.
    pub(crate) async fn serve_via_relay(
        &self,
        hub_url: &str,
        transfer_id: &str,
        pipe_path: &str,
        pipe_token: &str,
    ) -> Result<(), String> {
        let transfer = {
            let map = self.entries.lock().await;
            let entry = map
                .get(transfer_id)
                .cloned()
                .ok_or_else(|| "handoff transfer not found or already completed".to_string())?;
            if entry.expires_at <= Instant::now() {
                drop(map);
                self.evict(transfer_id).await;
                return Err("handoff transfer expired".into());
            }
            entry
        };
        let ws = connect_handoff_pipe(hub_url, pipe_path, transfer_id, "sender", pipe_token).await?;
        let mut transport = P2pStream::WebSocket(Box::new(ws));
        let served = tokio::time::timeout(
            TRANSFER_IO_TIMEOUT,
            serve_over_transport(&mut transport, &transfer),
        )
        .await
        .map_err(|_| "handoff E2EE relay send timed out".to_string())?;
        if served.is_ok() {
            self.evict(transfer_id).await;
        }
        served
    }
}

async fn serve_over_transport(
    transport: &mut P2pStream,
    transfer: &ActiveHandoffTransfer,
) -> Result<(), String> {
    if transfer.expires_at <= Instant::now() {
        return Err("handoff transfer expired".into());
    }
    // 1. Receive CLIENT_HELLO: [0x01][receiver_pk: 32][mac: 32]
    let hello = transport.recv_frame(128).await?;
    if hello.len() != 65 || hello[0] != MSG_CLIENT_HELLO {
        return Err("invalid client hello".into());
    }
    let receiver_pk = &hello[1..33];
    let claimed_mac = &hello[33..65];
    verify_auth_mac(
        &transfer.access_token,
        "client",
        &transfer.transfer_id,
        &transfer.source_machine_id,
        &transfer.binding_salt,
        receiver_pk,
        None,
        claimed_mac,
    )?;

    // 2. Generate per-connection ephemeral X25519 keypair and send SERVER_HELLO.
    let rng = SystemRandom::new();
    let sender_sk = EphemeralPrivateKey::generate(&X25519, &rng)
        .map_err(|_| "X25519 key generation failed".to_string())?;
    let sender_pk = sender_sk
        .compute_public_key()
        .map_err(|_| "X25519 public key failed".to_string())?;
    let sender_pk_bytes = sender_pk.as_ref();
    let server_mac = compute_auth_mac(
        &transfer.access_token,
        "server",
        &transfer.transfer_id,
        &transfer.source_machine_id,
        &transfer.binding_salt,
        receiver_pk,
        Some(sender_pk_bytes),
    );
    let mut server_hello = Vec::with_capacity(65);
    server_hello.push(MSG_SERVER_HELLO);
    server_hello.extend_from_slice(sender_pk_bytes);
    server_hello.extend_from_slice(&server_mac);
    transport.send_frame(&server_hello).await?;

    // 3. Derive ChaCha20-Poly1305 session key.
    let aead_key = derive_session_key(
        sender_sk,
        receiver_pk,
        &transfer.transfer_id,
        &transfer.source_machine_id,
        &transfer.binding_salt,
        receiver_pk,
        sender_pk_bytes,
    )?;

    // 4. Stream encrypted 64 KiB chunks directly from the private local archive.
    let mut file = tokio::fs::File::open(&transfer.package_path)
        .await
        .map_err(|error| format!("could not open local handoff package: {error}"))?;
    let mut seq = 0u64;
    let mut buf = vec![0u8; CHUNK_PLAINTEXT_BYTES];
    loop {
        let mut filled = 0usize;
        while filled < buf.len() {
            let n = file
                .read(&mut buf[filled..])
                .await
                .map_err(|error| format!("could not read handoff package: {error}"))?;
            if n == 0 {
                break;
            }
            filled += n;
        }
        let is_final = filled < buf.len();
        let kind = if is_final {
            MSG_FINAL_CHUNK
        } else {
            MSG_DATA_CHUNK
        };
        let mut payload = buf[..filled].to_vec();
        let aad = chunk_aad(&transfer.transfer_id, kind, seq);
        aead_key
            .seal_in_place_append_tag(chunk_nonce(seq), Aad::from(&aad), &mut payload)
            .map_err(|_| "AEAD encryption failed".to_string())?;

        let mut frame = Vec::with_capacity(9 + payload.len());
        frame.push(kind);
        frame.extend_from_slice(&seq.to_be_bytes());
        frame.extend_from_slice(&payload);
        transport.send_frame(&frame).await?;
        seq = seq
            .checked_add(1)
            .ok_or_else(|| "handoff chunk sequence overflow".to_string())?;
        if is_final {
            break;
        }
    }

    // 5. Wait for encrypted ACK from receiver before evicting the package.
    let ack_frame = transport.recv_frame(128).await?;
    if ack_frame.len() < 10 || ack_frame[0] != MSG_ACK {
        return Err("missing encrypted handoff ACK".into());
    }
    let mut ack_payload = ack_frame[1..].to_vec();
    let ack_aad = chunk_aad(&transfer.transfer_id, MSG_ACK, u64::MAX);
    let plain = aead_key
        .open_in_place(chunk_nonce(u64::MAX), Aad::from(&ack_aad), &mut ack_payload)
        .map_err(|_| "invalid handoff ACK tag".to_string())?;
    if plain != b"OK" {
        return Err("unexpected handoff ACK payload".into());
    }
    Ok(())
}

// ── Receiver Side (Successor Machine Daemon) ────────────────────────────────

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct HandoffRelayResponse {
    pipe_path: String,
    pipe_token: String,
}

/// Pull an E2EE handoff package peer-to-peer into `dest_dir` (owner-only).
/// Tries Direct P2P TCP first (loopback on same machine, then LAN/Tailscale/public
/// endpoints in parallel); only falls back to Hub's zero-storage blind WebSocket
/// pipe when NAT/firewall blocks direct TCP.
pub(crate) async fn pull_handoff_package(
    hub_url: &str,
    machine_credential: Option<&str>,
    own_machine_id: &str,
    offer: &MachineHandoffPackageOffer,
    session_key: &str,
) -> Result<ReceivedHandoffPackage, String> {
    if offer.package_bytes > MAX_PACKAGE_BYTES {
        return Err(format!(
            "offered handoff package ({} bytes) exceeds {} MiB limit",
            offer.package_bytes,
            MAX_PACKAGE_BYTES / (1024 * 1024)
        ));
    }
    let dest_dir = inherited_handoff_dir(session_key);
    // Idempotent spawn retry: reuse already-unpacked local state for this transfer.
    if let Some((existing_dir, existing_state)) = load_inherited_handoff_state(session_key)
        && existing_state.transfer_id == offer.transfer_id
    {
        return Ok(ReceivedHandoffPackage {
            via: "local-cache",
            state: existing_state,
            store_dir: existing_dir,
        });
    }

    // 1. Direct P2P TCP attempt (0 bytes through Hub).
    if let Ok(stream) = race_direct_tcp(own_machine_id, offer).await {
        let mut transport = P2pStream::Tcp(stream);
        match tokio::time::timeout(
            TRANSFER_IO_TIMEOUT,
            receive_over_transport(&mut transport, offer, &dest_dir),
        )
        .await
        {
            Ok(Ok(state)) => {
                return Ok(ReceivedHandoffPackage {
                    via: "direct-p2p",
                    state,
                    store_dir: dest_dir,
                });
            }
            Ok(Err(error)) => {
                eprintln!(
                    "⚠ Direct P2P handoff transfer failed ({error}); trying E2EE rendezvous pipe"
                );
            }
            Err(_) => {
                eprintln!("⚠ Direct P2P handoff transfer timed out; trying E2EE rendezvous pipe");
            }
        }
    }

    // 2. Fallback: zero-storage E2EE blind WebSocket pipe via Hub.
    let credential = machine_credential
        .ok_or_else(|| "machine credential unavailable for handoff E2EE relay".to_string())?;
    let relay: HandoffRelayResponse = xmatrix_cli_core::http::request_json(
        &xmatrix_cli_core::protocol::with_route(
            hub_url,
            xmatrix_cli_core::protocol::HubRoutes::MACHINE_DAEMON_HANDOFF_RELAY,
        ),
        "POST",
        Some(credential),
        Some(serde_json::json!({
            "transferId": offer.transfer_id,
            "sourceMachineId": offer.source_machine_id,
        })),
    )
    .await
    .map_err(|error| format!("could not open E2EE handoff relay pipe: {error}"))?;

    let ws = connect_handoff_pipe(
        hub_url,
        &relay.pipe_path,
        &offer.transfer_id,
        "receiver",
        &relay.pipe_token,
    )
    .await?;
    let mut transport = P2pStream::WebSocket(Box::new(ws));
    let state = tokio::time::timeout(
        TRANSFER_IO_TIMEOUT,
        receive_over_transport(&mut transport, offer, &dest_dir),
    )
    .await
    .map_err(|_| "handoff E2EE relay receive timed out".to_string())??;

    Ok(ReceivedHandoffPackage {
        via: "e2ee-relay",
        state,
        store_dir: dest_dir,
    })
}

async fn receive_over_transport(
    transport: &mut P2pStream,
    offer: &MachineHandoffPackageOffer,
    dest_dir: &Path,
) -> Result<InheritedHandoffState, String> {
    let b64 = base64::engine::general_purpose::STANDARD;
    let binding_salt = b64
        .decode(&offer.sender_public_key)
        .map_err(|_| "invalid offer senderPublicKey".to_string())?;
    let access_token = b64
        .decode(&offer.access_token)
        .map_err(|_| "invalid offer accessToken".to_string())?;
    if binding_salt.len() != 32 || access_token.len() != 32 {
        return Err("invalid handoff offer cryptographic parameters".into());
    }

    // 1. Generate ephemeral X25519 keypair and send CLIENT_HELLO.
    let rng = SystemRandom::new();
    let receiver_sk = EphemeralPrivateKey::generate(&X25519, &rng)
        .map_err(|_| "X25519 key generation failed".to_string())?;
    let receiver_pk = receiver_sk
        .compute_public_key()
        .map_err(|_| "X25519 public key failed".to_string())?;
    let receiver_pk_bytes = receiver_pk.as_ref();

    let client_mac = compute_auth_mac(
        &access_token,
        "client",
        &offer.transfer_id,
        &offer.source_machine_id,
        &binding_salt,
        receiver_pk_bytes,
        None,
    );
    let mut client_hello = Vec::with_capacity(65);
    client_hello.push(MSG_CLIENT_HELLO);
    client_hello.extend_from_slice(receiver_pk_bytes);
    client_hello.extend_from_slice(&client_mac);
    transport.send_frame(&client_hello).await?;

    // 2. Receive and authenticate SERVER_HELLO.
    let server_hello = transport.recv_frame(128).await?;
    if server_hello.len() != 65 || server_hello[0] != MSG_SERVER_HELLO {
        return Err("invalid server hello".into());
    }
    let sender_pk = &server_hello[1..33];
    let claimed_mac = &server_hello[33..65];
    verify_auth_mac(
        &access_token,
        "server",
        &offer.transfer_id,
        &offer.source_machine_id,
        &binding_salt,
        receiver_pk_bytes,
        Some(sender_pk),
        claimed_mac,
    )?;

    // 3. Derive ChaCha20-Poly1305 session key.
    let aead_key = derive_session_key(
        receiver_sk,
        sender_pk,
        &offer.transfer_id,
        &offer.source_machine_id,
        &binding_salt,
        receiver_pk_bytes,
        sender_pk,
    )?;

    // 4. Receive and decrypt stream into a fresh owner-only temp file.
    ensure_private_dir(dest_dir)?;
    let tmp_archive = dest_dir.join(format!("incoming-{}.pkg.tmp", uuid::Uuid::new_v4()));
    let mut out = create_private_file(&tmp_archive)?;
    let mut hasher = Sha256::new();
    let mut expected_seq = 0u64;
    let mut total_bytes = 0u64;

    let stream_res = async {
        loop {
            let frame = transport.recv_frame(MAX_WIRE_FRAME_BYTES).await?;
            if frame.len() < 9 + CHACHA20_POLY1305.tag_len() {
                return Err("truncated encrypted handoff chunk".into());
            }
            let kind = frame[0];
            if kind != MSG_DATA_CHUNK && kind != MSG_FINAL_CHUNK {
                return Err(format!("unexpected handoff chunk kind {kind}"));
            }
            let mut seq_bytes = [0u8; 8];
            seq_bytes.copy_from_slice(&frame[1..9]);
            let seq = u64::from_be_bytes(seq_bytes);
            if seq != expected_seq {
                return Err("out-of-order handoff chunk sequence".into());
            }
            let mut cipher = frame[9..].to_vec();
            let aad = chunk_aad(&offer.transfer_id, kind, seq);
            let plain = aead_key
                .open_in_place(chunk_nonce(seq), Aad::from(&aad), &mut cipher)
                .map_err(|_| "handoff chunk AEAD authentication failed".to_string())?;
            total_bytes += plain.len() as u64;
            if total_bytes > MAX_PACKAGE_BYTES || total_bytes > offer.package_bytes {
                return Err("received handoff package exceeded declared size".into());
            }
            out.write_all(plain)
                .map_err(|error| format!("could not write decrypted package: {error}"))?;
            hasher.update(plain);
            expected_seq = expected_seq
                .checked_add(1)
                .ok_or_else(|| "handoff chunk sequence overflow".to_string())?;
            if kind == MSG_FINAL_CHUNK {
                break;
            }
        }
        out.flush()
            .map_err(|error| format!("could not flush decrypted package: {error}"))?;
        drop(out);
        if total_bytes != offer.package_bytes {
            return Err(format!(
                "handoff package length mismatch (got {total_bytes}, expected {})",
                offer.package_bytes
            ));
        }
        let actual_sha = hex_lower(&hasher.finalize());
        if actual_sha != offer.package_sha256 {
            return Err("handoff package SHA-256 mismatch".into());
        }
        unpack_handoff_package_file(&tmp_archive, dest_dir, &offer.transfer_id)
    }
    .await;

    let _ = std::fs::remove_file(&tmp_archive);
    let state = stream_res?;

    // 5. Persist succeeded locally: send encrypted ACK so source can destroy its copy.
    let mut ack_payload = b"OK".to_vec();
    let ack_aad = chunk_aad(&offer.transfer_id, MSG_ACK, u64::MAX);
    if aead_key
        .seal_in_place_append_tag(chunk_nonce(u64::MAX), Aad::from(&ack_aad), &mut ack_payload)
        .is_ok()
    {
        let mut ack_frame = Vec::with_capacity(1 + ack_payload.len());
        ack_frame.push(MSG_ACK);
        ack_frame.extend_from_slice(&ack_payload);
        let _ = transport.send_frame(&ack_frame).await;
    }

    Ok(state)
}

async fn race_direct_tcp(
    own_machine_id: &str,
    offer: &MachineHandoffPackageOffer,
) -> Result<TcpStream, String> {
    let same_machine = !own_machine_id.is_empty() && offer.source_machine_id == own_machine_id;
    let mut candidates: Vec<SocketAddr> = offer
        .direct_endpoints
        .iter()
        .filter_map(|raw| raw.parse::<SocketAddr>().ok())
        .filter(|addr| same_machine || !addr.ip().is_loopback())
        .take(8)
        .collect();
    if candidates.is_empty() {
        return Err("no direct TCP candidates".into());
    }
    if same_machine {
        candidates.sort_by_key(|addr| if addr.ip().is_loopback() { 0 } else { 1 });
    }

    let mut set = tokio::task::JoinSet::new();
    for addr in candidates {
        set.spawn(async move {
            let stream = tokio::time::timeout(DIRECT_TCP_CONNECT_TIMEOUT, TcpStream::connect(addr))
                .await
                .map_err(|_| format!("connect to {addr} timed out"))?
                .map_err(|error| format!("connect to {addr} failed: {error}"))?;
            let _ = stream.set_nodelay(true);
            Ok::<TcpStream, String>(stream)
        });
    }
    let mut last_error = "no direct TCP endpoint reachable".to_string();
    while let Some(joined) = set.join_next().await {
        match joined {
            Ok(Ok(stream)) => {
                set.abort_all();
                return Ok(stream);
            }
            Ok(Err(error)) => last_error = error,
            Err(error) => last_error = error.to_string(),
        }
    }
    Err(last_error)
}

async fn connect_handoff_pipe(
    hub_url: &str,
    pipe_path: &str,
    transfer_id: &str,
    role: &str,
    token: &str,
) -> Result<
    tokio_tungstenite::WebSocketStream<tokio_tungstenite::MaybeTlsStream<TcpStream>>,
    String,
> {
    let base = xmatrix_cli_core::protocol::with_route(hub_url, pipe_path);
    let ws_base = if let Some(rest) = base.strip_prefix("https://") {
        format!("wss://{rest}")
    } else if let Some(rest) = base.strip_prefix("http://") {
        format!("ws://{rest}")
    } else {
        base
    };
    let separator = if ws_base.contains('?') { '&' } else { '?' };
    let url = format!(
        "{ws_base}{separator}transferId={}&role={}&token={}",
        urlencoding::encode(transfer_id),
        urlencoding::encode(role),
        urlencoding::encode(token)
    );
    let request = tokio_tungstenite::tungstenite::client::IntoClientRequest::into_client_request(
        url.as_str(),
    )
    .map_err(|error| format!("invalid handoff pipe URL: {error}"))?;
    tokio::time::timeout(
        Duration::from_secs(10),
        xmatrix_cli_core::websocket::connect(request),
    )
    .await
    .map_err(|_| "handoff pipe WebSocket connect timed out".to_string())?
    .map_err(|error| format!("handoff pipe WebSocket connect failed: {error}"))
}

/// Discover local candidate TCP endpoints without sending any network packets
/// (UDP `connect()` only consults the OS routing table).
fn collect_direct_endpoints(port: u16) -> Vec<String> {
    let mut ips: Vec<IpAddr> = vec![IpAddr::from([127, 0, 0, 1])];
    let probes = [
        ("0.0.0.0:0", "1.1.1.1:80"),
        ("0.0.0.0:0", "100.64.0.1:80"),
        ("0.0.0.0:0", "192.168.1.1:80"),
        ("0.0.0.0:0", "10.0.0.1:80"),
        ("[::]:0", "[2606:4700:4700::1111]:80"),
    ];
    for (bind_addr, target) in probes {
        if let Ok(sock) = UdpSocket::bind(bind_addr)
            && sock.connect(target).is_ok()
            && let Ok(local) = sock.local_addr()
        {
            let ip = local.ip();
            if !ip.is_unspecified() && !is_link_local(ip) && !ips.contains(&ip) {
                ips.push(ip);
            }
        }
    }
    ips.into_iter()
        .take(8)
        .map(|ip| SocketAddr::new(ip, port).to_string())
        .collect()
}

fn is_link_local(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => v4.is_link_local(),
        IpAddr::V6(v6) => (v6.segments()[0] & 0xffc0) == 0xfe80,
    }
}

/// Create a unique local path inside `~/.xmatrix/handoff-transfers/` for a new
/// outgoing package.
pub(crate) fn new_outgoing_package_path(transfer_id: &str) -> Result<PathBuf, String> {
    let dir = outgoing_transfers_dir();
    ensure_private_dir(&dir)?;
    Ok(dir.join(format!("{transfer_id}.pkg")))
}

#[cfg(test)]
mod tests {
    use super::*;
    use xmatrix_cli_core::machine_daemon_connection::MachineHandoffContextEntry;

    fn sample_context() -> MachineHandoffContext {
        MachineHandoffContext {
            format: "xmatrix.handoff-context.v1".into(),
            harness: Some("claude".into()),
            session_id: Some("sess-1".into()),
            entries: vec![MachineHandoffContextEntry {
                role: "user".into(),
                tool: None,
                text: "fix search panel animation".into(),
            }],
            omitted_entries: 0,
            error: None,
        }
    }

    #[tokio::test]
    async fn direct_p2p_e2ee_transfer_delivers_bundle_verifies_sha_and_evicts_source() {
        let scratch = std::env::temp_dir().join(format!("p2p-test-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&scratch).unwrap();
        let bundle_src = scratch.join("repo.bundle");
        let bundle_bytes = b"synthetic-git-bundle-bytes-with-uncommitted-code-diff".repeat(2000);
        std::fs::write(&bundle_src, &bundle_bytes).unwrap();
        let (bundle_sha, bundle_size) = sha256_file(&bundle_src).unwrap();

        let transfer_id = format!("xfer-{}", uuid::Uuid::new_v4());
        let pkg_path = scratch.join(format!("{transfer_id}.pkg"));
        let ws_meta = HandoffPackageWorkspaceMeta {
            repository: "LambdaLabsHQ/xmatrix".into(),
            canonical_repo_identity: "https://github.com/LambdaLabsHQ/xmatrix".into(),
            branch: Some("fix/search".into()),
            base_commit: "a".repeat(40),
            head_commit: "b".repeat(40),
            dirty: true,
            unpushed_commits: vec!["aaaaaaa local wip".into()],
            changed_files: vec!["M\tapps/web/src/search.tsx".into()],
            bundle_size,
            bundle_sha256: bundle_sha.clone(),
        };
        let (pkg_sha, pkg_bytes) = write_handoff_package_file(
            &pkg_path,
            &transfer_id,
            Some(sample_context()),
            &[PackageWorkspaceInput {
                meta: ws_meta.clone(),
                bundle_path: bundle_src,
            }],
        )
        .unwrap();

        let server = HandoffTransferServer::new();
        let mut offer = server
            .publish(
                transfer_id.clone(),
                "machine:source".into(),
                pkg_path.clone(),
                pkg_sha,
                pkg_bytes,
                1,
            )
            .await
            .unwrap();
        // Restrict to loopback for deterministic hermetic test.
        offer.direct_endpoints.retain(|ep| ep.starts_with("127.0.0.1:"));
        assert_eq!(offer.direct_endpoints.len(), 1);

        // Unauthorized peer with wrong accessToken must be rejected immediately.
        let mut bad_offer = offer.clone();
        bad_offer.access_token =
            base64::engine::general_purpose::STANDARD.encode([0x42u8; 32]);
        let bad_dest = scratch.join("bad-dest");
        let bad_stream = race_direct_tcp("machine:source", &bad_offer).await.unwrap();
        let mut bad_transport = P2pStream::Tcp(bad_stream);
        assert!(receive_over_transport(&mut bad_transport, &bad_offer, &bad_dest).await.is_err());

        // Authorized peer pulls, decrypts, verifies SHA-256, and sends encrypted ACK.
        let ok_dest = scratch.join("ok-dest");
        let ok_stream = race_direct_tcp("machine:source", &offer).await.unwrap();
        let mut ok_transport = P2pStream::Tcp(ok_stream);
        let state = receive_over_transport(&mut ok_transport, &offer, &ok_dest)
            .await
            .unwrap();

        assert_eq!(state.transfer_id, transfer_id);
        assert_eq!(state.workspaces.len(), 1);
        assert_eq!(state.workspaces[0].meta, ws_meta);
        assert_eq!(
            std::fs::read(ok_dest.join(&state.workspaces[0].bundle_file)).unwrap(),
            bundle_bytes
        );
        assert_eq!(
            state.conversation.as_ref().unwrap().entries[0].text,
            "fix search panel animation"
        );

        // Source evicts transfer and deletes its local package after encrypted ACK.
        tokio::time::sleep(Duration::from_millis(100)).await;
        assert!(!pkg_path.exists(), "source package file must be deleted after ACK");

        let _ = std::fs::remove_dir_all(&scratch);
    }
}
