use std::path::PathBuf;
use std::sync::{Arc, RwLock};

use serde::{Deserialize, Serialize};
use xmatrix_cli_core::config;
use xmatrix_cli_core::daemon_control::{
    DAEMON_CONTROL_CAPABILITY_HEADER, DAEMON_CONTROL_SCHEMA_VERSION, DAEMON_RESTART_PATH,
    DAEMON_STATUS_PATH, DaemonControlResponse, DaemonControlState, DaemonStatus,
    persist_control_state, remove_control_state_if_generation,
};
use xmatrix_cli_core::error::{CliError, Result};

const CONTROL_REQUEST_MAX_BYTES: usize = 64 * 1024;
const CONTROL_REQUEST_TIMEOUT_SECS: u64 = 5;

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub(crate) enum DaemonLifecycleState {
    Disabled,
    #[serde(rename = "machine-name-required")]
    NameRequired,
    Starting,
    Ready,
    Reconnecting,
    Draining,
    Backoff,
    Degraded,
}

pub(crate) fn lifecycle_label(state: DaemonLifecycleState) -> &'static str {
    match state {
        DaemonLifecycleState::Disabled => "disabled",
        DaemonLifecycleState::NameRequired => {
            xmatrix_cli_core::daemon_control::MACHINE_NAME_REQUIRED
        }
        DaemonLifecycleState::Starting => "starting",
        DaemonLifecycleState::Ready => "ready",
        DaemonLifecycleState::Reconnecting => "reconnecting",
        DaemonLifecycleState::Draining => "draining",
        DaemonLifecycleState::Backoff => "backoff",
        DaemonLifecycleState::Degraded => "degraded",
    }
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub(crate) struct DaemonStateSnapshot {
    pub generation: String,
    pub hub_url: String,
    pub lifecycle: DaemonLifecycleState,
    pub detail: Option<String>,
    pub updated_at: String,
}

impl DaemonStateSnapshot {
    fn to_status(&self) -> DaemonStatus {
        DaemonStatus {
            schema_version: DAEMON_CONTROL_SCHEMA_VERSION,
            generation: self.generation.clone(),
            hub_url: self.hub_url.clone(),
            lifecycle: lifecycle_label(self.lifecycle).into(),
            detail: self.detail.clone(),
            updated_at: self.updated_at.clone(),
        }
    }
}

#[derive(Clone)]
pub(crate) struct DaemonStateTracker {
    config_dir: PathBuf,
    generation: String,
    state: Arc<RwLock<DaemonStateSnapshot>>,
}

impl DaemonStateTracker {
    pub(crate) fn new(config_dir: PathBuf, hub_url: String) -> Self {
        let generation = uuid::Uuid::new_v4().to_string();
        let snapshot = DaemonStateSnapshot {
            generation: generation.clone(),
            hub_url,
            lifecycle: DaemonLifecycleState::Starting,
            detail: None,
            updated_at: config::unix_now_secs().to_string(),
        };
        Self {
            config_dir,
            generation,
            state: Arc::new(RwLock::new(snapshot)),
        }
    }

    pub(crate) fn generation(&self) -> &str {
        &self.generation
    }

    pub(crate) fn config_dir(&self) -> &std::path::Path {
        &self.config_dir
    }

    pub(crate) fn snapshot(&self) -> Result<DaemonStateSnapshot> {
        self.state
            .read()
            .map(|state| state.clone())
            .map_err(|_| CliError::Launch("Daemon state tracker is poisoned".into()))
    }

    pub(crate) fn set_state(
        &self,
        lifecycle: DaemonLifecycleState,
        detail: Option<String>,
    ) -> Result<()> {
        let mut state = self
            .state
            .write()
            .map_err(|_| CliError::Launch("Daemon state tracker is poisoned".into()))?;
        state.lifecycle = lifecycle;
        state.detail = detail;
        state.updated_at = config::unix_now_secs().to_string();
        Ok(())
    }

    pub(crate) fn control_response(&self) -> Result<DaemonControlResponse> {
        let snapshot = self.snapshot()?;
        Ok(DaemonControlResponse {
            lifecycle: lifecycle_label(snapshot.lifecycle).into(),
        })
    }
}

pub(crate) struct DaemonRestartCommand {
    pub(crate) only_if_idle: Option<DaemonLifecycleState>,
    pub(crate) response: tokio::sync::oneshot::Sender<Result<DaemonControlResponse>>,
}

pub(crate) struct DaemonControlServer {
    config_dir: PathBuf,
    generation: String,
    task: tokio::task::JoinHandle<()>,
}

impl DaemonControlServer {
    pub(crate) async fn spawn(
        tracker: DaemonStateTracker,
    ) -> Result<(Self, tokio::sync::mpsc::Receiver<DaemonRestartCommand>)> {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
            .await
            .map_err(|err| CliError::Launch(format!("Failed to bind daemon control: {err}")))?;
        let address = listener.local_addr()?;
        let capability = uuid::Uuid::new_v4().to_string();
        let generation = tracker.generation().to_string();
        let config_dir = tracker.config_dir().to_path_buf();
        persist_control_state(
            &config_dir,
            &DaemonControlState {
                schema_version: DAEMON_CONTROL_SCHEMA_VERSION,
                generation: generation.clone(),
                pid: std::process::id(),
                url: format!("http://{address}"),
                capability: capability.clone(),
                updated_at: config::unix_now_secs().to_string(),
            },
        )?;
        let (command_tx, command_rx) = tokio::sync::mpsc::channel(16);
        let task = tokio::spawn(async move {
            loop {
                let stream = match listener.accept().await {
                    Ok((stream, _)) => stream,
                    Err(error) => {
                        crate::survive_accept_error("daemon control", error).await;
                        continue;
                    }
                };
                let tracker = tracker.clone();
                let capability = capability.clone();
                let command_tx = command_tx.clone();
                tokio::spawn(async move {
                    handle_control_request(stream, tracker, capability, command_tx).await;
                });
            }
        });
        Ok((
            Self {
                config_dir,
                generation,
                task,
            },
            command_rx,
        ))
    }
}

impl Drop for DaemonControlServer {
    fn drop(&mut self) {
        self.task.abort();
        let _ = remove_control_state_if_generation(&self.config_dir, &self.generation);
    }
}

async fn handle_control_request(
    mut stream: tokio::net::TcpStream,
    tracker: DaemonStateTracker,
    capability: String,
    command_tx: tokio::sync::mpsc::Sender<DaemonRestartCommand>,
) {
    let (status, body) = match xmatrix_cli_core::local_http_response::read_local_http_request(
        &mut stream,
        CONTROL_REQUEST_MAX_BYTES,
        CONTROL_REQUEST_MAX_BYTES,
        std::time::Duration::from_secs(CONTROL_REQUEST_TIMEOUT_SECS),
        true,
    )
    .await
    {
        Err(error) => ("400 Bad Request", error_body(&error)),
        Ok(request)
            if request.header(DAEMON_CONTROL_CAPABILITY_HEADER) != Some(capability.as_str()) =>
        {
            ("401 Unauthorized", r#"{"error":"unauthorized"}"#.into())
        }
        Ok(request) => route_control_request(&request, tracker, command_tx).await,
    };
    write_response(&mut stream, status, &body).await;
}

async fn route_control_request(
    request: &xmatrix_cli_core::local_http_response::LocalHttpRequest,
    tracker: DaemonStateTracker,
    command_tx: tokio::sync::mpsc::Sender<DaemonRestartCommand>,
) -> (&'static str, String) {
    let result = match (request.method.as_str(), request.path.as_str()) {
        ("GET", DAEMON_STATUS_PATH) => tracker.snapshot().map(|snapshot| {
            (
                "200 OK",
                serde_json::to_string(&snapshot.to_status()).unwrap_or_else(|_| "{}".into()),
            )
        }),
        ("POST", DAEMON_RESTART_PATH) => {
            #[derive(Deserialize)]
            #[serde(rename_all = "camelCase", deny_unknown_fields)]
            struct Restart {
                #[serde(default)]
                only_if_disabled: bool,
                #[serde(default)]
                only_if_name_required: bool,
            }
            let Ok(restart) = serde_json::from_slice::<Restart>(&request.body) else {
                return ("400 Bad Request", error_body(&"Invalid restart request"));
            };
            let only_if_idle = match (restart.only_if_disabled, restart.only_if_name_required) {
                (false, false) => None,
                (true, false) => Some(DaemonLifecycleState::Disabled),
                (false, true) => Some(DaemonLifecycleState::NameRequired),
                (true, true) => {
                    return (
                        "400 Bad Request",
                        error_body(&"Conflicting wake conditions"),
                    );
                }
            };
            let (response_tx, response_rx) = tokio::sync::oneshot::channel();
            if command_tx
                .send(DaemonRestartCommand {
                    only_if_idle,
                    response: response_tx,
                })
                .await
                .is_err()
            {
                Err(CliError::Launch(
                    "Daemon control command loop is unavailable".into(),
                ))
            } else {
                match tokio::time::timeout(
                    std::time::Duration::from_secs(CONTROL_REQUEST_TIMEOUT_SECS),
                    response_rx,
                )
                .await
                {
                    Ok(Ok(Ok(response))) => Ok((
                        if response.lifecycle == "ready" {
                            "200 OK"
                        } else {
                            "202 Accepted"
                        },
                        serde_json::to_string(&response).unwrap_or_else(|_| "{}".into()),
                    )),
                    Ok(Ok(Err(error))) => Err(error),
                    Ok(Err(_)) | Err(_) => Err(CliError::Launch(
                        "Daemon control command response timed out".into(),
                    )),
                }
            }
        }
        _ => return ("404 Not Found", r#"{"error":"not found"}"#.into()),
    };
    match result {
        Ok(response) => response,
        Err(error) => ("409 Conflict", error_body(&error)),
    }
}

async fn write_response(stream: &mut tokio::net::TcpStream, status: &str, body: &str) {
    xmatrix_cli_core::local_http_response::write_local_http_json_response(
        stream, status, body, false, true,
    )
    .await;
}

fn error_body(error: &impl std::fmt::Display) -> String {
    serde_json::json!({ "error": error.to_string() }).to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    #[tokio::test]
    async fn control_server_requires_capability_and_handles_status_and_restart() {
        let root = std::env::temp_dir().join(format!(
            "xmatrix-daemon-control-server-{}",
            uuid::Uuid::new_v4()
        ));
        let tracker = DaemonStateTracker::new(root.clone(), "https://example.com".into());
        let (server, mut commands) = DaemonControlServer::spawn(tracker.clone()).await.unwrap();

        let control: DaemonControlState = serde_json::from_str(
            &std::fs::read_to_string(root.join("daemon-control.json")).unwrap(),
        )
        .unwrap();
        let address = control.url.trim_start_matches("http://");
        let mut unauthorized = tokio::net::TcpStream::connect(address).await.unwrap();
        unauthorized
            .write_all(
                b"GET /daemon/status HTTP/1.1\r\nhost: 127.0.0.1\r\ncontent-length: 0\r\nconnection: close\r\n\r\n",
            )
            .await
            .unwrap();
        let mut response = Vec::new();
        unauthorized.read_to_end(&mut response).await.unwrap();
        assert!(String::from_utf8_lossy(&response).starts_with("HTTP/1.1 401 Unauthorized"));

        let tracker_for_cmd = tracker.clone();
        let cmd_task = tokio::spawn(async move {
            let command = commands.recv().await.unwrap();
            assert_eq!(command.only_if_idle, None);
            tracker_for_cmd
                .set_state(DaemonLifecycleState::Draining, Some("restarting".into()))
                .unwrap();
            command
                .response
                .send(tracker_for_cmd.control_response())
                .unwrap();
            commands
        });
        let outcome = xmatrix_cli_core::daemon_control::request_daemon_restart(&root)
            .await
            .unwrap();
        assert_eq!(
            outcome,
            xmatrix_cli_core::daemon_control::DaemonControlOutcome::Available(
                DaemonControlResponse {
                    lifecycle: "draining".into(),
                }
            )
        );
        let mut commands = cmd_task.await.unwrap();

        let status = xmatrix_cli_core::daemon_control::daemon_status(&root)
            .await
            .unwrap();
        assert!(matches!(
            status,
            xmatrix_cli_core::daemon_control::DaemonControlOutcome::Available(DaemonStatus {
                lifecycle,
                ..
            }) if lifecycle == "draining"
        ));

        use xmatrix_cli_core::daemon_control::{wake_after_naming, wake_disabled_after_rejoin};
        for state in [
            DaemonLifecycleState::Disabled,
            DaemonLifecycleState::NameRequired,
        ] {
            tracker.set_state(state, None).unwrap();
            let hub = "https://example.com";
            let wake = async {
                if state == DaemonLifecycleState::NameRequired {
                    assert!(!wake_disabled_after_rejoin(&root, hub).await.unwrap());
                    assert!(
                        !wake_after_naming(&root, "https://other.example.com")
                            .await
                            .unwrap()
                    );
                    wake_after_naming(&root, hub).await
                } else {
                    assert!(!wake_after_naming(&root, hub).await.unwrap());
                    wake_disabled_after_rejoin(&root, hub).await
                }
            };
            let receive = async {
                let command = commands.recv().await.unwrap();
                assert_eq!(command.only_if_idle, Some(state));
                command.response.send(tracker.control_response()).unwrap();
            };
            tokio::time::timeout(std::time::Duration::from_secs(8), async {
                let (woke, ()) = tokio::join!(wake, receive);
                assert!(woke.unwrap());
            })
            .await
            .unwrap();
        }
        drop(server);
        assert!(!root.join("daemon-control.json").exists());
        let _ = std::fs::remove_dir_all(root);
    }
}
