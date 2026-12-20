//! `xmatrix connector list`: the connected apps of this Agent Run's Channel
//! and each action's command (docs/design/connector-platform.md §3.5). An
//! Agent acts in one by sending that command as an ordinary Channel message,
//! where it is parsed like anyone's and its receipt replies to it.

use serde_json::Value;
use xmatrix_cli_core::error::Result;
use xmatrix_cli_core::http;
use xmatrix_cli_core::protocol::{HubRoutes, with_route};

fn render(listing: &Value) -> String {
    let connectors = listing["connectors"]
        .as_array()
        .cloned()
        .unwrap_or_default();
    if connectors.is_empty() {
        return "No app is connected to this Channel's Space.\n".to_string();
    }
    let mut out = String::new();
    for connector in &connectors {
        out.push_str(&format!(
            "{} ({})\n",
            connector["name"].as_str().unwrap_or_default(),
            connector["provider"].as_str().unwrap_or_default()
        ));
        for action in connector["actions"].as_array().into_iter().flatten() {
            let effect = action["effect"].as_str().unwrap_or_default();
            // A read the Hub cannot answer its caller (a subscription) acts on
            // the Channel it is sent in; `read` would promise `xmatrix call`.
            let label = if effect == "read" && action["via"].as_str() == Some("send") {
                "send"
            } else {
                effect
            };
            out.push_str(&format!(
                "  {:<5}  {}\n         {}\n",
                label,
                action["command"].as_str().unwrap_or_default(),
                action["description"].as_str().unwrap_or_default()
            ));
        }
        for event in connector["events"].as_array().into_iter().flatten() {
            let kind = event["kind"].as_str().unwrap_or_default();
            let fields: Vec<String> = event["fields"]
                .as_array()
                .into_iter()
                .flatten()
                .map(|field| {
                    let name = field["name"].as_str().unwrap_or_default();
                    let ty = field["type"].as_str().unwrap_or_default();
                    let opt = if field["required"].as_bool().unwrap_or(true) {
                        ""
                    } else {
                        "?"
                    };
                    format!("{name}{opt}: {ty}")
                })
                .collect();
            out.push_str(&format!("  event  {}  {{{}}}\n", kind, fields.join(", ")));
        }
    }
    out.push_str(
        "\nRun one as a Channel message (`⟦doc append⟧<command>⟦/doc⟧`); its result replies to your message.\n",
    );
    out
}

pub(crate) async fn cmd_connector_list(hub_url: &str, token: &str) -> Result<()> {
    let listing: Value = http::request_json(
        &with_route(hub_url, HubRoutes::CONNECTOR_USAGE),
        "GET",
        Some(token),
        None,
    )
    .await?;
    xmatrix_cli_core::stdout::write_stdout_str(&render(&listing))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn lists_each_connected_app_with_its_commands() {
        let text = render(&json!({ "connectors": [{
            "provider": "gmail", "name": "Gmail",
            "actions": [{ "command": "@gmail:search:* <Gmail query>", "effect": "read",
                "description": "Search mail." }]
        }] }));
        assert!(text.starts_with(
            "Gmail (gmail)\n  read   @gmail:search:* <Gmail query>\n         Search mail.\n"
        ));
        assert!(text.contains("⟦doc append⟧<command>⟦/doc⟧"));
    }

    #[test]
    fn a_read_that_only_runs_as_a_channel_message_is_not_labelled_read() {
        let text = render(&json!({ "connectors": [{
            "provider": "github", "name": "GitHub",
            "actions": [
                { "command": "@github:subscribe:<target> <text>", "effect": "read", "via": "send",
                    "description": "Subscribe." },
                { "command": "@github:comment:<target> <text>", "effect": "write", "via": "send",
                    "description": "Comment." }
            ]
        }] }));
        assert!(text.contains("  send   @github:subscribe:<target> <text>\n"));
        assert!(text.contains("  write  @github:comment:<target> <text>\n"));
        assert!(!text.contains("read"));
    }

    #[test]
    fn lists_connector_event_kinds_and_fields() {
        let text = render(&json!({ "connectors": [{
            "provider": "gmail", "name": "Gmail",
            "actions": [{ "command": "@gmail:read:<id>", "effect": "read", "description": "Read mail." }],
            "events": [{
                "kind": "message.received",
                "fields": [
                    { "name": "messageId", "type": "string", "required": true },
                    { "name": "from", "type": "string", "required": false }
                ]
            }]
        }] }));
        assert!(text.contains("  event  message.received  {messageId: string, from?: string}\n"));
    }

    #[test]
    fn says_when_nothing_is_connected() {
        assert_eq!(
            render(&json!({ "connectors": [] })),
            "No app is connected to this Channel's Space.\n"
        );
    }
}
