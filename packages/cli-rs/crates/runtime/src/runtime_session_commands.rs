//! `xmatrix session` — how the Desktop App hands a Hub session to the CLI's
//! credential store and reads back the resolved local context, so session
//! files and their migration have exactly one implementation.

use serde::Deserialize;
use serde_json::{Value, json};
use xmatrix_cli_args::SessionCommand;
use xmatrix_cli_core::config::{
    self, CliSession, load_session_for_hub, normalized_hub_origin, save_session,
};
use xmatrix_cli_core::daemon_auth::{self, DaemonSessionReloadOutcome};
use xmatrix_cli_core::error::{self, CliError};
use xmatrix_cli_core::protocol::AuthUser;

/// The Hub's CLI session exchange response, as the App receives it.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SessionImport {
    /// Foreground Desktop setup only. A background session refresh never
    /// names a Machine or changes the running daemon's owner.
    #[serde(default)]
    pub setup_machine: bool,
    /// Set only after the user explicitly confirms replacing a different
    /// running account that still holds active Agent grants.
    #[serde(default)]
    pub force_replace_owner: bool,
    pub token: String,
    #[serde(default)]
    pub refresh_token: Option<String>,
    pub user: AuthUser,
    pub hub_url: String,
    #[serde(default)]
    pub relay_url: String,
    #[serde(default)]
    pub expires_at: Option<String>,
}

pub(crate) fn parse_session_import(payload: &str) -> error::Result<SessionImport> {
    let import: SessionImport = serde_json::from_str(payload.trim_start_matches('\u{feff}'))
        .map_err(|error| CliError::Auth(format!("Invalid session payload: {error}")))?;
    if import.token.trim().is_empty() || import.user.id.trim().is_empty() {
        return Err(CliError::Auth(
            "Session payload must include a token and a user id".into(),
        ));
    }
    Ok(import)
}

/// Credentials for another Hub are refused rather than stored against the
/// wrong target origin.
pub(crate) fn ensure_hub_matches(payload_hub: &str, admitted_hub: &str) -> error::Result<()> {
    let payload = normalized_hub_origin(payload_hub);
    let admitted = normalized_hub_origin(admitted_hub);
    if payload != admitted {
        return Err(CliError::Auth(format!(
            "This session targets {admitted}; refusing credentials for {payload}"
        )));
    }
    Ok(())
}

fn reload_outcome_name(outcome: &DaemonSessionReloadOutcome) -> &'static str {
    match outcome {
        DaemonSessionReloadOutcome::Reloaded => "reloaded",
        DaemonSessionReloadOutcome::AlreadyCurrent => "already-current",
        DaemonSessionReloadOutcome::Unavailable => "unavailable",
        DaemonSessionReloadOutcome::Unsupported => "unsupported",
    }
}

/// The saved session minus its tokens: everything a client needs to bind a
/// local namespace, nothing it could leak.
pub(crate) fn session_summary(session: &CliSession, with_token: bool) -> Value {
    let mut summary = json!({
        "hubUrl": session.hub_url,
        "relayUrl": session.relay_url,
        "user": session.user,
        "updatedAt": session.updated_at,
        "expiresAt": session.expires_at,
    });
    if with_token {
        summary["token"] = Value::String(session.token.clone());
    }
    summary
}

#[derive(Debug, Eq, PartialEq)]
struct SessionConnectOutcome {
    daemon: &'static str,
    active_runs: Option<usize>,
}

impl SessionConnectOutcome {
    fn status(daemon: &'static str) -> Self {
        Self {
            daemon,
            active_runs: None,
        }
    }
}

async fn restart_local_daemon_if_current(saved: &CliSession) -> error::Result<&'static str> {
    use xmatrix_cli_core::daemon_control::{DaemonControlOutcome, request_daemon_restart};
    // A later sign-in supersedes this request.
    if normalized_hub_origin(&config::active_hub_url().await)
        == normalized_hub_origin(&saved.hub_url)
        && load_session_for_hub(&saved.hub_url)
            .await
            .is_some_and(|held| held.token == saved.token && held.user.id == saved.user.id)
    {
        let outcome = request_daemon_restart(&config::config_dir()).await?;
        if matches!(outcome, DaemonControlOutcome::Available(_)) {
            return Ok("restarting");
        }
    }
    // Either no daemon control server is reachable or a newer sign-in superseded this one.
    Ok("unavailable")
}

async fn connect_imported_session(
    saved: &CliSession,
    setup_machine: bool,
    force_replace_owner: bool,
) -> error::Result<SessionConnectOutcome> {
    use xmatrix_cli_core::machine_naming::{ensure_machine_name, machine_name};
    if setup_machine {
        // The App may find an existing service and never run setup install.
        // Give a new owner the same initial name as setup would, before the
        // daemon attempts enrollment. Keep an existing owner-chosen name.
        let hostname = xmatrix_cli_core::auth::local_hostname();
        ensure_machine_name(saved, None, Some(&hostname)).await?;
    } else {
        let identity = config::machine_identity_for_owner(&saved.user.id).await?;
        if machine_name(&saved.hub_url, &saved.token, &identity.machine_id)
            .await?
            .is_none()
        {
            return Ok(SessionConnectOutcome::status(
                xmatrix_cli_core::daemon_control::MACHINE_NAME_REQUIRED,
            ));
        }
    }
    match daemon_auth::reload_saved_session_in_local_daemon().await {
        Ok(outcome) => Ok(SessionConnectOutcome::status(reload_outcome_name(&outcome))),
        Err(CliError::DaemonOwnerChanged) if setup_machine => Ok(SessionConnectOutcome::status(
            restart_local_daemon_if_current(saved).await?,
        )),
        Err(CliError::DaemonOwnerBusy { .. }) if setup_machine && force_replace_owner => Ok(
            SessionConnectOutcome::status(restart_local_daemon_if_current(saved).await?),
        ),
        Err(CliError::DaemonOwnerBusy { active_runs }) => Ok(SessionConnectOutcome {
            daemon: "owner-busy",
            active_runs: Some(active_runs),
        }),
        Err(_) => Ok(SessionConnectOutcome::status("unavailable")),
    }
}

// Desktop can already have rejoined this Machine at the Hub while the local
// supervisor still holds the lock without a broker. A directory entry permits
// a wake only. Only the live broker can confirm the owner for the write.
async fn recover_desktop_owner(
    import: &SessionImport,
) -> error::Result<Option<daemon_auth::DaemonSessionOwnerStatus>> {
    use std::time::Duration;
    use xmatrix_cli_core::daemon_control::{
        DaemonControlOutcome, daemon_status, wake_disabled_after_rejoin,
    };

    let root = config::config_dir();
    let hub = normalized_hub_origin(&import.hub_url);
    // Startup may discover a missing name while Desktop is waiting for
    // the broker. Follow that transition inside the existing import deadline.
    let status = loop {
        let DaemonControlOutcome::Available(status) = daemon_status(&root).await? else {
            return Ok(None);
        };
        if normalized_hub_origin(&status.hub_url) != hub {
            return Ok(None);
        }
        if let Some(owner) = daemon_auth::local_daemon_session_owner().await? {
            return Ok(Some(owner));
        }
        if !matches!(
            status.lifecycle.as_str(),
            "starting" | "draining" | "backoff"
        ) {
            break status;
        }
        tokio::time::sleep(Duration::from_millis(250)).await;
    };
    match status.lifecycle.as_str() {
        "disabled" | xmatrix_cli_core::daemon_control::MACHINE_NAME_REQUIRED => {
            let Some(saved) = load_session_for_hub(&hub)
                .await
                .filter(|s| s.user.id == import.user.id)
            else {
                return Ok(None);
            };
            let naming =
                status.lifecycle == xmatrix_cli_core::daemon_control::MACHINE_NAME_REQUIRED;
            if naming {
                // Same-owner foreground setup can name the computer before a
                // broker exists. Only the live broker may authorize the write
                // to the local session store below.
                let hostname = xmatrix_cli_core::auth::local_hostname();
                xmatrix_cli_core::machine_naming::ensure_machine_name(
                    &saved,
                    None,
                    Some(&hostname),
                )
                .await?;
            } else {
                let local = config::machine_identity_for_owner(&import.user.id).await?;
                let machines =
                    xmatrix_cli_agent::list_machine_daemons_api(&hub, &import.token).await?;
                if !machines.iter().any(|m| {
                    m.user_id == import.user.id
                        && m.machine_id.as_deref() == Some(local.machine_id.as_str())
                        && m.paused != Some(true)
                }) {
                    return Ok(None);
                }
            }
            if load_session_for_hub(&hub)
                .await
                .is_none_or(|s| s.token != saved.token || s.user.id != saved.user.id)
            {
                return Ok(None);
            }
            // Neither wake can rejoin a retired Machine or stop live work.
            if naming {
                xmatrix_cli_core::daemon_control::wake_after_naming(&root, &hub).await?;
            } else {
                wake_disabled_after_rejoin(&root, &hub).await?;
            }
        }
        "ready" => {}
        _ => return Ok(None),
    }
    loop {
        if let Some(owner) = daemon_auth::local_daemon_session_owner().await? {
            return Ok(Some(owner));
        }
        tokio::time::sleep(Duration::from_millis(250)).await;
    }
}

async fn desktop_import_guard(import: &SessionImport) -> error::Result<Option<std::fs::File>> {
    if import.setup_machine && import.force_replace_owner {
        return Ok(None);
    }
    let Some(owner) = daemon_auth::local_daemon_session_owner().await? else {
        // Exclude startup through the write if there is no running daemon.
        match crate::lock_daemon_file(false) {
            Ok(guard) => return Ok(Some(guard)),
            Err(CliError::Launch(_)) => {}
            Err(err) => return Err(err),
        }
        let unknown = || {
            CliError::Auth(
                concat!(
                    "Could not confirm which account is running the background service. ",
                    "Your sign-in was left unchanged. Try again when the service is ready."
                )
                .into(),
            )
        };
        if !import.setup_machine {
            return Err(unknown());
        }
        // Leave room for naming and reload inside the Desktop's 30s deadline.
        let owner = tokio::time::timeout(
            std::time::Duration::from_secs(10),
            recover_desktop_owner(import),
        )
        .await
        .map_err(|_| unknown())??
        .ok_or_else(unknown)?;
        // A concurrent account change during recovery supersedes this request.
        if owner.user_id != import.user.id {
            return Err(unknown());
        }
        return Ok(None);
    };
    if owner.user_id != import.user.id && (owner.active_runs > 0 || !import.setup_machine) {
        return Err(CliError::DaemonOwnerBusy {
            active_runs: owner.active_runs,
        });
    }
    Ok(None)
}

async fn save_desktop_import(import: SessionImport) -> error::Result<CliSession> {
    let _offline_guard = desktop_import_guard(&import).await?;
    save_session(
        import.token,
        import.refresh_token,
        import.user,
        import.hub_url,
        import.relay_url,
        import.expires_at,
    )
    .await
}

pub(crate) async fn cmd_session(hub_url: &str, command: SessionCommand) -> error::Result<()> {
    match command {
        SessionCommand::Import { stdin, json } => {
            if !stdin {
                return Err(CliError::Auth(
                    "`xmatrix session import` reads the session JSON from stdin; pass --stdin"
                        .into(),
                ));
            }
            let mut payload = String::new();
            std::io::Read::read_to_string(&mut std::io::stdin(), &mut payload)?;
            let import = parse_session_import(&payload)?;
            ensure_hub_matches(&import.hub_url, hub_url)?;
            let setup_machine = import.setup_machine;
            let force = setup_machine && import.force_replace_owner;
            let user_id = import.user.id.clone();
            let saved = match save_desktop_import(import).await {
                Ok(saved) => saved,
                Err(CliError::DaemonOwnerBusy { active_runs }) => {
                    if json {
                        println!(
                            "{}",
                            json!({
                                "hubUrl": normalized_hub_origin(hub_url),
                                "userId": user_id,
                                "updatedAt": "",
                                "expiresAt": "",
                                "daemon": "owner-busy",
                                "activeRuns": active_runs,
                            })
                        );
                    } else {
                        println!(
                            "Kept existing xMatrix session: another account owns the running daemon with {active_runs} active task(s)."
                        );
                    }
                    return Ok(());
                }
                Err(err) => return Err(err),
            };
            let outcome = connect_imported_session(&saved, setup_machine, force).await?;
            if json {
                let mut report = json!({
                    "hubUrl": saved.hub_url,
                    "userId": saved.user.id,
                    "updatedAt": saved.updated_at,
                    "expiresAt": saved.expires_at,
                    "daemon": outcome.daemon,
                });
                if let Some(active_runs) = outcome.active_runs {
                    report["activeRuns"] = Value::from(active_runs);
                }
                println!("{report}");
            } else {
                println!(
                    "Saved xMatrix session for {} at {}; daemon: {}",
                    saved.user.email, saved.hub_url, outcome.daemon
                );
            }
            Ok(())
        }
        SessionCommand::Show { json, with_token } => {
            let report = session_show_report(hub_url, with_token).await;
            if json {
                println!("{report}");
            } else {
                println!("Hub: {}", report["hubUrl"].as_str().unwrap_or_default());
                match report["session"].as_object() {
                    Some(session) => println!(
                        "Session: {} (expires {})",
                        session["user"]["email"].as_str().unwrap_or_default(),
                        session["expiresAt"].as_str().unwrap_or_default()
                    ),
                    None => println!("Session: none saved for this Hub"),
                }
                if let Some(machine_id) = report["machineId"].as_str() {
                    println!("Machine: {machine_id}");
                }
            }
            Ok(())
        }
    }
}

pub(crate) async fn session_show_report(hub_url: &str, with_token: bool) -> Value {
    let session = load_session_for_hub(hub_url).await;
    // The Machine this host is for the signed-in owner: exactly the derived id
    // its daemon registers with the Hub, or none. A config's stored id is an
    // earlier minted one awaiting adoption and never stands in for it.
    let machine_id = match session.as_ref() {
        Some(session) => config::machine_identity_for_owner(&session.user.id)
            .await
            .ok()
            .map(|identity| identity.machine_id),
        None => None,
    };
    json!({
        "hubUrl": normalized_hub_origin(hub_url),
        "session": session
            .as_ref()
            .map(|session| session_summary(session, with_token)),
        "machineId": machine_id,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use xmatrix_test_support::{EnvGuard, TempDir, http};

    fn payload() -> String {
        json!({
            "token": "tok-1",
            "refreshToken": "ref-1",
            "user": { "id": "user:1", "email": "a@example.com", "name": "A" },
            "hubUrl": "https://xmatrix-hub.xmatrix.sh",
            "relayUrl": "wss://xmatrix-hub.xmatrix.sh/ws"
        })
        .to_string()
    }

    fn with_desktop_config(hub_env: Option<&str>, test: impl std::future::Future<Output = ()>) {
        let dir = TempDir::new("desktop-import");
        let guard = EnvGuard::new().set("XMATRIX_CONFIG_DIR", dir.path());
        let _guard = match hub_env {
            Some(hub) => guard.set("XMATRIX_HUB_URL", hub),
            None => guard,
        };
        let _ = rustls::crypto::ring::default_provider().install_default();
        tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .unwrap()
            .block_on(test);
    }

    #[test]
    fn session_import_validation_hub_matching_summary_and_reload_names() {
        let import = parse_session_import(&format!("\u{feff}{}", payload())).unwrap();
        assert_eq!(
            (
                import.token.as_str(),
                import.refresh_token.as_deref(),
                import.user.id.as_str(),
                import.hub_url.as_str(),
                import.relay_url.as_str()
            ),
            (
                "tok-1",
                Some("ref-1"),
                "user:1",
                "https://xmatrix-hub.xmatrix.sh",
                "wss://xmatrix-hub.xmatrix.sh/ws"
            )
        );
        assert!(import.expires_at.is_none());
        for bad in [
            json!({ "token": " ", "user": { "id": "u", "email": "a@b" }, "hubUrl": "https://h" })
                .to_string(),
            json!({ "token": "t", "user": { "id": "", "email": "a@b" }, "hubUrl": "https://h" })
                .to_string(),
            "not json".into(),
        ] {
            assert!(parse_session_import(&bad).is_err());
        }

        ensure_hub_matches(
            "https://xmatrix-hub.xmatrix.sh/",
            "wss://xmatrix-hub.xmatrix.sh/ws",
        )
        .unwrap();
        let err = ensure_hub_matches("https://other.example", "https://xmatrix-hub.xmatrix.sh")
            .unwrap_err()
            .to_string();
        assert!(
            err.contains("targets https://xmatrix-hub.xmatrix.sh")
                && err.contains("https://other.example")
        );

        let session = CliSession {
            token: "secret-token".into(),
            refresh_token: Some("secret-refresh".into()),
            user: AuthUser {
                id: "user:1".into(),
                email: "a@example.com".into(),
                name: None,
            },
            hub_url: "https://xmatrix-hub.xmatrix.sh".into(),
            relay_url: "wss://xmatrix-hub.xmatrix.sh/ws".into(),
            updated_at: "1".into(),
            expires_at: "2".into(),
        };
        let s = session_summary(&session, false).to_string();
        assert!(
            !s.contains("secret-token")
                && !s.contains("secret-refresh")
                && !s.contains("\"token\"")
                && s.contains("\"id\":\"user:1\"")
        );
        let st = session_summary(&session, true).to_string();
        assert!(st.contains("\"token\":\"secret-token\"") && !st.contains("secret-refresh"));

        for (outcome, name) in [
            (DaemonSessionReloadOutcome::Reloaded, "reloaded"),
            (
                DaemonSessionReloadOutcome::AlreadyCurrent,
                "already-current",
            ),
            (DaemonSessionReloadOutcome::Unavailable, "unavailable"),
            (DaemonSessionReloadOutcome::Unsupported, "unsupported"),
        ] {
            assert_eq!(reload_outcome_name(&outcome), name);
        }
    }

    #[test]
    fn session_show_and_desktop_import_owner_lock_and_machine_naming() {
        with_desktop_config(None, async {
            let hub = "https://hub.example.test";
            let cfg = config::config_path();
            std::fs::create_dir_all(cfg.parent().unwrap()).unwrap();
            std::fs::write(&cfg, r#"{"machineId":"legacy-minted-id"}"#).unwrap();
            assert!(session_show_report(hub, false).await["machineId"].is_null());
            let user = AuthUser {
                id: "user-session-show".into(),
                email: "a@example.test".into(),
                name: None,
            };
            save_session("token".into(), None, user, hub.into(), String::new(), None)
                .await
                .unwrap();
            let id = config::machine_identity_for_owner("user-session-show")
                .await
                .unwrap();
            let rep = session_show_report(hub, false).await;
            assert!(
                rep["machineId"] == json!(id.machine_id)
                    && rep["machineId"] != json!("legacy-minted-id")
                    && id.machine_id.starts_with("machine:")
            );

            // Unreachable daemon lock prevents silent owner takeover.
            let mut first = parse_session_import(&payload()).unwrap();
            first.setup_machine = true;
            let saved = save_desktop_import(first).await.unwrap();
            let daemon = crate::acquire_daemon_lock(false).unwrap();
            let next = || {
                let mut i = parse_session_import(&payload()).unwrap();
                i.setup_machine = true;
                i.user.id = "new-owner".into();
                i
            };
            assert!(matches!(
                save_desktop_import(next()).await,
                Err(CliError::Auth(_))
            ));
            let mut bg = next();
            bg.setup_machine = false;
            bg.force_replace_owner = true;
            assert!(matches!(
                save_desktop_import(bg).await,
                Err(CliError::Auth(_))
            ));
            assert_eq!(
                load_session_for_hub(&saved.hub_url).await.unwrap().user.id,
                saved.user.id
            );
            drop(daemon);
            assert_eq!(
                save_desktop_import(next()).await.unwrap().user.id,
                "new-owner"
            );

            // Desktop setup names the new owner's machine before daemon enrollment.
            let identity = config::machine_identity_for_owner("new-owner")
                .await
                .unwrap();
            let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
            let name_hub = format!("http://{}", listener.local_addr().unwrap());
            listener.set_nonblocking(true).unwrap();
            let server = std::thread::spawn(move || {
                for method in ["GET", "GET", "POST"] {
                    let mut sock = http::accept_before(
                        &listener,
                        std::time::Duration::from_secs(5),
                        "machine naming",
                    );
                    let (headers, body) = http::read_request(&mut sock);
                    assert!(headers.starts_with(&format!(
                        "{method} /api/machines/{}/name ",
                        urlencoding::encode(&identity.machine_id)
                    )));
                    let name = if method == "POST" {
                        let n = serde_json::from_slice::<Value>(&body).unwrap()["name"].clone();
                        assert_eq!(n, xmatrix_cli_core::auth::local_hostname());
                        n
                    } else {
                        Value::Null
                    };
                    http::write_response(
                        &mut sock,
                        "200 OK",
                        "application/json",
                        &serde_json::to_vec(
                            &json!({"machineId": identity.machine_id, "name": name}),
                        )
                        .unwrap(),
                    );
                }
            });
            let mut imported = parse_session_import(&payload()).unwrap();
            imported.user.id = "new-owner".into();
            let saved = save_session(
                imported.token,
                None,
                imported.user,
                name_hub,
                String::new(),
                None,
            )
            .await
            .unwrap();
            assert_eq!(
                connect_imported_session(&saved, false, false)
                    .await
                    .unwrap(),
                SessionConnectOutcome {
                    daemon: "machine-name-required",
                    active_runs: None
                }
            );
            assert_eq!(
                connect_imported_session(&saved, true, false).await.unwrap(),
                SessionConnectOutcome {
                    daemon: "unavailable",
                    active_runs: None
                }
            );
            server.join().unwrap();
        });
    }

    #[test]
    fn desktop_switch_reconnects_only_the_idle_daemon() {
        use crate::{
            DaemonAgentAuthContext, DaemonControlServer, DaemonSessionValue, DaemonStateTracker,
            MachineDaemonConnectionClient, spawn_daemon_auth_broker,
        };
        use std::sync::Arc;
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let hub = format!("http://{}", listener.local_addr().unwrap());
        with_desktop_config(Some(&hub), async {
            let tracker = DaemonStateTracker::new(config::config_dir(), hub.clone());
            let (_ctrl, mut commands) = DaemonControlServer::spawn(tracker.clone()).await.unwrap();
            let saved = save_session(
                "fixture".into(),
                None,
                parse_session_import(&payload()).unwrap().user,
                hub.clone(),
                String::new(),
                None,
            )
            .await
            .unwrap();
            let mut old = saved.clone();
            old.user.id = "old-owner".into();
            let machine = config::machine_identity_for_owner(&saved.user.id)
                .await
                .unwrap();
            let session = Arc::new(tokio::sync::RwLock::new(DaemonSessionValue {
                session: old,
                source: None,
                generation: 0,
                saved_session_reload_gate: Default::default(),
            }));
            let relay = Arc::new(MachineDaemonConnectionClient::new(
                "ws://localhost".into(),
                "fixture".into(),
                "daemon".into(),
                "old-machine".into(),
                "host".into(),
                None,
                vec![],
            ));
            let broker = spawn_daemon_auth_broker(hub.clone(), Some(session.clone()), relay)
                .await
                .unwrap()
                .unwrap();
            let grant = broker.issue_grant(
                DaemonAgentAuthContext {
                    agent_id: "a".into(),
                    agent_name: "codex".into(),
                    space_id: "s".into(),
                    channel_id: "c".into(),
                    run_id: "r".into(),
                    execution_key: "k".into(),
                },
                "fixture".into(),
            );
            listener.set_nonblocking(true).unwrap();
            let server = std::thread::spawn(move || {
                for _ in 0..3 {
                    let mut sock = http::accept_before(
                        &listener,
                        std::time::Duration::from_secs(8),
                        "name check",
                    );
                    assert!(http::read_request(&mut sock).0.starts_with("GET "));
                    http::write_response(
                        &mut sock,
                        "200 OK",
                        "application/json",
                        &serde_json::to_vec(
                            &json!({"machineId": machine.machine_id, "name": "Office"}),
                        )
                        .unwrap(),
                    );
                }
            });
            let owner = daemon_auth::local_daemon_session_owner()
                .await
                .unwrap()
                .unwrap();
            assert_eq!(
                (owner.user_id.as_str(), owner.active_runs),
                ("old-owner", 1)
            );
            let mut import = parse_session_import(&payload()).unwrap();
            import.hub_url = hub.clone();
            import.setup_machine = true;
            assert!(matches!(
                save_desktop_import(import).await,
                Err(CliError::DaemonOwnerBusy { active_runs: 1 })
            ));
            assert_eq!(
                connect_imported_session(&saved, true, false).await.unwrap(),
                SessionConnectOutcome {
                    daemon: "owner-busy",
                    active_runs: Some(1)
                }
            );
            drop(grant);
            assert_eq!(
                connect_imported_session(&saved, false, false)
                    .await
                    .unwrap()
                    .daemon,
                "unavailable"
            );
            assert!(commands.try_recv().is_err());
            tokio::time::timeout(std::time::Duration::from_secs(7), async {
                let (res, ()) =
                    tokio::join!(connect_imported_session(&saved, true, false), async {
                        commands
                            .recv()
                            .await
                            .unwrap()
                            .response
                            .send(tracker.control_response())
                            .unwrap();
                    });
                assert_eq!(
                    res.unwrap(),
                    SessionConnectOutcome {
                        daemon: "restarting",
                        active_runs: None
                    }
                );
            })
            .await
            .unwrap();
            assert_eq!(session.read().await.session.user.id, "old-owner");
            server.join().unwrap();
        });
    }
}
