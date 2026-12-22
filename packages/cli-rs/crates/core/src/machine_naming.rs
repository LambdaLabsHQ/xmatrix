//! Owner-chosen Machine naming before enrollment.
use std::io::{IsTerminal, Write};

use crate::error::{CliError, Result};
use crate::hub_client::{HubClient, enc};
use crate::{config, protocol};

wire_struct! {
    struct MachineNameResponse {
        machine_id: String,
        name?: String,
    }
}

fn name_route(machine_id: &str) -> String {
    format!("{}/{}/name", protocol::HubRoutes::MACHINES, enc(machine_id))
}

fn validate_name(value: &str) -> Result<String> {
    let name = value.trim();
    if name.is_empty() || name.chars().count() > 64 || name.chars().any(char::is_control) {
        return Err(CliError::Auth(
            "A Machine name is 1–64 characters without control characters".into(),
        ));
    }
    Ok(name.to_owned())
}

pub async fn machine_name(hub_url: &str, token: &str, machine_id: &str) -> Result<Option<String>> {
    let response: MachineNameResponse = HubClient::new(hub_url, token)
        .get(&name_route(machine_id))
        .await?;
    if response.machine_id != machine_id {
        return Err(CliError::Auth(
            "Hub returned a name for a different Machine".into(),
        ));
    }
    response.name.map(|n| validate_name(&n)).transpose()
}

pub(crate) async fn require_machine_name(
    hub_url: &str,
    token: &str,
    machine_id: &str,
) -> Result<String> {
    machine_name(hub_url, token, machine_id).await?.ok_or_else(|| {
        CliError::Auth(
            "Name this Machine before starting its daemon. Run `xmatrix login --machine-name <name>` or name it in the desktop app."
                .into(),
        )
    })
}

pub async fn ensure_machine_name(
    session: &config::CliSession,
    supplied: Option<&str>,
    default: Option<&str>,
) -> Result<String> {
    let identity = config::machine_identity_for_owner(&session.user.id).await?;
    let existing = machine_name(&session.hub_url, &session.token, &identity.machine_id).await?;
    let name = match supplied {
        Some(value) => validate_name(value)?,
        None => {
            if let Some(name) = existing {
                return Ok(name);
            }
            if let Some(name) = default.and_then(|v| validate_name(v).ok()) {
                name
            } else if !std::io::stdin().is_terminal() {
                return Err(CliError::Auth(
                    "This Machine needs a name. Pass --machine-name <name> or set XMATRIX_MACHINE_NAME; no daemon was started."
                        .into(),
                ));
            } else {
                loop {
                    eprint!("Name this machine (for example, Laptop): ");
                    std::io::stderr().flush()?;
                    let mut line = String::new();
                    if std::io::stdin().read_line(&mut line)? == 0 {
                        return Err(CliError::Auth(
                            "A Machine name is required; no daemon was started".into(),
                        ));
                    }
                    match validate_name(&line) {
                        Ok(name) => break name,
                        Err(error) => eprintln!("{error}"),
                    }
                }
            }
        }
    };
    let response: MachineNameResponse = HubClient::new(&session.hub_url, &session.token)
        .post(
            &name_route(&identity.machine_id),
            Some(serde_json::json!({ "name": name })),
        )
        .await?;
    if response.machine_id != identity.machine_id || response.name.as_deref() != Some(name.as_str())
    {
        return Err(CliError::Auth(
            "Hub did not confirm this Machine's chosen name".into(),
        ));
    }
    Ok(name)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::{http_json, spawn_http_replies};

    #[tokio::test]
    async fn name_validation_and_enrollment_machine_name_lookup() {
        for bad in ["", "  ", "Laptop\nPC", "\0name"] {
            assert!(validate_name(bad).is_err());
        }
        assert!(validate_name(&"界".repeat(65)).is_err());
        assert_eq!(validate_name(&"界".repeat(64)).unwrap(), "界".repeat(64));
        assert_eq!(validate_name("  Laptop  ").unwrap(), "Laptop");

        let machine_id = "machine:chosen";
        let reply = |id: &str, name: Option<&str>| {
            http_json(
                "200 OK",
                &serde_json::json!({ "machineId": id, "name": name }).to_string(),
            )
        };
        let (addr, _, server) = spawn_http_replies(vec![
            reply(machine_id, None),
            reply("machine:other", Some("Laptop")),
            reply(machine_id, Some("Laptop")),
        ])
        .await;
        let hub = format!("http://{addr}");
        assert!(
            require_machine_name(&hub, "test-token", machine_id)
                .await
                .is_err()
        );
        assert!(
            require_machine_name(&hub, "test-token", machine_id)
                .await
                .is_err()
        );
        assert_eq!(
            require_machine_name(&hub, "test-token", machine_id)
                .await
                .unwrap(),
            "Laptop"
        );
        for req in server.await.unwrap() {
            assert!(req.starts_with("GET /api/machines/"));
            assert!(
                req.to_ascii_lowercase()
                    .contains("authorization: bearer test-token")
            );
        }
    }
}
