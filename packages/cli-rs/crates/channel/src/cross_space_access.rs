use std::time::{Duration, Instant};

use colored::Colorize;
use serde_json::json;
use xmatrix_cli_args::AccessCommand;
use xmatrix_cli_core::error::{self, CliError};
use xmatrix_cli_core::protocol::{
    HubRoutes, cross_space_read_grant_decision_route, cross_space_read_grant_route,
};
use xmatrix_cli_core::wire_struct;

use crate::hub::Hub;

const POLL_INTERVAL: Duration = Duration::from_secs(3);

wire_struct! {
    struct Grant {
        #[serde(rename = "ref")]
        reference: String,
        channel_id: String,
        scope: String,
        status: String,
        expires_at: String,
        agent_name?: String,
        reason?: String,
        read_count~: u64,
    }

    struct GrantEnvelope {
        grant: Grant,
        notice_error?: String,
    }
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

fn print_grant(g: &Grant) {
    let covers = if g.scope == "space" {
        format!("the whole Space of Channel {}", g.channel_id)
    } else {
        format!("Channel {} and its threads", g.channel_id)
    };
    println!("Grant:    {}\nCovers:   {covers}", g.reference);
    if let Some(a) = &g.agent_name {
        println!("Agent:    {a}");
    }
    if let Some(r) = &g.reason {
        println!("Reason:   {r}");
    }
    println!("Status:   {}", g.status);
    if g.status == "approved" {
        println!(
            "Expires:  {} (UTC)\nReads:    {}",
            g.expires_at, g.read_count
        );
    }
}

async fn read_grant(hub: Hub<'_>, reference: &str) -> error::Result<Grant> {
    let (s, g) = grant_reference(reference)?;
    Ok(hub
        .get::<GrantEnvelope>(&cross_space_read_grant_route(s, g))
        .await?
        .grant)
}

async fn decide_grant(
    hub: Hub<'_>,
    reference: &str,
    body: serde_json::Value,
    label: &str,
) -> error::Result<()> {
    let (s, g) = grant_reference(reference)?;
    let env: GrantEnvelope = hub
        .post(&cross_space_read_grant_decision_route(s, g), Some(body))
        .await?;
    println!("{} {label}", "✓".green().bold());
    print_grant(&env.grant);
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
            let env: GrantEnvelope = hub
                .post(
                    HubRoutes::CROSS_SPACE_READ_REQUESTS,
                    Some(json!({ "channelId": channel_id, "scope": if whole_space { "space" } else { "channel" }, "reason": reason })),
                )
                .await?;
            let mut grant = env.grant;
            if let Some(err) = env.notice_error {
                eprintln!(
                    "{} The approval card could not be posted ({err}). The owner can run: xmatrix access approve {}",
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
                    "{} Read it as usual, for example: xmatrix channel doc read {}",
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
