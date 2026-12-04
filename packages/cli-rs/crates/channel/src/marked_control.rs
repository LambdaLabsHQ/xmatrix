use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use urlencoding::encode as enc;
use uuid::Uuid;
use xmatrix_cli_core::http;
use xmatrix_cli_core::protocol::{HubRoutes, with_route};

use crate::{MarkedQuestion, ReplyAuthor, send_marked_question};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum RequestOutcome {
    Answered,
    Refused,
    Broke,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum MoveTarget {
    After(String),
    Under(String),
    Revert,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum MarkedControl {
    Question(MarkedQuestion),
    MoveMessage {
        message_id: String,
        target: MoveTarget,
    },
    DeleteMessage {
        message_id: String,
        channel: Option<String>,
        permanent: bool,
    },
    ReactMessage {
        message_id: String,
        emoji: String,
        channel: Option<String>,
    },
    RequestAnswer {
        request_ref: String,
        outcome: RequestOutcome,
    },
    RequestDelegate {
        request_ref: String,
        to: String,
    },
    RequestCancel {
        request_ref: String,
    },
    CardSecretAdd {
        secret_ref: String,
        env_name: Option<String>,
        description: Option<String>,
    },
    CardSecretAccess {
        secret_refs: Vec<String>,
    },
    CardSignIn {
        harness: String,
        machine: Option<String>,
    },
    CardSettings {
        settings: Vec<String>,
        proposals: Vec<(String, String)>,
    },
    ChannelSubscribe {
        url: String,
        channel: Option<String>,
    },
    ChannelRename {
        channel: Option<String>,
    },
    ChannelJoin {
        channel: String,
        member_name: Option<String>,
    },
    ChannelLeave {
        channel: Option<String>,
    },
    PageLink {
        page_id: String,
        block_id: Option<String>,
        channel: Option<String>,
    },
    PageUnlink {
        page_id: String,
        channel: Option<String>,
    },
    PageResolve {
        link_id: String,
        reopen: bool,
    },
    PageRename {
        page_id: String,
    },
    PageDelete {
        page_id: String,
    },
    GoalSet,
    GoalClear,
    CollaboratorsReconcile {
        channel: Option<String>,
    },
    AgentAction {
        action: String,
        target: String,
        to_agent: Option<String>,
        machine: Option<String>,
        model: Option<String>,
        effort: Option<String>,
        repo: Option<String>,
        pwd: Option<String>,
        channel: Option<String>,
    },
}

impl MarkedControl {
    /// Whether the action can close with an empty body (e.g. `delete`, `react`, `cancel`, cards with optional reason).
    pub fn allows_empty_body(&self) -> bool {
        !matches!(
            self,
            Self::Question(_)
                | Self::RequestAnswer { .. }
                | Self::RequestDelegate { .. }
                | Self::ChannelRename { .. }
                | Self::PageRename { .. }
                | Self::GoalSet
                | Self::CollaboratorsReconcile { .. }
        )
    }

    pub fn label(&self) -> &'static str {
        match self {
            Self::Question(_) => "question",
            Self::MoveMessage { .. } => "move",
            Self::DeleteMessage { .. } => "delete",
            Self::ReactMessage { .. } => "react",
            Self::RequestAnswer { .. } => "request answer",
            Self::RequestDelegate { .. } => "request delegate",
            Self::RequestCancel { .. } => "request cancel",
            Self::CardSecretAdd { .. } => "secret-add card",
            Self::CardSecretAccess { .. } => "secret-access card",
            Self::CardSignIn { .. } => "sign-in card",
            Self::CardSettings { .. } => "settings card",
            Self::ChannelSubscribe { .. } => "channel subscribe",
            Self::ChannelRename { .. } => "channel rename",
            Self::ChannelJoin { .. } => "channel join",
            Self::ChannelLeave { .. } => "channel leave",
            Self::PageLink { .. } => "page link",
            Self::PageUnlink { .. } => "page unlink",
            Self::PageResolve { .. } => "page resolve",
            Self::PageRename { .. } => "page rename",
            Self::PageDelete { .. } => "page delete",
            Self::GoalSet => "goal set",
            Self::GoalClear => "goal clear",
            Self::CollaboratorsReconcile { .. } => "collaborators reconcile",
            Self::AgentAction { .. } => "agent control",
        }
    }
}

#[derive(Deserialize)]
struct HubAck {
    refusal: Option<String>,
    error: Option<String>,
}

async fn send_hub_json(
    method: reqwest::Method,
    url: &str,
    token: &str,
    body: Option<Value>,
) -> Result<Value, String> {
    let client = http::client().map_err(|err| err.to_string())?;
    let mut request = client
        .request(method, url)
        .bearer_auth(token)
        .timeout(Duration::from_secs(30));
    if let Some(body) = body {
        let bytes = serde_json::to_vec(&body).map_err(|err| err.to_string())?;
        if bytes.len() > 64 * 1024 {
            return Err("the control payload exceeds the Hub's 64 KiB limit".into());
        }
        request = request
            .header(reqwest::header::CONTENT_TYPE, "application/json")
            .body(bytes);
    }
    let response = request.send().await.map_err(|err| err.to_string())?;
    let status = response.status();
    let text = response.text().await.unwrap_or_default();
    let parsed: Option<Value> = serde_json::from_str(&text).ok();
    if let Some(ref value) = parsed
        && let Ok(ack) = serde_json::from_value::<HubAck>(value.clone())
        && let Some(reason) = ack.refusal.or(ack.error)
    {
        return Err(reason);
    }
    if !status.is_success() {
        return Err(format!("the Hub rejected the action ({status})"));
    }
    Ok(parsed.unwrap_or(Value::Null))
}

async fn resolve_page_space(
    hub_url: &str,
    token: &str,
    channel_id: &str,
) -> Result<String, String> {
    let url = with_route(hub_url, &format!("/api/channels/{}/page-space", enc(channel_id)));
    let value = send_hub_json(reqwest::Method::GET, &url, token, None).await?;
    value["spaceId"]
        .as_str()
        .map(str::trim)
        .filter(|id| !id.is_empty())
        .map(str::to_string)
        .ok_or_else(|| "could not resolve this Channel's Space".into())
}

async fn resolve_machine_id(
    hub_url: &str,
    token: &str,
    machine: &str,
) -> Result<String, String> {
    let target = machine.trim();
    if target.starts_with("machine:") {
        return Ok(target.to_string());
    }
    let url = with_route(hub_url, HubRoutes::MACHINE_DAEMONS);
    let value = send_hub_json(reqwest::Method::GET, &url, token, None).await?;
    let daemons = value["daemons"].as_array().cloned().unwrap_or_default();
    let matches: std::collections::BTreeSet<String> = daemons
        .iter()
        .filter_map(|daemon| {
            let id = daemon["machineId"].as_str()?;
            let name = daemon["machineName"].as_str().unwrap_or_default();
            (id == target || name.eq_ignore_ascii_case(target)).then(|| id.to_string())
        })
        .collect();
    match matches.len() {
        1 => Ok(matches.into_iter().next().unwrap()),
        0 => Err(format!("no Machine named '{target}'")),
        _ => Err(format!("machine '{target}' matches more than one Machine")),
    }
}

fn optional_reason(body: &str) -> Option<String> {
    let trimmed = body.trim();
    (!trimmed.is_empty()).then(|| trimmed.to_string())
}

/// Executes a Hub-backed token-stream control action (`MarkedControl`) as the Run.
/// Goal actions are handled locally by `runtime_marked_reply`.
pub async fn execute_marked_control(
    hub_url: &str,
    token: &str,
    current_channel_id: &str,
    author: ReplyAuthor<'_>,
    control: &MarkedControl,
    body: &str,
) -> Result<String, String> {
    match control {
        MarkedControl::Question(question) => {
            send_marked_question(hub_url, token, question, body).await?;
            Ok(format!("question card for {}", question.who))
        }
        MarkedControl::MoveMessage { message_id, target } => {
            let base = format!(
                "/api/channels/{}/messages/{}/move",
                enc(current_channel_id),
                enc(message_id)
            );
            let (route, payload, summary) = match target {
                MoveTarget::After(anchor) => (
                    base,
                    json!({ "afterMessageId": anchor }),
                    format!("moved message {message_id} after {anchor}"),
                ),
                MoveTarget::Under(anchor) => (
                    base,
                    json!({ "underMessageId": anchor }),
                    format!("moved message {message_id} under {anchor}"),
                ),
                MoveTarget::Revert => (
                    format!("{base}/revert"),
                    json!({}),
                    format!("reverted move of message {message_id}"),
                ),
            };
            send_hub_json(
                reqwest::Method::POST,
                &with_route(hub_url, &route),
                token,
                Some(payload),
            )
            .await?;
            Ok(summary)
        }
        MarkedControl::DeleteMessage {
            message_id,
            channel,
            permanent,
        } => {
            let target = channel.as_deref().unwrap_or(current_channel_id);
            let mut route = format!(
                "/api/channels/{}/messages/{}",
                enc(target),
                enc(message_id)
            );
            if *permanent {
                route.push_str("?permanent=true");
            }
            send_hub_json(
                reqwest::Method::DELETE,
                &with_route(hub_url, &route),
                token,
                None,
            )
            .await?;
            Ok(format!(
                "{} message {message_id}",
                if *permanent { "deleted" } else { "recalled" }
            ))
        }
        MarkedControl::ReactMessage {
            message_id,
            emoji,
            channel,
        } => {
            let target = channel.as_deref().unwrap_or(current_channel_id);
            let route = format!(
                "/api/channels/{}/messages/{}/reactions",
                enc(target),
                enc(message_id)
            );
            send_hub_json(
                reqwest::Method::POST,
                &with_route(hub_url, &route),
                token,
                Some(json!({ "emoji": emoji })),
            )
            .await?;
            Ok(format!("reacted {emoji} on {message_id}"))
        }
        MarkedControl::RequestAnswer {
            request_ref,
            outcome,
        } => {
            send_hub_json(
                reqwest::Method::POST,
                &with_route(hub_url, HubRoutes::NORN_REQUEST_ANSWER),
                token,
                Some(json!({
                    "requestRef": request_ref,
                    "outcome": outcome,
                    "text": body.trim(),
                })),
            )
            .await?;
            Ok(format!("recorded {:?} on request {request_ref}", outcome))
        }
        MarkedControl::RequestDelegate { request_ref, to } => {
            send_hub_json(
                reqwest::Method::POST,
                &with_route(hub_url, HubRoutes::NORN_REQUEST_DELEGATE),
                token,
                Some(json!({
                    "requestRef": request_ref,
                    "to": to,
                    "reason": body.trim(),
                })),
            )
            .await?;
            Ok(format!("delegated request {request_ref} to {to}"))
        }
        MarkedControl::RequestCancel { request_ref } => {
            send_hub_json(
                reqwest::Method::POST,
                &with_route(hub_url, HubRoutes::NORN_REQUEST_CALL_OFF),
                token,
                Some(json!({ "requestRef": request_ref })),
            )
            .await?;
            Ok(format!("cancelled request {request_ref}"))
        }
        MarkedControl::CardSecretAdd {
            secret_ref,
            env_name,
            description,
        } => {
            send_hub_json(
                reqwest::Method::POST,
                &with_route(hub_url, HubRoutes::SECRET_REQUESTS),
                token,
                Some(json!({
                    "secretRef": secret_ref,
                    "envName": env_name,
                    "description": description,
                    "reason": optional_reason(body),
                })),
            )
            .await?;
            Ok(format!("opened secret-add card for {secret_ref}"))
        }
        MarkedControl::CardSecretAccess { secret_refs } => {
            send_hub_json(
                reqwest::Method::POST,
                &with_route(hub_url, HubRoutes::SECRET_REQUESTS),
                token,
                Some(json!({
                    "access": "auto",
                    "secretRefs": secret_refs,
                    "reason": optional_reason(body),
                })),
            )
            .await?;
            Ok(format!(
                "opened secret-access card for {}",
                secret_refs.join(", ")
            ))
        }
        MarkedControl::CardSignIn { harness, machine } => {
            let mut payload = json!({
                "harness": harness,
                "requestId": Uuid::new_v4().to_string(),
            });
            if let Some(machine) = machine.as_deref() {
                payload["machineId"] = resolve_machine_id(hub_url, token, machine).await?.into();
            }
            if let Some(reason) = optional_reason(body) {
                payload["reason"] = reason.into();
            }
            send_hub_json(
                reqwest::Method::POST,
                &with_route(hub_url, HubRoutes::HARNESS_SIGN_IN_REQUESTS),
                token,
                Some(payload),
            )
            .await?;
            Ok(format!("opened sign-in card for {harness}"))
        }
        MarkedControl::CardSettings {
            settings,
            proposals,
        } => {
            let mut proposal_map = Map::new();
            for (address, value) in proposals {
                proposal_map.insert(address.clone(), Value::from(value.clone()));
            }
            let mut payload = json!({
                "settings": settings,
                "proposals": proposal_map,
                "requestId": Uuid::new_v4().to_string(),
            });
            if let Some(reason) = optional_reason(body) {
                payload["reason"] = reason.into();
            }
            send_hub_json(
                reqwest::Method::POST,
                &with_route(hub_url, HubRoutes::SETTINGS_REQUESTS),
                token,
                Some(payload),
            )
            .await?;
            Ok(format!(
                "opened settings card for {}",
                settings.join(", ")
            ))
        }
        MarkedControl::ChannelSubscribe { url, channel } => {
            let target = channel.as_deref().unwrap_or(current_channel_id);
            let is_workflow =
                url.starts_with("https://github.com/") && url.contains("/actions/runs/");
            let suffix = if is_workflow {
                "workflow-runs"
            } else {
                "pull-requests"
            };
            let route = format!("/api/channels/{}/{suffix}", enc(target));
            let answer = send_hub_json(
                reqwest::Method::POST,
                &with_route(hub_url, &route),
                token,
                Some(json!({ "url": url })),
            )
            .await?;
            if !is_workflow && answer["subscription"].as_str() != Some("subscribed") {
                return Err(format!(
                    "subscription was not accepted ({})",
                    answer["subscription"].as_str().unwrap_or("unsubscribed")
                ));
            }
            Ok(format!("subscribed {url} in channel {target}"))
        }
        MarkedControl::ChannelRename { channel } => {
            let target = channel.as_deref().unwrap_or(current_channel_id);
            let name = body.trim().trim_start_matches('#');
            if name.is_empty() {
                return Err("channel name is required".into());
            }
            let route = format!("/api/channels/{}", enc(target));
            send_hub_json(
                reqwest::Method::PATCH,
                &with_route(hub_url, &route),
                token,
                Some(json!({ "name": name })),
            )
            .await?;
            Ok(format!("renamed channel {target} to {name}"))
        }
        MarkedControl::ChannelJoin {
            channel,
            member_name,
        } => {
            let route = format!("/api/channels/{}/join", enc(channel));
            let member = member_name.as_deref().unwrap_or(author.agent_name);
            send_hub_json(
                reqwest::Method::POST,
                &with_route(hub_url, &route),
                token,
                Some(json!({
                    "memberName": member,
                    "senderAgentId": author.agent_id,
                    "senderAgentName": author.agent_name,
                    "senderAgentInstanceId": author.instance_id,
                })),
            )
            .await?;
            Ok(format!("joined channel {channel}"))
        }
        MarkedControl::ChannelLeave { channel } => {
            let target = channel.as_deref().unwrap_or(current_channel_id);
            let route = format!("/api/channels/{}/leave", enc(target));
            send_hub_json(
                reqwest::Method::POST,
                &with_route(hub_url, &route),
                token,
                None,
            )
            .await?;
            Ok(format!("left channel {target}"))
        }
        MarkedControl::PageLink {
            page_id,
            block_id,
            channel,
        } => {
            let target = channel.as_deref().unwrap_or(current_channel_id);
            let space = resolve_page_space(hub_url, token, target).await?;
            let route = format!("/api/spaces/{}/page-links", enc(&space));
            send_hub_json(
                reqwest::Method::POST,
                &with_route(hub_url, &route),
                token,
                Some(json!({
                    "conversationId": target,
                    "pageId": page_id,
                    "blockId": block_id,
                    "source": "reference",
                })),
            )
            .await?;
            Ok(format!("linked page {page_id} to {target}"))
        }
        MarkedControl::PageUnlink { page_id, channel } => {
            let target = channel.as_deref().unwrap_or(current_channel_id);
            let space = resolve_page_space(hub_url, token, target).await?;
            let route = format!(
                "/api/spaces/{}/page-links?pageId={}&conversationId={}",
                enc(&space),
                enc(page_id),
                enc(target),
            );
            send_hub_json(
                reqwest::Method::DELETE,
                &with_route(hub_url, &route),
                token,
                None,
            )
            .await?;
            Ok(format!("unlinked page {page_id} from {target}"))
        }
        MarkedControl::PageResolve { link_id, reopen } => {
            let space = resolve_page_space(hub_url, token, current_channel_id).await?;
            let route = format!(
                "/api/spaces/{}/page-links/{}/resolution",
                enc(&space),
                enc(link_id),
            );
            send_hub_json(
                reqwest::Method::PUT,
                &with_route(hub_url, &route),
                token,
                Some(json!({ "resolved": !reopen })),
            )
            .await?;
            Ok(format!(
                "{} page discussion {link_id}",
                if *reopen { "reopened" } else { "resolved" }
            ))
        }
        MarkedControl::PageRename { page_id } => {
            let title = body.trim();
            if title.is_empty() {
                return Err("page title is required".into());
            }
            let space = resolve_page_space(hub_url, token, current_channel_id).await?;
            let route = format!("/api/spaces/{}/pages/{}", enc(&space), enc(page_id));
            send_hub_json(
                reqwest::Method::PATCH,
                &with_route(hub_url, &route),
                token,
                Some(json!({ "title": title })),
            )
            .await?;
            Ok(format!("renamed page {page_id} to {title}"))
        }
        MarkedControl::PageDelete { page_id } => {
            let space = resolve_page_space(hub_url, token, current_channel_id).await?;
            let route = format!("/api/spaces/{}/pages/{}", enc(&space), enc(page_id));
            let answer = send_hub_json(
                reqwest::Method::DELETE,
                &with_route(hub_url, &route),
                token,
                None,
            )
            .await?;
            if answer["removed"].as_bool() == Some(false) {
                return Err(format!("page {page_id} was not deleted"));
            }
            Ok(format!("deleted page {page_id}"))
        }
        MarkedControl::GoalSet | MarkedControl::GoalClear => {
            Err("goal actions are handled by the runtime inbox".into())
        }
        MarkedControl::CollaboratorsReconcile { channel } => {
            let target_channel = channel.as_deref().unwrap_or(current_channel_id);
            let declaration = body.trim();
            if declaration.is_empty() {
                return Err("collaborator declaration is required".into());
            }
            let route = format!("/api/channels/{}/collaborators/reconcile", enc(target_channel));
            let answer = send_hub_json(
                reqwest::Method::POST,
                &with_route(hub_url, &route),
                token,
                Some(json!({
                    "declaration": declaration,
                    "requestId": Uuid::new_v4().to_string(),
                })),
            )
            .await?;
            let count = answer["applied"]
                .as_array()
                .map(|items| items.len())
                .unwrap_or(0);
            Ok(format!("reconciled collaborators ({count} action(s))"))
        }
        MarkedControl::AgentAction {
            action,
            target,
            to_agent,
            machine,
            model,
            effort,
            repo,
            pwd,
            channel,
        } => {
            let target_channel = channel.as_deref().unwrap_or(current_channel_id);
            let clean_target = target.trim().trim_start_matches(['@', '＠']);
            let mut payload = Map::new();
            payload.insert("kind".into(), json!(action));
            payload.insert("target".into(), json!(clean_target));
            let trimmed_body = body.trim();
            match action.as_str() {
                "stop" | "interrupt" => {
                    if !trimmed_body.is_empty() {
                        payload.insert("reason".into(), json!(trimmed_body));
                    }
                }
                "reconfigure" => {
                    if let Some(m) = model {
                        payload.insert(
                            "model".into(),
                            if m == "default" || m == "clear" {
                                Value::Null
                            } else {
                                json!(m)
                            },
                        );
                    }
                    if let Some(e) = effort {
                        payload.insert(
                            "effort".into(),
                            if e == "default" || e == "clear" {
                                Value::Null
                            } else {
                                json!(e)
                            },
                        );
                    }
                    if !trimmed_body.is_empty() {
                        payload.insert(
                            "goal".into(),
                            if trimmed_body.eq_ignore_ascii_case("clear") {
                                Value::Null
                            } else {
                                json!(trimmed_body)
                            },
                        );
                    }
                }
                "handoff" => {
                    let mut to = Map::new();
                    let next_agent = to_agent
                        .as_deref()
                        .unwrap_or("auto")
                        .trim()
                        .trim_start_matches(['@', '＠']);
                    to.insert("agent".into(), json!(next_agent));
                    if let Some(m) = machine {
                        to.insert("machine".into(), json!(m));
                    }
                    if let Some(m) = model {
                        to.insert("model".into(), json!(m));
                    }
                    if let Some(e) = effort {
                        to.insert("effort".into(), json!(e));
                    }
                    if let Some(r) = repo {
                        to.insert("repo".into(), json!(r));
                    }
                    if let Some(p) = pwd {
                        to.insert("pwd".into(), json!(p));
                    }
                    if !trimmed_body.is_empty() {
                        to.insert("goal".into(), json!(trimmed_body));
                    }
                    payload.insert("to".into(), Value::Object(to));
                }
                _ => {}
            }
            let route = format!("/api/channels/{}/collaborators/reconcile", enc(target_channel));
            let answer = send_hub_json(
                reqwest::Method::POST,
                &with_route(hub_url, &route),
                token,
                Some(json!({
                    "action": Value::Object(payload),
                    "requestId": Uuid::new_v4().to_string(),
                })),
            )
            .await?;
            if answer["ok"].as_bool() == Some(false) {
                let err = answer["applied"]
                    .as_array()
                    .and_then(|arr| arr.iter().find(|item| item["status"] == "error"))
                    .and_then(|item| item["detail"].as_str())
                    .or_else(|| answer["error"].as_str())
                    .unwrap_or("agent control failed");
                return Err(err.into());
            }
            Ok(format!("agent {action} @{clean_target}"))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn author() -> ReplyAuthor<'static> {
        ReplyAuthor {
            agent_name: "antigravity",
            agent_id: "agent-1",
            instance_id: Some("ch-1:2"),
        }
    }

    #[tokio::test]
    async fn delete_react_and_request_actions_hit_existing_hub_routes() {
        let _ = rustls::crypto::ring::default_provider().install_default();
        let (hub_url, server) =
            crate::http_fixture::spawn_barrier_server(3, "application/json", |headers, body| {
                if headers.starts_with("DELETE /api/channels/ch-1/messages/m-7?permanent=true ") {
                    return b"{}".to_vec();
                }
                if headers.starts_with("POST /api/channels/ch-1/messages/m-7/reactions ") {
                    assert_eq!(
                        serde_json::from_slice::<Value>(body).unwrap(),
                        json!({ "emoji": "👍" })
                    );
                    return b"{}".to_vec();
                }
                if headers.starts_with("POST /api/norn/requests/call-off ") {
                    assert_eq!(
                        serde_json::from_slice::<Value>(body).unwrap(),
                        json!({ "requestRef": "r1234567" })
                    );
                    return b"{}".to_vec();
                }
                panic!("unexpected request: {headers}");
            });
        let delete_ctrl = MarkedControl::DeleteMessage {
            message_id: "m-7".into(),
            channel: None,
            permanent: true,
        };
        let react_ctrl = MarkedControl::ReactMessage {
            message_id: "m-7".into(),
            emoji: "👍".into(),
            channel: None,
        };
        let cancel_ctrl = MarkedControl::RequestCancel {
            request_ref: "r1234567".into(),
        };
        let (deleted, reacted, cancelled) = tokio::join!(
            execute_marked_control(&hub_url, "run-token", "ch-1", author(), &delete_ctrl, ""),
            execute_marked_control(&hub_url, "run-token", "ch-1", author(), &react_ctrl, ""),
            execute_marked_control(&hub_url, "run-token", "ch-1", author(), &cancel_ctrl, ""),
        );
        assert_eq!(deleted.unwrap(), "deleted message m-7");
        assert_eq!(reacted.unwrap(), "reacted 👍 on m-7");
        assert_eq!(cancelled.unwrap(), "cancelled request r1234567");
        server.join().unwrap();
    }

    #[tokio::test]
    async fn collaborators_and_agent_actions_hit_reconcile_route() {
        let _ = rustls::crypto::ring::default_provider().install_default();
        let (hub_url, server) =
            crate::http_fixture::spawn_barrier_server(2, "application/json", |headers, body| {
                if headers.starts_with("POST /api/channels/ch-1/collaborators/reconcile ") {
                    let parsed: Value = serde_json::from_slice(body).unwrap();
                    if parsed.get("declaration").is_some() {
                        assert_eq!(parsed["declaration"], "@claude:1(model:opus, effort:high)");
                        return br#"{"ok":true,"applied":[]}"#.to_vec();
                    }
                    if let Some(action) = parsed.get("action") {
                        assert_eq!(action["kind"], "reconfigure");
                        assert_eq!(action["target"], "claude:1");
                        assert_eq!(action["model"], "sonnet");
                        assert_eq!(action["effort"], "xhigh");
                        return br#"{"ok":true,"applied":[{"kind":"reconfigure","target":"claude:1","status":"applied"}]}"#.to_vec();
                    }
                }
                panic!("unexpected request: {headers}");
            });
        let collab_ctrl = MarkedControl::CollaboratorsReconcile { channel: None };
        let agent_ctrl = MarkedControl::AgentAction {
            action: "reconfigure".into(),
            target: "@claude:1".into(),
            to_agent: None,
            machine: None,
            model: Some("sonnet".into()),
            effort: Some("xhigh".into()),
            repo: None,
            pwd: None,
            channel: None,
        };
        let (collab, agent) = tokio::join!(
            execute_marked_control(
                &hub_url,
                "run-token",
                "ch-1",
                author(),
                &collab_ctrl,
                "@claude:1(model:opus, effort:high)",
            ),
            execute_marked_control(&hub_url, "run-token", "ch-1", author(), &agent_ctrl, ""),
        );
        assert_eq!(collab.unwrap(), "reconciled collaborators (0 action(s))");
        assert_eq!(agent.unwrap(), "agent reconfigure @claude:1");
        server.join().unwrap();
    }
}
