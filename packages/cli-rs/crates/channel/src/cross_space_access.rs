//! Cross-Space read grants (docs/cross-space-read-grants.md): an Agent Run asks
//! its owner to read a Channel or Space outside its own Space, and the owner
//! approves, denies, or revokes that read-only grant.

use std::time::{Duration, Instant};

use colored::Colorize;
use serde::Deserialize;
use serde_json::json;
use xmatrix_cli_args::AccessCommand;
use xmatrix_cli_core::error::{self, CliError};
use xmatrix_cli_core::protocol::{
    HubRoutes, cross_space_read_grant_decision_route, cross_space_read_grant_route,
};

use crate::hub::Hub;

const POLL_INTERVAL: Duration = Duration::from_secs(3);

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Grant {
    #[serde(rename = "ref")]
    reference: String,
    channel_id: String,
    scope: String,
    status: String,
    expires_at: String,
    #[serde(default)]
    agent_name: Option<String>,
    #[serde(default)]
    reason: Option<String>,
    #[serde(default)]
    read_count: u64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct GrantEnvelope {
    grant: Grant,
    #[serde(default)]
    notice_error: Option<String>,
}

fn grant_reference(reference: &str) -> error::Result<(&str, &str)> {
    match reference.trim().split_once('/') {
        Some((space_id, grant_id)) if !space_id.is_empty() && !grant_id.is_empty() => {
            Ok((space_id, grant_id))
        }
        _ => Err(CliError::Launch(format!(
            "grant reference must be <space-id>/<grant-id>, got '{reference}'"
        ))),
    }
}

fn print_grant(grant: &Grant) {
    let covers = if grant.scope == "space" {
        format!("the whole Space of Channel {}", grant.channel_id)
    } else {
        format!("Channel {} and its threads", grant.channel_id)
    };
    println!("Grant:    {}\nCovers:   {covers}", grant.reference);
    if let Some(agent) = &grant.agent_name {
        println!("Agent:    {agent}");
    }
    if let Some(reason) = &grant.reason {
        println!("Reason:   {reason}");
    }
    println!("Status:   {}", grant.status);
    if grant.status == "approved" {
        println!(
            "Expires:  {} (UTC)\nReads:    {}",
            grant.expires_at, grant.read_count
        );
    }
}

async fn read_grant(hub: Hub<'_>, reference: &str) -> error::Result<Grant> {
    let (space_id, grant_id) = grant_reference(reference)?;
    let envelope: GrantEnvelope = hub
        .get(&cross_space_read_grant_route(space_id, grant_id))
        .await?;
    Ok(envelope.grant)
}

async fn decide_grant(
    hub: Hub<'_>,
    reference: &str,
    body: serde_json::Value,
    label: &str,
) -> error::Result<()> {
    let (space_id, grant_id) = grant_reference(reference)?;
    let envelope: GrantEnvelope = hub
        .post(
            &cross_space_read_grant_decision_route(space_id, grant_id),
            Some(body),
        )
        .await?;
    println!("{} {label}", "✓".green().bold());
    print_grant(&envelope.grant);
    Ok(())
}

pub async fn cmd_access(hub_url: &str, token: &str, command: AccessCommand) -> error::Result<()> {
    let hub = Hub::new(hub_url, token);
    match command {
        AccessCommand::Request {
            channel_id,
            whole_space,
            reason,
            no_wait,
            timeout,
        } => {
            let channel_id = hub.resolve_channel(&channel_id).await?;
            let envelope: GrantEnvelope = hub
                .post(
                    HubRoutes::CROSS_SPACE_READ_REQUESTS,
                    Some(json!({
                        "channelId": channel_id,
                        "scope": if whole_space { "space" } else { "channel" },
                        "reason": reason,
                    })),
                )
                .await?;
            let mut grant = envelope.grant;
            if let Some(error) = envelope.notice_error {
                eprintln!(
                    "{} The approval card could not be posted ({error}). The owner can run: xmatrix access approve {}",
                    "!".yellow().bold(),
                    grant.reference
                );
            }
            if grant.status == "pending" && !no_wait {
                println!(
                    "Waiting for the owner to decide {} (up to {timeout}s)...",
                    grant.reference
                );
                let deadline = Instant::now() + Duration::from_secs(timeout);
                while grant.status == "pending" && Instant::now() < deadline {
                    tokio::time::sleep(POLL_INTERVAL).await;
                    grant = read_grant(hub, &grant.reference).await?;
                }
            }
            print_grant(&grant);
            match grant.status.as_str() {
                "approved" => println!(
                    "{} Read it as usual, for example: xmatrix channel history {}",
                    "✓".green().bold(),
                    grant.channel_id
                ),
                "pending" => println!(
                    "Still pending. Check later with: xmatrix access status {}",
                    grant.reference
                ),
                _ => {}
            }
            Ok(())
        }
        AccessCommand::Status { grant } => {
            print_grant(&read_grant(hub, &grant).await?);
            Ok(())
        }
        AccessCommand::Approve {
            grant,
            channel_only,
        } => {
            let body = if channel_only {
                json!({ "action": "approve", "scope": "channel" })
            } else {
                json!({ "action": "approve" })
            };
            decide_grant(hub, &grant, body, "Approved").await
        }
        AccessCommand::Deny { grant } => {
            decide_grant(hub, &grant, json!({ "action": "deny" }), "Denied").await
        }
        AccessCommand::Revoke { grant } => {
            decide_grant(hub, &grant, json!({ "action": "revoke" }), "Revoked").await
        }
    }
}

#[cfg(test)]
mod tests {
    use super::grant_reference;

    #[test]
    fn grant_reference_names_the_space_that_holds_the_grant() {
        assert_eq!(
            grant_reference(" space-1/csr_abc ").expect("reference"),
            ("space-1", "csr_abc")
        );
        for invalid in ["csr_abc", "/csr_abc", "space-1/", ""] {
            assert!(grant_reference(invalid).is_err(), "{invalid}");
        }
    }
}
