use std::time::Duration;

use reqwest::Method;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use urlencoding::encode as enc;
use uuid::Uuid;
use xmatrix_cli_core::http;
use xmatrix_cli_core::protocol::{HubRoutes, with_route};

use crate::hub::{
    SubscribeKind, channel_path, format_block_address, format_subscription_placement_note,
    non_empty, put_comment_flags, space_path, str_map, subscribe_request, unsubscribe_request,
    with_query,
};
use crate::{MarkedQuestion, ReplyAuthor, fetch_document_section_snapshot, send_marked_question};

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
    DocumentPatch {
        before: Option<String>,
        after: Option<String>,
        window: Option<String>,
        channel: Option<String>,
    },
    DocumentInsertAfter {
        quote: String,
        before: Option<String>,
        after: Option<String>,
        window: Option<String>,
        channel: Option<String>,
    },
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
    pub fn allows_empty_body(&self) -> bool {
        !matches!(
            self,
            Self::Question(_)
                | Self::DocumentPatch { .. }
                | Self::DocumentInsertAfter { .. }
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

    pub fn counts_as_doc_contribution(&self) -> bool {
        matches!(
            self,
            Self::DocumentPatch { .. }
                | Self::DocumentInsertAfter { .. }
                | Self::CommentCreate { .. }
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

    /// Explicit channel override carried by this control, if any.
    pub fn channel_override(&self) -> Option<&str> {
        match self {
            Self::DocumentPatch { channel, .. }
            | Self::DocumentInsertAfter { channel, .. }
            | Self::CommentCreate { channel, .. }
            | Self::CommentReply { channel, .. }
            | Self::CommentResolve { channel, .. }
            | Self::CommentCrystallize { channel, .. }
            | Self::DeleteMessage { channel, .. }
            | Self::ReactMessage { channel, .. }
            | Self::ChannelSubscribe { channel, .. }
            | Self::ChannelUnsubscribe { channel, .. }
            | Self::ChannelRename { channel }
            | Self::ChannelLeave { channel }
            | Self::PageLink { channel, .. }
            | Self::PageUnlink { channel, .. }
            | Self::PageCommentCrystallize { channel, .. }
            | Self::CollaboratorsReconcile { channel } => channel.as_deref(),
            Self::ChannelJoin { channel, .. } => Some(channel.as_str()),
            _ => None,
        }
    }

    pub fn label(&self) -> &'static str {
        match self {
            Self::Question(_) => "question",
            Self::DocumentPatch { .. } => "document patch",
            Self::DocumentInsertAfter { .. } => "document insert-after",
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

/// Shared execution context for Hub-backed marked controls, factoring route
/// construction, idempotency headers, auth, body validation, and outcome shaping.
struct HubControlRpc<'a> {
    hub_url: &'a str,
    token: &'a str,
    current_channel_id: &'a str,
    author: ReplyAuthor<'a>,
    body: &'a str,
    final_for: Option<&'a str>,
    op_id: Option<&'a str>,
}

impl<'a> HubControlRpc<'a> {
    fn target_channel(&self, channel: &'a Option<String>) -> &'a str {
        channel.as_deref().unwrap_or(self.current_channel_id)
    }

    fn require_body(&self, err: &str) -> Result<&'a str, String> {
        non_empty(Some(self.body)).ok_or_else(|| err.into())
    }

    fn optional_reason(&self) -> Option<String> {
        non_empty(Some(self.body)).map(str::to_string)
    }

    fn scoped_final(&self, target_channel: &str) -> Option<&'a str> {
        self.final_for
            .filter(|_| target_channel == self.current_channel_id)
    }

    async fn send(
        &self,
        method: Method,
        route: &str,
        body: Option<Value>,
        idempotent: bool,
    ) -> Result<Value, String> {
        let client = http::client().map_err(|e| e.to_string())?;
        let mut request = client
            .request(method, with_route(self.hub_url, route))
            .bearer_auth(self.token)
            .timeout(Duration::from_secs(30));
        if idempotent {
            let idem_key = self
                .op_id
                .filter(|s| !s.trim().is_empty())
                .map(str::to_string)
                .unwrap_or_else(|| Uuid::new_v4().to_string());
            request = request.header(http::IDEMPOTENCY_KEY_HEADER, idem_key);
        }
        if let Some(body) = body {
            let bytes = serde_json::to_vec(&body).map_err(|e| e.to_string())?;
            if bytes.len() > 64 * 1024 {
                return Err("the control payload exceeds the Hub's 64 KiB limit".into());
            }
            request = request
                .header(reqwest::header::CONTENT_TYPE, "application/json")
                .body(bytes);
        }
        let response = http::send_with_retry(request)
            .await
            .map_err(|e| e.to_string())?;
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

    async fn send_channel(
        &self,
        ch: &str,
        suffix: &str,
        method: Method,
        body: Option<Value>,
        idemp: bool,
    ) -> Result<Value, String> {
        self.send(method, &channel_path(ch, suffix), body, idemp)
            .await
    }

    async fn send_space(
        &self,
        ch: &str,
        suffix: &str,
        method: Method,
        body: Option<Value>,
        idemp: bool,
    ) -> Result<Value, String> {
        let value = self
            .send_channel(ch, "/page-space", Method::GET, None, true)
            .await?;
        let space = non_empty(value["spaceId"].as_str())
            .ok_or_else(|| "could not resolve this Channel's Space".to_string())?;
        self.send(method, &space_path(space, suffix), body, idemp)
            .await
    }

    async fn post_summary(
        &self,
        route: &str,
        body: Value,
        summary: String,
    ) -> Result<MarkedControlOutcome, String> {
        self.send(Method::POST, route, Some(body), false).await?;
        Ok(MarkedControlOutcome::summary(summary))
    }

    async fn post_card(
        &self,
        route: &str,
        body: Value,
        base: String,
    ) -> Result<MarkedControlOutcome, String> {
        let answer = self.send(Method::POST, route, Some(body), false).await?;
        Ok(MarkedControlOutcome::from_card(base, &answer))
    }

    async fn ch_summary(
        &self,
        ch: &str,
        suffix: &str,
        method: Method,
        body: Option<Value>,
        summary: String,
    ) -> Result<MarkedControlOutcome, String> {
        self.send_channel(ch, suffix, method, body, true).await?;
        Ok(MarkedControlOutcome::summary(summary))
    }

    async fn sp_summary(
        &self,
        ch: &str,
        suffix: &str,
        method: Method,
        body: Option<Value>,
        idemp: bool,
        summary: String,
    ) -> Result<MarkedControlOutcome, String> {
        self.send_space(ch, suffix, method, body, idemp).await?;
        Ok(MarkedControlOutcome::summary(summary))
    }

    async fn resolve_machine_id(&self, machine: &str) -> Result<String, String> {
        let target = machine.trim();
        if target.starts_with("machine:") {
            return Ok(target.to_string());
        }
        let value = self
            .send(Method::GET, HubRoutes::MACHINE_DAEMONS, None, true)
            .await?;
        let matches: std::collections::BTreeSet<String> = value["daemons"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|d| {
                let id = d["machineId"].as_str()?;
                let name = d["machineName"].as_str().unwrap_or_default();
                (id == target || name.eq_ignore_ascii_case(target)).then(|| id.to_string())
            })
            .collect();
        match matches.len() {
            1 => Ok(matches.into_iter().next().unwrap()),
            0 => Err(format!("no Machine named '{target}'")),
            _ => Err(format!("machine '{target}' matches more than one Machine")),
        }
    }
}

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
        let block_id = non_empty(
            value["messageId"]
                .as_str()
                .or_else(|| value["blockMessageId"].as_str()),
        )
        .map(str::to_string);
        Self::with_address(
            base,
            block_id,
            value["sequence"].as_u64().filter(|seq| *seq > 0),
        )
    }

    fn with_address(base: String, block_id: Option<String>, sequence: Option<u64>) -> Self {
        let addr = format_block_address(block_id.as_deref(), sequence);
        Self {
            summary: format!("{base}{addr}"),
            block_id,
            sequence,
            block_channel: None,
        }
    }

    fn with_channel(mut self, channel: Option<&str>) -> Self {
        self.block_channel = non_empty(channel).map(str::to_string);
        self
    }
}

fn build_crystallize_payload(
    to: Option<&str>,
    channel_id: Option<&str>,
    note: Option<String>,
    launch: bool,
    wait: bool,
    final_for: Option<&str>,
) -> Value {
    let mut payload = str_map(&[
        ("to", to),
        ("channelId", channel_id),
        ("note", note.as_deref()),
    ]);
    put_comment_flags(&mut payload, launch, wait, final_for);
    Value::Object(payload)
}

fn crystallize_control_outcome(
    subject: &str,
    answer: &Value,
    capture_channel: bool,
) -> MarkedControlOutcome {
    if answer["mode"].as_str() == Some("self") {
        let card = if answer["noteReply"].is_object() {
            &answer["noteReply"]
        } else {
            &answer["comment"]
        };
        let base = format!("marked {subject} resolving (self)");
        return if card.is_object() {
            MarkedControlOutcome::from_card(base, card)
        } else {
            MarkedControlOutcome::summary(base)
        };
    }
    let resolver = answer["resolver"].as_str().unwrap_or("auto");
    let card = if answer["triggerMessage"].is_object() {
        &answer["triggerMessage"]
    } else {
        &answer["comment"]
    };
    let outcome = MarkedControlOutcome::from_card(
        format!("initiated crystallization on {subject} via @{resolver}"),
        card,
    );
    if capture_channel {
        outcome.with_channel(answer["channelId"].as_str())
    } else {
        outcome
    }
}

fn is_patch_open(line: &str) -> bool {
    let trimmed = line.trim();
    trimmed == "<<<"
        || trimmed == "<<< OLD"
        || trimmed == "<<<<<<<"
        || trimmed.starts_with("<<<<<<< ")
}

fn is_patch_mid(line: &str) -> bool {
    let trimmed = line.trim();
    trimmed == "===" || trimmed == "======="
}

fn is_patch_close(line: &str) -> bool {
    let trimmed = line.trim();
    trimmed == ">>>"
        || trimmed == ">>> NEW"
        || trimmed == ">>>>>>>"
        || trimmed.starts_with(">>>>>>> ")
}

fn is_patch_close_then_open(line: &str) -> bool {
    let trimmed = line.trim();
    for close in [">>>>>>> NEW", ">>>>>>>", ">>> NEW", ">>>"] {
        if let Some(rest) = trimmed.strip_prefix(close) {
            let rest = rest.trim_start();
            if !rest.is_empty() && is_patch_open(rest) {
                return true;
            }
        }
    }
    false
}

/// Parses one or more `<<< / === / >>>` (or `<<<<<<< / ======= / >>>>>>>`)
/// search/replace hunks. Splits cleanly glued consecutive hunk boundaries
/// (`>>><<<`) and fails closed on malformed delimiters or empty hunks.
pub fn parse_doc_patch_hunks(patch_spec: &str) -> Result<Vec<(String, String)>, String> {
    enum State {
        Seek,
        Old(Vec<String>),
        New(Vec<String>, Vec<String>),
    }
    let mut hunks: Vec<(String, String)> = Vec::new();
    let mut state = State::Seek;
    for raw_line in patch_spec.lines() {
        let line = raw_line.strip_suffix('\r').unwrap_or(raw_line);
        match &mut state {
            State::Seek => {
                if line.trim().is_empty() {
                    continue;
                }
                if is_patch_open(line) {
                    state = State::Old(Vec::new());
                } else {
                    return Err(
                        "Invalid patch body: wrap each replacement in <<<\\nold text\\n===\\nnew text\\n>>> with each delimiter on its own line."
                            .to_string(),
                    );
                }
            }
            State::Old(old_lines) => {
                if is_patch_mid(line) {
                    let old = std::mem::take(old_lines);
                    state = State::New(old, Vec::new());
                } else if is_patch_open(line)
                    || is_patch_close_then_open(line)
                    || is_patch_close(line)
                {
                    return Err(
                        "Invalid patch body: unexpected patch delimiter inside target block; put each <<<, ===, and >>> on its own line."
                            .to_string(),
                    );
                } else {
                    old_lines.push(line.to_string());
                }
            }
            State::New(old_lines, new_lines) => {
                if is_patch_close_then_open(line) {
                    hunks.push((old_lines.join("\n"), new_lines.join("\n")));
                    state = State::Old(Vec::new());
                } else if is_patch_close(line) {
                    hunks.push((old_lines.join("\n"), new_lines.join("\n")));
                    state = State::Seek;
                } else if is_patch_open(line) || is_patch_mid(line) {
                    return Err(
                        "Invalid patch body: unexpected patch delimiter inside replacement block; put each <<<, ===, and >>> on its own line."
                            .to_string(),
                    );
                } else {
                    new_lines.push(line.to_string());
                }
            }
        }
    }
    if !matches!(state, State::Seek) || hunks.is_empty() {
        return Err(
            "Invalid patch body: wrap each replacement in <<<\\nold text\\n===\\nnew text\\n>>>."
                .to_string(),
        );
    }
    Ok(hunks)
}

#[allow(clippy::too_many_arguments)]
async fn send_doc_patch(
    rpc: &HubControlRpc<'_>,
    target_channel: &str,
    op_prefix: &str,
    fields: &[(&str, Option<&str>)],
    hunks: Option<&[(String, String)]>,
    before: Option<&str>,
    after: Option<&str>,
    window_token: Option<&Value>,
) -> Result<Option<String>, String> {
    let op_id = rpc
        .op_id
        .filter(|s| !s.trim().is_empty())
        .map(str::to_string)
        .unwrap_or_else(|| format!("{op_prefix}-{}", Uuid::new_v4()));
    let mut payload = str_map(fields);
    payload.insert("opId".to_string(), Value::String(op_id));
    if let Some(items) = hunks {
        payload.insert(
            "hunks".to_string(),
            Value::Array(
                items
                    .iter()
                    .map(|(old_text, new_text)| {
                        serde_json::json!({ "oldText": old_text, "newText": new_text })
                    })
                    .collect(),
            ),
        );
    }
    if let Some(b) = before {
        payload.insert("contextBefore".to_string(), Value::String(b.to_string()));
    }
    if let Some(a) = after {
        payload.insert("contextAfter".to_string(), Value::String(a.to_string()));
    }
    if let Some(tok) = window_token {
        payload.insert("windowToken".to_string(), tok.clone());
    }
    let ans = rpc
        .send_channel(
            target_channel,
            "/document/patch",
            Method::POST,
            Some(Value::Object(payload)),
            true,
        )
        .await?;
    Ok(non_empty(ans["focusBlockId"].as_str()).map(str::to_string))
}

async fn resolve_doc_patch_window_token(
    hub_url: &str,
    token: &str,
    current_channel_id: &str,
    target_channel: &str,
    explicit_window: Option<&str>,
    anchor_block_id: Option<&str>,
) -> Result<Option<Value>, String> {
    if let Some(raw) = explicit_window.and_then(|s| non_empty(Some(s))) {
        let parsed: Value = serde_json::from_str(raw)
            .map_err(|e| format!("Invalid windowToken JSON in marker attribute: {e}"))?;
        if !parsed.is_object() {
            return Err("windowToken marker attribute must be a JSON object.".to_string());
        }
        return Ok(Some(parsed));
    }
    if target_channel == current_channel_id
        && let Some(block_id) = anchor_block_id.and_then(|s| non_empty(Some(s)))
        && let Ok(snap) = fetch_document_section_snapshot(hub_url, token, target_channel, block_id).await
    {
        return Ok(snap.window_token);
    }
    Ok(None)
}

#[derive(Debug, Clone, Copy, Default)]
pub struct MarkedControlExecutionOptions<'a> {
    pub expected_entity_version: Option<u64>,
    pub anchor_block_id: Option<&'a str>,
    pub op_id: Option<&'a str>,
}

pub async fn execute_marked_control(
    hub_url: &str,
    token: &str,
    current_channel_id: &str,
    author: ReplyAuthor<'_>,
    control: &MarkedControl,
    body: &str,
    final_for: Option<&str>,
) -> Result<MarkedControlOutcome, String> {
    execute_marked_control_with_options(
        hub_url,
        token,
        current_channel_id,
        author,
        control,
        body,
        final_for,
        MarkedControlExecutionOptions::default(),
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
    execute_marked_control_with_options(
        hub_url,
        token,
        current_channel_id,
        author,
        control,
        body,
        final_for,
        MarkedControlExecutionOptions {
            expected_entity_version,
            ..Default::default()
        },
    )
    .await
}

#[allow(clippy::too_many_arguments)]
pub async fn execute_marked_control_with_options(
    hub_url: &str,
    token: &str,
    current_channel_id: &str,
    author: ReplyAuthor<'_>,
    control: &MarkedControl,
    body: &str,
    final_for: Option<&str>,
    options: MarkedControlExecutionOptions<'_>,
) -> Result<MarkedControlOutcome, String> {
    let rpc = HubControlRpc {
        hub_url,
        token,
        current_channel_id,
        author,
        body,
        final_for,
        op_id: options.op_id,
    };
    let version = options.expected_entity_version.filter(|&v| v >= 1);

    match control {
        MarkedControl::Question(question) => {
            let r = send_marked_question(hub_url, token, question, body).await?;
            Ok(MarkedControlOutcome::with_address(format!("question card for {}", question.who), r.message_id, r.sequence))
        }
        MarkedControl::DocumentPatch { before, after, window, channel } => {
            let hunks = parse_doc_patch_hunks(body)?;
            for (idx, (old_text, _)) in hunks.iter().enumerate() {
                if old_text.is_empty() {
                    return Err(format!("Patch hunk {} has an empty target block.", idx + 1));
                }
            }
            let target = rpc.target_channel(channel);
            let window_token = resolve_doc_patch_window_token(
                hub_url,
                token,
                current_channel_id,
                target,
                window.as_deref(),
                options.anchor_block_id,
            )
            .await?;
            let focus = if hunks.len() == 1 {
                let (old_text, new_text) = &hunks[0];
                let fields = [
                    ("mode", Some("patch")),
                    ("oldText", Some(old_text.as_str())),
                    ("newText", Some(new_text.as_str())),
                ];
                send_doc_patch(&rpc, target, "agent-doc-patch", &fields, None, before.as_deref(), after.as_deref(), window_token.as_ref()).await?
            } else {
                let fields = [("mode", Some("patch"))];
                send_doc_patch(&rpc, target, "agent-doc-patch", &fields, Some(&hunks), before.as_deref(), after.as_deref(), window_token.as_ref()).await?
            };
            let summary = format!("patched live document ({} hunk(s))", hunks.len());
            Ok(MarkedControlOutcome::with_address(summary, focus, None))
        }
        MarkedControl::DocumentInsertAfter { quote, before, after, window, channel } => {
            let text = rpc.require_body("document insert-after body is required")?;
            let target = rpc.target_channel(channel);
            let window_token = resolve_doc_patch_window_token(
                hub_url,
                token,
                current_channel_id,
                target,
                window.as_deref(),
                options.anchor_block_id,
            )
            .await?;
            let fields = [
                ("mode", Some("insert_after")),
                ("anchorText", Some(quote.as_str())),
                ("text", Some(text)),
            ];
            let focus = send_doc_patch(&rpc, target, "agent-doc-insert", &fields, None, before.as_deref(), after.as_deref(), window_token.as_ref()).await?;
            let preview: String = quote.chars().take(40).collect();
            Ok(MarkedControlOutcome::with_address(format!("inserted after \"{preview}\""), focus, None))
        }
        MarkedControl::CommentCreate { target_message_id, quote, before, after, channel, launch, wait } => {
            let text = rpc.require_body("inline comment body is required")?;
            let target = rpc.target_channel(channel);
            let mut payload = str_map(&[
                ("quote", Some(quote)), ("body", Some(text)), ("targetMessageId", target_message_id.as_deref()),
                ("contextBefore", before.as_deref()), ("contextAfter", after.as_deref()),
            ]);
            put_comment_flags(&mut payload, *launch, *wait, rpc.scoped_final(target));
            let ans = rpc.send_channel(target, "/inline-comments", Method::POST, Some(Value::Object(payload)), true).await?;
            let preview: String = quote.chars().take(40).collect();
            Ok(MarkedControlOutcome::from_card(format!("commented on \"{preview}\""), &ans["comment"]))
        }
        MarkedControl::CommentReply { comment_id, channel, launch, wait } => {
            let text = rpc.require_body("inline comment reply body is required")?;
            let target = rpc.target_channel(channel);
            let mut payload = str_map(&[("body", Some(text))]);
            put_comment_flags(&mut payload, *launch, *wait, rpc.scoped_final(target));
            let ans = rpc.send_channel(target, &format!("/inline-comments/{}/replies", enc(comment_id)), Method::POST, Some(Value::Object(payload)), true).await?;
            Ok(MarkedControlOutcome::from_card(format!("replied to comment {comment_id}"), &ans["reply"]))
        }
        MarkedControl::CommentResolve { comment_id, reopen, channel } => {
            let target = rpc.target_channel(channel);
            let reason = rpc.optional_reason();
            let payload = str_map(&[
                ("status", Some(if *reopen { "open" } else { "resolved" })),
                ("note", reason.as_deref()),
                ("finalForExecutionId", rpc.scoped_final(target)),
            ]);
            let ans = rpc.send_channel(target, &format!("/inline-comments/{}", enc(comment_id)), Method::PATCH, Some(Value::Object(payload)), true).await?;
            let verb = if *reopen { "reopened" } else { "resolved" };
            let card = if ans["noteReply"].is_object() { &ans["noteReply"] } else { &ans["comment"] };
            Ok(MarkedControlOutcome::from_card(format!("{verb} comment {comment_id}"), card))
        }
        MarkedControl::CommentCrystallize { comment_id, to, channel, launch, wait } => {
            let target = rpc.target_channel(channel);
            let payload = build_crystallize_payload(to.as_deref(), None, rpc.optional_reason(), *launch, *wait, rpc.scoped_final(target));
            let ans = rpc.send_channel(target, &format!("/inline-comments/{}/crystallize", enc(comment_id)), Method::POST, Some(payload), false).await?;
            Ok(crystallize_control_outcome(&format!("comment {comment_id}"), &ans, false))
        }
        MarkedControl::MoveMessage { message_id, target } => {
            let base = format!("/messages/{}/move", enc(message_id));
            let (suffix, mut payload, summary) = match target {
                MoveTarget::After(a) => (base, json!({ "afterMessageId": a }), format!("moved block {message_id} after {a}")),
                MoveTarget::Under(a) => (base, json!({ "underMessageId": a }), format!("moved block {message_id} under {a}")),
                MoveTarget::Revert => (format!("{base}/revert"), json!({}), format!("reverted move of block {message_id}")),
            };
            if let Some(v) = version {
                payload["expectedEntityVersion"] = json!(v);
            }
            rpc.ch_summary(current_channel_id, &suffix, Method::POST, Some(payload), summary).await
        }
        MarkedControl::DeleteMessage { message_id, channel, permanent } => {
            let ver = version.map(|v| v.to_string());
            let suffix = with_query(&format!("/messages/{}", enc(message_id)), &[("permanent", permanent.then_some("true")), ("expectedEntityVersion", ver.as_deref())]);
            let verb = if *permanent { "permanently deleted" } else { "removed" };
            rpc.ch_summary(rpc.target_channel(channel), &suffix, Method::DELETE, None, format!("{verb} block {message_id}")).await
        }
        MarkedControl::ReactMessage { message_id, emoji, channel } => {
            rpc.ch_summary(rpc.target_channel(channel), &format!("/messages/{}/reactions", enc(message_id)), Method::POST, Some(json!({ "emoji": emoji })), format!("reacted {emoji} on {message_id}")).await
        }
        MarkedControl::RequestAnswer { request_ref, outcome } => {
            rpc.post_summary(HubRoutes::NORN_REQUEST_ANSWER, json!({ "requestRef": request_ref, "outcome": outcome, "text": body.trim() }), format!("recorded {outcome:?} on request {request_ref}")).await
        }
        MarkedControl::RequestDelegate { request_ref, to } => {
            rpc.post_summary(HubRoutes::NORN_REQUEST_DELEGATE, json!({ "requestRef": request_ref, "to": to, "reason": body.trim() }), format!("delegated request {request_ref} to {to}")).await
        }
        MarkedControl::RequestCancel { request_ref } => {
            rpc.post_summary(HubRoutes::NORN_REQUEST_CALL_OFF, json!({ "requestRef": request_ref }), format!("cancelled request {request_ref}")).await
        }
        MarkedControl::CardSecretAdd { secret_ref, env_name, description } => {
            rpc.post_card(HubRoutes::SECRET_REQUESTS, json!({ "secretRef": secret_ref, "envName": env_name, "description": description, "reason": rpc.optional_reason() }), format!("opened secret-add card for {secret_ref}")).await
        }
        MarkedControl::CardSecretAccess { secret_refs } => {
            rpc.post_card(HubRoutes::SECRET_REQUESTS, json!({ "access": "auto", "secretRefs": secret_refs, "reason": rpc.optional_reason() }), format!("opened secret-access card for {}", secret_refs.join(", "))).await
        }
        MarkedControl::CardSignIn { harness, machine } => {
            let mut payload = json!({ "harness": harness, "requestId": Uuid::new_v4().to_string() });
            if let Some(m) = machine.as_deref() {
                payload["machineId"] = rpc.resolve_machine_id(m).await?.into();
            }
            if let Some(reason) = rpc.optional_reason() {
                payload["reason"] = reason.into();
            }
            rpc.post_card(HubRoutes::HARNESS_SIGN_IN_REQUESTS, payload, format!("opened sign-in card for {harness}")).await
        }
        MarkedControl::CardSettings { settings, proposals } => {
            let pmap: Map<String, Value> = proposals.iter().map(|(k, v)| (k.clone(), Value::from(v.clone()))).collect();
            let mut payload = json!({ "settings": settings, "proposals": pmap, "requestId": Uuid::new_v4().to_string() });
            if let Some(reason) = rpc.optional_reason() {
                payload["reason"] = reason.into();
            }
            rpc.post_card(HubRoutes::SETTINGS_REQUESTS, payload, format!("opened settings card for {}", settings.join(", "))).await
        }
        MarkedControl::ChannelSubscribe { url, channel, under, after } => {
            let target = rpc.target_channel(channel);
            let (kind, suffix, payload) = subscribe_request(url, under.as_deref(), after.as_deref());
            let ans = rpc.send_channel(target, suffix, Method::POST, Some(payload), true).await?;
            if !matches!(kind, SubscribeKind::WorkflowRun | SubscribeKind::SpaceFlows) && ans["subscription"].as_str() != Some("subscribed") {
                return Err(format!("subscription was not accepted ({})", ans["subscription"].as_str().unwrap_or("unsubscribed")));
            }
            Ok(MarkedControlOutcome {
                summary: format!("subscribed {url} in channel {target}{}", format_subscription_placement_note(&ans)),
                block_id: non_empty(ans["blockMessageId"].as_str()).map(str::to_string),
                sequence: ans["sequence"].as_u64().filter(|seq| *seq > 0),
                block_channel: None,
            })
        }
        MarkedControl::ChannelUnsubscribe { target: sub, is_relation_id, channel } => {
            let ch = rpc.target_channel(channel);
            let (route, payload) = unsubscribe_request(ch, (!is_relation_id).then_some(sub.as_str()), is_relation_id.then_some(sub.as_str()), None, None).map_err(|e| e.to_string())?;
            let ans = rpc.send(Method::DELETE, &route, payload, true).await?;
            let label = non_empty(ans["source"].as_str()).unwrap_or(sub.as_str());
            let warn = non_empty(ans["warning"].as_str()).map(|w| format!(" (warning: {w})")).unwrap_or_default();
            let summary = if ans["removed"].as_bool().unwrap_or(false) {
                format!("unsubscribed {label} in channel {ch}{warn}")
            } else {
                format!("{label} was not subscribed in channel {ch}")
            };
            Ok(MarkedControlOutcome::summary(summary))
        }
        MarkedControl::ChannelRename { channel } => {
            let target = rpc.target_channel(channel);
            let name = body.trim().trim_start_matches('#');
            if name.is_empty() {
                return Err("channel name is required".into());
            }
            rpc.ch_summary(target, "", Method::PATCH, Some(json!({ "name": name })), format!("renamed channel {target} to {name}")).await
        }
        MarkedControl::ChannelJoin { channel, member_name } => {
            let member = member_name.as_deref().unwrap_or(rpc.author.agent_name);
            rpc.ch_summary(channel, "/join", Method::POST, Some(json!({ "memberName": member, "senderAgentId": rpc.author.agent_id, "senderAgentName": rpc.author.agent_name, "senderAgentInstanceId": rpc.author.instance_id })), format!("joined channel {channel}")).await
        }
        MarkedControl::ChannelLeave { channel } => {
            let target = rpc.target_channel(channel);
            rpc.ch_summary(target, "/leave", Method::POST, None, format!("left channel {target}")).await
        }
        MarkedControl::PageLink { page_id, block_id, channel } => {
            let target = rpc.target_channel(channel);
            rpc.sp_summary(target, "/page-links", Method::POST, Some(json!({ "conversationId": target, "pageId": page_id, "blockId": block_id, "source": "reference" })), true, format!("linked page {page_id} to {target}")).await
        }
        MarkedControl::PageUnlink { page_id, channel } => {
            let target = rpc.target_channel(channel);
            let suffix = with_query("/page-links", &[("pageId", Some(page_id)), ("conversationId", Some(target))]);
            rpc.sp_summary(target, &suffix, Method::DELETE, None, true, format!("unlinked page {page_id} from {target}")).await
        }
        MarkedControl::PageResolve { link_id, reopen } => {
            let verb = if *reopen { "reopened" } else { "resolved" };
            rpc.sp_summary(current_channel_id, &format!("/page-links/{}/resolution", enc(link_id)), Method::PUT, Some(json!({ "resolved": !reopen })), true, format!("{verb} page discussion {link_id}")).await
        }
        MarkedControl::PageCrystallize { link_id, to, launch, wait } => {
            let payload = build_crystallize_payload(to.as_deref(), None, rpc.optional_reason(), *launch, *wait, final_for);
            let ans = rpc.send_space(current_channel_id, &format!("/page-links/{}/crystallize", enc(link_id)), Method::POST, Some(payload), false).await?;
            Ok(crystallize_control_outcome(&format!("page discussion {link_id}"), &ans, true))
        }
        MarkedControl::PageRename { page_id } => {
            let title = rpc.require_body("page title is required")?;
            rpc.sp_summary(current_channel_id, &format!("/pages/{}", enc(page_id)), Method::PATCH, Some(json!({ "title": title })), true, format!("renamed page {page_id} to {title}")).await
        }
        MarkedControl::PageDelete { page_id } => {
            let ans = rpc.send_space(current_channel_id, &format!("/pages/{}", enc(page_id)), Method::DELETE, None, true).await?;
            if ans["removed"].as_bool() == Some(false) {
                return Err(format!("page {page_id} was not deleted"));
            }
            Ok(MarkedControlOutcome::summary(format!("deleted page {page_id}")))
        }
        MarkedControl::PageCommentCreate { page_id, quote, block_id, before, after } => {
            let text = rpc.require_body("page comment body is required")?;
            let payload = str_map(&[
                ("quote", Some(quote)), ("body", Some(text)), ("blockId", block_id.as_deref()),
                ("contextBefore", before.as_deref()), ("contextAfter", after.as_deref()),
            ]);
            let ans = rpc.send_space(current_channel_id, &format!("/pages/{}/comments", enc(page_id)), Method::POST, Some(Value::Object(payload)), false).await?;
            let cid = ans["comment"]["commentId"].as_str().unwrap_or("unknown");
            Ok(MarkedControlOutcome::summary(format!("commented on page {page_id} (commentId={cid})")))
        }
        MarkedControl::PageCommentReply { page_id, comment_id } => {
            let text = rpc.require_body("page comment reply body is required")?;
            rpc.sp_summary(current_channel_id, &format!("/pages/{}/comments/{}/replies", enc(page_id), enc(comment_id)), Method::POST, Some(json!({ "body": text })), false, format!("replied to page {page_id} comment {comment_id}")).await
        }
        MarkedControl::PageCommentResolve { page_id, comment_id, reopen } => {
            let (status, verb) = if *reopen { ("open", "reopened") } else { ("resolved", "resolved") };
            rpc.sp_summary(current_channel_id, &format!("/pages/{}/comments/{}", enc(page_id), enc(comment_id)), Method::PATCH, Some(json!({ "status": status })), true, format!("{verb} page {page_id} comment {comment_id}")).await
        }
        MarkedControl::PageCommentCrystallize { page_id, comment_id, to, channel, launch, wait } => {
            let payload = build_crystallize_payload(to.as_deref(), channel.as_deref(), rpc.optional_reason(), *launch, *wait, final_for);
            let ans = rpc.send_space(current_channel_id, &format!("/pages/{}/comments/{}/crystallize", enc(page_id), enc(comment_id)), Method::POST, Some(payload), false).await?;
            Ok(crystallize_control_outcome(&format!("page {page_id} comment {comment_id}"), &ans, true))
        }
        MarkedControl::GoalSet | MarkedControl::GoalClear => Err("goal actions are handled by the runtime inbox".into()),
        MarkedControl::CollaboratorsReconcile { channel } => {
            let decl = rpc.require_body("collaborator declaration is required")?;
            let ans = rpc.send_channel(rpc.target_channel(channel), "/collaborators/reconcile", Method::POST, Some(json!({ "declaration": decl, "requestId": Uuid::new_v4().to_string() })), false).await?;
            Ok(MarkedControlOutcome::summary(format!("reconciled collaborators ({} action(s))", ans["applied"].as_array().map_or(0, Vec::len))))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{MarkedControl as C, *};
    use crate::hub::test_util::assert_ptrs;

    async fn exec(hub: &str, ctrl: &C, body: &str, exec_id: Option<&str>) -> MarkedControlOutcome {
        let author = ReplyAuthor {
            agent_name: "antigravity",
            agent_id: "agent-1",
            instance_id: Some("ch-1:2"),
        };
        execute_marked_control(hub, "run-token", "ch-1", author, ctrl, body, exec_id)
            .await
            .unwrap()
    }

    fn cmt_reply(id: &str) -> C {
        C::CommentReply {
            comment_id: id.into(),
            channel: None,
            launch: false,
            wait: false,
        }
    }

    fn cmt_cryst(id: &str, to: &str) -> C {
        C::CommentCrystallize {
            comment_id: id.into(),
            to: Some(to.into()),
            channel: None,
            launch: false,
            wait: false,
        }
    }

    #[tokio::test]
    async fn channel_card_collaborator_and_inline_comment_controls_hit_hub_routes() {
        let _ = rustls::crypto::ring::default_provider().install_default();
        let (hub, server) = crate::http_fixture::spawn_barrier_server(
            10,
            "application/json",
            |h, body| {
                if h.starts_with("DELETE /api/channels/ch-1/messages/m-7?permanent=true ") {
                    return b"{}".to_vec();
                }
                let p: Value = serde_json::from_slice(body).unwrap();
                if h.starts_with("POST /api/channels/ch-1/messages/m-7/reactions ") {
                    assert_eq!(p, json!({ "emoji": "👍" }));
                    b"{}".to_vec()
                } else if h.starts_with("POST /api/norn/requests/call-off ") {
                    assert_eq!(p, json!({ "requestRef": "r1234567" }));
                    b"{}".to_vec()
                } else if h.starts_with("POST /api/secret-requests ") {
                    br#"{"readable":false,"messageId":"secret-request:abc","sequence":14}"#.to_vec()
                } else if h.starts_with("POST /api/channels/ch-1/collaborators/reconcile ") {
                    assert_eq!(p["declaration"], "@claude:1 model:opus effort:high");
                    br#"{"ok":true,"applied":[]}"#.to_vec()
                } else if h.starts_with("POST /api/channels/ch-1/inline-comments ") {
                    assert_ptrs(
                        &p,
                        r#"{"/targetMessageId":"m-1","/quote":"selected phrase","/body":"Clarify edge case","/finalForExecutionId":"exec-1"}"#,
                    );
                    br#"{"ok":true,"comment":{"messageId":"m-9","sequence":9}}"#.to_vec()
                } else if h.starts_with("POST /api/channels/ch-1/inline-comments/m-9/replies ") {
                    assert_eq!(p["body"], "Updated");
                    br#"{"ok":true,"reply":{"messageId":"m-10","sequence":10}}"#.to_vec()
                } else if h.starts_with("PATCH /api/channels/ch-1/inline-comments/m-9 ") {
                    assert_ptrs(&p, r#"{"/status":"resolved","/note":"Done"}"#);
                    br#"{"ok":true,"comment":{"messageId":"m-9","sequence":9},"noteReply":{"messageId":"m-11","sequence":11}}"#.to_vec()
                } else if h.starts_with("POST /api/channels/ch-1/inline-comments/m-9/crystallize ")
                {
                    if p["to"] == "self" {
                        return br#"{"ok":true,"mode":"self","comment":{"messageId":"m-9","sequence":9,"status":"resolving"}}"#.to_vec();
                    }
                    assert_ptrs(
                        &p,
                        r#"{"/to":"@claude:1","/note":"Fold into arch page","/finalForExecutionId":"exec-9"}"#,
                    );
                    br#"{"ok":true,"mode":"delegated","resolver":"claude:1","launch":false,"comment":{"messageId":"m-9","sequence":9},"triggerMessage":{"messageId":"m-12","sequence":12}}"#.to_vec()
                } else {
                    panic!("unexpected: {h}");
                }
            },
        );

        let c_del = C::DeleteMessage {
            message_id: "m-7".into(),
            channel: None,
            permanent: true,
        };
        let c_react = C::ReactMessage {
            message_id: "m-7".into(),
            emoji: "👍".into(),
            channel: None,
        };
        let c_cancel = C::RequestCancel {
            request_ref: "r1234567".into(),
        };
        let c_sec = C::CardSecretAdd {
            secret_ref: "openai".into(),
            env_name: Some("OPENAI_API_KEY".into()),
            description: None,
        };
        let c_collab = C::CollaboratorsReconcile { channel: None };
        let c_add = C::CommentCreate {
            target_message_id: Some("m-1".into()),
            quote: "selected phrase".into(),
            before: None,
            after: None,
            channel: None,
            launch: false,
            wait: false,
        };
        let c_res = C::CommentResolve {
            comment_id: "m-9".into(),
            reopen: false,
            channel: None,
        };
        let ctrls = [
            (c_del, "", None),
            (c_react, "", None),
            (c_cancel, "", None),
            (c_sec, "Needed", None),
            (c_collab, "@claude:1 model:opus effort:high", None),
            (c_add, "Clarify edge case", Some("exec-1")),
            (cmt_reply("m-9"), "Updated", None),
            (c_res, "Done", None),
            (
                cmt_cryst("m-9", "@claude:1"),
                "Fold into arch page",
                Some("exec-9"),
            ),
            (cmt_cryst("m-9", "self"), "", None),
        ];
        let res =
            futures_util::future::join_all(ctrls.iter().map(|(c, b, e)| exec(&hub, c, b, *e)))
                .await;
        server.join().unwrap();
        for (i, want) in [
            (0, "permanently deleted block m-7"),
            (1, "reacted 👍 on m-7"),
            (2, "cancelled request r1234567"),
            (
                3,
                "opened secret-add card for openai [#14 (secret-request:abc)]",
            ),
            (4, "reconciled collaborators (0 action(s))"),
        ] {
            assert_eq!(res[i].summary, want);
        }
        for (i, id, seq) in [
            (3, "secret-request:abc", 14),
            (5, "m-9", 9),
            (6, "m-10", 10),
            (7, "m-11", 11),
            (8, "m-12", 12),
        ] {
            assert_eq!(
                (res[i].block_id.as_deref(), res[i].sequence),
                (Some(id), Some(seq))
            );
        }
        assert!(
            res[8].summary.contains("@claude:1")
                && res[9].block_id.as_deref() == Some("m-9")
                && res[9].summary.contains("resolving (self)")
        );
    }

    #[tokio::test]
    async fn comment_reply_retry_and_page_crystallize_routes() {
        use tokio::io::{AsyncReadExt, AsyncWriteExt};
        let _ = rustls::crypto::ring::default_provider().install_default();
        let seen = std::sync::Arc::new(std::sync::Mutex::new(Vec::<String>::new()));
        let seen_ref = seen.clone();
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let hub = format!("http://127.0.0.1:{}", listener.local_addr().unwrap().port());
        let server = tokio::spawn(async move {
            let ok = r#"{"ok":true,"reply":{"messageId":"m-10","sequence":10}}"#;
            let r502 = "HTTP/1.1 502 Bad Gateway\r\nconnection: close\r\ncontent-type: text/plain\r\nretry-after: 0\r\ncontent-length: 11\r\n\r\nBad Gateway".to_string();
            let r201 = format!(
                "HTTP/1.1 201 Created\r\nconnection: close\r\ncontent-type: application/json\r\ncontent-length: {}\r\n\r\n{ok}",
                ok.len()
            );
            for reply in [r502, r201] {
                let (mut sock, _) = listener.accept().await.unwrap();
                let mut buf = [0u8; 4096];
                let n = sock.read(&mut buf).await.unwrap();
                let req = String::from_utf8_lossy(&buf[..n]);
                assert!(req.starts_with("POST /api/channels/ch-1/inline-comments/m-9/replies "));
                let key = req.lines().find_map(|l| {
                    let (k, v) = l.split_once(':')?;
                    k.eq_ignore_ascii_case(http::IDEMPOTENCY_KEY_HEADER)
                        .then(|| v.trim().into())
                });
                seen_ref.lock().unwrap().push(key.unwrap());
                sock.write_all(reply.as_bytes()).await.unwrap();
                let _ = sock.shutdown().await;
            }
        });
        let out = exec(&hub, &cmt_reply("m-9"), "Confirmed plan B", None).await;
        server.await.unwrap();
        assert_eq!(
            (out.block_id.as_deref(), out.sequence),
            (Some("m-10"), Some(10))
        );
        {
            let keys = seen.lock().unwrap();
            assert!(keys.len() == 2 && !keys[0].is_empty() && keys[0] == keys[1]);
        }

        let plistener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let phub = format!("http://{}", plistener.local_addr().unwrap());
        let pserver = std::thread::spawn(move || {
            for _ in 0..4 {
                let (mut sock, _) = plistener.accept().unwrap();
                let (h, body) = crate::http_fixture::read_request(&mut sock);
                let payload = if h.starts_with("GET /api/channels/ch-1/page-space ") {
                    br#"{"spaceId":"sp-1"}"#.to_vec()
                } else if h
                    .starts_with("POST /api/spaces/sp-1/pages/page-1/comments/cmt-1/crystallize ")
                {
                    assert_ptrs(
                        &serde_json::from_slice(&body).unwrap(),
                        r#"{"/to":"@auto","/channelId":"ch-2","/launch":true}"#,
                    );
                    br#"{"ok":true,"mode":"delegated","channelId":"ch-2","resolver":"auto","launch":true,"triggerMessage":{"messageId":"m-20","sequence":20}}"#.to_vec()
                } else if h.starts_with("POST /api/spaces/sp-1/page-links/lnk-1/crystallize ") {
                    assert_eq!(
                        serde_json::from_slice::<Value>(&body).unwrap()["note"],
                        "Summarize consensus"
                    );
                    br#"{"ok":true,"linkId":"lnk-1","channelId":"ch-3","resolver":"codex:1","launch":false,"triggerMessage":{"messageId":"m-30","sequence":30}}"#.to_vec()
                } else {
                    panic!("unexpected: {h}");
                };
                crate::http_fixture::write_response(
                    &mut sock,
                    "200 OK",
                    "application/json",
                    &payload,
                );
            }
        });
        let pcc = C::PageCommentCrystallize {
            page_id: "page-1".into(),
            comment_id: "cmt-1".into(),
            to: Some("@auto".into()),
            channel: Some("ch-2".into()),
            launch: true,
            wait: false,
        };
        let pdc = C::PageCrystallize {
            link_id: "lnk-1".into(),
            to: None,
            launch: false,
            wait: false,
        };
        let pc = exec(&phub, &pcc, "", None).await;
        let pd = exec(&phub, &pdc, "Summarize consensus", None).await;
        assert_eq!(
            (pc.block_id.as_deref(), pc.block_channel.as_deref()),
            (Some("m-20"), Some("ch-2"))
        );
        assert_eq!(
            (pd.block_id.as_deref(), pd.block_channel.as_deref()),
            (Some("m-30"), Some("ch-3"))
        );
        pserver.join().unwrap();
    }

    #[tokio::test]
    async fn blockless_document_patch_and_insert_after_routes() {
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let hub = format!("http://{}", listener.local_addr().unwrap());
        let server = std::thread::spawn(move || {
            for idx in 0..3 {
                let (mut sock, _) = listener.accept().unwrap();
                let (h, body) = crate::http_fixture::read_request(&mut sock);
                assert!(h.starts_with("POST /api/channels/ch-1/document/patch "), "{h}");
                let json: Value = serde_json::from_slice(&body).unwrap();
                if idx == 0 {
                    assert_ptrs(
                        &json,
                        r#"{"/mode":"patch","/oldText":"draft v1","/newText":"settled v2","/contextBefore":"pre ","/contextAfter":" post"}"#,
                    );
                } else if idx == 1 {
                    assert_ptrs(
                        &json,
                        r#"{"/mode":"patch","/hunks/0/oldText":"first old","/hunks/0/newText":"first new","/hunks/1/oldText":"second old","/hunks/1/newText":"second new"}"#,
                    );
                    assert!(json.get("oldText").is_none());
                } else {
                    assert_ptrs(
                        &json,
                        r#"{"/mode":"insert_after","/anchorText":"Question?","/text":"Answer right here."}"#,
                    );
                }
                crate::http_fixture::write_response(
                    &mut sock,
                    "200 OK",
                    "application/json",
                    br#"{"ok":true,"focusBlockId":"doc-chunk-1"}"#,
                );
            }
        });
        let patch_out = exec(
            &hub,
            &C::DocumentPatch {
                before: Some("pre ".into()),
                after: Some(" post".into()),
                window: None,
                channel: None,
            },
            "<<<\ndraft v1\n===\nsettled v2\n>>>",
            None,
        )
        .await;
        let multi_out = exec(
            &hub,
            &C::DocumentPatch {
                before: None,
                after: None,
                window: None,
                channel: None,
            },
            "<<<\nfirst old\n===\nfirst new\n>>>\n<<<\nsecond old\n===\nsecond new\n>>>",
            None,
        )
        .await;
        assert!(multi_out.summary.starts_with("patched live document (2 hunk(s))"));
        assert!(patch_out.summary.contains("patched live document (1 hunk(s))"));
        let insert_out = exec(
            &hub,
            &C::DocumentInsertAfter {
                quote: "Question?".into(),
                before: None,
                after: None,
                window: None,
                channel: None,
            },
            "Answer right here.",
            None,
        )
        .await;
        assert!(insert_out.summary.contains("inserted after \"Question?\""));
        server.join().unwrap();
    }
}
