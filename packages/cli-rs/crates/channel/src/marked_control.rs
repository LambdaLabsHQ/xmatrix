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
    CommentCreate {
        target_message_id: Option<String>,
        quote: String,
        before: Option<String>,
        after: Option<String>,
        channel: Option<String>,
        launch: bool,
        wait: bool,
    },
    CommentReply {
        comment_id: String,
        channel: Option<String>,
        launch: bool,
        wait: bool,
    },
    CommentResolve {
        comment_id: String,
        reopen: bool,
        channel: Option<String>,
    },
    CommentCrystallize {
        comment_id: String,
        to: Option<String>,
        channel: Option<String>,
        launch: bool,
        wait: bool,
    },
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
        under: Option<String>,
        after: Option<String>,
    },
    ChannelUnsubscribe {
        target: String,
        is_relation_id: bool,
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
    PageCrystallize {
        link_id: String,
        to: Option<String>,
        launch: bool,
        wait: bool,
    },
    PageRename {
        page_id: String,
    },
    PageDelete {
        page_id: String,
    },
    PageCommentCreate {
        page_id: String,
        quote: String,
        block_id: Option<String>,
        before: Option<String>,
        after: Option<String>,
    },
    PageCommentReply {
        page_id: String,
        comment_id: String,
    },
    PageCommentResolve {
        page_id: String,
        comment_id: String,
        reopen: bool,
    },
    PageCommentCrystallize {
        page_id: String,
        comment_id: String,
        to: Option<String>,
        channel: Option<String>,
        launch: bool,
        wait: bool,
    },
    GoalSet,
    GoalClear,
    CollaboratorsReconcile {
        channel: Option<String>,
    },
}

impl MarkedControl {
    /// Whether the action can close with an empty body (e.g. `delete`, `react`, `cancel`, cards with optional reason).
    pub fn allows_empty_body(&self) -> bool {
        !matches!(
            self,
            Self::Question(_)
                | Self::CommentCreate { .. }
                | Self::CommentReply { .. }
                | Self::PageCommentCreate { .. }
                | Self::PageCommentReply { .. }
                | Self::RequestAnswer { .. }
                | Self::RequestDelegate { .. }
                | Self::ChannelRename { .. }
                | Self::PageRename { .. }
                | Self::GoalSet
                | Self::CollaboratorsReconcile { .. }
        )
    }

    /// Whether executing this control counts as a visible document contribution
    /// (inline comments on Flow blocks or Memory Pages), so turns that respond
    /// purely with inline comments satisfy live-sync without appending chat prose.
    pub fn counts_as_doc_contribution(&self) -> bool {
        matches!(
            self,
            Self::CommentCreate { .. }
                | Self::CommentReply { .. }
                | Self::CommentResolve { .. }
                | Self::CommentCrystallize { .. }
                | Self::PageCrystallize { .. }
                | Self::PageCommentCreate { .. }
                | Self::PageCommentReply { .. }
                | Self::PageCommentResolve { .. }
                | Self::PageCommentCrystallize { .. }
        )
    }

    /// Whether executing this control intentionally yields the Agent's turn to
    /// wait on a person, another Agent, an external subscription, or a
    /// lifecycle transition (unlike housekeeping actions such as `react`,
    /// `move`, or `page link`).
    pub fn yields_turn(&self) -> bool {
        match self {
            Self::CommentCreate { launch, wait, .. }
            | Self::CommentReply { launch, wait, .. }
            | Self::CommentCrystallize { launch, wait, .. }
            | Self::PageCrystallize { launch, wait, .. }
            | Self::PageCommentCrystallize { launch, wait, .. } => *launch || *wait,
            Self::Question(_)
            | Self::CardSecretAdd { .. }
            | Self::CardSecretAccess { .. }
            | Self::CardSignIn { .. }
            | Self::CardSettings { .. }
            | Self::ChannelSubscribe { .. }
            | Self::ChannelLeave { .. }
            | Self::CollaboratorsReconcile { .. }
            | Self::RequestAnswer { .. }
            | Self::RequestDelegate { .. }
            | Self::GoalClear => true,
            _ => false,
        }
    }

    pub fn label(&self) -> &'static str {
        match self {
            Self::Question(_) => "question",
            Self::CommentCreate { .. } => "comment",
            Self::CommentReply { .. } => "comment reply",
            Self::CommentResolve { reopen: true, .. } => "comment reopen",
            Self::CommentResolve { reopen: false, .. } => "comment resolve",
            Self::CommentCrystallize { .. } => "comment crystallize",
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
            Self::ChannelUnsubscribe { .. } => "channel unsubscribe",
            Self::ChannelRename { .. } => "channel rename",
            Self::ChannelJoin { .. } => "channel join",
            Self::ChannelLeave { .. } => "channel leave",
            Self::PageLink { .. } => "page link",
            Self::PageUnlink { .. } => "page unlink",
            Self::PageResolve { .. } => "page resolve",
            Self::PageCrystallize { .. } => "page crystallize",
            Self::PageRename { .. } => "page rename",
            Self::PageDelete { .. } => "page delete",
            Self::PageCommentCreate { .. } => "page comment",
            Self::PageCommentReply { .. } => "page comment reply",
            Self::PageCommentResolve { reopen: true, .. } => "page comment reopen",
            Self::PageCommentResolve { reopen: false, .. } => "page comment resolve",
            Self::PageCommentCrystallize { .. } => "page comment crystallize",
            Self::GoalSet => "goal set",
            Self::GoalClear => "goal clear",
            Self::CollaboratorsReconcile { .. } => "collaborators reconcile",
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
    send_hub_json_inner(method, url, token, body, false).await
}

async fn send_hub_json_idempotent(
    method: reqwest::Method,
    url: &str,
    token: &str,
    body: Option<Value>,
) -> Result<Value, String> {
    send_hub_json_inner(method, url, token, body, true).await
}

async fn send_hub_json_inner(
    method: reqwest::Method,
    url: &str,
    token: &str,
    body: Option<Value>,
    idempotent: bool,
) -> Result<Value, String> {
    let client = http::client().map_err(|err| err.to_string())?;
    let mut request = client
        .request(method, url)
        .bearer_auth(token)
        .timeout(Duration::from_secs(30));
    if idempotent {
        request = request.header(http::IDEMPOTENCY_KEY_HEADER, Uuid::new_v4().to_string());
    }
    if let Some(body) = body {
        let bytes = serde_json::to_vec(&body).map_err(|err| err.to_string())?;
        if bytes.len() > 64 * 1024 {
            return Err("the control payload exceeds the Hub's 64 KiB limit".into());
        }
        request = request
            .header(reqwest::header::CONTENT_TYPE, "application/json")
            .body(bytes);
    }
    let response = http::send_with_retry(request)
        .await
        .map_err(|err| err.to_string())?;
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
    let value = send_hub_json_idempotent(reqwest::Method::GET, &url, token, None).await?;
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
    let value = send_hub_json_idempotent(reqwest::Method::GET, &url, token, None).await?;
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

/// Committed result of executing a Hub-backed `MarkedControl`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MarkedControlOutcome {
    pub summary: String,
    pub block_id: Option<String>,
    pub sequence: Option<u64>,
    pub block_channel: Option<String>,
}

impl MarkedControlOutcome {
    fn summary(summary: String) -> Self {
        Self {
            summary,
            block_id: None,
            sequence: None,
            block_channel: None,
        }
    }

    fn from_card(base: String, value: &Value) -> Self {
        let block_id = value["messageId"]
            .as_str()
            .or_else(|| value["blockMessageId"].as_str())
            .map(str::trim)
            .filter(|id| !id.is_empty())
            .map(str::to_string);
        let sequence = value["sequence"].as_u64().filter(|seq| *seq > 0);
        let address = match (&block_id, sequence) {
            (Some(id), Some(seq)) => format!(" [#{seq} ({id})]"),
            (Some(id), None) => format!(" [{id}]"),
            _ => String::new(),
        };
        Self {
            summary: format!("{base}{address}"),
            block_id,
            sequence,
            block_channel: None,
        }
    }

    fn with_channel(mut self, channel: Option<&str>) -> Self {
        self.block_channel = channel
            .map(str::trim)
            .filter(|id| !id.is_empty())
            .map(str::to_string);
        self
    }
}

fn insert_comment_context(
    payload: &mut Map<String, Value>,
    before: Option<&str>,
    after: Option<&str>,
) {
    if let Some(ctx_before) = before {
        payload.insert("contextBefore".into(), Value::String(ctx_before.to_string()));
    }
    if let Some(ctx_after) = after {
        payload.insert("contextAfter".into(), Value::String(ctx_after.to_string()));
    }
}

fn insert_comment_delivery_flags(
    payload: &mut Map<String, Value>,
    launch: bool,
    wait: bool,
    final_for: Option<&str>,
    target_channel: &str,
    current_channel_id: &str,
) {
    if launch {
        payload.insert("launch".into(), Value::Bool(true));
    }
    if wait {
        payload.insert("wait".into(), Value::Bool(true));
    }
    if let Some(exec_id) = final_for
        && target_channel == current_channel_id
    {
        payload.insert("finalForExecutionId".into(), Value::String(exec_id.to_string()));
    }
}

fn build_crystallize_payload(
    to: Option<&str>,
    channel_id: Option<&str>,
    body: &str,
    launch: bool,
    wait: bool,
    final_for: Option<&str>,
) -> Value {
    let mut payload = Map::new();
    if let Some(target) = to {
        payload.insert("to".into(), Value::String(target.to_string()));
    }
    if let Some(channel) = channel_id {
        payload.insert("channelId".into(), Value::String(channel.to_string()));
    }
    if let Some(note) = optional_reason(body) {
        payload.insert("note".into(), Value::String(note));
    }
    insert_comment_delivery_flags(&mut payload, launch, wait, final_for, "", "");
    Value::Object(payload)
}

fn crystallize_control_outcome(
    subject: &str,
    answer: &Value,
    capture_channel: bool,
) -> MarkedControlOutcome {
    if answer["mode"].as_str() == Some("self") {
        let card_ref = if answer["noteReply"].is_object() {
            &answer["noteReply"]
        } else {
            &answer["comment"]
        };
        return if card_ref.is_object() {
            MarkedControlOutcome::from_card(format!("marked {subject} resolving (self)"), card_ref)
        } else {
            MarkedControlOutcome::summary(format!("marked {subject} resolving (self)"))
        };
    }
    let resolver = answer["resolver"].as_str().unwrap_or("auto");
    let card_ref = if answer["triggerMessage"].is_object() {
        &answer["triggerMessage"]
    } else {
        &answer["comment"]
    };
    let outcome = MarkedControlOutcome::from_card(
        format!("initiated crystallization on {subject} via @{resolver}"),
        card_ref,
    );
    if capture_channel {
        outcome.with_channel(answer["channelId"].as_str())
    } else {
        outcome
    }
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
    final_for: Option<&str>,
) -> Result<MarkedControlOutcome, String> {
    execute_marked_control_with_version(
        hub_url,
        token,
        current_channel_id,
        author,
        control,
        body,
        final_for,
        None,
    )
    .await
}

#[allow(clippy::too_many_arguments)]
pub async fn execute_marked_control_with_version(
    hub_url: &str,
    token: &str,
    current_channel_id: &str,
    author: ReplyAuthor<'_>,
    control: &MarkedControl,
    body: &str,
    final_for: Option<&str>,
    expected_entity_version: Option<u64>,
) -> Result<MarkedControlOutcome, String> {
    match control {
        MarkedControl::Question(question) => {
            let receipt = send_marked_question(hub_url, token, question, body).await?;
            let address = match (&receipt.message_id, receipt.sequence) {
                (Some(id), Some(seq)) => format!(" [#{seq} ({id})]"),
                (Some(id), None) => format!(" [{id}]"),
                _ => String::new(),
            };
            Ok(MarkedControlOutcome {
                summary: format!("question card for {}{address}", question.who),
                block_id: receipt.message_id,
                sequence: receipt.sequence,
                block_channel: None,
            })
        }
        MarkedControl::CommentCreate {
            target_message_id,
            quote,
            before,
            after,
            channel,
            launch,
            wait,
        } => {
            let text = body.trim();
            if text.is_empty() {
                return Err("inline comment body is required".into());
            }
            let target_channel = channel.as_deref().unwrap_or(current_channel_id);
            let mut payload = Map::new();
            payload.insert("quote".into(), Value::String(quote.clone()));
            payload.insert("body".into(), Value::String(text.to_string()));
            if let Some(target_id) = target_message_id.as_deref() {
                payload.insert("targetMessageId".into(), Value::String(target_id.to_string()));
            }
            insert_comment_context(&mut payload, before.as_deref(), after.as_deref());
            insert_comment_delivery_flags(
                &mut payload,
                *launch,
                *wait,
                final_for,
                target_channel,
                current_channel_id,
            );
            let route = format!("/api/channels/{}/inline-comments", enc(target_channel));
            let answer = send_hub_json_idempotent(
                reqwest::Method::POST,
                &with_route(hub_url, &route),
                token,
                Some(Value::Object(payload)),
            )
            .await?;
            let preview: String = quote.chars().take(40).collect();
            Ok(MarkedControlOutcome::from_card(
                format!("commented on \"{preview}\""),
                &answer["comment"],
            ))
        }
        MarkedControl::CommentReply {
            comment_id,
            channel,
            launch,
            wait,
        } => {
            let text = body.trim();
            if text.is_empty() {
                return Err("inline comment reply body is required".into());
            }
            let target_channel = channel.as_deref().unwrap_or(current_channel_id);
            let mut payload = Map::new();
            payload.insert("body".into(), Value::String(text.to_string()));
            insert_comment_delivery_flags(
                &mut payload,
                *launch,
                *wait,
                final_for,
                target_channel,
                current_channel_id,
            );
            let route = format!(
                "/api/channels/{}/inline-comments/{}/replies",
                enc(target_channel),
                enc(comment_id)
            );
            let answer = send_hub_json_idempotent(
                reqwest::Method::POST,
                &with_route(hub_url, &route),
                token,
                Some(Value::Object(payload)),
            )
            .await?;
            Ok(MarkedControlOutcome::from_card(
                format!("replied to comment {comment_id}"),
                &answer["reply"],
            ))
        }
        MarkedControl::CommentResolve {
            comment_id,
            reopen,
            channel,
        } => {
            let target_channel = channel.as_deref().unwrap_or(current_channel_id);
            let mut payload = Map::new();
            payload.insert(
                "status".into(),
                Value::String(if *reopen { "open" } else { "resolved" }.into()),
            );
            if let Some(note) = optional_reason(body) {
                payload.insert("note".into(), Value::String(note));
            }
            if let Some(exec_id) = final_for
                && target_channel == current_channel_id
            {
                payload.insert(
                    "finalForExecutionId".into(),
                    Value::String(exec_id.to_string()),
                );
            }
            let route = format!(
                "/api/channels/{}/inline-comments/{}",
                enc(target_channel),
                enc(comment_id)
            );
            let answer = send_hub_json_idempotent(
                reqwest::Method::PATCH,
                &with_route(hub_url, &route),
                token,
                Some(Value::Object(payload)),
            )
            .await?;
            let verb = if *reopen { "reopened" } else { "resolved" };
            let card_ref = if answer["noteReply"].is_object() {
                &answer["noteReply"]
            } else {
                &answer["comment"]
            };
            Ok(MarkedControlOutcome::from_card(
                format!("{verb} comment {comment_id}"),
                card_ref,
            ))
        }
        MarkedControl::CommentCrystallize {
            comment_id,
            to,
            channel,
            launch,
            wait,
        } => {
            let target_channel = channel.as_deref().unwrap_or(current_channel_id);
            let scoped_final = final_for.filter(|_| target_channel == current_channel_id);
            let payload = build_crystallize_payload(
                to.as_deref(),
                None,
                body,
                *launch,
                *wait,
                scoped_final,
            );
            let route = format!(
                "/api/channels/{}/inline-comments/{}/crystallize",
                enc(target_channel),
                enc(comment_id)
            );
            let answer = send_hub_json(
                reqwest::Method::POST,
                &with_route(hub_url, &route),
                token,
                Some(payload),
            )
            .await?;
            Ok(crystallize_control_outcome(
                &format!("comment {comment_id}"),
                &answer,
                false,
            ))
        }
        MarkedControl::MoveMessage { message_id, target } => {
            let base = format!(
                "/api/channels/{}/messages/{}/move",
                enc(current_channel_id),
                enc(message_id)
            );
            let (route, mut payload, summary) = match target {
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
            if let Some(version) = expected_entity_version.filter(|&v| v >= 1) {
                payload["expectedEntityVersion"] = json!(version);
            }
            send_hub_json_idempotent(
                reqwest::Method::POST,
                &with_route(hub_url, &route),
                token,
                Some(payload),
            )
            .await?;
            Ok(MarkedControlOutcome::summary(summary))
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
            let mut query_parts: Vec<String> = Vec::new();
            if *permanent {
                query_parts.push("permanent=true".to_string());
            }
            if let Some(version) = expected_entity_version.filter(|&v| v >= 1) {
                query_parts.push(format!("expectedEntityVersion={version}"));
            }
            if !query_parts.is_empty() {
                route.push('?');
                route.push_str(&query_parts.join("&"));
            }
            send_hub_json_idempotent(
                reqwest::Method::DELETE,
                &with_route(hub_url, &route),
                token,
                None,
            )
            .await?;
            Ok(MarkedControlOutcome::summary(format!(
                "{} message {message_id}",
                if *permanent { "deleted" } else { "recalled" }
            )))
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
            send_hub_json_idempotent(
                reqwest::Method::POST,
                &with_route(hub_url, &route),
                token,
                Some(json!({ "emoji": emoji })),
            )
            .await?;
            Ok(MarkedControlOutcome::summary(format!(
                "reacted {emoji} on {message_id}"
            )))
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
            Ok(MarkedControlOutcome::summary(format!(
                "recorded {:?} on request {request_ref}",
                outcome
            )))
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
            Ok(MarkedControlOutcome::summary(format!(
                "delegated request {request_ref} to {to}"
            )))
        }
        MarkedControl::RequestCancel { request_ref } => {
            send_hub_json(
                reqwest::Method::POST,
                &with_route(hub_url, HubRoutes::NORN_REQUEST_CALL_OFF),
                token,
                Some(json!({ "requestRef": request_ref })),
            )
            .await?;
            Ok(MarkedControlOutcome::summary(format!(
                "cancelled request {request_ref}"
            )))
        }
        MarkedControl::CardSecretAdd {
            secret_ref,
            env_name,
            description,
        } => {
            let answer = send_hub_json(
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
            Ok(MarkedControlOutcome::from_card(
                format!("opened secret-add card for {secret_ref}"),
                &answer,
            ))
        }
        MarkedControl::CardSecretAccess { secret_refs } => {
            let answer = send_hub_json(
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
            Ok(MarkedControlOutcome::from_card(
                format!("opened secret-access card for {}", secret_refs.join(", ")),
                &answer,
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
            let answer = send_hub_json(
                reqwest::Method::POST,
                &with_route(hub_url, HubRoutes::HARNESS_SIGN_IN_REQUESTS),
                token,
                Some(payload),
            )
            .await?;
            Ok(MarkedControlOutcome::from_card(
                format!("opened sign-in card for {harness}"),
                &answer,
            ))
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
            let answer = send_hub_json(
                reqwest::Method::POST,
                &with_route(hub_url, HubRoutes::SETTINGS_REQUESTS),
                token,
                Some(payload),
            )
            .await?;
            Ok(MarkedControlOutcome::from_card(
                format!("opened settings card for {}", settings.join(", ")),
                &answer,
            ))
        }
        MarkedControl::ChannelSubscribe {
            url,
            channel,
            under,
            after,
        } => {
            let target = channel.as_deref().unwrap_or(current_channel_id);
            let trimmed_url = url.trim();
            let is_space_flows = trimmed_url.eq_ignore_ascii_case("space:flows");
            let is_space_pages = trimmed_url.eq_ignore_ascii_case("space:pages");
            let is_space_source = is_space_flows || is_space_pages;
            let is_workflow =
                url.starts_with("https://github.com/") && url.contains("/actions/runs/");
            let suffix = if is_space_source {
                "space-flows"
            } else if is_workflow {
                "workflow-runs"
            } else {
                "pull-requests"
            };
            let route = format!("/api/channels/{}/{suffix}", enc(target));
            let payload = if is_space_source {
                let mut body = json!({
                    "enabled": true,
                    "source": if is_space_pages { "pages" } else { "flows" }
                });
                if let Some(u) = under.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
                    body["underMessageId"] = json!(u);
                }
                if let Some(a) = after.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
                    body["afterMessageId"] = json!(a);
                }
                body
            } else {
                crate::build_subscribe_payload(url, under.as_deref(), after.as_deref())
            };
            let answer = send_hub_json_idempotent(
                reqwest::Method::POST,
                &with_route(hub_url, &route),
                token,
                Some(payload),
            )
            .await?;
            if !is_workflow && !is_space_flows && answer["subscription"].as_str() != Some("subscribed") {
                return Err(format!(
                    "subscription was not accepted ({})",
                    answer["subscription"].as_str().unwrap_or("unsubscribed")
                ));
            }
            let block_note = crate::format_subscription_placement_note(&answer);
            Ok(MarkedControlOutcome {
                summary: format!("subscribed {url} in channel {target}{block_note}"),
                block_id: answer["blockMessageId"]
                    .as_str()
                    .map(str::trim)
                    .filter(|id| !id.is_empty())
                    .map(str::to_string),
                sequence: answer["sequence"].as_u64().filter(|seq| *seq > 0),
                block_channel: None,
            })
        }
        MarkedControl::ChannelUnsubscribe {
            target: sub_target,
            is_relation_id,
            channel,
        } => {
            let target_channel = channel.as_deref().unwrap_or(current_channel_id);
            let answer = if *is_relation_id {
                let route = format!(
                    "/api/channels/{}/subscriptions/{}",
                    enc(target_channel),
                    enc(sub_target),
                );
                send_hub_json_idempotent(
                    reqwest::Method::DELETE,
                    &with_route(hub_url, &route),
                    token,
                    None,
                )
                .await?
            } else {
                let route = format!("/api/channels/{}/subscriptions", enc(target_channel));
                let payload = if sub_target.starts_with("https://") {
                    json!({ "url": sub_target })
                } else {
                    json!({ "source": sub_target })
                };
                send_hub_json_idempotent(
                    reqwest::Method::DELETE,
                    &with_route(hub_url, &route),
                    token,
                    Some(payload),
                )
                .await?
            };
            let label = answer["source"]
                .as_str()
                .filter(|s| !s.is_empty())
                .unwrap_or(sub_target.as_str());
            let removed = answer["removed"].as_bool().unwrap_or(false);
            let warning_note = answer["warning"]
                .as_str()
                .filter(|s| !s.is_empty())
                .map(|w| format!(" (warning: {w})"))
                .unwrap_or_default();
            let summary = if removed {
                format!("unsubscribed {label} in channel {target_channel}{warning_note}")
            } else {
                format!("{label} was not subscribed in channel {target_channel}")
            };
            Ok(MarkedControlOutcome::summary(summary))
        }
        MarkedControl::ChannelRename { channel } => {
            let target = channel.as_deref().unwrap_or(current_channel_id);
            let name = body.trim().trim_start_matches('#');
            if name.is_empty() {
                return Err("channel name is required".into());
            }
            let route = format!("/api/channels/{}", enc(target));
            send_hub_json_idempotent(
                reqwest::Method::PATCH,
                &with_route(hub_url, &route),
                token,
                Some(json!({ "name": name })),
            )
            .await?;
            Ok(MarkedControlOutcome::summary(format!(
                "renamed channel {target} to {name}"
            )))
        }
        MarkedControl::ChannelJoin {
            channel,
            member_name,
        } => {
            let route = format!("/api/channels/{}/join", enc(channel));
            let member = member_name.as_deref().unwrap_or(author.agent_name);
            send_hub_json_idempotent(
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
            Ok(MarkedControlOutcome::summary(format!(
                "joined channel {channel}"
            )))
        }
        MarkedControl::ChannelLeave { channel } => {
            let target = channel.as_deref().unwrap_or(current_channel_id);
            let route = format!("/api/channels/{}/leave", enc(target));
            send_hub_json_idempotent(
                reqwest::Method::POST,
                &with_route(hub_url, &route),
                token,
                None,
            )
            .await?;
            Ok(MarkedControlOutcome::summary(format!(
                "left channel {target}"
            )))
        }
        MarkedControl::PageLink {
            page_id,
            block_id,
            channel,
        } => {
            let target = channel.as_deref().unwrap_or(current_channel_id);
            let space = resolve_page_space(hub_url, token, target).await?;
            let route = format!("/api/spaces/{}/page-links", enc(&space));
            send_hub_json_idempotent(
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
            Ok(MarkedControlOutcome::summary(format!(
                "linked page {page_id} to {target}"
            )))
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
            send_hub_json_idempotent(
                reqwest::Method::DELETE,
                &with_route(hub_url, &route),
                token,
                None,
            )
            .await?;
            Ok(MarkedControlOutcome::summary(format!(
                "unlinked page {page_id} from {target}"
            )))
        }
        MarkedControl::PageResolve { link_id, reopen } => {
            let space = resolve_page_space(hub_url, token, current_channel_id).await?;
            let route = format!(
                "/api/spaces/{}/page-links/{}/resolution",
                enc(&space),
                enc(link_id),
            );
            send_hub_json_idempotent(
                reqwest::Method::PUT,
                &with_route(hub_url, &route),
                token,
                Some(json!({ "resolved": !reopen })),
            )
            .await?;
            Ok(MarkedControlOutcome::summary(format!(
                "{} page discussion {link_id}",
                if *reopen { "reopened" } else { "resolved" }
            )))
        }
        MarkedControl::PageCrystallize {
            link_id,
            to,
            launch,
            wait,
        } => {
            let space_id = resolve_page_space(hub_url, token, current_channel_id).await?;
            let payload =
                build_crystallize_payload(to.as_deref(), None, body, *launch, *wait, final_for);
            let route = format!(
                "/api/spaces/{}/page-links/{}/crystallize",
                enc(&space_id),
                enc(link_id),
            );
            let answer = send_hub_json(
                reqwest::Method::POST,
                &with_route(hub_url, &route),
                token,
                Some(payload),
            )
            .await?;
            Ok(crystallize_control_outcome(
                &format!("page discussion {link_id}"),
                &answer,
                true,
            ))
        }
        MarkedControl::PageRename { page_id } => {
            let title = body.trim();
            if title.is_empty() {
                return Err("page title is required".into());
            }
            let space = resolve_page_space(hub_url, token, current_channel_id).await?;
            let route = format!("/api/spaces/{}/pages/{}", enc(&space), enc(page_id));
            send_hub_json_idempotent(
                reqwest::Method::PATCH,
                &with_route(hub_url, &route),
                token,
                Some(json!({ "title": title })),
            )
            .await?;
            Ok(MarkedControlOutcome::summary(format!(
                "renamed page {page_id} to {title}"
            )))
        }
        MarkedControl::PageDelete { page_id } => {
            let space = resolve_page_space(hub_url, token, current_channel_id).await?;
            let route = format!("/api/spaces/{}/pages/{}", enc(&space), enc(page_id));
            let answer = send_hub_json_idempotent(
                reqwest::Method::DELETE,
                &with_route(hub_url, &route),
                token,
                None,
            )
            .await?;
            if answer["removed"].as_bool() == Some(false) {
                return Err(format!("page {page_id} was not deleted"));
            }
            Ok(MarkedControlOutcome::summary(format!(
                "deleted page {page_id}"
            )))
        }
        MarkedControl::PageCommentCreate {
            page_id,
            quote,
            block_id,
            before,
            after,
        } => {
            let text = body.trim();
            if text.is_empty() {
                return Err("page comment body is required".into());
            }
            let space_id = resolve_page_space(hub_url, token, current_channel_id).await?;
            let mut payload = Map::new();
            payload.insert("quote".into(), Value::String(quote.clone()));
            payload.insert("body".into(), Value::String(text.to_string()));
            if let Some(block) = block_id.as_deref() {
                payload.insert("blockId".into(), Value::String(block.to_string()));
            }
            insert_comment_context(&mut payload, before.as_deref(), after.as_deref());
            let route = format!(
                "/api/spaces/{}/pages/{}/comments",
                enc(&space_id),
                enc(page_id)
            );
            let answer = send_hub_json(
                reqwest::Method::POST,
                &with_route(hub_url, &route),
                token,
                Some(Value::Object(payload)),
            )
            .await?;
            let comment_id = answer["comment"]["commentId"].as_str().unwrap_or("unknown");
            Ok(MarkedControlOutcome::summary(format!(
                "commented on page {page_id} (commentId={comment_id})"
            )))
        }
        MarkedControl::PageCommentReply {
            page_id,
            comment_id,
        } => {
            let text = body.trim();
            if text.is_empty() {
                return Err("page comment reply body is required".into());
            }
            let space_id = resolve_page_space(hub_url, token, current_channel_id).await?;
            let route = format!(
                "/api/spaces/{}/pages/{}/comments/{}/replies",
                enc(&space_id),
                enc(page_id),
                enc(comment_id)
            );
            send_hub_json(
                reqwest::Method::POST,
                &with_route(hub_url, &route),
                token,
                Some(json!({ "body": text })),
            )
            .await?;
            Ok(MarkedControlOutcome::summary(format!(
                "replied to page {page_id} comment {comment_id}"
            )))
        }
        MarkedControl::PageCommentResolve {
            page_id,
            comment_id,
            reopen,
        } => {
            let space_id = resolve_page_space(hub_url, token, current_channel_id).await?;
            let route = format!(
                "/api/spaces/{}/pages/{}/comments/{}",
                enc(&space_id),
                enc(page_id),
                enc(comment_id)
            );
            send_hub_json_idempotent(
                reqwest::Method::PATCH,
                &with_route(hub_url, &route),
                token,
                Some(json!({ "status": if *reopen { "open" } else { "resolved" } })),
            )
            .await?;
            let verb = if *reopen { "reopened" } else { "resolved" };
            Ok(MarkedControlOutcome::summary(format!(
                "{verb} page {page_id} comment {comment_id}"
            )))
        }
        MarkedControl::PageCommentCrystallize {
            page_id,
            comment_id,
            to,
            channel,
            launch,
            wait,
        } => {
            let space_id = resolve_page_space(hub_url, token, current_channel_id).await?;
            let payload = build_crystallize_payload(
                to.as_deref(),
                channel.as_deref(),
                body,
                *launch,
                *wait,
                final_for,
            );
            let route = format!(
                "/api/spaces/{}/pages/{}/comments/{}/crystallize",
                enc(&space_id),
                enc(page_id),
                enc(comment_id)
            );
            let answer = send_hub_json(
                reqwest::Method::POST,
                &with_route(hub_url, &route),
                token,
                Some(payload),
            )
            .await?;
            Ok(crystallize_control_outcome(
                &format!("page {page_id} comment {comment_id}"),
                &answer,
                true,
            ))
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
            Ok(MarkedControlOutcome::summary(format!(
                "reconciled collaborators ({count} action(s))"
            )))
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
            execute_marked_control(
                &hub_url,
                "run-token",
                "ch-1",
                author(),
                &delete_ctrl,
                "",
                None
            ),
            execute_marked_control(
                &hub_url,
                "run-token",
                "ch-1",
                author(),
                &react_ctrl,
                "",
                None
            ),
            execute_marked_control(
                &hub_url,
                "run-token",
                "ch-1",
                author(),
                &cancel_ctrl,
                "",
                None
            ),
        );
        assert_eq!(deleted.unwrap().summary, "deleted message m-7");
        assert_eq!(reacted.unwrap().summary, "reacted 👍 on m-7");
        assert_eq!(cancelled.unwrap().summary, "cancelled request r1234567");
        server.join().unwrap();
    }

    #[tokio::test]
    async fn card_controls_capture_committed_block_address_and_sequence() {
        let _ = rustls::crypto::ring::default_provider().install_default();
        let (hub_url, server) =
            crate::http_fixture::spawn_barrier_server(1, "application/json", |headers, _body| {
                assert!(headers.starts_with("POST /api/secret-requests "));
                br#"{"readable":false,"messageId":"secret-request:abc","sequence":14}"#.to_vec()
            });
        let ctrl = MarkedControl::CardSecretAdd {
            secret_ref: "openai".into(),
            env_name: Some("OPENAI_API_KEY".into()),
            description: None,
        };
        let outcome = execute_marked_control(
            &hub_url,
            "run-token",
            "ch-1",
            author(),
            &ctrl,
            "Needed for tests",
            None,
        )
        .await
        .unwrap();
        assert_eq!(
            outcome.summary,
            "opened secret-add card for openai [#14 (secret-request:abc)]"
        );
        assert_eq!(outcome.block_id.as_deref(), Some("secret-request:abc"));
        assert_eq!(outcome.sequence, Some(14));
        server.join().unwrap();
    }

    #[tokio::test]
    async fn collaborators_declaration_hits_reconcile_route() {
        let _ = rustls::crypto::ring::default_provider().install_default();
        let (hub_url, server) =
            crate::http_fixture::spawn_barrier_server(1, "application/json", |headers, body| {
                if headers.starts_with("POST /api/channels/ch-1/collaborators/reconcile ") {
                    let parsed: Value = serde_json::from_slice(body).unwrap();
                    assert_eq!(parsed["declaration"], "@claude:1 model:opus effort:high");
                    return br#"{"ok":true,"applied":[]}"#.to_vec();
                }
                panic!("unexpected request: {headers}");
            });
        let collab_ctrl = MarkedControl::CollaboratorsReconcile { channel: None };
        let collab = execute_marked_control(
            &hub_url,
            "run-token",
            "ch-1",
            author(),
            &collab_ctrl,
            "@claude:1 model:opus effort:high",
            None,
        )
        .await;
        assert_eq!(
            collab.unwrap().summary,
            "reconciled collaborators (0 action(s))"
        );
        server.join().unwrap();
    }

    #[tokio::test]
    async fn inline_comment_controls_hit_channel_inline_comment_routes() {
        let _ = rustls::crypto::ring::default_provider().install_default();
        let (hub_url, server) =
            crate::http_fixture::spawn_barrier_server(3, "application/json", |headers, body| {
                if headers.starts_with("POST /api/channels/ch-1/inline-comments ") {
                    let parsed: Value = serde_json::from_slice(body).unwrap();
                    assert_eq!(parsed["targetMessageId"], "m-1");
                    assert_eq!(parsed["quote"], "selected phrase");
                    assert_eq!(parsed["body"], "Clarify edge case");
                    assert_eq!(parsed["finalForExecutionId"], "exec-1");
                    return br#"{"ok":true,"comment":{"messageId":"m-9","sequence":9}}"#.to_vec();
                }
                if headers.starts_with("POST /api/channels/ch-1/inline-comments/m-9/replies ") {
                    let parsed: Value = serde_json::from_slice(body).unwrap();
                    assert_eq!(parsed["body"], "Updated");
                    return br#"{"ok":true,"reply":{"messageId":"m-10","sequence":10}}"#.to_vec();
                }
                if headers.starts_with("PATCH /api/channels/ch-1/inline-comments/m-9 ") {
                    let parsed: Value = serde_json::from_slice(body).unwrap();
                    assert_eq!(parsed["status"], "resolved");
                    assert_eq!(parsed["note"], "Done");
                    return br#"{"ok":true,"comment":{"messageId":"m-9","sequence":9},"noteReply":{"messageId":"m-11","sequence":11}}"#.to_vec();
                }
                panic!("unexpected request: {headers}");
            });
        let create = MarkedControl::CommentCreate {
            target_message_id: Some("m-1".into()),
            quote: "selected phrase".into(),
            before: None,
            after: None,
            channel: None,
            launch: false,
            wait: false,
        };
        let reply = MarkedControl::CommentReply {
            comment_id: "m-9".into(),
            channel: None,
            launch: false,
            wait: false,
        };
        let resolve = MarkedControl::CommentResolve {
            comment_id: "m-9".into(),
            reopen: false,
            channel: None,
        };
        let (c, r, s) = tokio::join!(
            execute_marked_control(
                &hub_url,
                "run-token",
                "ch-1",
                author(),
                &create,
                "Clarify edge case",
                Some("exec-1")
            ),
            execute_marked_control(&hub_url, "run-token", "ch-1", author(), &reply, "Updated", None),
            execute_marked_control(&hub_url, "run-token", "ch-1", author(), &resolve, "Done", None),
        );
        let c = c.unwrap();
        assert_eq!(c.block_id.as_deref(), Some("m-9"));
        assert_eq!(c.sequence, Some(9));
        let r = r.unwrap();
        assert_eq!(r.block_id.as_deref(), Some("m-10"));
        assert_eq!(r.sequence, Some(10));
        let s = s.unwrap();
        assert_eq!(s.block_id.as_deref(), Some("m-11"));
        assert_eq!(s.sequence, Some(11));
        server.join().unwrap();
    }

    #[tokio::test]
    async fn comment_reply_retries_transient_edge_502_with_same_idempotency_key() {
        use tokio::io::{AsyncReadExt, AsyncWriteExt};

        let _ = rustls::crypto::ring::default_provider().install_default();
        let seen_keys = std::sync::Arc::new(std::sync::Mutex::new(Vec::<String>::new()));
        let keys_ref = seen_keys.clone();
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = listener.local_addr().unwrap().port();
        let hub_url = format!("http://127.0.0.1:{port}");
        let server = tokio::spawn(async move {
            let ok_body = r#"{"ok":true,"reply":{"messageId":"m-10","sequence":10}}"#;
            let replies = [
                "HTTP/1.1 502 Bad Gateway\r\nconnection: close\r\ncontent-type: text/plain\r\nretry-after: 0\r\ncontent-length: 11\r\n\r\nBad Gateway".to_string(),
                format!(
                    "HTTP/1.1 201 Created\r\nconnection: close\r\ncontent-type: application/json\r\ncontent-length: {}\r\n\r\n{ok_body}",
                    ok_body.len()
                ),
            ];
            for reply in replies {
                let (mut socket, _) = listener.accept().await.unwrap();
                let mut buf = [0u8; 4096];
                let n = socket.read(&mut buf).await.unwrap();
                let req = String::from_utf8_lossy(&buf[..n]);
                assert!(req.starts_with("POST /api/channels/ch-1/inline-comments/m-9/replies "));
                let key = req
                    .lines()
                    .find_map(|line| {
                        let (name, value) = line.split_once(':')?;
                        name.eq_ignore_ascii_case(http::IDEMPOTENCY_KEY_HEADER)
                            .then(|| value.trim().to_string())
                    })
                    .expect("comment reply must carry x-xmatrix-idempotency-key");
                keys_ref.lock().unwrap().push(key);
                socket.write_all(reply.as_bytes()).await.unwrap();
                let _ = socket.shutdown().await;
            }
        });

        let control = MarkedControl::CommentReply {
            comment_id: "m-9".into(),
            channel: None,
            launch: false,
            wait: false,
        };
        let outcome = execute_marked_control(
            &hub_url,
            "run-token",
            "ch-1",
            author(),
            &control,
            "Confirmed plan B",
            None,
        )
        .await
        .expect("transient 502 should be retried and succeed");
        server.await.unwrap();

        assert_eq!(outcome.block_id.as_deref(), Some("m-10"));
        assert_eq!(outcome.sequence, Some(10));
        let keys = seen_keys.lock().unwrap().clone();
        assert_eq!(keys.len(), 2);
        assert!(!keys[0].is_empty());
        assert_eq!(keys[0], keys[1], "retry must reuse exact idempotency key");
    }

    #[tokio::test]
    async fn crystallize_controls_hit_channel_page_comment_and_page_discussion_routes() {
        let _ = rustls::crypto::ring::default_provider().install_default();
        let (ch_hub_url, ch_server) =
            crate::http_fixture::spawn_barrier_server(2, "application/json", |headers, body| {
                if headers.starts_with("POST /api/channels/ch-1/inline-comments/m-9/crystallize ") {
                    let parsed: Value = serde_json::from_slice(body).unwrap();
                    if parsed["to"] == "self" {
                        return br#"{"ok":true,"mode":"self","comment":{"messageId":"m-9","sequence":9,"status":"resolving"}}"#.to_vec();
                    }
                    assert_eq!(parsed["to"], "@claude:1");
                    assert_eq!(parsed["note"], "Fold into architecture page");
                    assert_eq!(parsed["finalForExecutionId"], "exec-9");
                    return br#"{"ok":true,"mode":"delegated","resolver":"claude:1","launch":false,"comment":{"messageId":"m-9","sequence":9,"status":"resolving"},"triggerMessage":{"messageId":"m-12","sequence":12}}"#.to_vec();
                }
                panic!("unexpected request: {headers}");
            });

        let ch_delegated = MarkedControl::CommentCrystallize {
            comment_id: "m-9".into(),
            to: Some("@claude:1".into()),
            channel: None,
            launch: false,
            wait: false,
        };
        let ch_self = MarkedControl::CommentCrystallize {
            comment_id: "m-9".into(),
            to: Some("self".into()),
            channel: None,
            launch: false,
            wait: false,
        };
        let (d, s) = tokio::join!(
            execute_marked_control(
                &ch_hub_url,
                "run-token",
                "ch-1",
                author(),
                &ch_delegated,
                "Fold into architecture page",
                Some("exec-9")
            ),
            execute_marked_control(&ch_hub_url, "run-token", "ch-1", author(), &ch_self, "", None),
        );
        let d = d.unwrap();
        assert_eq!(d.block_id.as_deref(), Some("m-12"));
        assert_eq!(d.sequence, Some(12));
        assert!(d.summary.contains("@claude:1"));

        let s = s.unwrap();
        assert_eq!(s.block_id.as_deref(), Some("m-9"));
        assert!(s.summary.contains("resolving (self)"));
        ch_server.join().unwrap();

        // Two-step page controls (`GET /page-space` -> `POST .../crystallize`) run sequentially.
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let page_hub_url = format!("http://{}", listener.local_addr().unwrap());
        let page_server = std::thread::spawn(move || {
            for _ in 0..4 {
                let (mut socket, _) = listener.accept().unwrap();
                let (headers, body) = crate::http_fixture::read_request(&mut socket);
                let payload = if headers.starts_with("GET /api/channels/ch-1/page-space ") {
                    br#"{"spaceId":"sp-1"}"#.to_vec()
                } else if headers
                    .starts_with("POST /api/spaces/sp-1/pages/page-1/comments/cmt-1/crystallize ")
                {
                    let parsed: Value = serde_json::from_slice(&body).unwrap();
                    assert_eq!(parsed["to"], "@auto");
                    assert_eq!(parsed["channelId"], "ch-2");
                    assert_eq!(parsed["launch"], true);
                    br#"{"ok":true,"mode":"delegated","channelId":"ch-2","resolver":"auto","launch":true,"triggerMessage":{"messageId":"m-20","sequence":20}}"#.to_vec()
                } else if headers
                    .starts_with("POST /api/spaces/sp-1/page-links/lnk-1/crystallize ")
                {
                    let parsed: Value = serde_json::from_slice(&body).unwrap();
                    assert_eq!(parsed["note"], "Summarize consensus");
                    br#"{"ok":true,"linkId":"lnk-1","channelId":"ch-3","resolver":"codex:1","launch":false,"triggerMessage":{"messageId":"m-30","sequence":30}}"#.to_vec()
                } else {
                    panic!("unexpected request: {headers}");
                };
                crate::http_fixture::write_response(
                    &mut socket,
                    "200 OK",
                    "application/json",
                    &payload,
                );
            }
        });

        let page_cmt = MarkedControl::PageCommentCrystallize {
            page_id: "page-1".into(),
            comment_id: "cmt-1".into(),
            to: Some("@auto".into()),
            channel: Some("ch-2".into()),
            launch: true,
            wait: false,
        };
        let page_disc = MarkedControl::PageCrystallize {
            link_id: "lnk-1".into(),
            to: None,
            launch: false,
            wait: false,
        };
        let pc = execute_marked_control(
            &page_hub_url,
            "run-token",
            "ch-1",
            author(),
            &page_cmt,
            "",
            None,
        )
        .await
        .unwrap();
        assert_eq!(pc.block_id.as_deref(), Some("m-20"));
        assert_eq!(pc.block_channel.as_deref(), Some("ch-2"));

        let pd = execute_marked_control(
            &page_hub_url,
            "run-token",
            "ch-1",
            author(),
            &page_disc,
            "Summarize consensus",
            None,
        )
        .await
        .unwrap();
        assert_eq!(pd.block_id.as_deref(), Some("m-30"));
        assert_eq!(pd.block_channel.as_deref(), Some("ch-3"));
        page_server.join().unwrap();
    }
}
