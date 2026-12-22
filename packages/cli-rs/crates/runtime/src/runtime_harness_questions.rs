// Questions a harness asks its person through its own protocol (Claude's
// AskUserQuestion, Codex's request_user_input, ACP's elicitation/create).
// xMatrix invents no question tool of its own: each runtime parks the
// harness's native request, posts it as a questionnaire card, and answers the
// request with what the person picked, so the harness continues the same turn.

use crate::MutexExt;
use std::collections::{BTreeMap, HashMap};
use std::sync::{Arc, Mutex};

use serde_json::Value;

use crate::{agent_instance_connection, protocol};

/// The card a questionnaire message carries.
pub(crate) const QUESTIONNAIRE_KIND: &str = "xmatrix.questionnaire.v1";
/// The reply a person sends from that card.
pub(crate) const QUESTIONNAIRE_ANSWER_KIND: &str = "xmatrix.questionnaire_answer.v1";
/// `data.agent_inbox.wake_kind` carrying a questionnaire card answer.
pub(crate) const QUESTIONNAIRE_ANSWER_WAKE_KIND: &str = "questionnaire-answer";

#[derive(Debug, Clone, PartialEq)]
pub(crate) struct HarnessQuestion {
    pub(crate) id: String,
    pub(crate) header: Option<String>,
    pub(crate) prompt: String,
    pub(crate) multiple: bool,
    pub(crate) options: Vec<HarnessQuestionOption>,
    /// Whether the person may type an answer instead of picking an option.
    pub(crate) allow_other: bool,
}

#[derive(Debug, Clone, PartialEq)]
pub(crate) struct HarnessQuestionOption {
    pub(crate) label: String,
    pub(crate) description: Option<String>,
}

/// What the person answered: the option labels they picked, or their own
/// text, per question id.
pub(crate) type HarnessAnswers = BTreeMap<String, Vec<String>>;

/// The channel message that shows `questions` as a card.
pub(crate) fn questionnaire_message(
    source: &str,
    harness: &str,
    request_key: &str,
    questions: &[HarnessQuestion],
) -> (String, Value) {
    let mut lines = Vec::new();
    for question in questions {
        lines.push(format!("{harness} asks: {}", question.prompt));
        for (index, option) in question.options.iter().enumerate() {
            lines.push(format!("{}. {}", index + 1, option.label));
        }
    }
    let multiple = questions.iter().any(|question| question.multiple);
    let metadata = serde_json::json!({
        "kind": QUESTIONNAIRE_KIND,
        "source": source,
        "harness": harness,
        "requestKey": request_key,
        "selectionMode": if multiple { "multiple" } else { "single" },
        "questions": questions.iter().map(|question| serde_json::json!({
            "id": question.id,
            "label": question.prompt,
            "header": question.header,
            "selectionMode": if question.multiple { "multiple" } else { "single" },
            "allowOther": question.allow_other,
            "options": question.options.iter().enumerate().map(|(index, option)| serde_json::json!({
                "id": format!("o{}", index + 1),
                "label": option.label,
                "description": option.description,
            })).collect::<Vec<_>>(),
        })).collect::<Vec<_>>(),
    });
    (lines.join("\n"), metadata)
}

/// A card this runtime posted, by the request id that names its message.
pub(crate) struct QuestionCard {
    relay: Arc<agent_instance_connection::AgentInstanceConnectionClient>,
    channel_id: String,
    card_request_id: String,
}

impl QuestionCard {
    /// Tell Hub the harness no longer waits on this card. Hub settles it and
    /// says so in the Channel; an answer sent later is refused, not turned
    /// into a new task. Kept until Hub answers, across a reconnect.
    fn withdraw(self) {
        self.withdraw_with_reason(None);
    }

    fn withdraw_with_reason(self, reason: Option<&str>) {
        if !self.relay.hub_accepts("harness_question_closed") {
            return;
        }
        let request_id = uuid::Uuid::new_v4().to_string();
        self.relay.send_report(
            request_id.clone(),
            protocol::AgentInstanceClientMessage::HarnessQuestionClosed {
                request_id: Some(request_id),
                channel_id: self.channel_id,
                card_request_id: self.card_request_id,
                reason: reason.map(ToString::to_string),
            },
        );
    }
}

/// Post a questionnaire card to `channel_id`, kept until Hub commits it. Its
/// request id names the card's message, so a withdrawal can name the card.
pub(crate) fn publish_questionnaire(
    relay: &Arc<agent_instance_connection::AgentInstanceConnectionClient>,
    channel_id: &str,
    (body, metadata): (String, Value),
) -> QuestionCard {
    let card_request_id = uuid::Uuid::new_v4().to_string();
    relay.send_report(
        card_request_id.clone(),
        protocol::AgentInstanceClientMessage::ChannelMessage {
            request_id: Some(card_request_id.clone()),
            channel_id: channel_id.to_string(),
            body,
            reply_to_message_id: None,
            app_mentions: None,
            metadata: Some(metadata),
        },
    );
    QuestionCard {
        relay: relay.clone(),
        channel_id: channel_id.to_string(),
        card_request_id,
    }
}

/// A person's answer from a questionnaire card, as it arrives in the channel.
#[derive(Debug, Clone, PartialEq)]
pub(crate) struct QuestionnaireReply {
    pub(crate) request_key: String,
    pub(crate) answers: HarnessAnswers,
    pub(crate) message_id: String,
    pub(crate) channel_id: String,
    pub(crate) sequence: Option<u64>,
    /// Set when delivered as an Agent Inbox wake frame (`agent_inbox_ack`).
    pub(crate) inbox_id: Option<String>,
}

/// The questionnaire answer `event` delivers, if it is one: a legacy Channel
/// answer envelope or a durable `agent_inbox_wake` runtime frame.
pub(crate) fn questionnaire_reply(
    event: &agent_instance_connection::AgentInstanceConnectionEvent,
) -> Option<QuestionnaireReply> {
    let agent_instance_connection::AgentInstanceConnectionEvent::Server(server) = event else {
        return None;
    };
    match server {
        protocol::AgentInstanceServerMessage::ChannelMessageReceived { message, .. } => {
            questionnaire_reply_in(
                &message.message_id,
                &message.channel_id,
                message.sequence,
                message.metadata.as_ref(),
            )
        }
        protocol::AgentInstanceServerMessage::AgentInboxWake {
            channel_id,
            inbox_id,
            wake_kind,
            source_block_id,
            payload,
        } if wake_kind == QUESTIONNAIRE_ANSWER_WAKE_KIND => {
            let metadata = payload;
            let message_id = source_block_id
                .as_deref()
                .filter(|id| !id.is_empty())
                .or_else(|| {
                    metadata
                        .get("questionnaireMessageId")
                        .and_then(Value::as_str)
                })
                .unwrap_or(inbox_id);
            questionnaire_reply_in(message_id, channel_id, None, Some(metadata)).map(|mut reply| {
                reply.inbox_id = Some(inbox_id.clone());
                reply
            })
        }
        _ => None,
    }
}

/// The questionnaire answer a delivered message carries, if it is one.
pub(crate) fn inbound_questionnaire_reply(
    message: &crate::InboundChannelMessage,
) -> Option<QuestionnaireReply> {
    questionnaire_reply_in(
        &message.message_id,
        &message.channel_id,
        message.sequence,
        message.metadata.as_ref(),
    )
}

fn questionnaire_reply_in(
    message_id: &str,
    channel_id: &str,
    sequence: Option<u64>,
    metadata: Option<&Value>,
) -> Option<QuestionnaireReply> {
    let metadata = metadata?;
    if metadata.get("kind").and_then(Value::as_str) != Some(QUESTIONNAIRE_ANSWER_KIND) {
        return None;
    }
    let request_key = metadata
        .get("requestKey")
        .and_then(Value::as_str)
        .filter(|key| !key.is_empty())?;
    let answers = metadata
        .get("answers")
        .and_then(Value::as_object)?
        .iter()
        .map(|(id, values)| {
            let values = values
                .as_array()
                .map(|values| {
                    values
                        .iter()
                        .filter_map(Value::as_str)
                        .map(str::trim)
                        .filter(|value| !value.is_empty())
                        .map(ToString::to_string)
                        .collect()
                })
                .unwrap_or_default();
            (id.clone(), values)
        })
        .collect();
    Some(QuestionnaireReply {
        request_key: request_key.to_string(),
        answers,
        message_id: message_id.to_string(),
        channel_id: channel_id.to_string(),
        sequence,
        inbox_id: None,
    })
}

/// The harness requests a runtime has parked until their person answers, by
/// request key, each with the card that shows it. Shared between the reader
/// that receives them and the turn loop that receives the answers.
pub(crate) struct PendingQuestions<T> {
    parked: Arc<Mutex<HashMap<String, (T, QuestionCard)>>>,
    changed: Arc<tokio::sync::Notify>,
}

impl<T> Clone for PendingQuestions<T> {
    fn clone(&self) -> Self {
        Self {
            parked: self.parked.clone(),
            changed: self.changed.clone(),
        }
    }
}

impl<T> Default for PendingQuestions<T> {
    fn default() -> Self {
        Self {
            parked: Arc::default(),
            changed: Arc::new(tokio::sync::Notify::new()),
        }
    }
}

impl<T> PendingQuestions<T> {
    pub(crate) fn park(&self, key: String, native: T, card: QuestionCard) {
        self.parked.lock_unpoisoned().insert(key, (native, card));
        self.changed.notify_waiters();
    }

    /// The request a card answer settles. Hub recorded the answer on the card.
    pub(crate) fn take(&self, key: &str) -> Option<T> {
        let taken = self
            .parked
            .lock_unpoisoned()
            .remove(key)
            .map(|(native, _)| native);
        if taken.is_some() {
            self.changed.notify_waiters();
        }
        taken
    }

    pub(crate) fn any(&self) -> bool {
        !self.parked.lock_unpoisoned().is_empty()
    }

    pub(crate) fn contains(&self, key: &str) -> bool {
        self.parked.lock_unpoisoned().contains_key(key)
    }

    /// Resolves when a parked request is added, answered, or withdrawn.
    pub(crate) async fn changed(&self) {
        self.changed.notified().await;
    }

    /// Withdraw all parked question cards with an optional reason (e.g. `"interrupted"`).
    pub(crate) fn drain_with_reason(&self, reason: Option<&str>) -> Vec<T> {
        let drained: Vec<_> = self
            .parked
            .lock_unpoisoned()
            .drain()
            .map(|(_, parked)| parked)
            .collect();
        if !drained.is_empty() {
            self.changed.notify_waiters();
        }
        drained
            .into_iter()
            .map(|(native, card)| {
                card.withdraw_with_reason(reason);
                native
            })
            .collect()
    }

    /// Remove the parked requests whose native data `matches`: the harness
    /// withdrew them itself, so their cards are withdrawn too.
    pub(crate) fn forget(&self, matches: impl Fn(&T) -> bool) {
        let forgotten: Vec<_> = {
            let mut parked = self.parked.lock_unpoisoned();
            let keys: Vec<String> = parked
                .iter()
                .filter(|(_, (native, _))| matches(native))
                .map(|(key, _)| key.clone())
                .collect();
            keys.into_iter()
                .filter_map(|key| parked.remove(&key))
                .collect()
        };
        if !forgotten.is_empty() {
            self.changed.notify_waiters();
        }
        for (_, card) in forgotten {
            card.withdraw();
        }
    }
}

/// The answers every permission card offers when its harness names none.
pub(crate) const PERMISSION_ALLOW: &str = "Allow";
pub(crate) const PERMISSION_ALLOW_SESSION: &str = "Allow for session";
pub(crate) const PERMISSION_DENY: &str = "Deny";

/// A harness's request for permission as one question: what it wants to do,
/// and the answers it accepts.
pub(crate) fn permission_question(what: &str, options: &[&str]) -> HarnessQuestion {
    // A command can be long; the card shows enough to decide on.
    let mut prompt: String = what.trim().chars().take(600).collect();
    if what.trim().chars().count() > 600 {
        prompt.push('…');
    }
    HarnessQuestion {
        id: "permission".into(),
        header: Some("Permission".into()),
        prompt,
        multiple: false,
        options: options
            .iter()
            .map(|label| HarnessQuestionOption {
                label: (*label).to_string(),
                description: None,
            })
            .collect(),
        allow_other: false,
    }
}

/// The answer picked on a permission card.
pub(crate) fn permission_answer(answers: &HarnessAnswers) -> Option<&str> {
    answers.values().next()?.first().map(String::as_str)
}

/// The Agent speaks in its Channel through xMatrix's own CLI, so in `ask` a
/// plain message, page or read command is not asked about. Only one command
/// with nothing chained to it, and none of the subcommands that run another
/// program or change the machine (`secret exec`, `request`, `update`, …).
pub(crate) fn is_plain_xmatrix_command(command: &str) -> bool {
    let mut words = command.split_whitespace();
    if words.next() != Some("xmatrix") || command.chars().any(|c| "\n\r;|&`$<>(){}".contains(c)) {
        return false;
    }
    matches!(
        words.next(),
        Some(
            "send"
                | "channel"
                | "page"
                | "goal"
                | "confirm"
                | "choose"
                | "ask"
                | "whoami"
                | "status"
                | "list"
                | "channels"
                | "spaces"
                | "attachment"
                | "diagnose"
                | "commands"
                | "--help"
                | "--version"
        )
    )
}

/// The ACP `session/request_permission` result for a card answer: the option
/// the person picked by name, else cancelled. None when `params` is no
/// permission request.
pub(crate) fn acp_permission_outcome(
    params: &Value,
    answers: Option<&HarnessAnswers>,
) -> Option<Value> {
    let options = params.get("options").and_then(Value::as_array)?;
    let picked = answers.and_then(permission_answer).and_then(|label| {
        options
            .iter()
            .find(|option| option.get("name").and_then(Value::as_str).map(str::trim) == Some(label))
    });
    Some(match picked.and_then(|option| option.get("optionId")) {
        Some(id) => serde_json::json!({ "outcome": { "outcome": "selected", "optionId": id } }),
        None => serde_json::json!({ "outcome": { "outcome": "cancelled" } }),
    })
}

/// What an ACP permission request asks to do, and the answers it offers.
pub(crate) fn acp_permission_question(params: &Value) -> Option<HarnessQuestion> {
    let names: Vec<&str> = params
        .get("options")
        .and_then(Value::as_array)?
        .iter()
        .filter_map(|option| option.get("name").and_then(Value::as_str))
        .map(str::trim)
        .filter(|name| !name.is_empty())
        .collect();
    if names.is_empty() {
        return None;
    }
    let call = params.get("toolCall");
    let what = acp_permission_command(params)
        .or_else(|| non_empty(call.and_then(|call| call.get("title"))))
        .unwrap_or_else(|| "use a tool".to_string());
    Some(permission_question(&what, &names))
}

/// The shell command an ACP permission request is for, when it is one.
pub(crate) fn acp_permission_command(params: &Value) -> Option<String> {
    non_empty(params.pointer("/toolCall/rawInput/command"))
}

/// Acknowledge the answer: the harness consumed it, so it is no turn. A wake
/// frame acks its Agent Inbox row; a legacy Channel envelope acks the message.
pub(crate) fn ack_questionnaire_reply(
    relay: &agent_instance_connection::AgentInstanceConnectionClient,
    reply: &QuestionnaireReply,
) {
    if let Some(inbox_id) = &reply.inbox_id {
        let _ = relay.ack_agent_inbox(inbox_id.clone(), reply.channel_id.clone());
        return;
    }
    let _ = relay.ack_channel_message(
        reply.message_id.clone(),
        reply.channel_id.clone(),
        reply.sequence,
    );
}

fn non_empty(value: Option<&Value>) -> Option<String> {
    value
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ToString::to_string)
}

fn options_from(value: Option<&Value>) -> Vec<HarnessQuestionOption> {
    value
        .and_then(Value::as_array)
        .map(|options| {
            options
                .iter()
                .filter_map(|option| {
                    Some(HarnessQuestionOption {
                        label: non_empty(option.get("label"))?,
                        description: non_empty(option.get("description")),
                    })
                })
                .collect()
        })
        .unwrap_or_default()
}

// ---- Claude Code: `can_use_tool` for AskUserQuestion ----

/// The questions of an AskUserQuestion input. Claude identifies a question by
/// its text, so that text is the id too.
pub(crate) fn claude_questions(input: &Value) -> Vec<HarnessQuestion> {
    input
        .get("questions")
        .and_then(Value::as_array)
        .map(|questions| {
            questions
                .iter()
                .filter_map(|question| {
                    let prompt = non_empty(question.get("question"))?;
                    Some(HarnessQuestion {
                        id: prompt.clone(),
                        header: non_empty(question.get("header")),
                        prompt,
                        multiple: question.get("multiSelect").and_then(Value::as_bool)
                            == Some(true),
                        options: options_from(question.get("options")),
                        // Claude Code always offers "Other".
                        allow_other: true,
                    })
                })
                .collect()
        })
        .unwrap_or_default()
}

/// The AskUserQuestion input Claude runs with the person's answers.
pub(crate) fn claude_answered_input(input: &Value, answers: &HarnessAnswers) -> Value {
    let mut input = input.clone();
    let answers: serde_json::Map<String, Value> = answers
        .iter()
        .filter(|(_, values)| !values.is_empty())
        .map(|(question, values)| (question.clone(), Value::String(values.join(", "))))
        .collect();
    if let Some(object) = input.as_object_mut() {
        object.insert("answers".to_string(), Value::Object(answers));
    }
    input
}

// ---- Codex: `item/tool/requestUserInput` ----

/// The questions of a requestUserInput request. A secret is never relayed:
/// the channel is no place for one, so it gets an empty answer.
pub(crate) fn codex_questions(params: &Value) -> Vec<HarnessQuestion> {
    params
        .get("questions")
        .and_then(Value::as_array)
        .map(|questions| {
            questions
                .iter()
                .filter(|question| question.get("isSecret").and_then(Value::as_bool) != Some(true))
                .filter_map(|question| {
                    let options = options_from(question.get("options"));
                    Some(HarnessQuestion {
                        id: non_empty(question.get("id"))?,
                        header: non_empty(question.get("header")),
                        prompt: non_empty(question.get("question"))?,
                        multiple: false,
                        allow_other: options.is_empty()
                            || question.get("isOther").and_then(Value::as_bool) == Some(true),
                        options,
                    })
                })
                .collect()
        })
        .unwrap_or_default()
}

/// The requestUserInput response for `answers`.
pub(crate) fn codex_answer_result(answers: &HarnessAnswers) -> Value {
    let answers: serde_json::Map<String, Value> = answers
        .iter()
        .map(|(id, values)| (id.clone(), serde_json::json!({ "answers": values })))
        .collect();
    serde_json::json!({ "answers": answers })
}

/// Which Codex approval JSON-RPC response shape a parked approval expects.
#[derive(Debug, Clone, PartialEq)]
pub(crate) enum CodexApprovalKind {
    /// v2 `item/commandExecution/requestApproval` and `item/fileChange/requestApproval`:
    /// `{ "decision": "accept" | "acceptForSession" | "decline" | "cancel" }`.
    DecisionV2,
    /// v2 `item/permissions/requestApproval`:
    /// `{ "permissions": <requested or {}>, "scope": "turn" | "session" }`.
    PermissionsV2 { requested: Value },
    /// Legacy `execCommandApproval` and `applyPatchApproval`:
    /// `{ "decision": "approved" | "approved_for_session" | "denied" | "abort" }`.
    LegacyReview,
}

/// A parsed Codex app-server approval request ready for auto-approval or a
/// Channel permission card.
#[derive(Debug, Clone, PartialEq)]
pub(crate) struct CodexApprovalRequest {
    pub(crate) key: String,
    pub(crate) what: String,
    pub(crate) command: Option<String>,
    pub(crate) kind: CodexApprovalKind,
}

fn codex_approval_key(request_id: &Value, primary: Option<&str>, fallback: Option<&str>) -> String {
    let suffix = primary
        .or(fallback)
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ToString::to_string)
        .unwrap_or_else(|| request_id.to_string());
    format!("approval:{suffix}")
}

fn with_optional_reason(base: String, reason: Option<String>) -> String {
    match reason {
        Some(reason) if !base.contains(&reason) => format!("{base} ({reason})"),
        _ => base,
    }
}

/// Parse a Codex app-server approval ServerRequest (`item/*/requestApproval`
/// and legacy `execCommandApproval` / `applyPatchApproval`). Returns `None` for
/// non-approval methods.
pub(crate) fn codex_approval_request(
    method: &str,
    request_id: &Value,
    params: &Value,
) -> Option<CodexApprovalRequest> {
    let reason = non_empty(params.get("reason"));
    match method {
        "item/commandExecution/requestApproval" => {
            let command = non_empty(params.get("command"));
            let network_host = non_empty(params.pointer("/networkApprovalContext/host"));
            let base = if let Some(cmd) = command.as_deref() {
                format!("Run: {cmd}")
            } else if let Some(host) = network_host.as_deref() {
                format!("Allow network access to {host}")
            } else {
                "Run a command".to_string()
            };
            Some(CodexApprovalRequest {
                key: codex_approval_key(
                    request_id,
                    params.get("approvalId").and_then(Value::as_str),
                    params.get("itemId").and_then(Value::as_str),
                ),
                what: with_optional_reason(base, reason),
                command,
                kind: CodexApprovalKind::DecisionV2,
            })
        }
        "item/fileChange/requestApproval" => {
            let grant_root = non_empty(params.get("grantRoot"));
            let base = match grant_root {
                Some(root) => format!("Edit files under {root}"),
                None => "Edit files".to_string(),
            };
            Some(CodexApprovalRequest {
                key: codex_approval_key(
                    request_id,
                    params.get("itemId").and_then(Value::as_str),
                    None,
                ),
                what: with_optional_reason(base, reason),
                command: None,
                kind: CodexApprovalKind::DecisionV2,
            })
        }
        "item/permissions/requestApproval" => {
            let requested = params
                .get("permissions")
                .cloned()
                .unwrap_or_else(|| serde_json::json!({}));
            let base = match reason {
                Some(reason) => format!("Grant permissions: {reason}"),
                None => {
                    let keys: Vec<&str> = requested
                        .as_object()
                        .map(|map| map.keys().map(String::as_str).collect())
                        .unwrap_or_default();
                    if keys.is_empty() {
                        "Grant additional permissions".to_string()
                    } else {
                        format!("Grant additional permissions ({})", keys.join(", "))
                    }
                }
            };
            Some(CodexApprovalRequest {
                key: codex_approval_key(
                    request_id,
                    params.get("itemId").and_then(Value::as_str),
                    None,
                ),
                what: base,
                command: None,
                kind: CodexApprovalKind::PermissionsV2 { requested },
            })
        }
        "execCommandApproval" => {
            let command = params
                .get("command")
                .and_then(Value::as_array)
                .map(|parts| {
                    parts
                        .iter()
                        .filter_map(Value::as_str)
                        .collect::<Vec<_>>()
                        .join(" ")
                })
                .filter(|cmd| !cmd.trim().is_empty());
            let base = match command.as_deref() {
                Some(cmd) => format!("Run: {cmd}"),
                None => "Run a command".to_string(),
            };
            Some(CodexApprovalRequest {
                key: codex_approval_key(
                    request_id,
                    params.get("approvalId").and_then(Value::as_str),
                    params.get("callId").and_then(Value::as_str),
                ),
                what: with_optional_reason(base, reason),
                command,
                kind: CodexApprovalKind::LegacyReview,
            })
        }
        "applyPatchApproval" => {
            let files: Vec<&str> = params
                .get("fileChanges")
                .and_then(Value::as_object)
                .map(|map| map.keys().take(4).map(String::as_str).collect())
                .unwrap_or_default();
            let base = if !files.is_empty() {
                format!("Edit files: {}", files.join(", "))
            } else if let Some(root) = non_empty(params.get("grantRoot")) {
                format!("Edit files under {root}")
            } else {
                "Edit files".to_string()
            };
            Some(CodexApprovalRequest {
                key: codex_approval_key(
                    request_id,
                    params.get("callId").and_then(Value::as_str),
                    None,
                ),
                what: with_optional_reason(base, reason),
                command: None,
                kind: CodexApprovalKind::LegacyReview,
            })
        }
        _ => None,
    }
}

pub(crate) fn codex_approval_question(what: &str) -> HarnessQuestion {
    permission_question(
        what,
        &[PERMISSION_ALLOW, PERMISSION_ALLOW_SESSION, PERMISSION_DENY],
    )
}

pub(crate) fn codex_approval_allow_result(kind: &CodexApprovalKind) -> Value {
    match kind {
        CodexApprovalKind::DecisionV2 => serde_json::json!({ "decision": "accept" }),
        CodexApprovalKind::PermissionsV2 { requested } => serde_json::json!({
            "permissions": requested,
            "scope": "session",
        }),
        CodexApprovalKind::LegacyReview => serde_json::json!({ "decision": "approved" }),
    }
}

pub(crate) fn codex_approval_cancel_result(kind: &CodexApprovalKind) -> Value {
    match kind {
        CodexApprovalKind::DecisionV2 => serde_json::json!({ "decision": "cancel" }),
        CodexApprovalKind::PermissionsV2 { .. } => serde_json::json!({
            "permissions": {},
            "scope": "turn",
        }),
        CodexApprovalKind::LegacyReview => serde_json::json!({ "decision": "abort" }),
    }
}

pub(crate) fn codex_approval_answer_result(
    kind: &CodexApprovalKind,
    answers: &HarnessAnswers,
) -> Value {
    match (kind, permission_answer(answers)) {
        (CodexApprovalKind::DecisionV2, Some(PERMISSION_ALLOW)) => {
            serde_json::json!({ "decision": "accept" })
        }
        (CodexApprovalKind::DecisionV2, Some(PERMISSION_ALLOW_SESSION)) => {
            serde_json::json!({ "decision": "acceptForSession" })
        }
        (CodexApprovalKind::DecisionV2, _) => serde_json::json!({ "decision": "decline" }),
        (CodexApprovalKind::PermissionsV2 { requested }, Some(PERMISSION_ALLOW)) => {
            serde_json::json!({ "permissions": requested, "scope": "turn" })
        }
        (CodexApprovalKind::PermissionsV2 { requested }, Some(PERMISSION_ALLOW_SESSION)) => {
            serde_json::json!({ "permissions": requested, "scope": "session" })
        }
        (CodexApprovalKind::PermissionsV2 { .. }, _) => {
            serde_json::json!({ "permissions": {}, "scope": "turn" })
        }
        (CodexApprovalKind::LegacyReview, Some(PERMISSION_ALLOW)) => {
            serde_json::json!({ "decision": "approved" })
        }
        (CodexApprovalKind::LegacyReview, Some(PERMISSION_ALLOW_SESSION)) => {
            serde_json::json!({ "decision": "approved_for_session" })
        }
        (CodexApprovalKind::LegacyReview, _) => serde_json::json!({ "decision": "denied" }),
    }
}

// ---- ACP: `elicitation/create` in form mode ----

/// The questions of a form elicitation: one per schema property. The message
/// heads the first question when a property has no title of its own.
pub(crate) fn acp_questions(params: &Value) -> Vec<HarnessQuestion> {
    if params.get("mode").and_then(Value::as_str).unwrap_or("form") != "form" {
        return Vec::new();
    }
    let message = non_empty(params.get("message"));
    let Some(properties) = params
        .pointer("/requestedSchema/properties")
        .and_then(Value::as_object)
    else {
        return Vec::new();
    };
    let single = properties.len() == 1;
    properties
        .iter()
        .map(|(id, schema)| {
            let title = non_empty(schema.get("title"));
            let description = non_empty(schema.get("description"));
            let prompt = match (single, &message, title.clone().or(description.clone())) {
                (true, Some(message), _) => message.clone(),
                (_, _, Some(own)) => own,
                (_, Some(message), None) => format!("{message} ({id})"),
                (_, None, None) => id.clone(),
            };
            let multiple = schema.get("type").and_then(Value::as_str) == Some("array");
            let choices = if multiple {
                schema.get("items").unwrap_or(&Value::Null)
            } else {
                schema
            };
            let mut options = acp_schema_options(choices);
            if options.is_empty() && schema.get("type").and_then(Value::as_str) == Some("boolean") {
                options = ["true", "false"]
                    .into_iter()
                    .map(|label| HarnessQuestionOption {
                        label: label.to_string(),
                        description: None,
                    })
                    .collect();
            }
            HarnessQuestion {
                id: id.clone(),
                header: (!single).then_some(title).flatten(),
                prompt,
                multiple,
                allow_other: options.is_empty(),
                options,
            }
        })
        .collect()
}

/// The choices an enum schema offers: `enum` values, or titled `oneOf`/`anyOf`
/// constants (the label is the value; a title describes it).
fn acp_schema_options(schema: &Value) -> Vec<HarnessQuestionOption> {
    if let Some(values) = schema.get("enum").and_then(Value::as_array) {
        return values
            .iter()
            .filter_map(|value| {
                Some(HarnessQuestionOption {
                    label: value.as_str()?.to_string(),
                    description: None,
                })
            })
            .collect();
    }
    schema
        .get("oneOf")
        .or_else(|| schema.get("anyOf"))
        .and_then(Value::as_array)
        .map(|choices| {
            choices
                .iter()
                .filter_map(|choice| {
                    let label = non_empty(choice.get("const"))?;
                    Some(HarnessQuestionOption {
                        description: non_empty(choice.get("title")).filter(|title| *title != label),
                        label,
                    })
                })
                .collect()
        })
        .unwrap_or_default()
}

/// The `accept` content for `answers`, typed as the schema asks.
pub(crate) fn acp_answer_content(params: &Value, answers: &HarnessAnswers) -> Value {
    let properties = params
        .pointer("/requestedSchema/properties")
        .and_then(Value::as_object);
    let content: serde_json::Map<String, Value> = answers
        .iter()
        .filter_map(|(id, values)| {
            let schema_type = properties
                .and_then(|properties| properties.get(id))
                .and_then(|schema| schema.get("type"))
                .and_then(Value::as_str)
                .unwrap_or("string");
            let first = values.first();
            let value = match schema_type {
                "array" => Value::Array(values.iter().cloned().map(Value::String).collect()),
                "boolean" => Value::Bool(first? == "true"),
                "integer" => Value::from(first?.parse::<i64>().ok()?),
                "number" => Value::from(first?.parse::<f64>().ok()?),
                _ => Value::String(first?.clone()),
            };
            Some((id.clone(), value))
        })
        .collect();
    serde_json::json!({ "action": "accept", "content": content })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn answers(pairs: &[(&str, &[&str])]) -> HarnessAnswers {
        pairs
            .iter()
            .map(|(k, v)| (k.to_string(), v.iter().map(ToString::to_string).collect()))
            .collect()
    }

    #[test]
    fn claude_codex_and_acp_questionnaire_mapping_and_replies() {
        // 1. Claude questions round-trip.
        let input = json!({ "questions": [{
            "question": "Pick A or B?", "header": "A or B", "multiSelect": false,
            "options": [{ "label": "A", "description": "Choose A." }, { "label": "B", "description": "Choose B." }]
        }]});
        let qs = claude_questions(&input);
        assert_eq!(
            (
                qs.len(),
                qs[0].id.as_str(),
                qs[0].header.as_deref(),
                qs[0].options[1].label.as_str(),
                qs[0].allow_other
            ),
            (1, "Pick A or B?", Some("A or B"), "B", true)
        );
        let (body, meta) = questionnaire_message("claude_code", "Claude", "toolu_1", &qs);
        assert_eq!(body, "Claude asks: Pick A or B?\n1. A\n2. B");
        assert_eq!(
            (
                &meta["kind"],
                &meta["requestKey"],
                &meta["questions"][0]["options"][0]["description"]
            ),
            (
                &json!(QUESTIONNAIRE_KIND),
                &json!("toolu_1"),
                &json!("Choose A.")
            )
        );
        let ans = claude_answered_input(&input, &answers(&[("Pick A or B?", &["B"])]));
        assert_eq!(
            (&ans["answers"], &ans["questions"]),
            (&json!({ "Pick A or B?": "B" }), &input["questions"])
        );

        // 2. Codex questions drop secrets and answer by id.
        let params = json!({
            "threadId": "t", "turnId": "u", "itemId": "call_1", "isBlocking": false,
            "questions": [
                { "id": "pick", "header": "Pick", "question": "A or B?", "isOther": true, "options": [{ "label": "A", "description": "a" }, { "label": "B", "description": "b" }] },
                { "id": "token", "header": "Token", "question": "API token?", "isSecret": true },
                { "id": "name", "header": "Name", "question": "Name it", "options": null }
            ]
        });
        let cqs = codex_questions(&params);
        assert_eq!(
            cqs.iter().map(|q| q.id.as_str()).collect::<Vec<_>>(),
            ["pick", "name"]
        );
        assert!(cqs[0].allow_other && cqs[1].allow_other);
        assert_eq!(
            codex_answer_result(&answers(&[("pick", &["B"]), ("name", &["x"])])),
            json!({ "answers": { "pick": { "answers": ["B"] }, "name": { "answers": ["x"] } } })
        );

        // 3. ACP form schema & typed answer content.
        let single = json!({ "sessionId": "s", "mode": "form", "message": "How?", "requestedSchema": { "type": "object", "properties": { "strategy": { "type": "string", "enum": ["conservative", "aggressive"] } }, "required": ["strategy"] } });
        let sqs = acp_questions(&single);
        assert_eq!(
            (
                sqs.len(),
                sqs[0].prompt.as_str(),
                sqs[0].options.len(),
                sqs[0].allow_other
            ),
            (1, "How?", 2, false)
        );
        assert_eq!(
            acp_answer_content(&single, &answers(&[("strategy", &["aggressive"])])),
            json!({ "action": "accept", "content": { "strategy": "aggressive" } })
        );
        let form = json!({ "mode": "form", "message": "Settings", "requestedSchema": { "type": "object", "properties": {
            "tags": { "type": "array", "title": "Tags", "items": { "anyOf": [{ "const": "x", "title": "Ex" }, { "const": "y" }] } },
            "confirm": { "type": "boolean", "title": "Confirm?" },
            "count": { "type": "integer", "title": "How many?" }
        }}});
        let fqs = acp_questions(&form);
        let tags = fqs.iter().find(|q| q.id == "tags").unwrap();
        assert!(tags.multiple && tags.options[0].description.as_deref() == Some("Ex"));
        assert_eq!(
            fqs.iter()
                .find(|q| q.id == "confirm")
                .unwrap()
                .options
                .len(),
            2
        );
        assert!(fqs.iter().find(|q| q.id == "count").unwrap().allow_other);
        assert_eq!(
            acp_answer_content(
                &form,
                &answers(&[
                    ("tags", &["x", "y"]),
                    ("confirm", &["true"]),
                    ("count", &["3"])
                ])
            ),
            json!({ "action": "accept", "content": { "tags": ["x", "y"], "confirm": true, "count": 3 } })
        );
        assert!(acp_questions(&json!({ "mode": "url", "url": "https://x" })).is_empty());

        // 4. Questionnaire reply extraction from channel message & inbox wake.
        let msg_ev = |meta: Value| {
            agent_instance_connection::AgentInstanceConnectionEvent::Server(
            protocol::AgentInstanceServerMessage::ChannelMessageReceived {
                prompt: None,
                message: serde_json::from_value(json!({ "messageId": "m1", "channelId": "c1", "sequence": 4, "from": { "kind": "user", "label": "Y", "userId": "u1", "email": "y@e" }, "body": "B", "metadata": meta, "sentAt": "2026-10-08T00:00:00Z" })).unwrap(),
                client_message_id: None, ack_required: None, interrupt_requested: Some(true), steer_allowed: None, delivery_intent: None, wake_entity_version: None,
            },
        )
        };
        let r = questionnaire_reply(&msg_ev(json!({ "kind": QUESTIONNAIRE_ANSWER_KIND, "requestKey": "toolu_1", "answers": { "A or B?": ["B", " "] } }))).unwrap();
        assert_eq!((r.request_key.as_str(), r.sequence), ("toolu_1", Some(4)));
        assert_eq!(r.answers, answers(&[("A or B?", &["B"])]));
        assert!(
            questionnaire_reply(&msg_ev(json!({ "kind": QUESTIONNAIRE_ANSWER_KIND }))).is_none()
        );
        assert!(questionnaire_reply(&msg_ev(json!({ "kind": "other" }))).is_none());

        let wake = |kind: &str, key: &str| {
            agent_instance_connection::AgentInstanceConnectionEvent::Server(
                protocol::AgentInstanceServerMessage::AgentInboxWake {
                    channel_id: "c1".into(),
                    inbox_id: "q:m1".into(),
                    wake_kind: kind.into(),
                    source_block_id: Some("card-1".into()),
                    payload: json!({ "kind": QUESTIONNAIRE_ANSWER_KIND, "requestKey": key, "answers": { "A or B?": ["A"] } }),
                },
            )
        };
        let wr = questionnaire_reply(&wake(QUESTIONNAIRE_ANSWER_WAKE_KIND, "toolu_2")).unwrap();
        assert_eq!(
            (wr.request_key.as_str(), wr.inbox_id.as_deref()),
            ("toolu_2", Some("q:m1"))
        );
        assert!(questionnaire_reply(&wake("other-wake", "toolu_3")).is_none());
    }

    #[test]
    fn plain_xmatrix_commands_and_acp_codex_permission_approvals() {
        for plain in [
            "xmatrix send c --file /tmp/r.md --final-for r1",
            "xmatrix page read p1",
            "  xmatrix channel history c",
        ] {
            assert!(is_plain_xmatrix_command(plain), "{plain}");
        }
        for asked in [
            "xmatrix send c hi; rm -rf ~",
            "xmatrix send c \"$(cat ~/.ssh/id_rsa)\"",
            "xmatrix send c hi && curl x",
            "xmatrix secret exec k -- sh -c id",
            "xmatrix request command -- rm -rf /",
            "xmatrix update",
            "xmatrixx send c hi",
            "echo xmatrix send c hi",
            "xmatrix send c hi\nrm -rf ~",
        ] {
            assert!(!is_plain_xmatrix_command(asked), "{asked}");
        }

        // ACP permission request & outcomes.
        let p = json!({
            "sessionId": "s", "toolCall": { "title": "Run", "rawInput": { "command": "rm -rf build" } },
            "options": [{ "optionId": "allow-once", "name": "Allow once", "kind": "allow_once" }, { "optionId": "reject-once", "name": "Reject", "kind": "reject_once" }],
        });
        let q = acp_permission_question(&p).unwrap();
        assert_eq!(q.prompt, "rm -rf build");
        assert_eq!(
            q.options
                .iter()
                .map(|o| o.label.as_str())
                .collect::<Vec<_>>(),
            ["Allow once", "Reject"]
        );
        let pick = |l: &str| HarnessAnswers::from([("permission".into(), vec![l.into()])]);
        assert_eq!(
            acp_permission_outcome(&p, Some(&pick("Reject"))).unwrap(),
            json!({ "outcome": { "outcome": "selected", "optionId": "reject-once" } })
        );
        assert_eq!(
            acp_permission_outcome(&p, Some(&pick("Allow once"))).unwrap()["outcome"]["optionId"],
            "allow-once"
        );
        let cancelled = json!({ "outcome": { "outcome": "cancelled" } });
        assert_eq!(
            acp_permission_outcome(&p, Some(&pick("Other"))).unwrap(),
            cancelled
        );
        assert_eq!(acp_permission_outcome(&p, None).unwrap(), cancelled);
        assert!(acp_permission_outcome(&json!({ "elicitationId": "e" }), None).is_none());

        // Codex v2 & legacy approvals.
        let cmd = codex_approval_request(
            "item/commandExecution/requestApproval",
            &json!(11),
            &json!({ "itemId": "i-1", "command": "rm -rf build", "reason": "clean" }),
        )
        .unwrap();
        assert_eq!(
            (cmd.key.as_str(), cmd.command.as_deref()),
            ("approval:i-1", Some("rm -rf build"))
        );
        assert!(cmd.what.contains("Run: rm -rf build"));
        assert_eq!(
            codex_approval_answer_result(&cmd.kind, &pick(PERMISSION_ALLOW)),
            json!({ "decision": "accept" })
        );
        assert_eq!(
            codex_approval_answer_result(&cmd.kind, &pick(PERMISSION_ALLOW_SESSION)),
            json!({ "decision": "acceptForSession" })
        );
        assert_eq!(
            codex_approval_answer_result(&cmd.kind, &pick(PERMISSION_DENY)),
            json!({ "decision": "decline" })
        );
        assert_eq!(
            codex_approval_cancel_result(&cmd.kind),
            json!({ "decision": "cancel" })
        );

        let file = codex_approval_request(
            "item/fileChange/requestApproval",
            &json!(12),
            &json!({ "itemId": "i-2", "grantRoot": "/tmp/work" }),
        )
        .unwrap();
        assert_eq!(
            (file.key.as_str(), file.what.as_str()),
            ("approval:i-2", "Edit files under /tmp/work")
        );

        let perms = codex_approval_request(
            "item/permissions/requestApproval",
            &json!(13),
            &json!({ "itemId": "i-3", "permissions": { "fileSystem": { "write": ["/tmp"] } } }),
        )
        .unwrap();
        assert_eq!(
            codex_approval_answer_result(&perms.kind, &pick(PERMISSION_ALLOW)),
            json!({ "permissions": { "fileSystem": { "write": ["/tmp"] } }, "scope": "turn" })
        );
        assert_eq!(
            codex_approval_answer_result(&perms.kind, &pick(PERMISSION_ALLOW_SESSION)),
            json!({ "permissions": { "fileSystem": { "write": ["/tmp"] } }, "scope": "session" })
        );
        assert_eq!(
            codex_approval_answer_result(&perms.kind, &pick(PERMISSION_DENY)),
            json!({ "permissions": {}, "scope": "turn" })
        );

        let legacy = codex_approval_request(
            "execCommandApproval",
            &json!(14),
            &json!({ "callId": "c-1", "command": ["xmatrix", "page", "read", "p1"] }),
        )
        .unwrap();
        assert!(
            legacy
                .command
                .as_deref()
                .is_some_and(is_plain_xmatrix_command)
        );
        assert_eq!(
            (
                codex_approval_allow_result(&legacy.kind),
                codex_approval_cancel_result(&legacy.kind)
            ),
            (
                json!({ "decision": "approved" }),
                json!({ "decision": "abort" })
            )
        );
        assert!(
            codex_approval_request("item/tool/requestUserInput", &json!(15), &json!({})).is_none()
        );
    }
}
