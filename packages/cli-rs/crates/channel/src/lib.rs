#![deny(warnings)]

mod cross_space_access;
pub use cross_space_access::cmd_access;
mod document;
pub use document::{cmd_channel_doc, cmd_channel_inline_comment};
mod hub;
mod invocation_diagnostics;
pub use invocation_diagnostics::{cmd_decision_evidence, cmd_diagnose};
mod marked_control;
pub use marked_control::{
    MarkedControl, MarkedControlOutcome, MoveTarget, RequestOutcome, execute_marked_control,
    execute_marked_control_with_version,
};
mod marked_question;
pub use marked_question::{
    MarkedQuestion, MarkedQuestionReceipt, QuestionVerb, send_marked_question,
};
mod marked_reply;
pub use marked_reply::{
    DocumentSectionSnapshot, EditMessageOptions, EditMessageOutcome, MarkedReply,
    MarkedReplyReceipt, ReplyAuthor, edit_marked_reply_with_options, fetch_document_section,
    fetch_document_section_snapshot, send_marked_reply,
};
mod message_receipt;
pub use message_receipt::cmd_message_receipt;
mod read_context;
pub use read_context::{
    ChannelReadContext, LaunchContext, load_channel_read_context, load_launch_context,
};
mod subscription_wait;
pub use subscription_wait::cmd_channel_subscribe_wait;
#[cfg(test)]
use xmatrix_test_support::http as http_fixture;

use std::collections::{HashMap, HashSet};
use std::fmt::Write as _;
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use colored::Colorize;
use futures_util::future::join;
use futures_util::stream::{self, StreamExt};
use serde::Deserialize;
use serde_json::{Map, Value, json};
use tokio::io::{AsyncBufReadExt, AsyncReadExt, BufReader};
use urlencoding::encode as enc;
use xmatrix_cli_args::{
    ChannelCommand, ChannelHistoryOrder, ChannelVisibilityState, SpaceCommand, WorktreeState,
};
use xmatrix_cli_core::channel_read_context::{OpenedChannelThread, thread_root_marker};
use xmatrix_cli_core::error::{self, CliError};
use xmatrix_cli_core::human_connection::{HumanConnectionClient, HumanConnectionEvent};
use xmatrix_cli_core::media_cache::{CachedMedia, LocalCopy, MEDIA_FETCH_CONCURRENCY};
use xmatrix_cli_core::protocol::{self, HubRoutes, with_route};
use xmatrix_cli_core::route_key;
use xmatrix_cli_core::stdout::write_line;
use xmatrix_cli_core::text_input::{self, TextRoutes, TextSource};
use xmatrix_cli_core::wire_compat;
use xmatrix_cli_core::{config, http};

use crate::hub::{
    ChannelEnvelope, ChannelsEnvelope, Hub, SubscribeKind, channel_path,
    format_subscription_placement_note, non_empty, print_json, put_flag, put_opt_str, space_path,
    str_map, subscribe_request, unsubscribe_request, with_query,
};

const CHANNEL_FILE_ATTACHMENT_MAX_BYTES: u64 = xmatrix_cli_core::private_upload::BLOB_MAX_BYTES;
const CHANNEL_HISTORY_PAGE_SIZE: usize = 200;
const HISTORY_EAGER_ATTACHMENT_LIMIT: usize = 8;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ChannelHistoryResponse {
    #[serde(default)]
    messages: Vec<Value>,
    #[serde(default)]
    has_more: bool,
}

pub async fn cmd_channels(
    hub_url: &str,
    token: &str,
    space_id: Option<&str>,
    intake: bool,
    find: Option<&str>,
) -> error::Result<()> {
    let mut channels = Hub::new(hub_url, token)
        .get::<ChannelsEnvelope>(&channels_route(space_id, find))
        .await?
        .channels;
    if intake {
        channels.retain(is_intake);
    }
    if let Some(words) = find {
        channels.retain(|ch| channel_holds_words(ch, words));
    }
    if channels.is_empty() {
        xmatrix_cli_core::stdout::write_stdout_line(format_args!("No channels available."))?;
        return Ok(());
    }
    channels.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
    let mut out = io::stdout().lock();
    if find.is_some() {
        write_found_channels(&mut out, &channels)?;
    } else {
        write_channel_table(&mut out, &channels)?;
    }
    Ok(())
}

pub fn channels_route(space_id: Option<&str>, find: Option<&str>) -> String {
    let words = find.map(|w| w.split_whitespace().collect::<Vec<_>>().join(" "));
    with_query(
        HubRoutes::CHANNELS,
        &[("spaceId", space_id), ("find", words.as_deref())],
    )
}

pub fn channel_holds_words(channel: &protocol::SerializedChannel, words: &str) -> bool {
    let text = [&channel.name, &channel.topic, &channel.summary]
        .into_iter()
        .flatten()
        .map(|s| s.to_lowercase())
        .collect::<Vec<_>>()
        .join("\n");
    words
        .split_whitespace()
        .all(|w| text.contains(&w.to_lowercase()))
}

fn write_lines(out: &mut impl Write, lines: impl IntoIterator<Item = String>) -> io::Result<()> {
    for line in lines {
        if !write_line(out, format_args!("{line}"))? {
            return Ok(());
        }
    }
    Ok(())
}

fn write_found_channels(
    out: &mut impl Write,
    channels: &[protocol::SerializedChannel],
) -> io::Result<()> {
    let mut rows = Vec::with_capacity(channels.len() * 2 + 1);
    for ch in channels {
        rows.push(format!(
            "{}  {}  {} messages  {}",
            channel_label(ch).bold(),
            ch.updated_at,
            ch.message_count.unwrap_or(0),
            ch.id.dimmed()
        ));
        if let Some(s) = non_empty(ch.summary.as_deref()) {
            rows.push(format!("  {}", s.replace('\n', " ")));
        }
    }
    rows.push(format!(
        "{} found. Read one with `xmatrix channel history <ID>`.",
        channels.len()
    ));
    write_lines(out, rows)
}

pub fn is_intake(channel: &protocol::SerializedChannel) -> bool {
    channel
        .metadata
        .as_ref()
        .and_then(|m| m.get("intakeOf"))
        .is_some_and(Value::is_string)
}

fn write_channel_table(
    out: &mut impl Write,
    channels: &[protocol::SerializedChannel],
) -> io::Result<()> {
    let header = format!(
        "{:<24} {:<8} {:<9} {:<24} {}",
        "NAME".bold(),
        "MODE".bold(),
        "MESSAGES".bold(),
        "PRESENCE".bold(),
        "ID".bold()
    );
    let rows = channels.iter().map(|ch| {
        format!(
            "{:<24} {:<8} {:<9} {:<24} {}",
            channel_label(ch),
            ch.mode,
            ch.message_count.unwrap_or(0),
            channel_presence_labels(ch),
            ch.id.dimmed()
        )
    });
    write_lines(out, std::iter::once(header).chain(rows))
}

fn resolve_channel_selector<'a>(
    channels: &'a [protocol::SerializedChannel],
    selector: &str,
) -> error::Result<&'a protocol::SerializedChannel> {
    let selector = selector.trim();
    if selector.is_empty() {
        return Err(CliError::Launch("channel root cannot be empty".into()));
    }
    let mut matches: Vec<_> = channel_exact_route_id(selector)
        .map(|id| channels.iter().filter(|ch| ch.id == id).collect())
        .unwrap_or_default();
    if matches.is_empty()
        && let Some(token) = channel_route_token(selector)
    {
        matches = channels
            .iter()
            .filter(|ch| channel_entity_token(&ch.id) == token)
            .collect();
    }
    if matches.is_empty() {
        let key = route_key::slug(selector);
        matches = channels
            .iter()
            .filter(|ch| {
                ch.id == selector
                    || ch.id.starts_with(selector)
                    || ch.name.as_deref().is_some_and(|n| {
                        let nk = route_key::slug(n);
                        n.eq_ignore_ascii_case(selector)
                            || key == nk
                            || key.starts_with(&format!("{nk}-"))
                    })
            })
            .collect();
    }
    matches.sort_by(|a, b| a.id.cmp(&b.id));
    match matches.as_slice() {
        [ch] => Ok(*ch),
        [] => Err(CliError::Launch(format!(
            "channel root not found: {selector}"
        ))),
        _ => Err(CliError::Launch(format!(
            "channel root is ambiguous: {}",
            matches
                .iter()
                .map(|ch| format!("{} ({})", channel_label(ch), ch.id))
                .collect::<Vec<_>>()
                .join(", ")
        ))),
    }
}

pub async fn resolve_channel_reference(
    hub_url: &str,
    token: &str,
    selector: &str,
) -> error::Result<String> {
    let hub = Hub::new(hub_url, token);
    if let Some(public_id) = route_key::share_short_id(selector, "f") {
        let res: Value = hub
            .get(&format!("/api/share/resolve/channel/{public_id}"))
            .await?;
        return res["target"]["targetId"]
            .as_str()
            .map(str::to_string)
            .ok_or_else(|| CliError::Relay("share resolve response missing targetId".into()));
    }
    if let Some(id) = channel_exact_route_id(selector) {
        return Ok(id);
    }
    if channel_route_token(selector).is_none() {
        return Ok(selector.trim().to_string());
    }
    let response: ChannelsEnvelope = hub.get(HubRoutes::CHANNELS).await?;
    Ok(resolve_channel_selector(&response.channels, selector)?
        .id
        .clone())
}

fn channel_exact_route_id(selector: &str) -> Option<String> {
    route_key::last_segment(selector)?
        .split_once("--")
        .and_then(|(_, id)| non_empty(Some(id)))
        .map(str::to_string)
}

fn channel_route_token(selector: &str) -> Option<String> {
    let seg = route_key::last_segment(selector)?;
    uuid::Uuid::parse_str(seg.trim())
        .is_err()
        .then(|| route_key::key_token(&seg, 'c'))
        .flatten()
}

fn channel_entity_token(channel_id: &str) -> String {
    route_key::entity_token('c', channel_id)
}

pub async fn cmd_spaces(hub_url: &str, token: &str) -> error::Result<()> {
    #[derive(Deserialize)]
    struct SpacesResponse {
        spaces: Vec<protocol::SerializedSpace>,
    }
    let response: SpacesResponse = Hub::new(hub_url, token).get(HubRoutes::SPACES).await?;
    if response.spaces.is_empty() {
        xmatrix_cli_core::stdout::write_stdout_line(format_args!("No spaces available."))?;
        return Ok(());
    }
    let current_user = config::load_session_for_hub(hub_url)
        .await
        .map(|s| s.user.id);
    let header = format!(
        "{:<24} {:<8} {:<24} {}",
        "NAME".bold(),
        "ROLE".bold(),
        "MEMBERS".bold(),
        "ID".bold()
    );
    let rows = response.spaces.iter().map(|s| {
        let role = current_user
            .as_ref()
            .and_then(|uid| {
                s.members
                    .iter()
                    .find(|m| &m.user_id == uid)
                    .map(|m| m.role.as_str())
            })
            .unwrap_or("-");
        format!(
            "{:<24} {:<8} {:<24} {}",
            s.name,
            role,
            s.members.len(),
            s.id.dimmed()
        )
    });
    write_lines(
        &mut io::stdout().lock(),
        std::iter::once(header).chain(rows),
    )?;
    Ok(())
}

async fn space_or_run_space(hub: Hub<'_>, space_id: Option<String>) -> error::Result<String> {
    if let Some(id) = space_id.filter(|v| !v.trim().is_empty()) {
        return xmatrix_cli_core::space_ref::resolve_space_ref(hub.url, hub.token, &id).await;
    }
    let conv = xmatrix_cli_core::run_env::var("XMATRIX_AUTO_JOIN_CHANNEL_ID")
        .ok()
        .filter(|v| !v.trim().is_empty())
        .ok_or_else(|| {
            CliError::Launch(
                "pass <space-id> (outside a Run there is no conversation to resolve it from)"
                    .into(),
            )
        })?;
    let res: Value = hub.get(&channel_path(&conv, "/page-space")).await?;
    res["spaceId"]
        .as_str()
        .map(str::to_string)
        .ok_or_else(|| CliError::Relay("page-space response missing spaceId".into()))
}

fn require_space_name(parts: &[String]) -> error::Result<String> {
    let name = parts.join(" ").trim().to_string();
    if name.is_empty() {
        return Err(CliError::Launch("Space name cannot be empty".into()));
    }
    Ok(name)
}

pub async fn cmd_space(hub_url: &str, token: &str, command: SpaceCommand) -> error::Result<()> {
    let hub = Hub::new(hub_url, token);
    let ok = "✓".green().bold();
    match command {
        SpaceCommand::LaunchTargets { space_id } => {
            let space_id = space_or_run_space(hub, space_id).await?;
            let value: Value = hub.get(&space_path(&space_id, "/launch-targets")).await?;
            xmatrix_cli_core::stdout::write_stdout_line(format_args!(
                "{}",
                serde_json::to_string_pretty(&value)?
            ))?;
        }
        SpaceCommand::Create { name } => {
            let res: Value = hub
                .post(
                    HubRoutes::SPACES,
                    Some(json!({ "name": require_space_name(&name)? })),
                )
                .await?;
            let (sname, sid) = (
                res["space"]["name"].as_str().unwrap_or(""),
                res["space"]["id"].as_str().unwrap_or(""),
            );
            println!("{ok} Created space {sname} ({})", sid.dimmed());
        }
        SpaceCommand::Rename { space_id, name } => {
            hub.patch::<Value>(
                &space_path(&space_id, ""),
                json!({ "name": require_space_name(&name)? }),
            )
            .await?;
            println!("{ok} Renamed space {space_id}");
        }
        SpaceCommand::Delete { space_id } => {
            let res: Value = hub.delete(&space_path(&space_id, ""), None).await?;
            let purge = res["deletion"]["purgeAfter"].as_str().unwrap_or("");
            println!(
                "{ok} Deleted space {space_id}. It is purged after {purge}; until then restore it with: xmatrix space restore {space_id}"
            );
        }
        SpaceCommand::Restore { space_id } => {
            hub.post::<Value>(&space_path(&space_id, "/restore"), None)
                .await?;
            println!("{ok} Restored space {space_id}");
        }
        SpaceCommand::Deletions => {
            let res: Value = hub.get("/api/space-deletions").await?;
            let list = res["deletions"]
                .as_array()
                .map(Vec::as_slice)
                .unwrap_or(&[]);
            if list.is_empty() {
                println!("No deleted spaces can be restored.");
            }
            for d in list {
                println!(
                    "{}  {}  purged after {}",
                    d["spaceId"].as_str().unwrap_or("").dimmed(),
                    d["spaceName"].as_str().unwrap_or(""),
                    d["purgeAfter"].as_str().unwrap_or("")
                );
            }
        }
        SpaceCommand::AddMember {
            space_id,
            user_id,
            role,
            email,
            name,
        } => {
            let role = role.trim().to_ascii_lowercase();
            if !matches!(role.as_str(), "admin" | "member" | "viewer") {
                return Err(CliError::Launch(
                    "member role must be admin, member, or viewer".into(),
                ));
            }
            hub.post::<Value>(
                &space_path(&space_id, "/members"),
                Some(json!({ "userId": user_id, "role": role, "email": email, "name": name })),
            )
            .await?;
            println!("{ok} Updated space member");
        }
        SpaceCommand::RemoveMember { space_id, user_id } => {
            hub.delete::<Value>(
                &space_path(&space_id, &format!("/members/{}", enc(&user_id))),
                None,
            )
            .await?;
            println!("{ok} Removed space member");
        }
    }
    Ok(())
}

async fn write_message_into_pages(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    message: &str,
) -> String {
    use xmatrix_cli_core::page_co_write::{PageCoWriteConnector, PageWritePart, page_write_parts};
    let parts = page_write_parts(message);
    if !parts
        .iter()
        .any(|p| matches!(p, PageWritePart::Write { .. }))
    {
        return message.to_string();
    }
    let conn = PageCoWriteConnector::new(
        hub_url.into(),
        Arc::new(std::sync::RwLock::new(token.into())),
    );
    let mut sent = String::new();
    for part in parts {
        match part {
            PageWritePart::Text(text) => sent.push_str(&text),
            PageWritePart::Write { page, body } => {
                match conn.write_once(channel_id, &page, &body).await {
                    Ok(probs) if probs.is_empty() => {
                        eprintln!("{} Wrote into page {page}", "✓".green().bold());
                        let _ = write!(sent, "(written into page:{page})");
                    }
                    Ok(probs) => {
                        probs
                            .iter()
                            .for_each(|p| eprintln!("{} page {page}: {p}", "⚠".yellow().bold()));
                        let _ = write!(
                            sent,
                            "(not all written into page:{page}: {})",
                            probs.join(" ")
                        );
                    }
                    Err(err) => {
                        eprintln!(
                            "{} Could not write into page {page}: {err}; `xmatrix page edit` writes into a page that takes no live words",
                            "⚠".yellow().bold()
                        );
                        let _ = write!(sent, "(could not write into page:{page})");
                    }
                }
            }
        }
    }
    sent
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PublishedMessage {
    message_id: String,
    channel_id: String,
    #[serde(default)]
    sequence: Option<u64>,
}
#[derive(Deserialize)]
struct SendOperation {
    #[serde(default, rename = "recoveredFromReceipt")]
    recovered_from_receipt: bool,
}
#[derive(Deserialize)]
struct SendResponse {
    message: PublishedMessage,
    #[serde(default, rename = "sendOperation")]
    send_operation: Option<SendOperation>,
    #[serde(default, rename = "mentionsNotLaunched")]
    mentions_not_launched: Vec<String>,
    #[serde(default, rename = "commandRefusals")]
    command_refusals: Vec<String>,
}

struct OutgoingMessage<'a> {
    channel_id: &'a str,
    client_message_id: &'a str,
    body: String,
    final_for: Option<&'a str>,
    reply_to: Option<&'a str>,
    after: Option<&'a str>,
    under: Option<&'a str>,
    wait: bool,
    launch: bool,
    attachments: Vec<Value>,
}

pub const JOURNALED_MESSAGE_PAYLOAD_FIELDS: &[&str] = &[
    "body",
    "clientMessageId",
    "senderAgentId",
    "senderAgentName",
    "senderAgentInstanceId",
    "senderRunId",
    "senderExecutionKey",
    "attachments",
    "finalReplyExecutionId",
    "replyToMessageId",
    "afterMessageId",
    "underMessageId",
    "awaitsResponse",
    "readThroughSequence",
    "launch",
];

fn message_payload(sender: AgentSenderIdentity, msg: OutgoingMessage<'_>) -> Map<String, Value> {
    let mut payload = str_map(&[
        ("body", Some(&msg.body)),
        ("clientMessageId", Some(msg.client_message_id)),
        ("finalReplyExecutionId", msg.final_for),
        ("replyToMessageId", msg.reply_to),
        ("afterMessageId", msg.after),
        ("underMessageId", msg.under),
        ("senderAgentId", sender.agent_id.as_deref()),
        ("senderAgentName", sender.agent_name.as_deref()),
        ("senderAgentInstanceId", sender.instance_id.as_deref()),
        ("senderRunId", sender.run_id.as_deref()),
        ("senderExecutionKey", sender.execution_key.as_deref()),
    ]);
    put_flag(&mut payload, "awaitsResponse", msg.wait);
    put_flag(&mut payload, "launch", msg.launch);
    if !msg.attachments.is_empty() {
        payload.insert("attachments".into(), Value::Array(msg.attachments));
    }
    payload
}

async fn append_message(
    hub_url: &str,
    token: &str,
    sender: AgentSenderIdentity,
    msg: OutgoingMessage<'_>,
) -> std::result::Result<SendResponse, CliError> {
    let has_agent = sender.has_identity();
    let (channel_id, client_id, launch, placed) = (
        msg.channel_id,
        msg.client_message_id,
        msg.launch,
        msg.after.is_some() || msg.under.is_some(),
    );
    let payload = message_payload(sender, msg);
    if has_agent {
        xmatrix_cli_core::presentation_barrier::wait_for_current_presentation().await;
    }
    let url = with_route(
        hub_url,
        &channel_path(
            channel_id,
            if has_agent {
                "/document/append"
            } else {
                "/messages"
            },
        ),
    );
    let res = match http::request_journaled_message::<SendResponse>(
        &url,
        token,
        Value::Object(payload),
        has_agent,
    )
    .await
    {
        Ok(res) => res,
        Err(err)
            if (launch || placed)
                && err
                    .to_string()
                    .contains("Journaled send contains unsupported fields") =>
        {
            let feat = if launch {
                "--launch"
            } else {
                "after:/under: block placement"
            };
            return Err(CliError::Launch(format!(
                "{err}. This machine's xMatrix daemon is too old for {feat}: run `xmatrix update`, then send again."
            )));
        }
        Err(err) => return Err(err),
    };
    if res.message.message_id != client_id || res.message.channel_id != channel_id {
        return Err(CliError::Relay(format!(
            "The send response did not confirm message {client_id} in the requested Channel"
        )));
    }
    Ok(res)
}

fn ensure_agent_identity(sender: &AgentSenderIdentity, action: &str) -> error::Result<()> {
    let has_id = sender.has_identity();
    let in_session = agent_sender_env_value(&["XMATRIX_AGENT_SESSION"]).is_some();
    let in_lineage = !has_id && process_descends_from_persisted_daemon_agent_run();
    if should_refuse_user_attributed_send_without_agent_identity(in_session, in_lineage, has_id) {
        return Err(CliError::Launch(format!(
            "Agent session: refusing to {action} as the launching user — no agent identity was available (expected XMATRIX_AGENT_NAME / XMATRIX_RUN_ID / XMATRIX_EXECUTION_KEY)"
        )));
    }
    Ok(())
}

#[derive(Default)]
pub(crate) struct SendOptions<'a> {
    pub message_parts: &'a [String],
    pub attachment_paths: &'a [PathBuf],
    pub read_stdin: bool,
    pub body_file: Option<&'a Path>,
    pub escape_newlines: bool,
    pub message_id: Option<&'a str>,
    pub final_for: Option<&'a str>,
    pub reply_to: Option<&'a str>,
    pub wait: bool,
    pub launch: bool,
}

pub(crate) async fn cmd_send(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    opts: SendOptions<'_>,
) -> error::Result<()> {
    if let Some(id) = opts.final_for
        && uuid::Uuid::parse_str(id)
            .ok()
            .is_none_or(|u| u.to_string() != id)
    {
        return Err(CliError::Launch(
            "--final-for requires a canonical execution UUID".into(),
        ));
    }
    let client_id = match opts.message_id {
        Some(id) => message_receipt::validated_message_id(id)?.to_string(),
        None => uuid::Uuid::new_v4().to_string(),
    };
    let message = build_send_message_body(
        opts.message_parts,
        opts.read_stdin,
        opts.body_file,
        opts.escape_newlines,
    )
    .await?;
    if message.is_empty() {
        return Err(CliError::Launch(missing_body_message(
            opts.attachment_paths,
        )));
    }
    let attachments = load_channel_file_attachments(opts.attachment_paths)?;
    let channel_id = &resolve_channel_reference(hub_url, token, channel_id).await?;
    let sender = AgentSenderIdentity::from_env();
    ensure_agent_identity(&sender, "send")?;
    if opts.final_for.is_some() && !sender.is_run_session() {
        return Err(CliError::Launch(
            "--final-for requires the authenticated Agent Run session".into(),
        ));
    }
    let body = if sender.has_identity() && opts.message_id.is_none() {
        write_message_into_pages(hub_url, token, channel_id, &message).await
    } else {
        message
    };
    eprintln!("Sending message {client_id}");
    let uploaded =
        upload_channel_file_attachments(hub_url, token, channel_id, &client_id, attachments)
            .await?;
    let res = append_message(
        hub_url,
        token,
        sender,
        OutgoingMessage {
            channel_id,
            client_message_id: &client_id,
            body,
            final_for: opts.final_for,
            reply_to: opts.reply_to,
            after: None,
            under: None,
            wait: opts.wait,
            launch: opts.launch,
            attachments: uploaded_attachment_bindings(&uploaded),
        },
    )
    .await?;

    println!(
        "{} Sent to channel {} ({})",
        "✓".green().bold(),
        channel_id,
        res.message.message_id.dimmed()
    );
    if res
        .send_operation
        .as_ref()
        .is_some_and(|op| op.recovered_from_receipt)
    {
        println!("The existing receipt was recovered.");
    }
    if !res.mentions_not_launched.is_empty() {
        println!(
            "Not started, only mentioned: {}. To start an Agent, send with --launch.",
            res.mentions_not_launched.join(", ")
        );
    }
    if !res.command_refusals.is_empty() {
        return Err(CliError::Launch(command_refusal_message(
            &res.command_refusals,
        )));
    }
    Ok(())
}

fn command_refusal_message(refusals: &[String]) -> String {
    format!(
        "The message was sent, but its command did nothing:\n{}\nAddress an Instance by its \
         number in this Channel, as in `@deepseek:3`, never by its full Instance id, or update \
         collaborators declaratively.",
        refusals
            .iter()
            .map(|r| format!("- {r}"))
            .collect::<Vec<_>>()
            .join("\n")
    )
}

#[derive(Debug)]
pub struct PendingFileAttachment {
    name: String,
    mime_type: String,
    path: PathBuf,
    size: u64,
    content_hash: String,
}

#[derive(Debug)]
struct UploadedMessageAttachment {
    attachment_id: String,
    object_key: String,
    content_hash: String,
    encoded_bytes: u64,
    mime_type: String,
    name: String,
}

pub(crate) fn load_channel_file_attachments(
    paths: &[PathBuf],
) -> error::Result<Vec<PendingFileAttachment>> {
    paths
        .iter()
        .map(|path| {
            let meta = std::fs::metadata(path)
                .map_err(|e| CliError::Launch(format!("Cannot read {}: {e}", path.display())))?;
            if !meta.is_file() {
                return Err(CliError::Launch(format!(
                    "{} is not a file",
                    path.display()
                )));
            }
            if meta.len() == 0 || meta.len() > CHANNEL_FILE_ATTACHMENT_MAX_BYTES {
                return Err(CliError::Launch(format!(
                    "{} must be between 1 byte and {} GiB",
                    path.display(),
                    CHANNEL_FILE_ATTACHMENT_MAX_BYTES >> 30
                )));
            }
            let (content_hash, size) = xmatrix_cli_core::private_upload::sha256_file(path)
                .map_err(|e| CliError::Launch(format!("Cannot read {}: {e}", path.display())))?;
            let name = path
                .file_name()
                .and_then(|v| v.to_str())
                .unwrap_or("attachment")
                .chars()
                .take(120)
                .collect();
            Ok(PendingFileAttachment {
                name,
                mime_type: xmatrix_cli_core::media_types::media_type_for_path(path).into(),
                path: path.clone(),
                size,
                content_hash,
            })
        })
        .collect()
}

#[doc(hidden)]
pub fn load_channel_image_attachments(
    paths: &[PathBuf],
) -> error::Result<Vec<PendingFileAttachment>> {
    load_channel_file_attachments(paths)
}

fn attachment_visibility_scope_id(
    channel_id: &str,
    mode: Option<&str>,
    space_id: Option<&str>,
) -> error::Result<String> {
    match mode {
        Some("closed") | None => Ok(format!("channel:{channel_id}")),
        Some(_) => space_id
            .map(|id| format!("space:{id}"))
            .ok_or_else(|| CliError::Launch("Channel response omitted its Space identity".into())),
    }
}

async fn upload_channel_file_attachments(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    message_id: &str,
    attachments: Vec<PendingFileAttachment>,
) -> error::Result<Vec<UploadedMessageAttachment>> {
    if attachments.is_empty() {
        return Ok(Vec::new());
    }
    let listed: ChannelsEnvelope = Hub::new(hub_url, token)
        .get(&read_context::channel_family_route(channel_id))
        .await?;
    let ch = listed.channels.into_iter().find(|c| c.id == channel_id);
    let scope = attachment_visibility_scope_id(
        channel_id,
        ch.as_ref().map(|c| c.mode.as_str()),
        ch.as_ref().and_then(|c| c.space_id.as_deref()),
    )?;
    let mut uploaded: Vec<UploadedMessageAttachment> = Vec::with_capacity(attachments.len());
    for att in attachments {
        let ref_id = uuid::Uuid::new_v4().to_string();
        let attachment_id = xmatrix_cli_core::private_upload::upload(
            hub_url,
            token,
            xmatrix_cli_core::private_upload::PrivateFile {
                scope: &scope,
                owner_kind: "message_attachment",
                owner_id: message_id,
                ref_id: &ref_id,
                content_hash: &att.content_hash,
                mime_type: &att.mime_type,
                path: &att.path,
                size: att.size,
            },
        )
        .await?;
        if uploaded
            .iter()
            .any(|item| item.attachment_id == attachment_id)
        {
            continue;
        }
        uploaded.push(UploadedMessageAttachment {
            attachment_id,
            object_key: format!("objects/{}", att.content_hash),
            content_hash: att.content_hash,
            encoded_bytes: att.size,
            mime_type: att.mime_type,
            name: att.name,
        });
    }
    Ok(uploaded)
}

fn uploaded_attachment_bindings(uploaded: &[UploadedMessageAttachment]) -> Vec<Value> {
    uploaded
        .iter()
        .map(|a| {
            json!({
                "attachmentId": a.attachment_id, "objectKey": a.object_key, "contentHash": a.content_hash,
                "encodedBytes": a.encoded_bytes, "mimeType": a.mime_type, "name": a.name,
            })
        })
        .collect()
}

pub fn agent_sender_env_value(names: &[&str]) -> Option<String> {
    names.iter().find_map(|name| {
        xmatrix_cli_core::run_env::var(name)
            .ok()
            .and_then(|v| non_empty(Some(&v)).map(str::to_string))
    })
}

struct AgentSenderIdentity {
    agent_name: Option<String>,
    agent_id: Option<String>,
    instance_id: Option<String>,
    run_id: Option<String>,
    execution_key: Option<String>,
}

impl AgentSenderIdentity {
    fn from_env() -> Self {
        Self {
            agent_name: agent_sender_env_value(&[
                "XMATRIX_AGENT_NAME",
                "XMATRIX_AGENT_NAME_OVERRIDE",
            ]),
            agent_id: agent_sender_env_value(&[
                "XMATRIX_AGENT_ID",
                "XMATRIX_AGENT_IDENTITY_ID_OVERRIDE",
            ]),
            instance_id: agent_sender_env_value(&["XMATRIX_AGENT_INSTANCE_ID"]),
            run_id: agent_sender_env_value(&["XMATRIX_RUN_ID"]),
            execution_key: xmatrix_cli_core::access::run_execution_key(),
        }
    }

    fn is_run_session(&self) -> bool {
        self.run_id.is_some() && self.execution_key.is_some() && self.instance_id.is_some()
    }

    fn has_identity(&self) -> bool {
        [
            &self.agent_name,
            &self.agent_id,
            &self.instance_id,
            &self.run_id,
            &self.execution_key,
        ]
        .into_iter()
        .any(Option::is_some)
    }
}

fn should_refuse_user_attributed_send_without_agent_identity(
    in_agent_session_env: bool,
    in_daemon_agent_lineage: bool,
    has_agent_sender_identity: bool,
) -> bool {
    !has_agent_sender_identity && (in_agent_session_env || in_daemon_agent_lineage)
}

pub fn running_inside_agent_execution_context() -> bool {
    is_agent_execution_context(
        agent_sender_env_value(&["XMATRIX_AGENT_SESSION"]).is_some(),
        AgentSenderIdentity::from_env().has_identity(),
        process_descends_from_persisted_daemon_agent_run(),
    )
}

fn is_agent_execution_context(in_session: bool, has_identity: bool, in_lineage: bool) -> bool {
    in_session || has_identity || in_lineage
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PersistedDaemonRunForSendGuard {
    pid: u32,
    #[serde(default)]
    run_id: Option<String>,
    #[serde(default)]
    execution_key: Option<String>,
    #[serde(default)]
    status_file_path: Option<PathBuf>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct DaemonRunStatusForSendGuard {
    pid: u32,
    updated_at_millis: u64,
}

fn process_descends_from_persisted_daemon_agent_run() -> bool {
    #[cfg(windows)]
    {
        persisted_daemon_agent_run_ancestor_pid().is_some()
            || persisted_daemon_agent_run_pids()
                .into_iter()
                .any(xmatrix_process_tree::current_process_in_run_job)
    }
    #[cfg(not(windows))]
    {
        persisted_daemon_agent_run_ancestor_pid().is_some()
    }
}

pub fn persisted_daemon_agent_run_ancestor_pid() -> Option<u32> {
    let tracked = persisted_daemon_agent_run_pids();
    if tracked.is_empty() {
        return None;
    }
    #[cfg(windows)]
    {
        xmatrix_process_tree::parent_process_ids()
            .and_then(|parents| {
                tracked_ancestor_pid(std::process::id(), &tracked, |pid| {
                    parents.get(&pid).copied()
                })
            })
            .or_else(|| {
                run_job_owner_pid(&tracked, xmatrix_process_tree::current_process_in_run_job)
            })
    }
    #[cfg(not(windows))]
    tracked_ancestor_pid(std::process::id(), &tracked, parent_process_id)
}

#[cfg(any(windows, test))]
fn run_job_owner_pid(tracked: &HashSet<u32>, in_job: impl Fn(u32) -> bool) -> Option<u32> {
    let mut owners = tracked.iter().copied().filter(|pid| in_job(*pid));
    let owner = owners.next()?;
    owners.next().is_none().then_some(owner)
}

fn persisted_daemon_agent_run_pids() -> HashSet<u32> {
    const MAX_AGE_MS: u64 = 7 * 24 * 60 * 60 * 1000;
    let now_ms = config::unix_now_secs().saturating_mul(1000);
    let mut runs: Vec<PersistedDaemonRunForSendGuard> =
        std::fs::read_to_string(config::config_dir().join("daemon-run-registry.json"))
            .ok()
            .and_then(|raw| serde_json::from_str(&raw).ok())
            .unwrap_or_default();
    let dir = config::daemon_run_log_dir();
    runs.extend(
        config::daemon_run_sidecar_paths(&dir)
            .filter_map(|p| serde_json::from_str(&std::fs::read_to_string(p).ok()?).ok()),
    );
    runs.into_iter()
        .filter(|r| {
            (r.run_id.is_some() || r.execution_key.is_some())
                && r.status_file_path
                    .as_deref()
                    .and_then(|p| std::fs::read_to_string(p).ok())
                    .and_then(|raw| serde_json::from_str::<DaemonRunStatusForSendGuard>(&raw).ok())
                    .is_some_and(|m| {
                        m.pid == r.pid && now_ms.saturating_sub(m.updated_at_millis) <= MAX_AGE_MS
                    })
        })
        .map(|r| r.pid)
        .collect()
}

fn tracked_ancestor_pid(
    current: u32,
    tracked: &HashSet<u32>,
    mut parent_of: impl FnMut(u32) -> Option<u32>,
) -> Option<u32> {
    if tracked.contains(&current) {
        return Some(current);
    }
    let (mut seen, mut pid) = (HashSet::new(), current);
    for _ in 0..64 {
        if !seen.insert(pid) {
            return None;
        }
        let parent = parent_of(pid)?;
        if parent == 0 || parent == pid {
            return None;
        }
        if tracked.contains(&parent) {
            return Some(parent);
        }
        pid = parent;
    }
    None
}

#[cfg(unix)]
fn parent_process_id(pid: u32) -> Option<u32> {
    let out = std::process::Command::new("ps")
        .args(["-o", "ppid=", "-p", &pid.to_string()])
        .output()
        .ok()?;
    out.status
        .success()
        .then(|| String::from_utf8_lossy(&out.stdout).trim().parse().ok())?
}

#[cfg(all(not(unix), not(windows)))]
fn parent_process_id(_pid: u32) -> Option<u32> {
    None
}

pub async fn cmd_channel(hub_url: &str, token: &str, command: ChannelCommand) -> error::Result<()> {
    let hub = Hub::new(hub_url, token);
    match command {
        ChannelCommand::Create {
            space,
            mode,
            summary,
            channel_name,
        } => {
            if let Some(summary) = &summary {
                text_input::ensure_text_intact(
                    "channel topic",
                    summary,
                    TextSource::Argument,
                    TextRoutes::default(),
                )?;
            }
            text_input::ensure_text_intact(
                "channel name",
                &channel_name.join(" "),
                TextSource::Argument,
                TextRoutes::default(),
            )?;
            cmd_channel_create(hub_url, token, space, mode, summary, channel_name).await
        }
        ChannelCommand::Subscribe {
            channel_id,
            pull_request,
            wait,
            timeout,
            under,
            after,
        } => {
            let cid = hub.resolve_channel(&channel_id).await?;
            if !wait {
                return cmd_channel_subscribe(
                    hub_url,
                    token,
                    &cid,
                    &pull_request,
                    under.as_deref(),
                    after.as_deref(),
                )
                .await
                .map(|_| ());
            }
            let tok = token.to_string();
            subscription_wait::cmd_channel_subscribe_wait(
                hub_url,
                || std::future::ready(Ok(tok.clone())),
                &cid,
                &pull_request,
                std::time::Duration::from_secs(timeout.max(1) * 60),
                under.as_deref(),
                after.as_deref(),
            )
            .await
        }
        ChannelCommand::Unsubscribe {
            channel_id,
            target,
            id,
            provider,
            kind,
        } => {
            let cid = hub.resolve_channel(&channel_id).await?;
            let (route, payload) = unsubscribe_request(
                &cid,
                target.as_deref(),
                id.as_deref(),
                provider.as_deref(),
                kind.as_deref(),
            )?;
            let ans: Value = hub.delete(&route, payload).await?;
            let label = non_empty(ans["source"].as_str())
                .or(target.as_deref())
                .or(id.as_deref())
                .unwrap_or("subscription");
            if ans["removed"] == true {
                let warn = non_empty(ans["warning"].as_str())
                    .map(|w| format!(" (warning: {w})"))
                    .unwrap_or_default();
                println!("{} Unsubscribed from {label}{warn}", "✓".green().bold());
            } else {
                println!("Not subscribed to {label} in this channel.");
            }
            Ok(())
        }
        ChannelCommand::Subscriptions { channel_id, json } => {
            let cid = hub.resolve_channel(&channel_id).await?;
            let res: Value = hub.get(&channel_path(&cid, "/subscriptions")).await?;
            if json {
                return print_json(&res);
            }
            let items = res["subscriptions"]
                .as_array()
                .map(Vec::as_slice)
                .unwrap_or(&[]);
            if items.is_empty() {
                println!("No subscriptions in this channel.");
                return Ok(());
            }
            for item in items {
                let (src, kind, id) = (
                    item["source"].as_str().unwrap_or(""),
                    item["kind"].as_str().unwrap_or(""),
                    item["id"].as_str().unwrap_or(""),
                );
                let feats: Vec<_> = item["features"]
                    .as_array()
                    .into_iter()
                    .flatten()
                    .filter_map(Value::as_str)
                    .filter(|f| !f.starts_with("subscriber:") && !f.starts_with("anchor:"))
                    .collect();
                if feats.is_empty() {
                    println!("{src}  [{kind}]  id={id}");
                } else {
                    println!("{src}  [{kind}]  ({})  id={id}", feats.join(", "));
                }
            }
            Ok(())
        }
        ChannelCommand::MetadataHistory {
            channel_id,
            before_revision,
            revision,
            limit,
        } => {
            let (_, base) = hub.channel_route(&channel_id, "/metadata-history").await?;
            let (lim, before, rev) = (
                limit.to_string(),
                before_revision.map(|n| n.to_string()),
                revision.map(|n| n.to_string()),
            );
            let route = with_query(
                &base,
                &[
                    ("limit", Some(&lim)),
                    ("beforeRevision", before.as_deref()),
                    ("revision", rev.as_deref()),
                ],
            );
            print_json(&hub.get::<Value>(&route).await?)
        }
        ChannelCommand::MetadataRestore {
            channel_id,
            revision,
            expected_revision,
        } => {
            let (_, route) = hub.channel_route(&channel_id, "/metadata-restore").await?;
            print_json(
                &hub.post::<Value>(
                    &route,
                    Some(json!({ "revision": revision, "expectedRevision": expected_revision })),
                )
                .await?,
            )
        }
        ChannelCommand::Move {
            channel_id,
            space,
            proposal,
            ack,
            source_space,
        } => {
            if let Some(role) = ack {
                if running_inside_agent_execution_context() {
                    return Err(CliError::Auth("Agents cannot acknowledge transfers. Ask human admins to confirm outbound/inbound in Web.".into()));
                }
                let route = space_path(
                    source_space.as_deref().unwrap_or_default(),
                    &format!(
                        "/channel-transfers/{}/ack",
                        enc(proposal.as_deref().unwrap_or_default())
                    ),
                );
                return print_json(
                    &hub.post::<Value>(&route, Some(json!({ "role": role })))
                        .await?,
                );
            }
            let (_, route) = hub
                .channel_route(&channel_id, "/transfer-proposals")
                .await?;
            print_json(
                &hub.post::<Value>(
                    &route,
                    Some(json!({ "spaceId": space.unwrap_or_default() })),
                )
                .await?,
            )?;
            println!(
                "Proposal created. Human admins must separately confirm outbound and inbound in Web or with --proposal <id> --source-space <id> --ack <role>. Agents must stop here."
            );
            Ok(())
        }
        ChannelCommand::Visibility { channel_id, state } => {
            let cid = hub.resolve_channel(&channel_id).await?;
            let (mode, label) = match state {
                ChannelVisibilityState::Public => ("open", "public"),
                ChannelVisibilityState::Private => ("closed", "private"),
            };
            let res: ChannelEnvelope = hub
                .patch(&channel_path(&cid, ""), json!({ "mode": mode }))
                .await?;
            println!(
                "{} Changed channel {} visibility to {label}",
                "✓".green().bold(),
                res.channel.id.dimmed()
            );
            Ok(())
        }
        ChannelCommand::Worktree { channel_id, state } => {
            let cid = hub.resolve_channel(&channel_id).await?;
            let (mode, label) = match state {
                WorktreeState::On => ("isolated", "isolated"),
                WorktreeState::Off => ("disabled", "disabled"),
                WorktreeState::Inherit => ("inherit-parent", "inheriting the parent channel"),
            };
            let res: ChannelEnvelope = hub
                .patch(
                    &protocol::channel_worktree_route(&cid),
                    json!({ "mode": mode }),
                )
                .await?;
            println!(
                "{} Worktree mode {label} for {} ({})",
                "✓".green().bold(),
                channel_label(&res.channel),
                res.channel.id.dimmed()
            );
            Ok(())
        }
        ChannelCommand::History {
            channel_id,
            limit,
            order,
        } => {
            cmd_channel_history(
                hub_url,
                token,
                &hub.resolve_channel(&channel_id).await?,
                limit.map(|n| n as usize),
                order,
            )
            .await
        }
        ChannelCommand::Chat { channel_id, limit } => {
            cmd_channel_chat(
                hub_url,
                token,
                &hub.resolve_channel(&channel_id).await?,
                limit,
            )
            .await
        }
        ChannelCommand::Doc { command } => cmd_channel_doc(hub_url, token, command).await,
        ChannelCommand::Comment { command } => {
            cmd_channel_inline_comment(hub_url, token, command).await
        }
    }
}

const SEND_TEXT_ROUTES: TextRoutes<'static> = TextRoutes {
    stdin: true,
    file_flag: Some("--file"),
};

fn missing_body_message(attachment_paths: &[PathBuf]) -> String {
    match attachment_paths.first() {
        None => "A message needs a body: pass it as arguments, on --stdin, or with --file <path>."
            .into(),
        Some(first) => {
            let p = first.display();
            format!(
                "Nothing was sent: the message has no body, and --attachment only attaches a file. If {p} holds the reply, send its text with `--file {p}`. To attach it, add a body that says what it is."
            )
        }
    }
}

async fn build_send_message_body(
    message_parts: &[String],
    read_stdin: bool,
    body_file: Option<&Path>,
    escape_newlines: bool,
) -> error::Result<String> {
    let args = message_parts.join(" ");
    text_input::ensure_text_intact("message", &args, TextSource::Argument, SEND_TEXT_ROUTES)?;
    let mut message = if let Some(path) = body_file {
        if read_stdin || !args.trim().is_empty() {
            let p = path.display();
            return Err(CliError::Launch(format!(
                "Nothing was sent: --file reads the message body from {p}, and this send already has a body. To attach {p} to that body, use `--attachment {p}`."
            )));
        }
        let text = text_input::read_text_file(path)?;
        text_input::ensure_text_intact("message", &text, TextSource::File, SEND_TEXT_ROUTES)?;
        text
    } else if read_stdin {
        let mut bytes = Vec::new();
        tokio::io::stdin().read_to_end(&mut bytes).await?;
        let input = text_input::decode_utf8_input(bytes, "stdin")?;
        text_input::ensure_text_intact("message", &input, TextSource::Stdin, SEND_TEXT_ROUTES)?;
        if message_parts.is_empty() {
            input
        } else if input.trim().is_empty() {
            args
        } else {
            format!("{args}\n{input}")
        }
    } else {
        args
    };
    if escape_newlines {
        message = decode_send_newline_escapes(&message);
    }
    Ok(message.trim().to_string())
}

fn decode_send_newline_escapes(input: &str) -> String {
    input
        .replace("\\r\\n", "\n")
        .replace("\\n", "\n")
        .replace("\\r", "\n")
}

async fn cmd_channel_create(
    hub_url: &str,
    token: &str,
    space_id: Option<String>,
    mode: String,
    summary: Option<String>,
    channel_name: Vec<String>,
) -> error::Result<()> {
    let mode = mode.trim().to_ascii_lowercase();
    if mode != "open" && mode != "closed" {
        return Err(CliError::Launch(
            "channel mode must be open or closed".into(),
        ));
    }
    ensure_agent_identity(&AgentSenderIdentity::from_env(), "create a channel")?;
    let res: ChannelEnvelope = Hub::new(hub_url, token)
        .post(
            HubRoutes::CHANNELS,
            Some(channel_create_body(
                channel_name.join(" ").trim(),
                space_id.as_deref(),
                summary.as_deref(),
                &mode,
            )),
        )
        .await?;
    println!(
        "{} Created channel {} ({})",
        "✓".green().bold(),
        channel_label(&res.channel),
        res.channel.id.dimmed()
    );
    Ok(())
}

fn channel_create_body(
    name: &str,
    space_id: Option<&str>,
    topic: Option<&str>,
    mode: &str,
) -> Value {
    let mut body = if name.is_empty() {
        json!({ "name": "New conversation", "mode": mode, "metadata": { "createdBy": "cli", "autoName": true } })
    } else {
        json!({ "name": name, "mode": mode, "metadata": { "createdBy": "cli" } })
    };
    if let Some(obj) = body.as_object_mut() {
        put_opt_str(obj, "spaceId", non_empty(space_id));
        put_opt_str(obj, "topic", non_empty(topic));
    }
    body
}

pub(crate) enum Subscribed {
    Pending,
    Completed(String),
}

pub(crate) async fn cmd_channel_subscribe(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    pull_request: &str,
    under: Option<&str>,
    after: Option<&str>,
) -> error::Result<Subscribed> {
    let (kind, suffix, payload) = subscribe_request(pull_request, under, after);
    let ans: Value = Hub::new(hub_url, token)
        .post(&channel_path(channel_id, suffix), Some(payload))
        .await?;
    let note = format_subscription_placement_note(&ans);
    match kind {
        SubscribeKind::SpacePages | SubscribeKind::SpaceFlows => {
            let (label, desc) = if kind == SubscribeKind::SpacePages {
                ("Space Pages", "open Memory Page summary and result updates")
            } else {
                ("Space Flows", "open Flow creations and summary updates")
            };
            println!(
                "{} Subscribed to {label}{note}: {desc} in this Space arrive in real time",
                "✓".green().bold()
            );
            Ok(Subscribed::Pending)
        }
        SubscribeKind::WorkflowRun => {
            let title = non_empty(ans["name"].as_str())
                .map(|t| format!(" ({t})"))
                .unwrap_or_default();
            let name = format!(
                "{} run {}{title}",
                ans["repository"].as_str().unwrap_or_default(),
                ans["runId"]
            );
            match ans["subscription"].as_str() {
                Some("subscribed") => {
                    println!(
                        "{} Subscribed to {name}{note}: its verdict arrives in this conversation when it completes",
                        "✓".green().bold()
                    );
                    Ok(Subscribed::Pending)
                }
                Some("completed") => {
                    let c = ans["conclusion"]
                        .as_str()
                        .unwrap_or("completed")
                        .to_string();
                    println!("{name} already completed: {c}. Nothing to wait for.");
                    Ok(Subscribed::Completed(c))
                }
                _ => Err(CliError::Launch(format!(
                    "This Space's GitHub connection does not reach {name}, so its verdict will not arrive in this conversation."
                ))),
            }
        }
        SubscribeKind::PullRequest => {
            let name = format!(
                "{}#{}",
                ans["repository"].as_str().unwrap_or_default(),
                ans["number"]
            );
            match ans["subscription"].as_str() {
                Some("subscribed") => {
                    println!(
                        "{} Subscribed to {name}{note}: its CI verdict, reviews, comments and merge arrive in this conversation",
                        "✓".green().bold()
                    );
                    Ok(Subscribed::Pending)
                }
                Some("closed") => Err(CliError::Launch(format!(
                    "{name} is closed, so it reports nothing more and is not subscribed."
                ))),
                _ => Err(CliError::Launch(format!(
                    "This Space's GitHub connection does not reach {name}, so nothing about it will arrive in this conversation. Watch it yourself."
                ))),
            }
        }
    }
}

pub async fn load_full_channel_history(
    hub_url: &str,
    token: &str,
    channel_id: &str,
) -> error::Result<Vec<protocol::ChannelMessage>> {
    load_channel_history_bounded(hub_url, token, channel_id, None, false).await
}

fn should_use_daemon_history_cache(limit: Option<usize>) -> bool {
    limit.is_none_or(|n| n > CHANNEL_HISTORY_PAGE_SIZE)
}

async fn load_channel_history_bounded(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    limit: Option<usize>,
    skip_work_activity: bool,
) -> error::Result<Vec<protocol::ChannelMessage>> {
    if should_use_daemon_history_cache(limit)
        && let Some((mut messages, repairs, unreadable)) =
            daemon_cached_channel_history(channel_id, token).await
    {
        report_repaired_history(hub_url, &repairs, unreadable).await;
        sort_channel_history(&mut messages);
        if skip_work_activity {
            messages.retain(|m| !protocol::is_work_activity(m.metadata.as_ref()));
        }
        if let Some(n) = limit
            && messages.len() > n
        {
            messages.drain(..messages.len() - n);
        }
        return Ok(messages);
    }
    load_hub_channel_history_pages(hub_url, token, channel_id, limit, false, skip_work_activity)
        .await
}

#[derive(PartialEq, Eq)]
enum ChannelHistoryCursor {
    Sequence(u64),
    Position(String, String),
}

async fn load_hub_channel_history_pages(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    limit: Option<usize>,
    by_position: bool,
    skip_work_activity: bool,
) -> error::Result<Vec<protocol::ChannelMessage>> {
    let hub = Hub::new(hub_url, token);
    let base = channel_path(channel_id, "/history");
    let (mut cursor, mut pages, mut seen, mut collected) = (
        None::<ChannelHistoryCursor>,
        Vec::new(),
        HashSet::new(),
        0usize,
    );
    let (mut repairs, mut unreadable_rows, mut first_unreadable) =
        (Vec::new(), 0usize, None::<String>);

    loop {
        let lim = limit
            .map_or(CHANNEL_HISTORY_PAGE_SIZE, |n| {
                n.saturating_sub(collected)
                    .clamp(1, CHANNEL_HISTORY_PAGE_SIZE)
            })
            .to_string();
        let seq = match &cursor {
            Some(ChannelHistoryCursor::Sequence(s)) => Some(s.to_string()),
            _ => None,
        };
        let (pos, mid) = match &cursor {
            Some(ChannelHistoryCursor::Position(p, id)) => (Some(p.as_str()), Some(id.as_str())),
            _ => (None, None),
        };
        let route = with_query(
            &base,
            &[
                ("order", by_position.then_some("position")),
                ("limit", Some(&lim)),
                ("beforeSequence", seq.as_deref()),
                ("beforePosition", pos),
                ("beforeMessageId", mid),
            ],
        );

        let res: ChannelHistoryResponse = hub.get(&route).await?;
        if res.messages.is_empty() {
            if !by_position && res.has_more {
                return Err(CliError::Relay(
                    "Channel history reported another page without messages".into(),
                ));
            }
            break;
        }
        let (page, page_repairs, unreadable) =
            wire_compat::decode_rows_tolerant::<protocol::ChannelMessage>(&res.messages);
        repairs.extend(page_repairs);
        unreadable_rows += unreadable.len();
        first_unreadable = first_unreadable.or_else(|| unreadable.into_iter().next());
        if page.is_empty() {
            if !by_position {
                return Err(CliError::Relay(format!(
                    "Channel history page could not be read by this xMatrix CLI: {}",
                    first_unreadable.unwrap_or_else(|| "unknown payload shape".into())
                )));
            }
            break;
        }
        let next = if by_position {
            res.has_more
                .then(|| {
                    page.first().and_then(|m| {
                        m.position
                            .clone()
                            .map(|p| ChannelHistoryCursor::Position(p, m.message_id.clone()))
                    })
                })
                .flatten()
        } else {
            next_history_before_sequence(&page, res.has_more)?.map(ChannelHistoryCursor::Sequence)
        };
        let deduped: Vec<_> = page
            .into_iter()
            .filter(|m| {
                seen.insert(m.message_id.clone())
                    && (!skip_work_activity || !protocol::is_work_activity(m.metadata.as_ref()))
            })
            .collect();
        collected += deduped.len();
        pages.push(deduped);
        if limit.is_some_and(|n| collected >= n) {
            break;
        }
        let Some(next) = next else { break };
        if cursor.as_ref() == Some(&next) {
            if !by_position {
                return Err(CliError::Relay(
                    "Channel history pagination did not advance its sequence cursor".into(),
                ));
            }
            break;
        }
        cursor = Some(next);
    }

    report_repaired_history(hub_url, &repairs, unreadable_rows).await;
    if by_position {
        pages.reverse();
    }
    let mut messages: Vec<_> = pages.into_iter().flatten().collect();
    if !by_position {
        sort_channel_history(&mut messages);
    }
    if let Some(n) = limit
        && messages.len() > n
    {
        messages.drain(..messages.len() - n);
    }
    Ok(messages)
}

async fn report_repaired_history(
    hub_url: &str,
    repairs: &[wire_compat::WireRepair],
    unreadable_rows: usize,
) {
    let summary = wire_compat::repair_summary(repairs);
    if summary.is_empty() && unreadable_rows == 0 {
        return;
    }
    let policy = http::request_json::<Value>(
        &with_route(hub_url, protocol::CLIENT_COMPATIBILITY_PATH),
        "GET",
        None,
        None,
    )
    .await
    .ok();
    if let Some(report) =
        wire_compat::compatibility_report(&summary, unreadable_rows, policy.as_ref())
    {
        eprintln!("{report}");
    }
}

fn sort_channel_history(messages: &mut [protocol::ChannelMessage]) {
    messages.sort_by(|a, b| {
        a.sent_at
            .cmp(&b.sent_at)
            .then_with(|| a.message_id.cmp(&b.message_id))
    });
}

async fn daemon_cached_channel_history(
    channel_id: &str,
    token: &str,
) -> Option<(
    Vec<protocol::ChannelMessage>,
    Vec<wire_compat::WireRepair>,
    usize,
)> {
    let url = xmatrix_cli_core::run_env::var("XMATRIX_DAEMON_REQUEST_URL").ok()?;
    let cap = xmatrix_cli_core::run_env::var("XMATRIX_DAEMON_REQUEST_CAPABILITY").ok()?;
    let (url, cap) = (non_empty(Some(&url))?, non_empty(Some(&cap))?);
    if !matches!(
        reqwest::Url::parse(url).ok()?.host_str(),
        Some("127.0.0.1" | "localhost" | "[::1]")
    ) {
        return None;
    }
    let res = reqwest::Client::new()
        .post(format!(
            "{}/request/channel-history",
            url.trim_end_matches('/')
        ))
        .header("x-xmatrix-request-capability", cap)
        .json(&json!({ "channelId": channel_id, "runToken": token }))
        .timeout(std::time::Duration::from_secs(180))
        .send()
        .await
        .ok()?;
    if !res.status().is_success() {
        return None;
    }
    let body: ChannelHistoryResponse = res.json().await.ok()?;
    let (msgs, repairs, unreadable) =
        wire_compat::decode_rows_tolerant::<protocol::ChannelMessage>(&body.messages);
    (!msgs.is_empty()).then_some((msgs, repairs, unreadable.len()))
}

async fn cmd_channel_history(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    limit: Option<usize>,
    order: Option<ChannelHistoryOrder>,
) -> error::Result<()> {
    let hist = async {
        if order == Some(ChannelHistoryOrder::Position) {
            load_hub_channel_history_pages(hub_url, token, channel_id, limit, true, true).await
        } else {
            load_channel_history_bounded(hub_url, token, channel_id, limit, true).await
        }
    };
    let (msgs_res, ctx_res) =
        join(hist, load_channel_read_context(hub_url, token, channel_id)).await;
    let messages = msgs_res?;
    let mut out = io::stdout();
    let threads = match ctx_res {
        Ok(ctx) => {
            if !write_history_chunk(&mut out, format_args!("{}\n", ctx.text))? {
                return Ok(());
            }
            ctx.threads
        }
        Err(err) => {
            eprintln!("Channel context unavailable: {err}");
            Vec::new()
        }
    };
    if messages.is_empty() {
        write_history_chunk(
            &mut out,
            format_args!("No messages found for channel {channel_id}.\n"),
        )?;
        return Ok(());
    }
    let local_images = materialize_history_image_attachments(hub_url, token, &messages).await;
    let now = xmatrix_cli_core::instant::now_utc_rfc3339();
    for msg in messages
        .iter()
        .filter(|m| !protocol::is_work_activity(m.metadata.as_ref()))
    {
        let text =
            format_history_message_with_local_images(msg, &local_images, now.as_deref(), &threads);
        if !write_history_chunk(&mut out, format_args!("{text}"))? {
            break;
        }
    }
    Ok(())
}

fn next_history_before_sequence(
    messages: &[protocol::ChannelMessage],
    has_more: bool,
) -> error::Result<Option<u64>> {
    if !has_more {
        return Ok(None);
    }
    messages
        .iter()
        .filter_map(|m| m.sequence.filter(|&seq| seq > 0))
        .min()
        .map(Some)
        .ok_or_else(|| {
            CliError::Relay(
                "Channel history reported another page without a positive sequence cursor".into(),
            )
        })
}

fn print_channel_chat_messages(
    seen: &mut HashSet<String>,
    last_sequence: &mut u64,
    mut messages: Vec<protocol::ChannelMessage>,
) -> usize {
    messages.sort_by(protocol::compare_channel_messages);
    let mut printed = 0usize;
    for msg in messages {
        if !seen.insert(msg.message_id.clone()) {
            continue;
        }
        if let Some(seq) = msg.sequence {
            *last_sequence = (*last_sequence).max(seq);
        }
        if !protocol::is_work_activity(msg.metadata.as_ref()) {
            print!("{}", format_history_message(&msg));
        }
        printed += 1;
    }
    printed
}

pub async fn resolve_channel_sequence(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    sequence: u64,
) -> error::Result<Option<String>> {
    let Some(after) = sequence.checked_sub(1) else {
        return Ok(None);
    };
    let rows = fetch_channel_chat_history(hub_url, token, channel_id, 1, Some(after)).await?;
    Ok(rows
        .into_iter()
        .find(|r| {
            r.channel_id == channel_id
                && r.sequence == Some(sequence)
                && r.recalled_at.is_none()
                && r.deleted_at.is_none()
        })
        .map(|r| r.message_id))
}

pub async fn fetch_recent_channel_messages(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    limit: u32,
) -> error::Result<Vec<protocol::ChannelMessage>> {
    let resolved = resolve_channel_reference(hub_url, token, channel_id).await?;
    fetch_channel_chat_history(hub_url, token, &resolved, limit, None).await
}

pub(crate) async fn fetch_channel_chat_history(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    limit: u32,
    after_sequence: Option<u64>,
) -> error::Result<Vec<protocol::ChannelMessage>> {
    let (lim, after) = (
        limit.clamp(1, 500).to_string(),
        after_sequence.map(|s| s.to_string()),
    );
    let route = with_query(
        &channel_path(channel_id, "/history"),
        &[("limit", Some(&lim)), ("afterSequence", after.as_deref())],
    );
    let res: ChannelHistoryResponse = Hub::new(hub_url, token).get(&route).await?;
    Ok(wire_compat::decode_rows_tolerant::<protocol::ChannelMessage>(&res.messages).0)
}

async fn cmd_channel_chat(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    limit: u32,
) -> error::Result<()> {
    let limit = limit.clamp(1, 500);
    let (mut seen, mut last_seq) = (HashSet::new(), 0u64);
    let owner = config::load_session_for_hub(hub_url)
        .await
        .map(|s| s.user.id)
        .unwrap_or_default();
    let mut human = HumanConnectionClient::connect_with_owner(
        hub_url,
        token.into(),
        "xmatrix-cli-chat".into(),
        &owner,
    )
    .await?;
    human.focus_channel(Some(channel_id.into()))?;
    print_channel_chat_messages(
        &mut seen,
        &mut last_seq,
        fetch_channel_chat_history(hub_url, token, channel_id, limit, None).await?,
    );
    println!(
        "{} Opening Human chat {}. Commands: /refresh, /history, /help, /quit",
        "●".green().bold(),
        channel_id.dimmed()
    );
    let mut lines = BufReader::new(tokio::io::stdin()).lines();

    loop {
        print!("xmatrix:{}> ", short_channel_id(channel_id));
        io::stdout()
            .flush()
            .map_err(|e| CliError::Launch(format!("flush stdout: {e}")))?;
        tokio::select! {
            line = lines.next_line() => {
                let Some(line) = line.map_err(|e| CliError::Launch(format!("read stdin: {e}")))? else { break; };
                match line.trim() {
                    "" => continue,
                    "/quit" | "/exit" => break,
                    "/help" => println!("/refresh  fetch messages after the latest local sequence\n/history  reload the latest {limit} messages through relay\n/quit     exit chat"),
                    "/refresh" | "/history" => {
                        let is_refresh = line.trim() == "/refresh";
                        let msgs = fetch_channel_chat_history(hub_url, token, channel_id, limit, is_refresh.then_some(last_seq)).await?;
                        let count = msgs.len();
                        if print_channel_chat_messages(&mut seen, &mut last_seq, msgs) == 0 {
                            println!("{}", if is_refresh { "No new messages." } else { "No unseen messages in the latest window." });
                        }
                        if is_refresh && count >= limit as usize {
                            println!("{} Refresh returned {count} messages; run /refresh again if more may be pending.", "⚠".yellow().bold());
                        }
                    }
                    cmd if cmd.starts_with('/') => println!("Unknown command: {cmd}. Try /help."),
                    body => {
                        let parts = [body.to_string()];
                        cmd_send(hub_url, token, channel_id, SendOptions { message_parts: &parts, launch: true, ..Default::default() }).await?;
                    }
                }
            }
            event = human.event_rx.recv() => {
                let Some(event) = event else { break; };
                match event {
                    HumanConnectionEvent::ChannelMessageReceived { message } if message.channel_id == channel_id => {
                        print_channel_chat_messages(&mut seen, &mut last_seq, vec![message]);
                    }
                    HumanConnectionEvent::ChannelMessageUpdated { channel_id: cid, message } if cid == channel_id => {
                        seen.remove(&message.message_id);
                        print_channel_chat_messages(&mut seen, &mut last_seq, vec![message]);
                    }
                    HumanConnectionEvent::Connected { reconnected: true, .. } => println!("{} Reconnected; use /refresh to fetch any missed messages.", "↻".cyan().bold()),
                    HumanConnectionEvent::Disconnected { reason } => println!("{} Disconnected: {reason}", "⚠".yellow().bold()),
                    HumanConnectionEvent::Error { message } => println!("{} Human connection error: {message}", "⚠".yellow().bold()),
                    _ => {}
                }
            }
        }
    }
    let _ = human.focus_channel(None);
    human.close().await;
    Ok(())
}

fn write_history_chunk(out: &mut impl Write, text: std::fmt::Arguments<'_>) -> io::Result<bool> {
    xmatrix_cli_core::stdout::write_chunk(out, text)
}

pub fn format_history_message(message: &protocol::ChannelMessage) -> String {
    format_history_message_with_local_images(
        message,
        &HashMap::new(),
        xmatrix_cli_core::instant::now_utc_rfc3339().as_deref(),
        &[],
    )
}

#[cfg(test)]
pub(crate) fn format_history_message_at(
    message: &protocol::ChannelMessage,
    read_at: Option<&str>,
) -> String {
    format_history_message_with_local_images(message, &HashMap::new(), read_at, &[])
}

fn append_attachment_lines(
    output: &mut String,
    msg: &protocol::ChannelMessage,
    att: &protocol::ChannelAttachment,
    local_images: &HashMap<(String, String), PathBuf>,
) {
    let url = att.url.as_deref().filter(|v| !v.is_empty());
    let local = local_images
        .get(&(msg.message_id.clone(), att.id.clone()))
        .map(|p| p.display().to_string());
    let has_id = att.channel_id.as_deref().is_some_and(|v| !v.is_empty())
        && att.message_id.as_deref().is_some_and(|v| !v.is_empty())
        && !att.id.is_empty();
    let kind = if local.is_some() {
        "local"
    } else if !att.data_url.is_empty() {
        "data"
    } else if url.is_some() {
        "url"
    } else if has_id {
        "identity"
    } else {
        "missing data"
    };
    let _ = writeln!(
        output,
        "  [attachment] {} ({} bytes, {}, {kind})",
        att.name, att.size, att.mime_type
    );
    if !att.id.is_empty() {
        let mid = att
            .message_id
            .as_deref()
            .filter(|v| !v.is_empty())
            .unwrap_or(&msg.message_id);
        let _ = writeln!(output, "    ref: {mid}/{}", att.id);
    }
    if let Some(path) = local.as_deref() {
        let _ = writeln!(output, "    local: {path}");
    }
    if let Some(url) = url {
        let _ = writeln!(output, "    url: {url}");
        if url.starts_with("http://") || url.starts_with("https://") {
            let _ = writeln!(
                output,
                "    fetch: xmatrix attachment fetch {}",
                shell_quote(url)
            );
        }
    } else if has_id && local.is_none() {
        let cid = att.channel_id.as_deref().unwrap_or(&msg.channel_id);
        let mid = att.message_id.as_deref().unwrap_or(&msg.message_id);
        let _ = writeln!(
            output,
            "    identity: channel={cid} message={mid} attachment={}\n    fetch: product-media (POST /api/relay-v2/message-attachments/product-media)",
            att.id
        );
    }
}

pub(crate) fn format_history_message_with_local_images(
    msg: &protocol::ChannelMessage,
    local_images: &HashMap<(String, String), PathBuf>,
    read_at: Option<&str>,
    threads: &[OpenedChannelThread],
) -> String {
    let seq = msg.sequence.map(|v| format!("#{v} ")).unwrap_or_default();
    let thread = thread_root_marker(threads, &msg.message_id)
        .map(|m| format!(" {m}"))
        .unwrap_or_default();
    let age = read_at
        .and_then(|now| xmatrix_cli_core::instant::relative_age(&msg.sent_at, now))
        .map(|a| format!("({a}) "))
        .unwrap_or_default();
    let origin = match protocol::cross_channel_reply_source(msg.metadata.as_ref()) {
        Some(s) => format!(
            " replying in Channel {}{}",
            s.channel_id,
            s.message_id
                .map(|id| format!(" [sourceMessageId={id}]"))
                .unwrap_or_default()
        ),
        None => non_empty(msg.from.origin_channel_id.as_deref())
            .map(|ch| format!(" via Channel {ch}"))
            .unwrap_or_default(),
    };
    let reply = msg
        .reply_to_message_id
        .as_deref()
        .map(|id| format!(" [replyToMessageId={id}]"))
        .unwrap_or_default();
    let header = format!(
        "{} {}{}{}{origin} [messageId={}]{reply}{}{thread}",
        msg.sent_at.dimmed(),
        age.dimmed(),
        seq.dimmed(),
        msg.from.label.bold(),
        msg.message_id,
        protocol::block_placement_tags(msg)
    );
    if let Some(folded) = protocol::folded_history_line(msg) {
        return format!("{header} {}\n\n", folded.dimmed());
    }
    let mut out = format!("{header}\n");
    if msg.deleted_at.is_some() {
        out.push_str("  [message deleted]\n");
    } else if msg.recalled_at.is_some() {
        out.push_str("  [message recalled]\n");
    } else if msg.body.is_empty() {
        out.push('\n');
    } else {
        for line in msg.body.lines() {
            let _ = writeln!(out, "  {line}");
        }
        if let Some(edited) = msg.edited_at.as_deref() {
            let _ = writeln!(out, "  [edited {edited}]");
        }
    }
    for att in msg.attachments.as_deref().into_iter().flatten() {
        append_attachment_lines(&mut out, msg, att, local_images);
    }
    if msg.recalled_at.is_none() && msg.deleted_at.is_none() {
        if let Some((title, href)) = protocol::browser_page(msg.metadata.as_ref()) {
            let title = if title.is_empty() { &href } else { &title };
            let _ = writeln!(
                out,
                "  Viewing in Chrome: {title} <{href}> (`xmatrix browse` reads this page from their browser)"
            );
        }
        for line in command_result_lines(msg.command_result.as_ref()) {
            let _ = writeln!(out, "  [result] {line}");
        }
    }
    out.push('\n');
    out
}

fn command_result_lines(result: Option<&Value>) -> Vec<String> {
    let Some(result) = result else {
        return Vec::new();
    };
    let text = |v: &Value, k: &str| non_empty(v.get(k).and_then(Value::as_str)).map(str::to_string);
    let mut lines = Vec::new();
    for c in result["controls"].as_array().into_iter().flatten() {
        let stmt = format!(
            "/{} @{}",
            text(c, "kind").unwrap_or_else(|| "control".into()),
            text(c, "target").unwrap_or_default()
        );
        let outcome = match text(c, "status").as_deref() {
            Some("switched") => text(c, "summary").unwrap_or_else(|| {
                let pfx = if c["onWake"] == true {
                    "asleep; starts when it wakes on"
                } else if c["nextTurn"] == true {
                    "next turn:"
                } else {
                    "switched to"
                };
                format!("{pfx} {}", text(c, "selected").unwrap_or_default())
            }),
            Some("catalog") => {
                let opts = c["options"]
                    .as_array()
                    .into_iter()
                    .flatten()
                    .filter_map(Value::as_str)
                    .collect::<Vec<_>>()
                    .join(", ");
                let used: Vec<_> = c["usedUp"]
                    .as_array()
                    .into_iter()
                    .flatten()
                    .filter_map(|e| {
                        Some(format!(
                            "{} until {}",
                            text(e, "option")?,
                            text(e, "resetsAt")?
                        ))
                    })
                    .collect();
                let offers = if opts.is_empty() {
                    "has reported no options yet".into()
                } else {
                    format!("offers {opts}")
                };
                let listed = text(c, "current")
                    .map_or(offers.clone(), |cur| format!("current {cur}; {offers}"));
                if used.is_empty() {
                    listed
                } else {
                    format!("{listed}; used up: {}", used.join(", "))
                }
            }
            Some("no_instance") => "not applied: no such running Instance".into(),
            Some("error") => text(c, "summary").unwrap_or_else(|| {
                format!("not applied: {}", text(c, "message").unwrap_or_default())
            }),
            other => other.unwrap_or("unknown").into(),
        };
        lines.push(format!("{stmt}: {outcome}"));
    }
    for n in result["notes"].as_array().into_iter().flatten() {
        if let Some(t) = text(n, "text") {
            lines.push(t.replace('\n', " "));
        }
    }
    for i in result["interrupts"].as_array().into_iter().flatten() {
        if let Some(name) = text(i, "agentName") {
            lines.push(format!(
                "Interrupted {}",
                text(i, "channelInstanceId")
                    .map_or_else(|| format!("@{name}"), |o| format!("@{name}:{o}"))
            ));
        }
    }
    lines
}

async fn materialize_history_image_attachments(
    hub_url: &str,
    token: &str,
    messages: &[protocol::ChannelMessage],
) -> HashMap<(String, String), PathBuf> {
    let (mut seen, mut targets, mut uncached) = (HashSet::new(), Vec::new(), 0usize);
    for msg in messages.iter().rev() {
        for att in msg.attachments.as_deref().into_iter().flatten().rev() {
            if !att.data_url.is_empty() || att.url.as_deref().is_some_and(|v| !v.is_empty()) {
                continue;
            }
            let cid = att
                .channel_id
                .as_deref()
                .filter(|v| !v.is_empty())
                .unwrap_or(&msg.channel_id);
            let mid = att
                .message_id
                .as_deref()
                .filter(|v| !v.is_empty())
                .unwrap_or(&msg.message_id);
            if cid.is_empty() || mid.is_empty() || att.id.is_empty() {
                continue;
            }
            let key = (msg.message_id.clone(), att.id.clone());
            if !seen.insert(key.clone()) {
                continue;
            }
            let stem = xmatrix_cli_core::attachment_cache::cache_stem_for_identity(
                cid, mid, &att.id, att.size,
            );
            let cached = std::fs::metadata(
                xmatrix_cli_core::attachment_cache::cached_attachment_path(&stem),
            )
            .is_ok_and(|m| m.is_file() && m.len() > 0 && m.len() == att.size);
            if !cached {
                if uncached >= HISTORY_EAGER_ATTACHMENT_LIMIT {
                    continue;
                }
                uncached += 1;
            }
            targets.push((key, cid, mid, att, stem));
        }
    }
    let mut local = HashMap::with_capacity(targets.len());
    let mut downloads = stream::iter(targets)
        .map(|(key, cid, mid, att, stem)| async move {
            let media = CachedMedia {
                stem,
                expected_size: Some(att.size),
                content_hash: None,
                mime_type: &att.mime_type,
                copy: LocalCopy::Named {
                    prefix: "history",
                    id: &att.id,
                    name: &att.name,
                },
            };
            let url = with_route(hub_url, HubRoutes::MESSAGE_ATTACHMENT_PRODUCT_MEDIA);
            let body = json!({ "channelId": cid, "messageId": mid, "attachmentId": att.id });
            let res = media
                .fetch(|| async {
                    http::client()?
                        .post(&url)
                        .bearer_auth(token)
                        .header(reqwest::header::CONTENT_TYPE, "application/json")
                        .header(reqwest::header::CACHE_CONTROL, "no-store")
                        .json(&body)
                        .send()
                        .await
                        .map_err(|e| CliError::Http(format!("product-media request failed: {e}")))
                })
                .await;
            (key, att, res)
        })
        .buffer_unordered(MEDIA_FETCH_CONCURRENCY);
    while let Some((key, att, res)) = downloads.next().await {
        match res {
            Ok(path) => {
                local.insert(key, path);
            }
            Err(err) => eprintln!(
                "{} failed to materialize attachment {} ({}): {err}",
                "⚠".yellow().bold(),
                att.name,
                att.id
            ),
        }
    }
    local
}

fn shell_quote(value: &str) -> String {
    format!("'{}'", value.replace('\'', "'\\''"))
}

pub fn channel_label(channel: &protocol::SerializedChannel) -> String {
    channel
        .name
        .clone()
        .unwrap_or_else(|| short_channel_id(&channel.id))
}

pub fn channel_presence_labels(channel: &protocol::SerializedChannel) -> String {
    let Some(presence) = channel.member_presence.as_ref().filter(|p| !p.is_empty()) else {
        return "-".into();
    };
    let mut entries: Vec<_> = presence
        .iter()
        .filter(|(m, p)| {
            !(m.starts_with("agent:") && {
                let l = p.label.as_deref().unwrap_or(m).trim().to_ascii_lowercase();
                l == "xmatrix-daemon" || l.starts_with("xmatrix-daemon-")
            })
        })
        .collect();
    if entries.is_empty() {
        return "-".into();
    }
    let label = |m: &str, p: &protocol::ChannelMemberPresence| {
        non_empty(p.label.as_deref())
            .map(str::to_string)
            .unwrap_or_else(|| {
                m.strip_prefix("user:")
                    .map(|id| format!("web:{}", short_channel_id(id)))
                    .unwrap_or_else(|| m.into())
            })
    };
    let rank = |p: &protocol::ChannelMemberPresence| match (p.kind.as_str(), p.status.as_deref()) {
        ("agent", _) => 2,
        (_, Some("online" | "busy")) => 0,
        (_, Some("idle")) => 1,
        _ => 2,
    };
    entries.sort_by(|(lm, lp), (rm, rp)| {
        rank(lp)
            .cmp(&rank(rp))
            .then_with(|| label(lm, lp).cmp(&label(rm, rp)))
    });
    entries
        .into_iter()
        .map(|(m, p)| {
            let l = label(m, p);
            let k = if p.kind == "agent" {
                "ai"
            } else {
                p.kind.as_str()
            };
            match (p.kind.as_str(), p.status.as_deref()) {
                ("agent", _) | (_, None) => format!("{l}({k})"),
                (_, Some(s)) => format!("{l}({k}:{s})"),
            }
        })
        .collect::<Vec<_>>()
        .join(", ")
}

pub(crate) fn short_channel_id(channel_id: &str) -> String {
    channel_id.chars().take(8).collect()
}

pub fn channel_name_from_cache(
    cache: &Arc<Mutex<HashMap<String, String>>>,
    channel_id: &str,
) -> String {
    cache
        .lock()
        .ok()
        .and_then(|g| g.get(channel_id).cloned())
        .unwrap_or_else(|| short_channel_id(channel_id))
}

#[cfg(test)]
mod tests {
    mod attachment_fixture {
        include!(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../core/tests/support/attachment_fixture.rs"
        ));
    }

    use super::*;
    use crate::hub::test_util::{bare_msg, ch, parse};
    use std::fs;
    use xmatrix_cli_core::protocol::{ChannelAttachment, ChannelMessage, MessageSender};
    use xmatrix_test_support::{EnvGuard, TempDir};

    fn att_msg(
        id: &str,
        chan: &str,
        seq: u64,
        body: &str,
        att: ChannelAttachment,
    ) -> ChannelMessage {
        let mut m = bare_msg(id, seq, body);
        m.channel_id = chan.into();
        m.attachments = Some(vec![att]);
        m
    }

    fn has(haystack: &str, needles: &[&str]) {
        for n in needles {
            assert!(haystack.contains(n), "missing {n:?} in {haystack}");
        }
    }

    #[test]
    fn selectors_route_tokens_intake_and_attachment_scopes() {
        let refusal = command_refusal_message(&[
            "xMatrix could not find @deepseek:45789d7f:3 to reborn.".into(),
        ]);
        assert!(refusal.starts_with("The message was sent, but its command did nothing:\n"));
        has(
            &refusal,
            &[
                "- xMatrix could not find @deepseek:45789d7f:3 to reborn.\n",
                "`@deepseek:3`",
            ],
        );

        let mut q = ch("c-1", "question");
        assert!(!is_intake(&q));
        q.metadata = Some(json!({"intakeOf": "participant-1"}));
        assert!(is_intake(&q));
        q.metadata = Some(json!({"intakeOf": null}));
        assert!(!is_intake(&q));

        for (mode, space, exp) in [
            (Some("open"), Some("space-1"), Some("space:space-1")),
            (Some("closed"), Some("space-1"), Some("channel:channel-1")),
            (None, None, Some("channel:channel-1")),
            (Some("open"), None, None),
        ] {
            let got = attachment_visibility_scope_id("channel-1", mode, space);
            assert_eq!(got.ok().as_deref(), exp);
        }
        for id in [
            "d7143690-1c45-3638-12ab-c85ecbf13e77",
            "D7143690-1C45-3638-12AB-C85ECBF13E77",
        ] {
            let url = format!("https://xmatrix.sh/app/space/channels/{id}");
            assert!(channel_route_token(id).is_none() && channel_route_token(&url).is_none());
        }
        let tok = channel_route_token("https://xmatrix.sh/app/space/channels/app-store-c1a2b3c4d5");
        assert_eq!(tok.as_deref(), Some("c1a2b3c4d5"));

        let cid = "3971448a-1c8d-40b2-8d94-9a98d67af4b9";
        let channels = vec![ch(cid, "workspace instance")];
        assert_eq!(channel_entity_token(cid), "c3efck6xm5n");
        for sel in [
            "workspace-instance-c3efck6xm5n",
            "https://xmatrix.sh/app/acme-so7livxfrfb/channels/workspace-instance-c3efck6xm5n",
            "https://xmatrix.sh/app/acme-so7livxfrfb/channels/workspace-instance-c3efck6xm5n?view=latest#message:test",
            "workspace-instance--3971448a-1c8d-40b2-8d94-9a98d67af4b9",
            "https://next.xmatrix.sh/app/acme-so7livxfrfb/channels/workspace-instance--3971448a-1c8d-40b2-8d94-9a98d67af4b9",
        ] {
            assert_eq!(resolve_channel_selector(&channels, sel).unwrap().id, cid);
        }
        let tid = "b0ffd02f-848e-4c10-8d5a-7f6ca9cc3ca2";
        let url = "https://xmatrix.sh/app/acme-so7livxfrfb/channels/onboarding-cah8i79can7";
        let prio = vec![
            ch(tid, "onboarding gap"),
            ch(
                "37a4d64a-3319-42fa-8c1e-9810938b9a74",
                &format!("{url} issue"),
            ),
        ];
        assert_eq!(channel_entity_token(tid), "cah8i79can7");
        assert_eq!(resolve_channel_selector(&prio, url).unwrap().id, tid);
    }

    #[test]
    fn file_attachments_bindings_and_channel_create_payloads() {
        let dir = TempDir::new("cli-attach");
        let (png, md) = (dir.join("shot.png"), dir.join("guide.md"));
        fs::write(&png, [137, 80, 78, 71]).unwrap();
        fs::write(&md, b"# Deployment guide\n").unwrap();
        let loaded = load_channel_file_attachments(&[png, md]).unwrap();
        assert_eq!(loaded.len(), 2);
        assert_eq!(
            (
                loaded[0].name.as_str(),
                loaded[0].mime_type.as_str(),
                loaded[0].size
            ),
            ("shot.png", "image/png", 4)
        );
        assert_eq!(
            loaded[0].content_hash,
            xmatrix_cli_core::hex::sha256_hex(&[137, 80, 78, 71])
        );
        assert_eq!(
            (loaded[1].mime_type.as_str(), loaded[1].size),
            ("text/markdown", 19)
        );

        let hash = "a".repeat(64);
        let up = UploadedMessageAttachment {
            attachment_id: "attachment-1".into(),
            object_key: "objects/aaaaaaaa".into(),
            content_hash: hash.clone(),
            encoded_bytes: 20,
            mime_type: "text/markdown".into(),
            name: "deployment-guide.md".into(),
        };
        let exp: Value = parse(&format!(
            r#"{{"attachmentId":"attachment-1","objectKey":"objects/aaaaaaaa","contentHash":"{hash}","encodedBytes":20,"mimeType":"text/markdown","name":"deployment-guide.md"}}"#
        ));
        assert_eq!(uploaded_attachment_bindings(&[up]), [exp]);

        let unnamed = channel_create_body("", None, None, "open");
        assert!(unnamed["name"] == "New conversation" && unnamed["metadata"]["autoName"] == true);
        let named = channel_create_body("plans", None, Some("  weekly planning  "), "closed");
        let obj = named.as_object().unwrap();
        assert!(
            named["metadata"].get("autoName").is_none()
                && named["topic"] == "weekly planning"
                && named["mode"] == "closed"
        );
        for k in "summary spaceId senderAgentId senderAgentName senderRunId senderExecutionKey parentChannelId access memberName".split_whitespace() {
            assert!(!obj.contains_key(k), "{k}");
        }
    }

    #[test]
    fn agent_context_env_lineage_and_payload_allowlist() {
        let _env = EnvGuard::new()
            .set("XMATRIX_TEST_AGENT_ID_OVR", "agent:user:codex")
            .set("XMATRIX_TEST_AGENT_NAME_OVR", "codex");
        let id_v = agent_sender_env_value(&["XMATRIX_TEST_AGENT_ID", "XMATRIX_TEST_AGENT_ID_OVR"]);
        let nm_v =
            agent_sender_env_value(&["XMATRIX_TEST_AGENT_NAME", "XMATRIX_TEST_AGENT_NAME_OVR"]);
        assert_eq!(
            (id_v.as_deref(), nm_v.as_deref()),
            (Some("agent:user:codex"), Some("codex"))
        );

        for (a, b, c, exp) in [
            (true, false, false, true),
            (false, true, false, true),
            (true, true, true, false),
            (false, false, false, false),
        ] {
            assert_eq!(
                should_refuse_user_attributed_send_without_agent_identity(a, b, c),
                exp
            );
        }
        for (a, b, c, exp) in [
            (true, false, false, true),
            (false, true, false, true),
            (false, false, true, true),
            (false, false, false, false),
        ] {
            assert_eq!(is_agent_execution_context(a, b, c), exp);
        }

        let tracked = HashSet::from([100]);
        let linked = HashMap::from([(500, 400), (400, 300), (300, 100), (100, 1)]);
        let unlinked = HashMap::from([(500, 400), (400, 300), (300, 1)]);
        assert_eq!(
            tracked_ancestor_pid(500, &tracked, |p| linked.get(&p).copied()),
            Some(100)
        );
        assert_eq!(
            tracked_ancestor_pid(500, &tracked, |p| unlinked.get(&p).copied()),
            None
        );
        let mut s = 0x91e1_0da5_c79e_7b1d_u64;
        for _ in 0..32 {
            let mut g = HashMap::new();
            for pid in 2u32..24 {
                s = s.wrapping_mul(6364136223846793005).wrapping_add(1);
                g.insert(pid, (s as u32) % 24);
            }
            let hit = tracked_ancestor_pid(20, &HashSet::from([5, 11]), |p| g.get(&p).copied());
            assert!(matches!(hit, None | Some(5 | 11)));
        }

        let jobs = HashSet::from([100, 200, 300]);
        assert_eq!(run_job_owner_pid(&jobs, |p| p == 200), Some(200));
        assert!(
            run_job_owner_pid(&jobs, |_| false).is_none()
                && run_job_owner_pid(&jobs, |p| p != 300).is_none()
        );

        let sender = AgentSenderIdentity {
            agent_name: Some("antigravity".into()),
            agent_id: Some("agent:1".into()),
            instance_id: Some("ch-1:1".into()),
            run_id: Some("ch-1:1#1".into()),
            execution_key: Some("exec-key".into()),
        };
        let out = OutgoingMessage {
            channel_id: "ch-1",
            client_message_id: "client-1",
            body: "hello".into(),
            final_for: Some("exec-1"),
            reply_to: Some("msg-0"),
            after: Some("msg-1"),
            under: Some("msg-2"),
            wait: true,
            launch: true,
            attachments: vec![json!({"attachmentId": "att-1"})],
        };
        for key in message_payload(sender, out).keys() {
            assert!(
                JOURNALED_MESSAGE_PAYLOAD_FIELDS.contains(&key.as_str()),
                "{key}"
            );
        }
    }

    #[tokio::test]
    async fn send_body_validation_and_agent_create_refusal() {
        assert_eq!(
            decode_send_newline_escapes("Title\\n\\n- item\\r\\nnext"),
            "Title\n\n- item\nnext"
        );
        let dir = TempDir::new("send-body");
        let file = dir.join("reply.md");
        fs::write(&file, "\u{feff}# 结论\n\n没有新回复。\n").unwrap();
        let body = build_send_message_body(&[], false, Some(&file), false)
            .await
            .unwrap();
        assert_eq!(body, "# 结论\n\n没有新回复。");
        let pdf = Path::new("report.pdf");
        for (parts, stdin) in [(vec!["The report".into()], false), (vec![], true)] {
            let err = build_send_message_body(&parts, stdin, Some(pdf), false)
                .await
                .unwrap_err();
            assert!(err.to_string().contains("--attachment report.pdf"), "{err}");
        }
        let refusal = missing_body_message(&[PathBuf::from("reply.md")]);
        assert!(
            refusal.contains("--file reply.md")
                && refusal.contains("add a body")
                && missing_body_message(&[]).contains("--file <path>")
        );

        let _env = EnvGuard::new()
            .remove_many([
                "XMATRIX_AGENT_NAME",
                "XMATRIX_AGENT_NAME_OVERRIDE",
                "XMATRIX_AGENT_ID",
                "XMATRIX_AGENT_IDENTITY_ID_OVERRIDE",
                "XMATRIX_AGENT_INSTANCE_ID",
                "XMATRIX_RUN_ID",
                "XMATRIX_EXECUTION_KEY",
            ])
            .set("XMATRIX_AGENT_SESSION", "1");
        let err = cmd_channel_create(
            "http://127.0.0.1:1",
            "token",
            None,
            "open".into(),
            None,
            vec!["test".into()],
        )
        .await
        .unwrap_err();
        assert!(format!("{err}").contains("refusing to create a channel as the launching user"));
    }

    #[test]
    fn history_pagination_pipe_handling_and_cache_threshold() {
        let att = attachment_fixture::image_attachment("att-1", "screen.jpg", "image/jpeg", 42);
        let page = vec![
            att_msg("thread-root", "chan-1", 0, "root", att.clone()),
            att_msg("message-42", "chan-1", 42, "newer", att.clone()),
            att_msg("message-17", "chan-1", 17, "older", att),
        ];
        assert_eq!(next_history_before_sequence(&page, true).unwrap(), Some(17));
        assert_eq!(next_history_before_sequence(&page, false).unwrap(), None);

        let mut out = Vec::new();
        assert!(
            write_history_chunk(&mut out, format_args!("summary\n")).unwrap()
                && out == b"summary\n"
        );

        let mut c = ch("chan-1", "general");
        c.summary = Some("team updates".into());
        c.message_count = Some(3);
        let chans = vec![c];

        let (reader, mut writer) = io::pipe().unwrap();
        drop(reader);
        assert!(!write_history_chunk(&mut writer, format_args!("row\n")).unwrap());
        write_channel_table(&mut writer, &chans).unwrap();
        write_found_channels(&mut writer, &chans).unwrap();

        let mut s = [0; 1];
        assert_eq!(
            write_history_chunk(&mut &mut s[..], format_args!("row\n"))
                .unwrap_err()
                .kind(),
            io::ErrorKind::WriteZero
        );
        assert_eq!(
            write_channel_table(&mut &mut s[..], &chans)
                .unwrap_err()
                .kind(),
            io::ErrorKind::WriteZero
        );
        assert_eq!(
            write_found_channels(&mut &mut s[..], &chans)
                .unwrap_err()
                .kind(),
            io::ErrorKind::WriteZero
        );

        let ps = CHANNEL_HISTORY_PAGE_SIZE;
        for (limit, exp) in [
            (Some(1), false),
            (Some(50), false),
            (Some(ps), false),
            (Some(ps + 1), true),
            (None, true),
        ] {
            assert_eq!(should_use_daemon_history_cache(limit), exp);
        }
    }

    #[test]
    fn history_formatting_covers_metadata_threads_commands_and_attachments() {
        let mut page = bare_msg("m-page", 2, "who is this?");
        page.metadata = Some(parse(
            r#"{"browserPage":{"title":"Profile  Page","href":"https://example.test/profile"}}"#,
        ));
        assert!(format_history_message_at(&page, None).contains("  Viewing in Chrome: Profile Page <https://example.test/profile> (`xmatrix browse` reads this page from their browser)\n"));

        let root = bare_msg("root-1", 9, "新消息点进去不消失提示");
        let thread = OpenedChannelThread {
            channel_id: "a449feff".into(),
            root_message_id: "root-1".into(),
            name: Some("unread badge".into()),
        };
        let empty = HashMap::new();
        let hdr = format_history_message_with_local_images(
            &root,
            &empty,
            None,
            std::slice::from_ref(&thread),
        );
        has(
            hdr.lines().next().unwrap(),
            &[
                "[messageId=root-1]",
                "[thread=a449feff: picked up; work continues in the thread]",
            ],
        );
        let other = OpenedChannelThread {
            root_message_id: "root-2".into(),
            ..thread
        };
        assert!(
            !format_history_message_with_local_images(&root, &empty, None, &[other])
                .contains("[thread=")
        );

        let mut linked = bare_msg("m-2", 2, "answer");
        linked.from.origin_channel_id = Some("ch-a".into());
        linked.reply_to_message_id = Some("m-1".into());
        has(
            &format_history_message_at(&linked, None),
            &[
                " via Channel ch-a ",
                "[messageId=m-2] [replyToMessageId=m-1]",
            ],
        );

        let mut act = bare_msg("activity:r-1", 4, "✓ Run e2e · → Open PR 2");
        act.metadata = Some(parse(
            r#"{"xmatrixProvenance":"activity","xmatrixActivity":{"kind":"plan","completed":["Run e2e"],"inProgress":"Open PR 2","steps":[]}}"#,
        ));
        let act_out = format_history_message_at(&act, None);
        assert_eq!(act_out.lines().filter(|l| !l.is_empty()).count(), 1);
        has(
            &act_out,
            &["[messageId=activity:r-1]", "▸ ✓ Run e2e · → Open PR 2"],
        );

        let mut relay = bare_msg("link-reply:r-9", 3, "confirmed");
        relay.metadata = Some(parse(
            r#"{"xmatrixProvenance":"cross_channel_reply","crossChannelReply":{"sourceChannelId":"ch-b","sourceMessageId":"r-9"}}"#,
        ));
        assert!(format_history_message_at(&relay, None).contains(
            " replying in Channel ch-b [sourceMessageId=r-9] [messageId=link-reply:r-9]"
        ));

        let mut cmd = bare_msg("m-1", 5, "@claude:3 /model fable");
        cmd.command_result = Some(parse(
            r#"{"controls":[{"kind":"model","target":"claude:3","status":"error","message":"the provider quota for fable on build-box is used up until 2026-11-19 18:00 UTC."},{"kind":"effort","target":"claude:3","status":"catalog","current":"high","options":["low","high"],"usedUp":[{"option":"high","resetsAt":"2026-11-19T18:00:00.000Z"}]},{"kind":"effort","target":"claude:9","status":"no_instance"},{"kind":"model","target":"claude:4","status":"switched","selected":"fable","onWake":true},{"kind":"model","target":"claude:5","status":"switched","selected":"opus","nextTurn":true,"summary":"下一轮起用 opus"},{"kind":"model","target":"claude:6","status":"error","message":"已取消","summary":"已取消"}],"notes":[{"id":"n-1","text":"It closed without an answer.","at":"2026-11-16T20:30:00Z"}]}"#,
        ));
        has(
            &format_history_message_at(&cmd, None),
            &[
                "  [result] /model @claude:3: not applied: the provider quota for fable on build-box is used up until 2026-11-19 18:00 UTC.\n",
                "  [result] /effort @claude:3: current high; offers low, high; used up: high until 2026-11-19T18:00:00.000Z\n",
                "  [result] /effort @claude:9: not applied: no such running Instance\n",
                "  [result] /model @claude:4: asleep; starts when it wakes on fable\n",
                "  [result] /model @claude:5: 下一轮起用 opus\n",
                "  [result] /model @claude:6: 已取消\n",
                "  [result] It closed without an answer.\n",
            ],
        );
        cmd.recalled_at = Some("2026-11-16T20:31:00Z".into());
        assert!(!format_history_message_at(&cmd, None).contains("[result]"));

        let data_att = ChannelAttachment {
            data_url: "data:image/jpeg;base64,abcd".into(),
            ..attachment_fixture::image_attachment("att-1", "screen.jpg", "image/jpeg", 42)
        };
        let mut data = att_msg("msg-1", "chan-1", 7, "screenshot", data_att);
        data.from = MessageSender {
            identity_id: Some("agent:user:codex".into()),
            kind: "agent".into(),
            label: "codex".into(),
            agent_name: Some("codex".into()),
            ..data.from
        };
        has(
            &format_history_message_at(&data, None),
            &[
                "#7",
                "codex",
                "[attachment] screen.jpg (42 bytes, image/jpeg, data)",
            ],
        );

        let id_att = ChannelAttachment {
            channel_id: Some("ch-1".into()),
            message_id: Some("msg-1".into()),
            ..attachment_fixture::image_attachment("att-id", "screen.png", "image/png", 138_382)
        };
        let id_m = att_msg("msg-1", "ch-1", 1, "", id_att);
        let id_out = format_history_message_at(&id_m, None);
        has(
            &id_out,
            &[
                "[attachment] screen.png (138382 bytes, image/png, identity)",
                "identity: channel=ch-1 message=msg-1 attachment=att-id",
            ],
        );
        assert!(!id_out.contains("missing data"));

        let local = HashMap::from([(
            ("msg-1".into(), "att-id".into()),
            PathBuf::from("/tmp/x.png"),
        )]);
        let local_out = format_history_message_with_local_images(&id_m, &local, None, &[]);
        has(
            &local_out,
            &["image/png, local", "local: /tmp/x.png", "ref: msg-1/att-id"],
        );
        assert!(!local_out.contains("missing data"));

        let url_out = format_history_message_at(
            &att_msg(
                "msg-1",
                "chan-1",
                1,
                "",
                attachment_fixture::stored_url_attachment(),
            ),
            None,
        );
        has(
            &url_out,
            &[
                "[attachment] stored.png (309777 bytes, image/png, url)",
                "fetch: xmatrix attachment fetch 'https://xmatrix.sh/api/xmatrix/channels/ch-1/attachments/att-url?token=t'",
            ],
        );
        assert!(!url_out.contains("missing data"));

        let blob_att = ChannelAttachment {
            url: Some("blob:https://xmatrix.sh/abc".into()),
            ..attachment_fixture::image_attachment("att-b", "m.png", "image/png", 136)
        };
        let blob_out =
            format_history_message_at(&att_msg("msg-1", "chan-1", 1, "", blob_att), None);
        assert!(
            blob_out.contains("url: blob:https://xmatrix.sh/abc")
                && !blob_out.contains("xmatrix attachment fetch")
        );
        assert_eq!(
            shell_quote("https://ex.com/a?t=one'two"),
            "'https://ex.com/a?t=one'\\''two'"
        );
    }

    #[tokio::test]
    async fn materialize_history_images_concurrently_and_skip_hidden_work_activity() {
        let _ = rustls::crypto::ring::default_provider().install_default();
        let cache_root = TempDir::new("history-parallel");
        let _env = EnvGuard::new().set("XMATRIX_CONFIG_DIR", &cache_root);

        let (hub, server) = http_fixture::spawn_barrier_server(2, "image/png", |_h, body| {
            match serde_json::from_slice::<Value>(body).unwrap()["attachmentId"]
                .as_str()
                .unwrap()
            {
                "att-a" => b"png-bytes-a!".to_vec(),
                "att-b" => b"png-bytes-b!".to_vec(),
                other => panic!("unexpected {other}"),
            }
        });
        let img = |mid: &str, seq: u64, aid: &str, name: &str| {
            let att = ChannelAttachment {
                channel_id: Some("ch-par".into()),
                message_id: Some(mid.into()),
                ..attachment_fixture::image_attachment(aid, name, "image/png", 12)
            };
            att_msg(mid, "ch-par", seq, "", att)
        };
        let msgs = vec![
            img("msg-a", 1, "att-a", "a.png"),
            img("msg-b", 2, "att-b", "b.png"),
        ];
        let fut = materialize_history_image_attachments(&hub, "tok", &msgs);
        let local = tokio::time::timeout(std::time::Duration::from_secs(5), fut)
            .await
            .unwrap();
        server.join().unwrap();
        assert_eq!(
            fs::read(&local[&("msg-a".into(), "att-a".into())]).unwrap(),
            b"png-bytes-a!"
        );
        assert_eq!(
            fs::read(&local[&("msg-b".into(), "att-b".into())]).unwrap(),
            b"png-bytes-b!"
        );

        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = listener.local_addr().unwrap();
        let page_srv = std::thread::spawn(move || {
            for idx in 0..2 {
                let (mut sock, _) = listener.accept().unwrap();
                let (req, _) = http_fixture::read_request(&mut sock);
                let body: &[u8] = if idx == 0 {
                    assert!(req.contains("limit=2"), "{req}");
                    br#"{"messages":[{"messageId":"m-2","channelId":"ch-1","sequence":2,"from":{"kind":"agent","label":"claude:1"},"body":"reply","sentAt":"2026-12-02T09:56:39Z"},{"messageId":"m-3","channelId":"ch-1","sequence":3,"from":{"kind":"agent","label":"claude:1"},"body":"working","sentAt":"2026-12-02T09:56:40Z","metadata":{"xmatrixProvenance":"activity","xmatrixActivity":{"kind":"work","startedAt":"2026-12-02T09:56:40Z","steps":[]}}}],"hasMore":true}"#
                } else {
                    assert!(req.contains("beforeSequence=2"), "{req}");
                    br#"{"messages":[{"messageId":"m-1","channelId":"ch-1","sequence":1,"from":{"kind":"user","label":"Daniel"},"body":"shot","sentAt":"2026-12-02T09:56:33Z"}],"hasMore":false}"#
                };
                http_fixture::write_response(&mut sock, "200 OK", "application/json", body);
            }
        });
        let rows = load_hub_channel_history_pages(
            &format!("http://{addr}"),
            "tok",
            "ch-1",
            Some(2),
            false,
            true,
        )
        .await
        .unwrap();
        page_srv.join().unwrap();
        let ids: Vec<&str> = rows.iter().map(|m| m.message_id.as_str()).collect();
        assert_eq!(ids, ["m-1", "m-2"]);
    }
}
