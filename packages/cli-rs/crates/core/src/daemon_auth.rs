use std::path::PathBuf;
use std::time::Duration;

use serde::{Deserialize, Serialize};

use crate::config;
use crate::error::{CliError, Result};

pub const IDLE_OWNER_CHANGED: &str = "idle_profile_owner_changed";
pub const BUSY_OWNER_CHANGED: &str = "busy_profile_owner_changed";
pub const SESSION_OWNER_PATH: &str = "/auth/session/owner";
pub const SESSION_RELOAD_PATH: &str = "/auth/session/reload";
pub const ENVIRONMENT_SWITCH_STOP_PATH: &str = "/auth/environment-switch/stop";
pub const SESSION_RELOAD_CAPABILITY_HEADER: &str = "x-xmatrix-session-reload-capability";

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DaemonAuthBrokerState {
    pub url: String,
    pub updated_at: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub session_reload_capability: Option<String>,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum DaemonSessionReloadOutcome {
    Reloaded,
    AlreadyCurrent,
    Unavailable,
    Unsupported,
}

#[derive(Deserialize)]
struct SessionReloadResponse {
    reloaded: bool,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DaemonSessionOwnerStatus {
    pub user_id: String,
    pub active_runs: usize,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ErrorResponse {
    code: Option<String>,
    error: Option<String>,
    active_runs: Option<usize>,
}

pub(crate) fn broker_state_path() -> PathBuf {
    config::config_dir().join("daemon-auth-broker.json")
}

pub async fn reload_saved_session_in_local_daemon() -> Result<DaemonSessionReloadOutcome> {
    let Some(state) = load_broker_state().await? else {
        return Ok(DaemonSessionReloadOutcome::Unavailable);
    };
    reload_saved_session_from_broker_state(state).await
}

pub async fn local_daemon_session_owner() -> Result<Option<DaemonSessionOwnerStatus>> {
    let Some(state) = load_broker_state().await? else {
        return Ok(None);
    };
    local_daemon_session_owner_from_broker_state(state).await
}

async fn local_daemon_session_owner_from_broker_state(
    state: DaemonAuthBrokerState,
) -> Result<Option<DaemonSessionOwnerStatus>> {
    let Some((status, body)) = send_broker_control_request(state, SESSION_OWNER_PATH).await? else {
        return Ok(None);
    };
    if !(200..300).contains(&status) {
        return Ok(None);
    }
    let parsed = serde_json::from_str::<DaemonSessionOwnerStatus>(&body).ok();
    Ok(parsed.filter(|owner| !owner.user_id.trim().is_empty()))
}

pub(crate) async fn load_broker_state() -> Result<Option<DaemonAuthBrokerState>> {
    let Some(raw) =
        crate::fs::missing_file_as_none(tokio::fs::read_to_string(broker_state_path()).await)?
    else {
        return Ok(None);
    };
    let state: DaemonAuthBrokerState = serde_json::from_str(&raw)
        .map_err(|err| CliError::Auth(format!("Invalid local daemon auth broker state: {err}")))?;
    Ok(Some(state))
}

async fn send_broker_control_request(
    state: DaemonAuthBrokerState,
    path: &str,
) -> Result<Option<(u16, String)>> {
    let Some(capability) = state
        .session_reload_capability
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    else {
        return Ok(Some((404, String::new())));
    };
    if !crate::daemon_control::valid_capability_token(capability, 1) {
        return Err(CliError::Auth(
            "Invalid local daemon session reload capability".into(),
        ));
    }
    let Some((status, body)) = crate::daemon_control::send_loopback_json_request(
        &state.url,
        SESSION_RELOAD_CAPABILITY_HEADER,
        capability,
        "POST",
        path,
        b"{}",
        Duration::from_secs(5),
        None,
        "Invalid local daemon auth broker URL",
        "Malformed local daemon control response",
    )
    .await?
    else {
        return Ok(None);
    };
    Ok(Some((status, String::from_utf8_lossy(&body).into_owned())))
}

async fn reload_saved_session_from_broker_state(
    state: DaemonAuthBrokerState,
) -> Result<DaemonSessionReloadOutcome> {
    let Some((status, body)) = send_broker_control_request(state, SESSION_RELOAD_PATH).await?
    else {
        return Ok(DaemonSessionReloadOutcome::Unavailable);
    };
    if status == 404 {
        return Ok(DaemonSessionReloadOutcome::Unsupported);
    }
    if !(200..300).contains(&status) {
        let payload = serde_json::from_str::<ErrorResponse>(&body).ok();
        if status == 409
            && payload.as_ref().and_then(|p| p.code.as_deref()) == Some(IDLE_OWNER_CHANGED)
        {
            return Err(CliError::DaemonOwnerChanged);
        }
        if status == 409
            && payload.as_ref().and_then(|p| p.code.as_deref()) == Some(BUSY_OWNER_CHANGED)
        {
            return Err(CliError::DaemonOwnerBusy {
                active_runs: payload.and_then(|p| p.active_runs).unwrap_or(0),
            });
        }
        return Err(CliError::Auth(
            payload
                .and_then(|value| value.error)
                .unwrap_or_else(|| format!("Daemon session reload failed with status {status}")),
        ));
    }

    let payload: SessionReloadResponse = serde_json::from_str(&body)?;
    Ok(if payload.reloaded {
        DaemonSessionReloadOutcome::Reloaded
    } else {
        DaemonSessionReloadOutcome::AlreadyCurrent
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::{http_json, spawn_http_replies};

    #[tokio::test]
    async fn broker_session_reload_busy_owner_and_owner_status() {
        let (addr, _, server) = spawn_http_replies(vec![
            http_json("200 OK", r#"{"reloaded":true}"#),
            http_json(
                "409 Conflict",
                r#"{"code":"busy_profile_owner_changed","activeRuns":2,"error":"busy"}"#,
            ),
            http_json("200 OK", r#"{"userId":"user:a","activeRuns":3}"#),
        ])
        .await;
        let state = || DaemonAuthBrokerState {
            url: format!("http://{addr}"),
            updated_at: "1".into(),
            session_reload_capability: Some("reload-test".into()),
        };

        assert_eq!(
            reload_saved_session_from_broker_state(state())
                .await
                .unwrap(),
            DaemonSessionReloadOutcome::Reloaded
        );
        let err = reload_saved_session_from_broker_state(state())
            .await
            .unwrap_err();
        assert!(
            matches!(err, CliError::DaemonOwnerBusy { active_runs: 2 }),
            "{err:?}"
        );
        assert_eq!(
            local_daemon_session_owner_from_broker_state(state())
                .await
                .unwrap(),
            Some(DaemonSessionOwnerStatus {
                user_id: "user:a".into(),
                active_runs: 3,
            })
        );

        let reqs = server.await.unwrap();
        assert!(reqs[0].starts_with("POST /auth/session/reload HTTP/1.1"));
        assert!(
            reqs[0]
                .to_ascii_lowercase()
                .contains("x-xmatrix-session-reload-capability: reload-test")
        );
        assert!(reqs[2].starts_with("POST /auth/session/owner HTTP/1.1"));
    }
}
