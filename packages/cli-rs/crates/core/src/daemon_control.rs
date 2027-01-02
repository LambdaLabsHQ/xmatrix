use std::net::IpAddr;
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tokio::io::{AsyncReadExt, AsyncWriteExt};

use crate::config;
use crate::error::{CliError, Result};

pub const DAEMON_CONTROL_SCHEMA_VERSION: u32 = 1;
pub const MACHINE_NAME_REQUIRED: &str = "machine-name-required";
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
    if crate::fs::metadata_if_exists(path)?.is_some_and(|m| m.file_type().is_symlink()) {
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
    config::write_private_file_atomically(path, &serde_json::to_vec_pretty(value)?)
        .map_err(CliError::Io)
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
    if let Some(raw) = crate::fs::missing_file_as_none(std::fs::read_to_string(&path))?
        && serde_json::from_str::<DaemonControlState>(&raw)
            .is_ok_and(|s| s.generation == generation)
    {
        std::fs::remove_file(path)?;
    }
    Ok(())
}

async fn request_control_json<T: serde::de::DeserializeOwned>(
    state: &DaemonControlState,
    path: &str,
    method: &str,
    body: &[u8],
    ok_statuses: &[u16],
    label: &str,
) -> Result<DaemonControlOutcome<T>> {
    let Some((status, response_body)) = send_loopback_json_request(
        &state.url,
        DAEMON_CONTROL_CAPABILITY_HEADER,
        &state.capability,
        method,
        path,
        body,
        Duration::from_secs(5),
        Some(64 * 1024),
        "Invalid daemon control URL",
        "Malformed daemon control response",
    )
    .await?
    else {
        return Ok(DaemonControlOutcome::Unavailable);
    };
    if status == 404 {
        return Ok(DaemonControlOutcome::Unsupported);
    }
    if !ok_statuses.contains(&status) {
        return Err(CliError::Auth(format!(
            "Daemon {label} request failed with status {status}"
        )));
    }
    serde_json::from_slice(&response_body)
        .map(DaemonControlOutcome::Available)
        .map_err(|err| CliError::Auth(format!("Malformed daemon {label}: {err}")))
}

pub async fn daemon_status(config_dir: &Path) -> Result<DaemonControlOutcome<DaemonStatus>> {
    match load_control_state(config_dir)? {
        Some(state) => {
            request_control_json(&state, DAEMON_STATUS_PATH, "GET", &[], &[200], "status").await
        }
        None => Ok(DaemonControlOutcome::Unavailable),
    }
}

pub async fn request_daemon_restart(
    config_dir: &Path,
) -> Result<DaemonControlOutcome<DaemonControlResponse>> {
    match load_control_state(config_dir)? {
        Some(state) => restart_with_state(&state, b"{}").await,
        None => Ok(DaemonControlOutcome::Unavailable),
    }
}

async fn restart_with_state(
    state: &DaemonControlState,
    body: &[u8],
) -> Result<DaemonControlOutcome<DaemonControlResponse>> {
    request_control_json(
        state,
        DAEMON_RESTART_PATH,
        "POST",
        body,
        &[200, 202],
        "restart",
    )
    .await
}

pub async fn wake_disabled_after_rejoin(config_dir: &Path, hub_url: &str) -> Result<bool> {
    wake_idle_daemon(
        config_dir,
        hub_url,
        "disabled",
        br#"{"onlyIfDisabled":true}"#,
    )
    .await
}

pub async fn wake_after_naming(config_dir: &Path, hub_url: &str) -> Result<bool> {
    wake_idle_daemon(
        config_dir,
        hub_url,
        MACHINE_NAME_REQUIRED,
        br#"{"onlyIfNameRequired":true}"#,
    )
    .await
}

async fn wake_idle_daemon(
    config_dir: &Path,
    hub_url: &str,
    expected: &str,
    body: &[u8],
) -> Result<bool> {
    let Some(state) = load_control_state(config_dir)? else {
        return Ok(false);
    };
    let DaemonControlOutcome::Available(status) = request_control_json::<DaemonStatus>(
        &state,
        DAEMON_STATUS_PATH,
        "GET",
        &[],
        &[200],
        "status",
    )
    .await?
    else {
        return Ok(false);
    };
    if status.lifecycle != expected
        || status.generation != state.generation
        || config::normalized_hub_origin(&status.hub_url) != config::normalized_hub_origin(hub_url)
    {
        return Ok(false);
    }
    Ok(matches!(
        restart_with_state(&state, body).await?,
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

pub(crate) fn valid_capability_token(value: &str, min_len: usize) -> bool {
    (min_len..=256).contains(&value.len())
        && value
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_'))
}

fn validate_control_state(state: &DaemonControlState) -> Result<()> {
    if state.schema_version != DAEMON_CONTROL_SCHEMA_VERSION
        || state.pid == 0
        || uuid::Uuid::parse_str(&state.generation)
            .ok()
            .is_none_or(|parsed| parsed.to_string() != state.generation)
        || !valid_capability_token(&state.capability, 32)
        || normalize_loopback_control_url(&state.url).as_deref() != Some(state.url.as_str())
    {
        return Err(CliError::Auth("Invalid daemon control state".into()));
    }
    Ok(())
}

pub(crate) fn normalize_loopback_control_url(value: &str) -> Option<String> {
    let mut url = reqwest::Url::parse(value.trim()).ok()?;
    if url.scheme() != "http"
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
        || !matches!(url.path(), "" | "/")
        || url.port().is_none()
    {
        return None;
    }
    let ip = url
        .host_str()?
        .trim_matches(|c| c == '[' || c == ']')
        .parse::<IpAddr>()
        .ok()?;
    if !ip.is_loopback() {
        return None;
    }
    url.set_path("");
    Some(url.as_str().trim_end_matches('/').to_string())
}

#[allow(clippy::too_many_arguments)]
pub(crate) async fn send_loopback_json_request(
    url: &str,
    capability_header: &str,
    capability: &str,
    method: &str,
    path: &str,
    body: &[u8],
    timeout: Duration,
    response_limit: Option<u64>,
    invalid_url_error: &str,
    malformed_response_error: &str,
) -> Result<Option<(u16, Vec<u8>)>> {
    let url = normalize_loopback_control_url(url)
        .ok_or_else(|| CliError::Auth(invalid_url_error.into()))?;
    let address = url
        .strip_prefix("http://")
        .ok_or_else(|| CliError::Auth(invalid_url_error.into()))?;
    let mut wire = format!(
        "{method} {path} HTTP/1.1\r\nhost: {address}\r\n{capability_header}: {capability}\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n",
        body.len()
    )
    .into_bytes();
    wire.extend_from_slice(body);
    let Some(response) = tokio::time::timeout(timeout, async {
        let mut stream = tokio::net::TcpStream::connect(address).await?;
        stream.write_all(&wire).await?;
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
    .ok()
    .and_then(std::result::Result::ok) else {
        return Ok(None);
    };
    let split = response
        .windows(4)
        .position(|w| w == b"\r\n\r\n")
        .ok_or_else(|| CliError::Auth(malformed_response_error.into()))?;
    let status = http_response_status(&String::from_utf8_lossy(&response[..split]))
        .ok_or_else(|| CliError::Auth(malformed_response_error.into()))?;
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::{http_json, spawn_http_replies};
    use xmatrix_test_support::TempDir;

    fn write_state(
        root: &std::path::Path,
        addr: std::net::SocketAddr,
        generation: &str,
        cap: &str,
    ) {
        persist_control_state(
            root,
            &DaemonControlState {
                schema_version: DAEMON_CONTROL_SCHEMA_VERSION,
                generation: generation.into(),
                pid: std::process::id(),
                url: format!("http://{addr}"),
                capability: cap.into(),
                updated_at: "1".into(),
            },
        )
        .unwrap();
    }

    #[test]
    fn control_urls_are_exact_loopback_origins() {
        for (url, expected) in [
            ("http://127.0.0.1:4455", Some("http://127.0.0.1:4455")),
            ("http://[::1]:4455/", Some("http://[::1]:4455")),
            ("http://localhost:4455", None),
            ("https://127.0.0.1:4455", None),
            ("http://127.0.0.1", None),
            ("http://127.0.0.1:4455/path", None),
            ("http://user@127.0.0.1:4455", None),
        ] {
            assert_eq!(
                normalize_loopback_control_url(url).as_deref(),
                expected,
                "{url}"
            );
        }
    }

    #[tokio::test]
    async fn rejoin_wakes_only_matching_disabled_supervisor_and_restart_sends_capability() {
        let root = TempDir::new("rejoin");
        let hub = "https://hub.example.com";
        let generation = "00000000-0000-0000-0000-000000000003";
        assert!(!wake_disabled_after_rejoin(&root, hub).await.unwrap());

        let status_body = |state: &str, origin: &str, epoch: &str| {
            http_json(
                "200 OK",
                &serde_json::json!({"schemaVersion":1,"lifecycle":state,"generation":epoch,"hubUrl":origin,"updatedAt":"1"}).to_string(),
            )
        };
        let (addr, _, server) = spawn_http_replies(vec![
            status_body("ready", hub, generation),
            status_body("disabled", "https://other.example.com", generation),
            status_body("disabled", hub, "replaced"),
            status_body("disabled", hub, generation),
            http_json("200 OK", r#"{"lifecycle":"starting"}"#),
        ])
        .await;
        write_state(&root, addr, generation, &"c".repeat(32));
        for expected in [false, false, false, true] {
            assert_eq!(
                wake_disabled_after_rejoin(&root, hub).await.unwrap(),
                expected
            );
        }
        let reqs = server.await.unwrap();
        for req in &reqs[..4] {
            assert!(req.starts_with("GET /daemon/status HTTP/1.1\r\n"));
        }
        assert!(reqs[4].starts_with("POST /daemon/restart HTTP/1.1\r\n"));

        let root2 = TempDir::new("restart");
        let (addr, _, server) = spawn_http_replies(vec![http_json(
            "202 Accepted",
            r#"{"lifecycle":"draining"}"#,
        )])
        .await;
        write_state(
            &root2,
            addr,
            "00000000-0000-0000-0000-000000000002",
            &"a".repeat(32),
        );
        assert_eq!(
            request_daemon_restart(&root2).await.unwrap(),
            DaemonControlOutcome::Available(DaemonControlResponse {
                lifecycle: "draining".into(),
            })
        );
        let req = &server.await.unwrap()[0];
        assert!(req.starts_with("POST /daemon/restart HTTP/1.1"));
        assert!(
            req.contains("x-xmatrix-daemon-control-capability: aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")
        );
    }
}
