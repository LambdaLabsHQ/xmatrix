use std::net::IpAddr;
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tokio::io::{AsyncReadExt, AsyncWriteExt};

use crate::config;
use crate::error::{CliError, Result};

pub const DAEMON_CONTROL_SCHEMA_VERSION: u32 = 1;
pub const DAEMON_STATUS_PATH: &str = "/daemon/status";
pub const DAEMON_RESTART_PATH: &str = "/daemon/restart";
pub const DAEMON_CONTROL_CAPABILITY_HEADER: &str = "x-xmatrix-daemon-control-capability";

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DaemonControlState {
    pub schema_version: u32,
    pub generation: String,
    pub pid: u32,
    pub url: String,
    pub capability: String,
    pub updated_at: String,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DaemonStatus {
    pub schema_version: u32,
    pub generation: String,
    pub hub_url: String,
    pub lifecycle: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub detail: Option<String>,
    pub updated_at: String,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DaemonControlResponse {
    pub lifecycle: String,
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub enum DaemonControlOutcome<T> {
    Available(T),
    Unavailable,
    Unsupported,
}

pub fn control_state_path(config_dir: &Path) -> PathBuf {
    config_dir.join("daemon-control.json")
}

pub fn update_recovery_state_path(config_dir: &Path) -> PathBuf {
    config_dir.join("daemon-update-recovery.json")
}

pub fn reject_symlink(path: &Path, label: &str) -> Result<()> {
    let metadata = crate::fs::metadata_if_exists(path)?;
    if metadata.is_some_and(|metadata| metadata.file_type().is_symlink()) {
        return Err(CliError::Auth(format!(
            "Refusing symlinked {label}: {}",
            path.display()
        )));
    }
    Ok(())
}

fn write_private_json<T: Serialize>(path: &Path, value: &T, label: &str) -> Result<()> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    reject_symlink(path, label)?;
    let bytes = serde_json::to_vec_pretty(value)?;
    config::write_private_file_atomically(path, &bytes).map_err(CliError::Io)
}

pub fn persist_control_state(config_dir: &Path, state: &DaemonControlState) -> Result<()> {
    validate_control_state(state)?;
    write_private_json(
        &control_state_path(config_dir),
        state,
        "daemon control state",
    )
}

pub fn persist_update_recovery_state<T: Serialize>(config_dir: &Path, state: &T) -> Result<()> {
    write_private_json(
        &update_recovery_state_path(config_dir),
        state,
        "daemon update recovery state",
    )
}

pub fn remove_control_state_if_generation(config_dir: &Path, generation: &str) -> Result<()> {
    let path = control_state_path(config_dir);
    reject_symlink(&path, "daemon control state")?;
    let current = match std::fs::read_to_string(&path) {
        Ok(raw) => serde_json::from_str::<DaemonControlState>(&raw).ok(),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => return Ok(()),
        Err(err) => return Err(CliError::Io(err)),
    };
    if current
        .as_ref()
        .is_some_and(|state| state.generation == generation)
    {
        std::fs::remove_file(path)?;
    }
    Ok(())
}

pub async fn daemon_status(config_dir: &Path) -> Result<DaemonControlOutcome<DaemonStatus>> {
    let Some(state) = load_control_state(config_dir)? else {
        return Ok(DaemonControlOutcome::Unavailable);
    };
    status_with_state(&state).await
}

async fn status_with_state(
    state: &DaemonControlState,
) -> Result<DaemonControlOutcome<DaemonStatus>> {
    let Some((status, response_body)) =
        send_control_request(state, DAEMON_STATUS_PATH, "GET", &[]).await?
    else {
        return Ok(DaemonControlOutcome::Unavailable);
    };
    if status == 404 {
        return Ok(DaemonControlOutcome::Unsupported);
    }
    if status != 200 {
        return Err(CliError::Auth(format!(
            "Daemon status request failed with status {status}"
        )));
    }
    let response = serde_json::from_slice(&response_body)
        .map_err(|err| CliError::Auth(format!("Malformed daemon status: {err}")))?;
    Ok(DaemonControlOutcome::Available(response))
}

pub async fn request_daemon_restart(
    config_dir: &Path,
) -> Result<DaemonControlOutcome<DaemonControlResponse>> {
    let Some(state) = load_control_state(config_dir)? else {
        return Ok(DaemonControlOutcome::Unavailable);
    };
    restart_with_state(&state, false).await
}

async fn restart_with_state(
    state: &DaemonControlState,
    only_if_disabled: bool,
) -> Result<DaemonControlOutcome<DaemonControlResponse>> {
    let body: &[u8] = if only_if_disabled {
        br#"{"onlyIfDisabled":true}"#
    } else {
        b"{}"
    };
    let Some((status, response_body)) =
        send_control_request(state, DAEMON_RESTART_PATH, "POST", body).await?
    else {
        return Ok(DaemonControlOutcome::Unavailable);
    };
    if status == 404 {
        return Ok(DaemonControlOutcome::Unsupported);
    }
    if status != 200 && status != 202 {
        return Err(CliError::Auth(format!(
            "Daemon restart request failed with status {status}"
        )));
    }
    let response = serde_json::from_slice(&response_body)
        .map_err(|err| CliError::Auth(format!("Malformed daemon restart response: {err}")))?;
    Ok(DaemonControlOutcome::Available(response))
}

/// A removed Machine may still have a supervisor but no session broker.
/// Pin both requests to the same supervisor even if the state file changes.
pub async fn wake_disabled_after_rejoin(config_dir: &Path, hub_url: &str) -> Result<bool> {
    let Some(state) = load_control_state(config_dir)? else {
        return Ok(false);
    };
    let DaemonControlOutcome::Available(status) = status_with_state(&state).await? else {
        return Ok(false);
    };
    if status.lifecycle != "disabled"
        || status.generation != state.generation
        || config::normalized_hub_origin(&status.hub_url) != config::normalized_hub_origin(hub_url)
    {
        return Ok(false);
    }
    Ok(matches!(
        restart_with_state(&state, true).await?,
        DaemonControlOutcome::Available(_)
    ))
}

fn load_control_state(config_dir: &Path) -> Result<Option<DaemonControlState>> {
    let path = control_state_path(config_dir);
    reject_symlink(&path, "daemon control state")?;
    let Some(raw) = crate::fs::missing_file_as_none(std::fs::read_to_string(&path))? else {
        return Ok(None);
    };
    let state: DaemonControlState = serde_json::from_str(&raw)
        .map_err(|err| CliError::Auth(format!("Invalid daemon control state: {err}")))?;
    validate_control_state(&state)?;
    Ok(Some(state))
}

fn validate_control_state(state: &DaemonControlState) -> Result<()> {
    if state.schema_version != DAEMON_CONTROL_SCHEMA_VERSION
        || state.pid == 0
        || uuid::Uuid::parse_str(&state.generation)
            .ok()
            .is_none_or(|parsed| parsed.to_string() != state.generation)
        || !valid_capability(&state.capability)
        || normalize_loopback_control_url(&state.url).as_deref() != Some(state.url.as_str())
    {
        return Err(CliError::Auth("Invalid daemon control state".into()));
    }
    Ok(())
}

fn valid_capability(value: &str) -> bool {
    (32..=256).contains(&value.len())
        && value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'))
}

pub(crate) fn normalize_loopback_control_url(value: &str) -> Option<String> {
    let mut url = reqwest::Url::parse(value.trim()).ok()?;
    if url.scheme() != "http"
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
        || !matches!(url.path(), "" | "/")
    {
        return None;
    }
    let address = url
        .host_str()?
        .trim_start_matches('[')
        .trim_end_matches(']')
        .parse::<IpAddr>()
        .ok()?;
    if !address.is_loopback() || url.port().is_none() {
        return None;
    }
    url.set_path("");
    Some(url.as_str().trim_end_matches('/').to_string())
}

async fn send_control_request(
    state: &DaemonControlState,
    path: &str,
    method: &str,
    body: &[u8],
) -> Result<Option<(u16, Vec<u8>)>> {
    let url = normalize_loopback_control_url(&state.url)
        .ok_or_else(|| CliError::Auth("Invalid daemon control URL".into()))?;
    let address = url
        .strip_prefix("http://")
        .ok_or_else(|| CliError::Auth("Invalid daemon control URL".into()))?;
    let request = format!(
        "{method} {path} HTTP/1.1\r\nhost: {address}\r\n{DAEMON_CONTROL_CAPABILITY_HEADER}: {}\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n",
        state.capability,
        body.len()
    );
    let Some(response) = send_loopback_http(
        address,
        request.as_bytes(),
        body,
        Duration::from_secs(5),
        Some(64 * 1024),
    )
    .await
    else {
        return Ok(None);
    };
    let split = response
        .windows(4)
        .position(|window| window == b"\r\n\r\n")
        .ok_or_else(|| CliError::Auth("Malformed daemon control response".into()))?;
    let headers = String::from_utf8_lossy(&response[..split]);
    let status = http_response_status(&headers)
        .ok_or_else(|| CliError::Auth("Malformed daemon control response".into()))?;
    Ok(Some((status, response[split + 4..].to_vec())))
}

pub(crate) fn http_response_status(response: &str) -> Option<u16> {
    response
        .lines()
        .next()?
        .split_whitespace()
        .nth(1)?
        .parse()
        .ok()
}

/// The URL and capability policy stays with each local-control caller.
pub(crate) async fn send_loopback_http(
    address: &str,
    request: &[u8],
    body: &[u8],
    timeout: Duration,
    response_limit: Option<u64>,
) -> Option<Vec<u8>> {
    tokio::time::timeout(timeout, async {
        let mut stream = tokio::net::TcpStream::connect(address).await?;
        stream.write_all(request).await?;
        stream.write_all(body).await?;
        stream.flush().await?;
        let mut response = Vec::new();
        if let Some(limit) = response_limit {
            stream.take(limit).read_to_end(&mut response).await?;
        } else {
            stream.read_to_end(&mut response).await?;
        }
        Ok::<Vec<u8>, std::io::Error>(response)
    })
    .await
    .ok()?
    .ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn control_urls_are_exact_loopback_origins() {
        assert_eq!(
            normalize_loopback_control_url("http://127.0.0.1:4455"),
            Some("http://127.0.0.1:4455".into())
        );
        assert_eq!(
            normalize_loopback_control_url("http://[::1]:4455/"),
            Some("http://[::1]:4455".into())
        );
        for invalid in [
            "http://localhost:4455",
            "https://127.0.0.1:4455",
            "http://127.0.0.1",
            "http://127.0.0.1:4455/path",
            "http://user@127.0.0.1:4455",
        ] {
            assert_eq!(normalize_loopback_control_url(invalid), None, "{invalid}");
        }
    }

    #[tokio::test]
    async fn rejoin_wakes_only_the_disabled_supervisor_for_this_hub_and_generation() {
        let root = xmatrix_test_support::TempDir::new("rejoin");
        let hub = "https://hub.example.com";
        assert!(!wake_disabled_after_rejoin(&root, hub).await.unwrap());
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let generation = "00000000-0000-0000-0000-000000000003";
        persist_control_state(
            &root,
            &DaemonControlState {
                schema_version: DAEMON_CONTROL_SCHEMA_VERSION,
                generation: generation.into(),
                pid: std::process::id(),
                url: format!("http://{}", listener.local_addr().unwrap()),
                capability: "c".repeat(32),
                updated_at: "1".into(),
            },
        )
        .unwrap();
        let server = tokio::spawn(async move {
            for (state, origin, epoch) in [
                ("ready", hub, generation),
                ("disabled", "https://other.example.com", generation),
                ("disabled", hub, "replaced"),
                ("disabled", hub, generation),
                ("starting", hub, generation),
            ] {
                let (mut stream, _) = listener.accept().await.unwrap();
                let mut first_line = String::new();
                tokio::io::AsyncBufReadExt::read_line(
                    &mut tokio::io::BufReader::new(&mut stream),
                    &mut first_line,
                )
                .await
                .unwrap();
                let body = if state == "starting" {
                    assert_eq!(first_line, "POST /daemon/restart HTTP/1.1\r\n");
                    serde_json::json!({"lifecycle":state})
                } else {
                    assert_eq!(first_line, "GET /daemon/status HTTP/1.1\r\n");
                    serde_json::json!({"schemaVersion":1, "lifecycle":state, "generation":epoch, "hubUrl":origin, "updatedAt":"1"})
                }.to_string();
                let response = format!(
                    "HTTP/1.1 200 OK\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{body}",
                    body.len()
                );
                stream.write_all(response.as_bytes()).await.unwrap();
            }
        });
        for expected in [false, false, false, true] {
            assert_eq!(
                wake_disabled_after_rejoin(&root, hub).await.unwrap(),
                expected
            );
        }
        server.await.unwrap();
    }

    #[tokio::test]
    async fn restart_sends_capability_and_reads_lifecycle() {
        let root = std::env::temp_dir().join(format!(
            "xmatrix-daemon-control-test-{}",
            uuid::Uuid::new_v4()
        ));
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        persist_control_state(
            &root,
            &DaemonControlState {
                schema_version: DAEMON_CONTROL_SCHEMA_VERSION,
                generation: "00000000-0000-0000-0000-000000000002".into(),
                pid: std::process::id(),
                url: format!("http://{address}"),
                capability: "a".repeat(32),
                updated_at: "1".into(),
            },
        )
        .unwrap();
        let server = tokio::spawn(async move {
            let (mut stream, _) = listener.accept().await.unwrap();
            let mut request = Vec::new();
            while request.len() < 4096 && !request.windows(4).any(|window| window == b"\r\n\r\n") {
                let mut chunk = [0_u8; 512];
                let read = stream.read(&mut chunk).await.unwrap();
                if read == 0 {
                    break;
                }
                request.extend_from_slice(&chunk[..read]);
            }
            let text = String::from_utf8_lossy(&request);
            assert!(text.starts_with("POST /daemon/restart HTTP/1.1"));
            assert!(text.contains(
                "x-xmatrix-daemon-control-capability: aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
            ));
            let body = r#"{"lifecycle":"draining"}"#;
            let response = format!(
                "HTTP/1.1 202 Accepted\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{body}",
                body.len()
            );
            stream.write_all(response.as_bytes()).await.unwrap();
        });

        let outcome = request_daemon_restart(&root).await.unwrap();
        assert_eq!(
            outcome,
            DaemonControlOutcome::Available(DaemonControlResponse {
                lifecycle: "draining".into(),
            })
        );
        server.await.unwrap();
        let _ = std::fs::remove_dir_all(root);
    }
}
