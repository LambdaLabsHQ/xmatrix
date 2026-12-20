#![deny(warnings)]

mod cross_space_access;
pub use cross_space_access::cmd_access;
mod document;
pub use document::{cmd_channel_doc, cmd_channel_inline_comment};
mod invocation_diagnostics;
pub use invocation_diagnostics::{cmd_decision_evidence, cmd_diagnose};
mod marked_control;
pub use marked_control::{
    MarkedControl, MarkedControlOutcome, MoveTarget, RequestOutcome, execute_marked_control,
};
mod marked_question;
pub use marked_question::{
    MarkedQuestion, MarkedQuestionReceipt, QuestionVerb, send_marked_question,
};
mod marked_reply;
pub use marked_reply::{
    EditMessageOptions, EditMessageOutcome, MarkedReply, MarkedReplyReceipt, ReplyAuthor,
    edit_marked_reply_with_options, send_marked_reply,
};
mod message_receipt;
pub use message_receipt::cmd_message_receipt;
#[cfg(test)]
use xmatrix_test_support::http as http_fixture;

use std::collections::{HashMap, HashSet};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use colored::Colorize;
use futures_util::future::join;
use futures_util::stream::{self, StreamExt};
use serde::Deserialize;
use tokio::io::{AsyncBufReadExt, AsyncReadExt, BufReader};
use xmatrix_cli_args::{
    ChannelCommand, ChannelHistoryOrder, ChannelVisibilityState, SpaceCommand, WorktreeState,
};
use xmatrix_cli_core::channel_read_context::{OpenedChannelThread, thread_root_marker};
use xmatrix_cli_core::error::{self, CliError};
use xmatrix_cli_core::human_connection::{HumanConnectionClient, HumanConnectionEvent};
use xmatrix_cli_core::media_cache::{CachedMedia, LocalCopy, MEDIA_FETCH_CONCURRENCY};
use xmatrix_cli_core::protocol::{self, HubRoutes, with_route};
use xmatrix_cli_core::route_key;
use xmatrix_cli_core::text_input::{self, TextRoutes, TextSource};
use xmatrix_cli_core::wire_compat;
use xmatrix_cli_core::{config, http};

mod read_context;
mod subscription_wait;
pub use read_context::{
    ChannelReadContext, LaunchContext, load_channel_read_context, load_launch_context,
};
pub use subscription_wait::cmd_channel_subscribe_wait;

const CHANNEL_FILE_ATTACHMENT_MAX_BYTES: u64 = xmatrix_cli_core::private_upload::BLOB_MAX_BYTES;
// Relay authority bounds one channel-history query to 200 enriched rows (older
// Hubs clamp to 50, and any Hub may return fewer under its page byte budget).
// Fetching history is still unbounded from the CLI's perspective, but it must
// advance through this bounded Authority window using its sequence cursor.
const CHANNEL_HISTORY_PAGE_SIZE: usize = 200;
// Cap eager uncached downloads during `channel history` so reading a long
// screenshot-heavy channel does not pull dozens of historical images at once.
const HISTORY_EAGER_ATTACHMENT_LIMIT: usize = 8;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ChannelHistoryResponse {
    /// Rows stay raw so one row this CLI is too old to read cannot cost the
    /// caller the whole page. See `wire_compat::decode_rows_tolerant`.
    #[serde(default)]
    messages: Vec<serde_json::Value>,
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
    #[derive(Deserialize)]
    struct ChannelsResponse {
        channels: Vec<protocol::SerializedChannel>,
    }

    let url = with_route(hub_url, &channels_route(space_id, find));
    let response: ChannelsResponse = http::request_json(&url, "GET", Some(token), None).await?;
    let mut channels = response.channels;
    if intake {
        channels.retain(is_intake);
    }
    if let Some(words) = find {
        channels.retain(|channel| channel_holds_words(channel, words));
    }
    if channels.is_empty() {
        xmatrix_cli_core::stdout::write_stdout_line(format_args!("No channels available."))?;
        return Ok(());
    }
    // Conversations are one list, most recently active first; pages say how work is organized.
    channels.sort_by(|left, right| channel_activity(right).cmp(channel_activity(left)));
    let mut out = io::stdout().lock();
    if find.is_some() {
        write_found_channels(&mut out, &channels)?;
    } else {
        write_channel_table(&mut out, &channels)?;
    }
    Ok(())
}

/// The channel list, narrowed to a Space and to the conversations that hold
/// the words. The Hub keeps only the matches, so finding one conversation in a
/// large Space reads a few rows. An older Hub ignores `find` and answers with
/// the whole list, which `channel_holds_words` filters to the same result.
pub fn channels_route(space_id: Option<&str>, find: Option<&str>) -> String {
    let words = find.map(|words| words.split_whitespace().collect::<Vec<_>>().join(" "));
    let query = [("spaceId", space_id), ("find", words.as_deref())]
        .into_iter()
        .filter_map(|(name, value)| {
            value
                .filter(|value| !value.is_empty())
                .map(|value| (name, value))
        })
        .map(|(name, value)| format!("{name}={}", urlencoding::encode(value)))
        .collect::<Vec<_>>()
        .join("&");
    if query.is_empty() {
        HubRoutes::CHANNELS.to_string()
    } else {
        format!("{}?{query}", HubRoutes::CHANNELS)
    }
}

/// Whether a conversation's title, topic or summary holds every word, whatever the case.
///
/// The Hub applies the same rule to the list it answers; this keeps the
/// result the same against a Hub that does not.
pub fn channel_holds_words(channel: &protocol::SerializedChannel, words: &str) -> bool {
    let text = [&channel.name, &channel.topic, &channel.summary]
        .into_iter()
        .flatten()
        .map(|part| part.to_lowercase())
        .collect::<Vec<_>>()
        .join("\n");
    words
        .split_whitespace()
        .all(|word| text.contains(&word.to_lowercase()))
}

/// Found conversations with what tells them apart: last activity and summary.
fn write_found_channels(
    out: &mut impl Write,
    channels: &[protocol::SerializedChannel],
) -> io::Result<()> {
    for channel in channels {
        if !xmatrix_cli_core::stdout::write_line(
            out,
            format_args!(
                "{}  {}  {} messages  {}",
                channel_label(channel).bold(),
                channel_activity(channel),
                channel.message_count.unwrap_or(0),
                channel.id.dimmed()
            ),
        )? {
            return Ok(());
        }
        if let Some(summary) = channel
            .summary
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            && !xmatrix_cli_core::stdout::write_line(
                out,
                format_args!("  {}", summary.replace('\n', " ")),
            )?
        {
            return Ok(());
        }
    }
    xmatrix_cli_core::stdout::write_line(
        out,
        format_args!(
            "{} found. Read one with `xmatrix channel history <ID>`.",
            channels.len()
        ),
    )?;
    Ok(())
}

/// A conversation an open project's participant started, for the project's triage.
pub fn is_intake(channel: &protocol::SerializedChannel) -> bool {
    channel
        .metadata
        .as_ref()
        .and_then(|metadata| metadata.get("intakeOf"))
        .is_some_and(|value| value.is_string())
}

/// The Hub advances `updatedAt` with each message, so it orders by activity.
fn channel_activity(channel: &protocol::SerializedChannel) -> &str {
    channel.updated_at.as_str()
}

fn write_channel_table(
    out: &mut impl Write,
    channels: &[protocol::SerializedChannel],
) -> io::Result<()> {
    if !xmatrix_cli_core::stdout::write_line(
        out,
        format_args!(
            "{:<24} {:<8} {:<9} {:<24} {}",
            "NAME".bold(),
            "MODE".bold(),
            "MESSAGES".bold(),
            "PRESENCE".bold(),
            "ID".bold()
        ),
    )? {
        return Ok(());
    }

    for channel in channels {
        let label = channel_label(channel);
        let presence = channel_presence_labels(channel);
        if !xmatrix_cli_core::stdout::write_line(
            out,
            format_args!(
                "{:<24} {:<8} {:<9} {:<24} {}",
                label,
                channel.mode,
                channel.message_count.unwrap_or(0),
                presence,
                channel.id.dimmed()
            ),
        )? {
            return Ok(());
        }
    }
    Ok(())
}

fn resolve_channel_selector<'a>(
    channels: &'a [protocol::SerializedChannel],
    selector: &str,
) -> error::Result<&'a protocol::SerializedChannel> {
    let selector = selector.trim();
    if selector.is_empty() {
        return Err(CliError::Launch("channel root cannot be empty".into()));
    }

    let exact_route_id = channel_exact_route_id(selector);
    let route_token = channel_route_token(selector);
    let mut matches = exact_route_id
        .as_deref()
        .map(|channel_id| {
            channels
                .iter()
                .filter(|channel| channel.id == channel_id)
                .collect::<Vec<_>>()
        })
        .unwrap_or_default();
    if matches.is_empty() {
        matches = route_token
            .as_deref()
            .map(|token| {
                channels
                    .iter()
                    .filter(|channel| channel_entity_token(&channel.id) == token)
                    .collect::<Vec<_>>()
            })
            .unwrap_or_default();
    }
    if matches.is_empty() {
        let selector_key = route_key::slug(selector);
        matches = channels
            .iter()
            .filter(|channel| {
                channel.id == selector
                    || channel.id.starts_with(selector)
                    || channel
                        .name
                        .as_deref()
                        .is_some_and(|name| name.eq_ignore_ascii_case(selector))
                    || channel.name.as_deref().is_some_and(|name| {
                        let name_key = route_key::slug(name);
                        selector_key == name_key
                            || selector_key.starts_with(&format!("{name_key}-"))
                    })
            })
            .collect();
    }
    matches.sort_by(|left, right| left.id.cmp(&right.id));
    match matches.as_slice() {
        [channel] => Ok(*channel),
        [] => Err(CliError::Launch(format!(
            "channel root not found: {selector}"
        ))),
        _ => Err(CliError::Launch(format!(
            "channel root is ambiguous: {}",
            matches
                .iter()
                .map(|channel| format!("{} ({})", channel_label(channel), channel.id))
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
    if let Some(public_id) = route_key::share_short_id(selector, "f") {
        #[derive(Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct ShareResolveTarget {
            target_id: String,
        }
        #[derive(Deserialize)]
        struct ShareResolveResponse {
            target: ShareResolveTarget,
        }
        let route = format!("/api/share/resolve/channel/{public_id}");
        let response: ShareResolveResponse =
            http::request_json(&with_route(hub_url, &route), "GET", Some(token), None).await?;
        return Ok(response.target.target_id);
    }
    if let Some(channel_id) = channel_exact_route_id(selector) {
        return Ok(channel_id);
    }
    if channel_route_token(selector).is_none() {
        return Ok(selector.trim().to_string());
    }

    #[derive(Deserialize)]
    struct ChannelsResponse {
        channels: Vec<protocol::SerializedChannel>,
    }

    let response: ChannelsResponse = http::request_json(
        &with_route(hub_url, HubRoutes::CHANNELS),
        "GET",
        Some(token),
        None,
    )
    .await?;
    Ok(resolve_channel_selector(&response.channels, selector)?
        .id
        .clone())
}

fn channel_exact_route_id(selector: &str) -> Option<String> {
    route_key::last_segment(selector)?
        .split_once("--")
        .map(|(_, channel_id)| channel_id.trim().to_string())
        .filter(|channel_id| !channel_id.is_empty())
}

/// The `c…` short token of a web conversation link. A whole Channel id is
/// never one, even when its last group happens to read like one
/// (`…-c85ecbf13e77`): taking it for a token sent the lookup through the whole
/// catalog instead of straight to the Channel.
fn channel_route_token(selector: &str) -> Option<String> {
    let segment = route_key::last_segment(selector)?;
    if uuid::Uuid::parse_str(segment.trim()).is_ok() {
        return None;
    }
    route_key::key_token(&segment, 'c')
}

#[cfg(test)]
mod channel_route_token_tests {
    use super::channel_route_token;

    #[test]
    fn a_channel_id_is_not_a_route_token_even_when_its_last_group_starts_with_c() {
        for id in [
            "d7143690-1c45-3638-12ab-c85ecbf13e77",
            "D7143690-1C45-3638-12AB-C85ECBF13E77",
        ] {
            assert_eq!(channel_route_token(id), None, "{id}");
            assert_eq!(
                channel_route_token(&format!("https://xmatrix.sh/app/space/channels/{id}")),
                None,
                "{id} in a link"
            );
        }
    }

    #[test]
    fn a_web_link_token_is_still_one() {
        assert_eq!(
            channel_route_token("https://xmatrix.sh/app/space/channels/app-store-c1a2b3c4d5"),
            Some("c1a2b3c4d5".into())
        );
    }
}

fn channel_entity_token(channel_id: &str) -> String {
    route_key::entity_token('c', channel_id)
}

pub async fn cmd_spaces(hub_url: &str, token: &str) -> error::Result<()> {
    #[derive(Deserialize)]
    struct SpacesResponse {
        spaces: Vec<protocol::SerializedSpace>,
    }

    let response: SpacesResponse = http::request_json(
        &with_route(hub_url, HubRoutes::SPACES),
        "GET",
        Some(token),
        None,
    )
    .await?;

    if response.spaces.is_empty() {
        xmatrix_cli_core::stdout::write_stdout_line(format_args!("No spaces available."))?;
        return Ok(());
    }

    let mut out = io::stdout().lock();
    if !xmatrix_cli_core::stdout::write_line(
        &mut out,
        format_args!(
            "{:<24} {:<8} {:<24} {}",
            "NAME".bold(),
            "ROLE".bold(),
            "MEMBERS".bold(),
            "ID".bold()
        ),
    )? {
        return Ok(());
    }

    let current_user = config::load_session_for_hub(hub_url)
        .await
        .map(|session| session.user.id);
    for space in &response.spaces {
        let role = current_user
            .as_ref()
            .and_then(|user_id| {
                space
                    .members
                    .iter()
                    .find(|member| &member.user_id == user_id)
                    .map(|member| member.role.as_str())
            })
            .unwrap_or("-");
        if !xmatrix_cli_core::stdout::write_line(
            &mut out,
            format_args!(
                "{:<24} {:<8} {:<24} {}",
                space.name,
                role,
                space.members.len(),
                space.id.dimmed()
            ),
        )? {
            return Ok(());
        }
    }

    Ok(())
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SpaceDeletion {
    space_id: String,
    #[serde(default)]
    space_name: String,
    purge_after: String,
}

/// The Space named, or the Space of the conversation this Run works in.
async fn space_or_run_space(
    hub_url: &str,
    token: &str,
    space_id: Option<String>,
) -> error::Result<String> {
    if let Some(space_id) = space_id.filter(|value| !value.trim().is_empty()) {
        return xmatrix_cli_core::space_ref::resolve_space_ref(hub_url, token, &space_id).await;
    }
    let Some(conversation) = xmatrix_cli_core::run_env::var("XMATRIX_AUTO_JOIN_CHANNEL_ID")
        .ok()
        .filter(|value| !value.trim().is_empty())
    else {
        return Err(CliError::Launch(
            "pass <space-id> (outside a Run there is no conversation to resolve it from)".into(),
        ));
    };
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct PageSpace {
        space_id: String,
    }
    let route = format!(
        "/api/channels/{}/page-space",
        urlencoding::encode(&conversation)
    );
    let response: PageSpace =
        http::request_json(&with_route(hub_url, &route), "GET", Some(token), None).await?;
    Ok(response.space_id)
}

pub async fn cmd_space(hub_url: &str, token: &str, command: SpaceCommand) -> error::Result<()> {
    match command {
        SpaceCommand::LaunchTargets { space_id } => {
            let space_id = space_or_run_space(hub_url, token, space_id).await?;
            let route = format!(
                "/api/spaces/{}/launch-targets",
                urlencoding::encode(&space_id)
            );
            let value: serde_json::Value =
                http::request_json(&with_route(hub_url, &route), "GET", Some(token), None).await?;
            xmatrix_cli_core::stdout::write_stdout_line(format_args!(
                "{}",
                serde_json::to_string_pretty(&value)?
            ))?;
            Ok(())
        }
        SpaceCommand::Create { name } => {
            let space_name = name.join(" ").trim().to_string();
            if space_name.is_empty() {
                return Err(CliError::Launch("Space name cannot be empty".into()));
            }
            #[derive(Deserialize)]
            struct SpaceResponse {
                space: protocol::SerializedSpace,
            }
            let response: SpaceResponse = http::request_json(
                &with_route(hub_url, HubRoutes::SPACES),
                "POST",
                Some(token),
                Some(serde_json::json!({ "name": space_name })),
            )
            .await?;
            println!(
                "{} Created space {} ({})",
                "✓".green().bold(),
                response.space.name,
                response.space.id.dimmed()
            );
            Ok(())
        }
        SpaceCommand::Rename { space_id, name } => {
            let space_name = name.join(" ").trim().to_string();
            if space_name.is_empty() {
                return Err(CliError::Launch("Space name cannot be empty".into()));
            }
            http::request_json::<serde_json::Value>(
                &with_route(
                    hub_url,
                    &format!("/api/spaces/{}", urlencoding::encode(&space_id)),
                ),
                "PATCH",
                Some(token),
                Some(serde_json::json!({ "name": space_name })),
            )
            .await?;
            println!("{} Renamed space {}", "✓".green().bold(), space_id);
            Ok(())
        }
        SpaceCommand::Delete { space_id } => {
            #[derive(Deserialize)]
            struct DeleteResponse {
                deletion: SpaceDeletion,
            }
            let response: DeleteResponse = http::request_json(
                &with_route(
                    hub_url,
                    &format!("/api/spaces/{}", urlencoding::encode(&space_id)),
                ),
                "DELETE",
                Some(token),
                None,
            )
            .await?;
            println!(
                "{} Deleted space {}. It is purged after {}; until then restore it with: xmatrix space restore {}",
                "✓".green().bold(),
                space_id,
                response.deletion.purge_after,
                space_id
            );
            Ok(())
        }
        SpaceCommand::Restore { space_id } => {
            http::request_json::<serde_json::Value>(
                &with_route(
                    hub_url,
                    &format!("/api/spaces/{}/restore", urlencoding::encode(&space_id)),
                ),
                "POST",
                Some(token),
                None,
            )
            .await?;
            println!("{} Restored space {}", "✓".green().bold(), space_id);
            Ok(())
        }
        SpaceCommand::Deletions => {
            #[derive(Deserialize)]
            struct DeletionsResponse {
                deletions: Vec<SpaceDeletion>,
            }
            let response: DeletionsResponse = http::request_json(
                &with_route(hub_url, "/api/space-deletions"),
                "GET",
                Some(token),
                None,
            )
            .await?;
            if response.deletions.is_empty() {
                println!("No deleted spaces can be restored.");
            }
            for deletion in response.deletions {
                println!(
                    "{}  {}  purged after {}",
                    deletion.space_id.dimmed(),
                    deletion.space_name,
                    deletion.purge_after
                );
            }
            Ok(())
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
            http::request_json::<serde_json::Value>(
                &with_route(
                    hub_url,
                    &format!("/api/spaces/{}/members", urlencoding::encode(&space_id)),
                ),
                "POST",
                Some(token),
                Some(serde_json::json!({
                    "userId": user_id,
                    "role": role,
                    "email": email,
                    "name": name,
                })),
            )
            .await?;
            println!("{} Updated space member", "✓".green().bold());
            Ok(())
        }
        SpaceCommand::RemoveMember { space_id, user_id } => {
            http::request_json::<serde_json::Value>(
                &with_route(
                    hub_url,
                    &format!(
                        "/api/spaces/{}/members/{}",
                        urlencoding::encode(&space_id),
                        urlencoding::encode(&user_id)
                    ),
                ),
                "DELETE",
                Some(token),
                None,
            )
            .await?;
            println!("{} Removed space member", "✓".green().bold());
            Ok(())
        }
    }
}

/// What an Agent's message writes into pages (`⟦write page:<id>⟧ … ⟦/write⟧`) goes into those pages now,
/// as its reply's words would, and the message keeps a note of where each went instead of the words.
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
        .any(|part| matches!(part, PageWritePart::Write { .. }))
    {
        return message.to_string();
    }
    let connector = PageCoWriteConnector::new(
        hub_url.to_string(),
        std::sync::Arc::new(std::sync::RwLock::new(token.to_string())),
    );
    let mut sent = String::new();
    for part in parts {
        match part {
            PageWritePart::Text(text) => sent.push_str(&text),
            PageWritePart::Write { page, body } => {
                match connector.write_once(channel_id, &page, &body).await {
                    Ok(problems) if problems.is_empty() => {
                        eprintln!("{} Wrote into page {page}", "✓".green().bold());
                        sent.push_str(&format!("(written into page:{page})"));
                    }
                    Ok(problems) => {
                        for problem in &problems {
                            eprintln!("{} page {page}: {problem}", "⚠".yellow().bold());
                        }
                        sent.push_str(&format!(
                            "(not all written into page:{page}: {})",
                            problems.join(" ")
                        ));
                    }
                    Err(error) => {
                        eprintln!(
                            "{} Could not write into page {page}: {error}; `xmatrix page edit` writes into a page that takes no live words",
                            "⚠".yellow().bold()
                        );
                        sent.push_str(&format!("(could not write into page:{page})"));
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
    /// Summons this send did not ask to start: they stay mentions.
    #[serde(default, rename = "mentionsNotLaunched")]
    mentions_not_launched: Vec<String>,
    /// Lifecycle commands in the message (stop, reborn, handoff) that did nothing.
    #[serde(default, rename = "commandRefusals")]
    command_refusals: Vec<String>,
}

/// One message as the Channel's append route takes it.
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
    /// The bindings of attachments already uploaded for this message.
    attachments: Vec<serde_json::Value>,
}

/// Single source of truth for keys permitted on journaled channel message
/// append payloads (shared with `runtime_daemon_message_send::private_payload`).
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

/// The body of the append request for `message` from `sender`.
fn message_payload(
    sender: AgentSenderIdentity,
    message: OutgoingMessage<'_>,
) -> serde_json::Map<String, serde_json::Value> {
    let OutgoingMessage {
        channel_id: _,
        client_message_id,
        body,
        final_for,
        reply_to,
        after,
        under,
        wait,
        launch,
        attachments,
    } = message;
    let mut payload = serde_json::Map::new();
    payload.insert("body".into(), serde_json::Value::String(body));
    if let Some(id) = final_for {
        payload.insert(
            "finalReplyExecutionId".into(),
            serde_json::Value::String(id.to_string()),
        );
    }
    if let Some(id) = reply_to {
        payload.insert(
            "replyToMessageId".into(),
            serde_json::Value::String(id.to_string()),
        );
    }
    if let Some(id) = after {
        payload.insert(
            "afterMessageId".into(),
            serde_json::Value::String(id.to_string()),
        );
    }
    if let Some(id) = under {
        payload.insert(
            "underMessageId".into(),
            serde_json::Value::String(id.to_string()),
        );
    }
    if wait {
        payload.insert("awaitsResponse".into(), serde_json::Value::Bool(true));
    }
    if launch {
        payload.insert("launch".into(), serde_json::Value::Bool(true));
    }
    payload.insert(
        "clientMessageId".into(),
        serde_json::Value::String(client_message_id.to_string()),
    );
    for (key, value) in [
        ("senderAgentId", sender.agent_id),
        ("senderAgentName", sender.agent_name),
        ("senderAgentInstanceId", sender.instance_id),
        ("senderRunId", sender.run_id),
        ("senderExecutionKey", sender.execution_key),
    ] {
        if let Some(value) = value {
            payload.insert(key.into(), serde_json::Value::String(value));
        }
    }
    if !attachments.is_empty() {
        payload.insert("attachments".into(), serde_json::Value::Array(attachments));
    }
    payload
}

/// Append `message` to its Channel as `sender`: an Agent's goes through its
/// daemon's send journal. `xmatrix send`
/// and a reply the runtime sends for its Agent (`marked_reply`) both end here.
async fn append_message(
    hub_url: &str,
    token: &str,
    sender: AgentSenderIdentity,
    message: OutgoingMessage<'_>,
) -> std::result::Result<SendResponse, CliError> {
    let has_agent_sender_identity = sender.has_identity();
    let (channel_id, client_message_id, launch, has_placement) = (
        message.channel_id,
        message.client_message_id,
        message.launch,
        message.after.is_some() || message.under.is_some(),
    );
    let payload = message_payload(sender, message);

    if has_agent_sender_identity {
        xmatrix_cli_core::presentation_barrier::wait_for_current_presentation().await;
    }
    let append_url = with_route(
        hub_url,
        &format!("/api/channels/{}/messages", urlencoding::encode(channel_id)),
    );
    let response = match http::request_journaled_message::<SendResponse>(
        &append_url,
        token,
        serde_json::Value::Object(payload),
        has_agent_sender_identity,
    )
    .await
    {
        Ok(response) => response,
        // A daemon from before --launch or after:/under: refuses the field before
        // anything is sent; dropping it would misroute summons or block placement.
        Err(error)
            if (launch || has_placement)
                && error
                    .to_string()
                    .contains("Journaled send contains unsupported fields") =>
        {
            let feature = if launch {
                "--launch"
            } else {
                "after:/under: block placement"
            };
            return Err(CliError::Launch(format!(
                "{error}. This machine's xMatrix daemon is too old for {feature}: run `xmatrix update`, then send again."
            )));
        }
        Err(error) => return Err(error),
    };
    if response.message.message_id != client_message_id || response.message.channel_id != channel_id
    {
        return Err(CliError::Relay(format!(
            "The send response did not confirm message {client_message_id} in the requested Channel"
        )));
    }
    Ok(response)
}

pub(crate) struct SendOptions<'a> {
    pub message_parts: &'a [String],
    pub attachment_paths: &'a [PathBuf],
    pub read_stdin: bool,
    /// A UTF-8 file holding the whole message body.
    pub body_file: Option<&'a Path>,
    pub escape_newlines: bool,
    pub message_id: Option<&'a str>,
    pub final_for: Option<&'a str>,
    pub reply_to: Option<&'a str>,
    /// The sender is waiting on whoever the message mentions.
    pub wait: bool,
    /// Start the Agents the message summons; without it they are only mentioned.
    pub launch: bool,
}

pub(crate) async fn cmd_send(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    options: SendOptions<'_>,
) -> error::Result<()> {
    let SendOptions {
        message_parts,
        attachment_paths,
        read_stdin,
        body_file,
        escape_newlines,
        message_id,
        final_for,
        reply_to,
        wait,
        launch,
    } = options;
    if let Some(id) = final_for
        && uuid::Uuid::parse_str(id)
            .ok()
            .is_none_or(|uuid| uuid.to_string() != id)
    {
        return Err(CliError::Launch(
            "--final-for requires a canonical execution UUID".into(),
        ));
    }
    let client_message_id = match message_id {
        Some(id) => message_receipt::validated_message_id(id)?.to_string(),
        None => uuid::Uuid::new_v4().to_string(),
    };
    let message =
        build_send_message_body(message_parts, read_stdin, body_file, escape_newlines).await?;
    if message.is_empty() {
        return Err(CliError::Launch(missing_body_message(attachment_paths)));
    }
    let attachments = load_channel_file_attachments(attachment_paths)?;
    let channel_id = &resolve_channel_reference(hub_url, token, channel_id).await?;

    let sender = AgentSenderIdentity::from_env();
    let has_agent_sender_identity = sender.has_identity();

    // Identity isolation: inside an agent session a send MUST be attributed to the agent. If no
    // agent identity is present, refuse rather than silently posting as the launching user —
    // "I launched you, so you can only send as your own identity."
    let in_agent_session = agent_sender_env_value(&["XMATRIX_AGENT_SESSION"]).is_some();
    let in_daemon_agent_lineage = if has_agent_sender_identity {
        false
    } else {
        process_descends_from_persisted_daemon_agent_run()
    };
    if should_refuse_user_attributed_send_without_agent_identity(
        in_agent_session,
        in_daemon_agent_lineage,
        has_agent_sender_identity,
    ) {
        return Err(CliError::Launch(
            "Agent session: refusing to send as the launching user — no agent identity was \
             available (expected XMATRIX_AGENT_NAME / XMATRIX_RUN_ID / XMATRIX_EXECUTION_KEY)"
                .into(),
        ));
    }
    // Expose the operation identity before any message/attachment network write,
    // including when the later response is lost. Reuse it for receipt lookup.
    if final_for.is_some() && !sender.is_run_session() {
        return Err(CliError::Launch(
            "--final-for requires the authenticated Agent Run session".into(),
        ));
    }
    // An Agent's message writes into pages as its reply does; a retry of the same send writes nothing again.
    let written = if has_agent_sender_identity && message_id.is_none() {
        write_message_into_pages(hub_url, token, channel_id, &message).await
    } else {
        message.clone()
    };
    let message = written;
    eprintln!("Sending message {client_message_id}");
    let uploaded = upload_channel_file_attachments(
        hub_url,
        token,
        channel_id,
        &client_message_id,
        attachments,
    )
    .await?;

    let outgoing = OutgoingMessage {
        channel_id,
        client_message_id: &client_message_id,
        body: message,
        final_for,
        reply_to,
        after: None,
        under: None,
        wait,
        launch,
        attachments: uploaded_attachment_bindings(&uploaded),
    };
    let response = append_message(hub_url, token, sender, outgoing).await?;

    println!(
        "{} Sent to channel {} ({})",
        "✓".green().bold(),
        channel_id,
        response.message.message_id.dimmed()
    );
    if response
        .send_operation
        .as_ref()
        .is_some_and(|operation| operation.recovered_from_receipt)
    {
        println!("The existing receipt was recovered.");
    }
    if !response.mentions_not_launched.is_empty() {
        println!(
            "Not started, only mentioned: {}. To start an Agent, send with --launch.",
            response.mentions_not_launched.join(", ")
        );
    }
    if !response.command_refusals.is_empty() {
        return Err(CliError::Launch(command_refusal_message(
            &response.command_refusals,
        )));
    }

    Ok(())
}

/// The message is published; its command was not carried out. Saying so as
/// an error stops an Agent from reporting a stop or reborn that never happened.
fn command_refusal_message(refusals: &[String]) -> String {
    format!(
        "The message was sent, but its command did nothing:\n{}\nAddress an Instance by its \
         number in this Channel, as in `@deepseek:3`, never by its full Instance id, or update \
         collaborators declaratively.",
        refusals
            .iter()
            .map(|refusal| format!("- {refusal}"))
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

impl UploadedMessageAttachment {
    fn binding(&self) -> serde_json::Value {
        serde_json::json!({
            "attachmentId": self.attachment_id,
            "objectKey": self.object_key,
            "contentHash": self.content_hash,
            "encodedBytes": self.encoded_bytes,
            "mimeType": self.mime_type,
            "name": self.name,
        })
    }
}

pub(crate) fn load_channel_file_attachments(
    paths: &[PathBuf],
) -> error::Result<Vec<PendingFileAttachment>> {
    let mut attachments = Vec::with_capacity(paths.len());
    for path in paths {
        let metadata = std::fs::metadata(path)
            .map_err(|err| CliError::Launch(format!("Cannot read {}: {err}", path.display())))?;
        if !metadata.is_file() {
            return Err(CliError::Launch(format!(
                "{} is not a file",
                path.display()
            )));
        }
        let size = metadata.len();
        if size == 0 || size > CHANNEL_FILE_ATTACHMENT_MAX_BYTES {
            return Err(CliError::Launch(format!(
                "{} must be between 1 byte and {} GiB",
                path.display(),
                CHANNEL_FILE_ATTACHMENT_MAX_BYTES >> 30
            )));
        }

        let mime_type = xmatrix_cli_core::media_types::media_type_for_path(path);
        // Hashed from disk in chunks; the upload reads the file again as it sends it.
        let (content_hash, size) = xmatrix_cli_core::private_upload::sha256_file(path)
            .map_err(|err| CliError::Launch(format!("Cannot read {}: {err}", path.display())))?;
        let name = path
            .file_name()
            .and_then(|value| value.to_str())
            .unwrap_or("attachment")
            .chars()
            .take(120)
            .collect::<String>();

        attachments.push(PendingFileAttachment {
            name,
            mime_type: mime_type.to_string(),
            path: path.clone(),
            size,
            content_hash,
        });
    }

    Ok(attachments)
}

#[doc(hidden)]
pub fn load_channel_image_attachments(
    paths: &[PathBuf],
) -> error::Result<Vec<PendingFileAttachment>> {
    load_channel_file_attachments(paths)
}

/// Visibility scope an uploaded attachment object must be registered under.
///
/// Mirrors the Hub's `channelScope`: a closed Channel isolates to
/// `channel:<id>`, an open one rides its Space scope. An unknown mode keeps the
/// old channel-scoped guess so callers that cannot see the Channel at all
/// behave as before.
fn attachment_visibility_scope_id(
    channel_id: &str,
    mode: Option<&str>,
    space_id: Option<&str>,
) -> error::Result<String> {
    match mode {
        Some("closed") | None => Ok(format!("channel:{channel_id}")),
        Some(_) => space_id
            .map(|space_id| format!("space:{space_id}"))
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
    #[derive(Deserialize)]
    struct ChannelsResponse {
        channels: Vec<protocol::SerializedChannel>,
    }

    if attachments.is_empty() {
        return Ok(Vec::new());
    }
    /* The scope has to match what the Hub computes for the message itself
    (relay-authority-domain-commands channelScope), or binding the uploaded object
    fails with "verified canonical attachment ref is unavailable". The Channel's
    mode and Space come from the channel list narrowed to this Channel's
    family: the whole list of a large Space is megabytes for one row. */
    let listed: ChannelsResponse = http::request_json(
        &with_route(hub_url, &read_context::channel_family_route(channel_id)),
        "GET",
        Some(token),
        None,
    )
    .await?;
    let channel = listed
        .channels
        .into_iter()
        .find(|candidate| candidate.id == channel_id);
    let visibility_scope_id = attachment_visibility_scope_id(
        channel_id,
        channel.as_ref().map(|channel| channel.mode.as_str()),
        channel
            .as_ref()
            .and_then(|channel| channel.space_id.as_deref()),
    )?;
    let mut uploaded = Vec::with_capacity(attachments.len());
    for attachment in attachments {
        let encoded_bytes = attachment.size;
        let requested_id = uuid::Uuid::new_v4().to_string();
        let attachment_id = xmatrix_cli_core::private_upload::upload(
            hub_url,
            token,
            xmatrix_cli_core::private_upload::PrivateFile {
                scope: &visibility_scope_id,
                owner_kind: "message_attachment",
                owner_id: message_id,
                ref_id: &requested_id,
                content_hash: &attachment.content_hash,
                mime_type: &attachment.mime_type,
                path: &attachment.path,
                size: attachment.size,
            },
        )
        .await?;
        // The owner already holds these bytes under one ref. A second file of
        // the same bytes reuses that id; sending it twice would conflict.
        if uploaded
            .iter()
            .any(|item: &UploadedMessageAttachment| item.attachment_id == attachment_id)
        {
            continue;
        }
        uploaded.push(UploadedMessageAttachment {
            attachment_id,
            object_key: format!("objects/{}", attachment.content_hash),
            content_hash: attachment.content_hash,
            encoded_bytes,
            mime_type: attachment.mime_type,
            name: attachment.name,
        });
    }
    Ok(uploaded)
}

fn uploaded_attachment_bindings(uploaded: &[UploadedMessageAttachment]) -> Vec<serde_json::Value> {
    uploaded
        .iter()
        .map(UploadedMessageAttachment::binding)
        .collect()
}

pub fn agent_sender_env_value(names: &[&str]) -> Option<String> {
    names.iter().find_map(|name| {
        xmatrix_cli_core::run_env::var(name)
            .ok()
            .map(|value| value.trim().to_string())
            .filter(|value| !value.is_empty())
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

    /// Whether this is an authenticated Agent Run: only one names the
    /// execution a final reply ends.
    fn is_run_session(&self) -> bool {
        self.run_id.is_some() && self.execution_key.is_some() && self.instance_id.is_some()
    }

    fn has_identity(&self) -> bool {
        has_agent_sender_identity(
            self.agent_name.as_deref(),
            self.agent_id.as_deref(),
            self.instance_id.as_deref(),
            self.run_id.as_deref(),
            self.execution_key.as_deref(),
        )
    }
}

fn has_agent_sender_identity(
    sender_agent_name: Option<&str>,
    sender_agent_id: Option<&str>,
    sender_agent_instance_id: Option<&str>,
    sender_run_id: Option<&str>,
    sender_execution_key: Option<&str>,
) -> bool {
    sender_agent_name.is_some()
        || sender_agent_id.is_some()
        || sender_agent_instance_id.is_some()
        || sender_run_id.is_some()
        || sender_execution_key.is_some()
}

fn should_refuse_user_attributed_send_without_agent_identity(
    in_agent_session_env: bool,
    in_daemon_agent_lineage: bool,
    has_agent_sender_identity: bool,
) -> bool {
    !has_agent_sender_identity && (in_agent_session_env || in_daemon_agent_lineage)
}

/// Returns true when the current process is executing inside an xMatrix agent
/// run rather than as an interactive human CLI session.
///
/// This is the credential-isolation gate: an agent shares the launching user's
/// OS account, so any CLI command it runs could otherwise fall back to the
/// user's saved session (`~/.config/xmatrix/config.json`) and act as the human.
/// Detection combines launcher/attribution environment markers with the
/// tamper-resistant daemon-run process lineage, so an agent that deliberately
/// unsets its `XMATRIX_*` environment is still recognized through its parent
/// process chain and cannot silently downgrade to the human credential path.
pub fn running_inside_agent_execution_context() -> bool {
    let in_agent_session = agent_sender_env_value(&["XMATRIX_AGENT_SESSION"]).is_some();
    let has_agent_identity = has_agent_sender_identity(
        agent_sender_env_value(&["XMATRIX_AGENT_NAME", "XMATRIX_AGENT_NAME_OVERRIDE"]).as_deref(),
        agent_sender_env_value(&["XMATRIX_AGENT_ID", "XMATRIX_AGENT_IDENTITY_ID_OVERRIDE"])
            .as_deref(),
        agent_sender_env_value(&["XMATRIX_AGENT_INSTANCE_ID"]).as_deref(),
        agent_sender_env_value(&["XMATRIX_RUN_ID"]).as_deref(),
        agent_sender_env_value(&["XMATRIX_EXECUTION_KEY"]).as_deref(),
    );
    is_agent_execution_context(
        in_agent_session,
        has_agent_identity,
        process_descends_from_persisted_daemon_agent_run(),
    )
}

fn is_agent_execution_context(
    in_agent_session_env: bool,
    has_agent_identity_env: bool,
    in_daemon_agent_lineage: bool,
) -> bool {
    in_agent_session_env || has_agent_identity_env || in_daemon_agent_lineage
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
    if persisted_daemon_agent_run_ancestor_pid().is_some() {
        return true;
    }
    // Several matching Jobs name no single Run to act for, but still prove
    // this is an Agent's command: fail closed on the Owner session.
    #[cfg(windows)]
    {
        persisted_daemon_agent_run_pids()
            .into_iter()
            .any(xmatrix_process_tree::current_process_in_run_job)
    }
    #[cfg(not(windows))]
    false
}

/// Returns the exact daemon-managed Agent wrapper PID in the current process
/// ancestry. This remains available when a provider strips the inherited
/// `XMATRIX_*` environment from tool subprocesses.
pub fn persisted_daemon_agent_run_ancestor_pid() -> Option<u32> {
    let tracked_pids = persisted_daemon_agent_run_pids();
    if tracked_pids.is_empty() {
        return None;
    }
    #[cfg(windows)]
    {
        // The parent chain breaks when a process between the wrapper and this
        // command exits first (launcher shims, restarted provider shells), and
        // a provider may also strip `XMATRIX_*`. Membership in the wrapper's
        // kill-on-close Job survives both, so it decides when the chain
        // cannot; otherwise such a command fell back to the Owner's session
        // and posted as the human (#2051).
        xmatrix_process_tree::parent_process_ids()
            .and_then(|parents| {
                tracked_ancestor_pid(std::process::id(), &tracked_pids, |pid| {
                    parents.get(&pid).copied()
                })
            })
            .or_else(|| {
                run_job_owner_pid(
                    &tracked_pids,
                    xmatrix_process_tree::current_process_in_run_job,
                )
            })
    }
    #[cfg(not(windows))]
    tracked_ancestor_pid(std::process::id(), &tracked_pids, parent_process_id)
}

/// The tracked Agent wrapper whose Job this process belongs to. Exactly one
/// match is required: anything else is not evidence of one Run.
#[cfg(any(windows, test))]
fn run_job_owner_pid(tracked_pids: &HashSet<u32>, in_job_of: impl Fn(u32) -> bool) -> Option<u32> {
    let mut owners = tracked_pids.iter().copied().filter(|pid| in_job_of(*pid));
    let owner = owners.next()?;
    owners.next().is_none().then_some(owner)
}

fn persisted_daemon_agent_run_pids() -> HashSet<u32> {
    let mut runs = read_persisted_daemon_runs_for_send_guard();
    runs.extend(read_persisted_daemon_run_sidecars_for_send_guard());
    runs.into_iter()
        .filter(daemon_run_is_recent_agent_context)
        .map(|run| run.pid)
        .collect()
}

fn read_persisted_daemon_runs_for_send_guard() -> Vec<PersistedDaemonRunForSendGuard> {
    let path = config::config_dir().join("daemon-run-registry.json");
    let Ok(raw) = std::fs::read_to_string(path) else {
        return Vec::new();
    };
    serde_json::from_str::<Vec<PersistedDaemonRunForSendGuard>>(&raw).unwrap_or_default()
}

fn read_persisted_daemon_run_sidecars_for_send_guard() -> Vec<PersistedDaemonRunForSendGuard> {
    let dir = config::daemon_run_log_dir();
    config::daemon_run_sidecar_paths(&dir)
        .filter_map(|path| {
            let raw = std::fs::read_to_string(path).ok()?;
            serde_json::from_str::<PersistedDaemonRunForSendGuard>(&raw).ok()
        })
        .collect()
}

fn daemon_run_is_recent_agent_context(run: &PersistedDaemonRunForSendGuard) -> bool {
    const MAX_DAEMON_RUN_STATUS_AGE_MILLIS: u64 = 7 * 24 * 60 * 60 * 1000;
    if run.run_id.is_none() && run.execution_key.is_none() {
        return false;
    }
    let Some(path) = run.status_file_path.as_deref() else {
        return false;
    };
    let Ok(raw) = std::fs::read_to_string(path) else {
        return false;
    };
    let Ok(marker) = serde_json::from_str::<DaemonRunStatusForSendGuard>(&raw) else {
        return false;
    };
    marker.pid == run.pid
        && unix_millis_now_for_send_guard().saturating_sub(marker.updated_at_millis)
            <= MAX_DAEMON_RUN_STATUS_AGE_MILLIS
}

fn unix_millis_now_for_send_guard() -> u64 {
    config::unix_now_secs().saturating_mul(1000)
}

#[cfg(test)]
fn process_descends_from_tracked_pid(
    current_pid: u32,
    tracked_pids: &HashSet<u32>,
    parent_lookup: impl FnMut(u32) -> Option<u32>,
) -> bool {
    tracked_ancestor_pid(current_pid, tracked_pids, parent_lookup).is_some()
}

fn tracked_ancestor_pid(
    current_pid: u32,
    tracked_pids: &HashSet<u32>,
    mut parent_lookup: impl FnMut(u32) -> Option<u32>,
) -> Option<u32> {
    if tracked_pids.contains(&current_pid) {
        return Some(current_pid);
    }
    let mut seen = HashSet::new();
    let mut pid = current_pid;
    for _ in 0..64 {
        if !seen.insert(pid) {
            return None;
        }
        let parent = parent_lookup(pid)?;
        if parent == 0 || parent == pid {
            return None;
        }
        if tracked_pids.contains(&parent) {
            return Some(parent);
        }
        pid = parent;
    }
    None
}

#[cfg(unix)]
fn parent_process_id(pid: u32) -> Option<u32> {
    let output = std::process::Command::new("ps")
        .args(["-o", "ppid=", "-p", &pid.to_string()])
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    String::from_utf8_lossy(&output.stdout)
        .trim()
        .parse::<u32>()
        .ok()
}

#[cfg(all(not(unix), not(windows)))]
fn parent_process_id(_pid: u32) -> Option<u32> {
    None
}

pub async fn cmd_channel(hub_url: &str, token: &str, command: ChannelCommand) -> error::Result<()> {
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
            let channel_id = resolve_channel_reference(hub_url, token, &channel_id).await?;
            if !wait {
                return cmd_channel_subscribe(
                    hub_url,
                    token,
                    &channel_id,
                    &pull_request,
                    under.as_deref(),
                    after.as_deref(),
                )
                .await
                .map(|_| ());
            }
            let token = token.to_string();
            subscription_wait::cmd_channel_subscribe_wait(
                hub_url,
                || std::future::ready(Ok(token.clone())),
                &channel_id,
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
            let channel_id = resolve_channel_reference(hub_url, token, &channel_id).await?;
            cmd_channel_unsubscribe(
                hub_url,
                token,
                &channel_id,
                target.as_deref(),
                id.as_deref(),
                provider.as_deref(),
                kind.as_deref(),
            )
            .await
        }
        ChannelCommand::Subscriptions { channel_id, json } => {
            let channel_id = resolve_channel_reference(hub_url, token, &channel_id).await?;
            cmd_channel_subscriptions(hub_url, token, &channel_id, json).await
        }
        ChannelCommand::MetadataHistory {
            channel_id,
            before_revision,
            revision,
            limit,
        } => {
            let channel_id = resolve_channel_reference(hub_url, token, &channel_id).await?;
            let mut route = format!(
                "/api/channels/{}/metadata-history?limit={limit}",
                urlencoding::encode(&channel_id)
            );
            if let Some(n) = before_revision {
                route.push_str(&format!("&beforeRevision={n}"));
            }
            if let Some(n) = revision {
                route.push_str(&format!("&revision={n}"));
            }
            let response: serde_json::Value =
                http::request_json(&with_route(hub_url, &route), "GET", Some(token), None).await?;
            println!(
                "{}",
                serde_json::to_string_pretty(&response).unwrap_or_default()
            );
            Ok(())
        }
        ChannelCommand::MetadataRestore {
            channel_id,
            revision,
            expected_revision,
        } => {
            let channel_id = resolve_channel_reference(hub_url, token, &channel_id).await?;
            let route = format!(
                "/api/channels/{}/metadata-restore",
                urlencoding::encode(&channel_id)
            );
            let response: serde_json::Value = http::request_json(&with_route(hub_url, &route), "POST", Some(token),
                Some(serde_json::json!({ "revision": revision, "expectedRevision": expected_revision }))).await?;
            println!(
                "{}",
                serde_json::to_string_pretty(&response).unwrap_or_default()
            );
            Ok(())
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
                let source = source_space.as_deref().unwrap_or_default();
                let proposal_id = proposal.as_deref().unwrap_or_default();
                let response: serde_json::Value = http::request_json(
                    &with_route(
                        hub_url,
                        &format!(
                            "/api/spaces/{}/channel-transfers/{}/ack",
                            urlencoding::encode(source),
                            urlencoding::encode(proposal_id)
                        ),
                    ),
                    "POST",
                    Some(token),
                    Some(serde_json::json!({ "role": role })),
                )
                .await?;
                println!(
                    "{}",
                    serde_json::to_string_pretty(&response).unwrap_or_default()
                );
                return Ok(());
            }
            let channel_id = resolve_channel_reference(hub_url, token, &channel_id).await?;
            let space_id = space.unwrap_or_default();
            let response: serde_json::Value = http::request_json(
                &with_route(
                    hub_url,
                    &format!(
                        "/api/channels/{}/transfer-proposals",
                        urlencoding::encode(&channel_id)
                    ),
                ),
                "POST",
                Some(token),
                Some(serde_json::json!({ "spaceId": space_id })),
            )
            .await?;
            println!(
                "{}",
                serde_json::to_string_pretty(&response).unwrap_or_default()
            );
            println!(
                "Proposal created. Human admins must separately confirm outbound and inbound in Web or with --proposal <id> --source-space <id> --ack <role>. Agents must stop here."
            );
            Ok(())
        }
        ChannelCommand::Visibility { channel_id, state } => {
            let channel_id = resolve_channel_reference(hub_url, token, &channel_id).await?;
            cmd_channel_visibility(hub_url, token, &channel_id, state).await
        }
        ChannelCommand::Worktree { channel_id, state } => {
            let channel_id = resolve_channel_reference(hub_url, token, &channel_id).await?;
            cmd_channel_worktree(hub_url, token, &channel_id, state).await
        }
        ChannelCommand::History {
            channel_id,
            limit,
            order,
        } => {
            let channel_id = resolve_channel_reference(hub_url, token, &channel_id).await?;
            cmd_channel_history(hub_url, token, &channel_id, limit.map(|n| n as usize), order)
                .await
        }
        ChannelCommand::Chat { channel_id, limit } => {
            let channel_id = resolve_channel_reference(hub_url, token, &channel_id).await?;
            cmd_channel_chat(hub_url, token, &channel_id, limit).await
        }
        ChannelCommand::Doc { command } => cmd_channel_doc(hub_url, token, command).await,
        ChannelCommand::Comment { command } => {
            cmd_channel_inline_comment(hub_url, token, command).await
        }
    }
}

/// A send's body can also be resent from a file.
const SEND_TEXT_ROUTES: TextRoutes<'static> = TextRoutes {
    stdin: true,
    file_flag: Some("--file"),
};

/// Why a send without a body was refused. A message is its text; a file sent alone is a reply
/// nobody can read in the conversation.
fn missing_body_message(attachment_paths: &[PathBuf]) -> String {
    let Some(first) = attachment_paths.first() else {
        return "A message needs a body: pass it as arguments, on --stdin, or with --file <path>."
            .into();
    };
    let path = first.display();
    format!(
        "Nothing was sent: the message has no body, and --attachment only attaches a file. If {path} holds the reply, send its text with `--file {path}`. To attach it, add a body that says what it is."
    )
}

/// Why `--file` beside another body was refused: it is the body, and the sender most likely
/// meant to attach the file.
fn second_body_message(path: &Path) -> String {
    let path = path.display();
    format!(
        "Nothing was sent: --file reads the message body from {path}, and this send already has a body. To attach {path} to that body, use `--attachment {path}`."
    )
}

async fn build_send_message_body(
    message_parts: &[String],
    read_stdin: bool,
    body_file: Option<&Path>,
    escape_newlines: bool,
) -> error::Result<String> {
    let arguments = message_parts.join(" ");
    text_input::ensure_text_intact(
        "message",
        &arguments,
        TextSource::Argument,
        SEND_TEXT_ROUTES,
    )?;
    let mut message = if let Some(path) = body_file {
        if read_stdin || !arguments.trim().is_empty() {
            return Err(CliError::Launch(second_body_message(path)));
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
            arguments
        } else {
            format!("{arguments}\n{input}")
        }
    } else {
        arguments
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
    #[derive(Deserialize)]
    struct CreateResponse {
        channel: protocol::SerializedChannel,
    }

    let mode = mode.trim().to_ascii_lowercase();
    if mode != "open" && mode != "closed" {
        return Err(CliError::Launch(
            "channel mode must be open or closed".into(),
        ));
    }

    let sender = AgentSenderIdentity::from_env();
    let has_agent_sender_identity = sender.has_identity();
    let in_agent_session = agent_sender_env_value(&["XMATRIX_AGENT_SESSION"]).is_some();
    let in_daemon_agent_lineage = if has_agent_sender_identity {
        false
    } else {
        process_descends_from_persisted_daemon_agent_run()
    };
    if should_refuse_user_attributed_send_without_agent_identity(
        in_agent_session,
        in_daemon_agent_lineage,
        has_agent_sender_identity,
    ) {
        return Err(CliError::Launch(
            "Agent session: refusing to create a channel as the launching user — no agent identity was \
             available (expected XMATRIX_AGENT_NAME / XMATRIX_RUN_ID / XMATRIX_EXECUTION_KEY)"
                .into(),
        ));
    }

    let response: CreateResponse = http::request_json(
        &with_route(hub_url, HubRoutes::CHANNELS),
        "POST",
        Some(token),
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
        channel_label(&response.channel),
        response.channel.id.dimmed()
    );
    Ok(())
}

/// The create request the Hub accepts. The Hub owns the Channel Summary and
/// attributes the creator from the authenticated principal, so neither a
/// `summary` nor caller-claimed sender fields are sent; `--topic` is the
/// caller's description. Without a name it is a new conversation, as the web
/// starts one: xMatrix names it from its first message, which Jev may also
/// read as work for an Agent.
fn channel_create_body(
    name: &str,
    space_id: Option<&str>,
    topic: Option<&str>,
    mode: &str,
) -> serde_json::Value {
    let mut body = if name.is_empty() {
        serde_json::json!({
            "name": "New conversation",
            "mode": mode,
            "metadata": { "createdBy": "cli", "autoName": true },
        })
    } else {
        serde_json::json!({
            "name": name,
            "mode": mode,
            "metadata": { "createdBy": "cli" },
        })
    };
    let fields = [("spaceId", space_id), ("topic", topic)];
    for (key, value) in fields {
        if let Some(value) = value.map(str::trim).filter(|value| !value.is_empty()) {
            body[key] = serde_json::Value::String(value.to_string());
        }
    }
    body
}

pub(crate) fn edit_message_payload(
    body: &str,
    options: EditMessageOptions<'_>,
) -> serde_json::Map<String, serde_json::Value> {
    let mut payload = serde_json::Map::new();
    payload.insert("body".into(), serde_json::Value::String(body.to_string()));
    if let Some(base_body) = options.base_body {
        payload.insert(
            "baseBody".into(),
            serde_json::Value::String(base_body.to_string()),
        );
    }
    payload
}

pub(crate) async fn edit_channel_message(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    message_id: &str,
    body: &str,
    options: EditMessageOptions<'_>,
) -> error::Result<EditMessageOutcome> {
    let body = body.trim();
    if body.is_empty() {
        return Err(CliError::Launch("a new message body is required".into()));
    }
    let message_id = message_receipt::validated_message_id(message_id.trim())?;
    let resolved_channel_id = resolve_channel_reference(hub_url, token, channel_id).await?;
    let payload = edit_message_payload(body, options);
    let response = http::request_json::<serde_json::Value>(
        &with_route(
            hub_url,
            &format!(
                "/api/channels/{}/messages/{}",
                urlencoding::encode(&resolved_channel_id),
                urlencoding::encode(message_id)
            ),
        ),
        "PATCH",
        Some(token),
        Some(serde_json::Value::Object(payload)),
    )
    .await?;
    let message = response.get("message").unwrap_or(&response);
    let committed_body = message
        .get("body")
        .or_else(|| response.get("body"))
        .and_then(|value| value.as_str())
        .map(str::to_string);
    let sequence = message
        .get("sequence")
        .or_else(|| response.get("sequence"))
        .and_then(|value| value.as_u64())
        .filter(|seq| *seq > 0);
    Ok(EditMessageOutcome {
        body: committed_body,
        sequence,
    })
}

/// The Hub answers once it is decided, so the caller knows whether the pull
/// request will report to the conversation before it stops watching it.
fn is_workflow_run_url(url: &str) -> bool {
    url.trim().starts_with("https://github.com/") && url.contains("/actions/runs/")
}

/// What a subscription left to wait for.
pub(crate) enum Subscribed {
    /// Its report is still to come.
    Pending,
    /// A workflow run that already completed, with its conclusion.
    Completed(String),
}

pub(crate) fn build_subscribe_payload(
    url: &str,
    under: Option<&str>,
    after: Option<&str>,
) -> serde_json::Value {
    let mut payload = serde_json::json!({ "url": url.trim() });
    if let Some(obj) = payload.as_object_mut() {
        if let Some(anchor) = under.map(str::trim).filter(|v| !v.is_empty()) {
            obj.insert("underMessageId".into(), serde_json::json!(anchor));
        } else if let Some(anchor) = after.map(str::trim).filter(|v| !v.is_empty()) {
            obj.insert("afterMessageId".into(), serde_json::json!(anchor));
        }
    }
    payload
}

pub(crate) fn format_subscription_placement_note(answer: &serde_json::Value) -> String {
    match (
        answer["blockMessageId"].as_str().filter(|v| !v.is_empty()),
        answer["underMessageId"].as_str().filter(|v| !v.is_empty()),
        answer["afterMessageId"].as_str().filter(|v| !v.is_empty()),
    ) {
        (Some(block_id), Some(anchor), _) => {
            format!(" [block {block_id}, under {anchor}]")
        }
        (Some(block_id), None, Some(anchor)) => {
            format!(" [block {block_id}, after {anchor}]")
        }
        (Some(block_id), None, None) => format!(" [block {block_id}]"),
        _ => String::new(),
    }
}

pub(crate) async fn cmd_channel_subscribe(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    pull_request: &str,
    under: Option<&str>,
    after: Option<&str>,
) -> error::Result<Subscribed> {
    let trimmed_source = pull_request.trim();
    if trimmed_source.eq_ignore_ascii_case("space:flows")
        || trimmed_source.eq_ignore_ascii_case("space:pages")
    {
        let is_pages = trimmed_source.eq_ignore_ascii_case("space:pages");
        let mut payload = serde_json::json!({
            "enabled": true,
            "source": if is_pages { "pages" } else { "flows" }
        });
        if let Some(u) = under.map(str::trim).filter(|s| !s.is_empty()) {
            payload["underMessageId"] = serde_json::json!(u);
        }
        if let Some(a) = after.map(str::trim).filter(|s| !s.is_empty()) {
            payload["afterMessageId"] = serde_json::json!(a);
        }
        let answer: serde_json::Value = http::request_json(
            &with_route(
                hub_url,
                &format!(
                    "/api/channels/{}/space-flows",
                    urlencoding::encode(channel_id)
                ),
            ),
            "POST",
            Some(token),
            Some(payload),
        )
        .await?;
        let placement_note = format_subscription_placement_note(&answer);
        if is_pages {
            println!(
                "{} Subscribed to Space Pages{placement_note}: open Memory Page summary and result updates in this Space arrive in real time",
                "✓".green().bold()
            );
        } else {
            println!(
                "{} Subscribed to Space Flows{placement_note}: open Flow creations and summary updates in this Space arrive in real time",
                "✓".green().bold()
            );
        }
        return Ok(Subscribed::Pending);
    }
    if is_workflow_run_url(pull_request) {
        return cmd_channel_subscribe_workflow_run(
            hub_url,
            token,
            channel_id,
            pull_request,
            under,
            after,
        )
        .await;
    }
    let answer: serde_json::Value = http::request_json(
        &with_route(
            hub_url,
            &format!(
                "/api/channels/{}/pull-requests",
                urlencoding::encode(channel_id)
            ),
        ),
        "POST",
        Some(token),
        Some(build_subscribe_payload(pull_request, under, after)),
    )
    .await?;
    let name = format!(
        "{}#{}",
        answer["repository"].as_str().unwrap_or_default(),
        answer["number"]
    );
    let placement_note = format_subscription_placement_note(&answer);
    match answer["subscription"].as_str() {
        Some("subscribed") => {
            println!(
                "{} Subscribed to {name}{placement_note}: its CI verdict, reviews, comments and merge arrive in this conversation",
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

/// Follow a workflow run: its verdict arrives in the conversation when it
/// completes, and the subscription ends with it.
async fn cmd_channel_subscribe_workflow_run(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    run_url: &str,
    under: Option<&str>,
    after: Option<&str>,
) -> error::Result<Subscribed> {
    let answer: serde_json::Value = http::request_json(
        &with_route(
            hub_url,
            &format!(
                "/api/channels/{}/workflow-runs",
                urlencoding::encode(channel_id)
            ),
        ),
        "POST",
        Some(token),
        Some(build_subscribe_payload(run_url, under, after)),
    )
    .await?;
    let name = match answer["name"].as_str().filter(|name| !name.is_empty()) {
        Some(title) => format!(
            "{} run {} ({title})",
            answer["repository"].as_str().unwrap_or_default(),
            answer["runId"]
        ),
        None => format!(
            "{} run {}",
            answer["repository"].as_str().unwrap_or_default(),
            answer["runId"]
        ),
    };
    let placement_note = format_subscription_placement_note(&answer);
    match answer["subscription"].as_str() {
        Some("subscribed") => {
            println!(
                "{} Subscribed to {name}{placement_note}: its verdict arrives in this conversation when it completes",
                "✓".green().bold()
            );
            Ok(Subscribed::Pending)
        }
        Some("completed") => {
            let conclusion = answer["conclusion"]
                .as_str()
                .unwrap_or("completed")
                .to_string();
            println!("{name} already completed: {conclusion}. Nothing to wait for.");
            Ok(Subscribed::Completed(conclusion))
        }
        _ => Err(CliError::Launch(format!(
            "This Space's GitHub connection does not reach {name}, so its verdict will not arrive in this conversation."
        ))),
    }
}

async fn cmd_channel_unsubscribe(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    target: Option<&str>,
    relation_id: Option<&str>,
    provider: Option<&str>,
    kind: Option<&str>,
) -> error::Result<()> {
    let answer: serde_json::Value = if let Some(id) = relation_id.map(str::trim).filter(|s| !s.is_empty()) {
        http::request_json(
            &with_route(
                hub_url,
                &format!(
                    "/api/channels/{}/subscriptions/{}",
                    urlencoding::encode(channel_id),
                    urlencoding::encode(id),
                ),
            ),
            "DELETE",
            Some(token),
            None,
        )
        .await?
    } else {
        let raw_target = target.map(str::trim).filter(|s| !s.is_empty()).ok_or_else(|| {
            CliError::Launch("Specify a target URL/source or --id <relationId>".to_string())
        })?;
        let mut payload = if raw_target.starts_with("https://") {
            serde_json::json!({ "url": raw_target })
        } else {
            serde_json::json!({ "source": raw_target })
        };
        if let Some(p) = provider.map(str::trim).filter(|s| !s.is_empty()) {
            payload["providerId"] = serde_json::json!(p);
        }
        if let Some(k) = kind.map(str::trim).filter(|s| !s.is_empty()) {
            payload["kind"] = serde_json::json!(k);
        }
        http::request_json(
            &with_route(
                hub_url,
                &format!(
                    "/api/channels/{}/subscriptions",
                    urlencoding::encode(channel_id),
                ),
            ),
            "DELETE",
            Some(token),
            Some(payload),
        )
        .await?
    };
    let label = answer["source"]
        .as_str()
        .filter(|s| !s.is_empty())
        .or(target)
        .or(relation_id)
        .unwrap_or("subscription");
    if answer["removed"].as_bool() == Some(true) {
        if let Some(warning) = answer["warning"].as_str().filter(|s| !s.is_empty()) {
            println!("{} Unsubscribed from {label} (warning: {warning})", "✓".green().bold());
        } else {
            println!("{} Unsubscribed from {label}", "✓".green().bold());
        }
    } else {
        println!("Not subscribed to {label} in this channel.");
    }
    Ok(())
}

async fn cmd_channel_subscriptions(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    json_output: bool,
) -> error::Result<()> {
    let response: serde_json::Value = http::request_json(
        &with_route(
            hub_url,
            &format!(
                "/api/channels/{}/subscriptions",
                urlencoding::encode(channel_id),
            ),
        ),
        "GET",
        Some(token),
        None,
    )
    .await?;
    if json_output {
        println!(
            "{}",
            serde_json::to_string_pretty(&response).unwrap_or_else(|_| response.to_string())
        );
        return Ok(());
    }
    let Some(items) = response["subscriptions"].as_array() else {
        println!("No subscriptions in this channel.");
        return Ok(());
    };
    if items.is_empty() {
        println!("No subscriptions in this channel.");
        return Ok(());
    }
    for item in items {
        let source = item["source"].as_str().unwrap_or("");
        let kind = item["kind"].as_str().unwrap_or("");
        let id = item["id"].as_str().unwrap_or("");
        let features = item["features"]
            .as_array()
            .map(|arr| {
                arr.iter()
                    .filter_map(|v| v.as_str())
                    .filter(|f| !f.starts_with("subscriber:") && !f.starts_with("anchor:"))
                    .collect::<Vec<_>>()
                    .join(", ")
            })
            .unwrap_or_default();
        if features.is_empty() {
            println!("{source}  [{kind}]  id={id}");
        } else {
            println!("{source}  [{kind}]  ({features})  id={id}");
        }
    }
    Ok(())
}

async fn cmd_channel_visibility(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    state: ChannelVisibilityState,
) -> error::Result<()> {
    #[derive(Deserialize)]
    struct VisibilityResponse {
        channel: protocol::SerializedChannel,
    }

    let (mode, label) = match state {
        ChannelVisibilityState::Public => ("open", "public"),
        ChannelVisibilityState::Private => ("closed", "private"),
    };
    let response: VisibilityResponse = http::request_json(
        &with_route(
            hub_url,
            &format!("/api/channels/{}", urlencoding::encode(channel_id)),
        ),
        "PATCH",
        Some(token),
        Some(serde_json::json!({ "mode": mode })),
    )
    .await?;

    println!(
        "{} Changed channel {} visibility to {}",
        "✓".green().bold(),
        response.channel.id.dimmed(),
        label
    );
    Ok(())
}

async fn cmd_channel_worktree(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    state: WorktreeState,
) -> error::Result<()> {
    #[derive(Deserialize)]
    struct WorktreeResponse {
        channel: protocol::SerializedChannel,
    }

    let mode = match state {
        WorktreeState::On => "isolated",
        WorktreeState::Off => "disabled",
        WorktreeState::Inherit => "inherit-parent",
    };
    let response: WorktreeResponse = http::request_json(
        &with_route(hub_url, &protocol::channel_worktree_route(channel_id)),
        "PATCH",
        Some(token),
        Some(serde_json::json!({ "mode": mode })),
    )
    .await?;

    let label = channel_label(&response.channel);
    let state_label = match state {
        WorktreeState::On => "isolated",
        WorktreeState::Off => "disabled",
        WorktreeState::Inherit => "inheriting the parent channel",
    };
    println!(
        "{} Worktree mode {} for {} ({})",
        "✓".green().bold(),
        state_label,
        label,
        response.channel.id.dimmed()
    );
    Ok(())
}

/// Every message in a channel, oldest first. This is the one history read that
/// covers a channel completely: it pages backwards by sequence, so it also
/// returns the sequence-zero thread root a projection `afterSequence` walk
/// cannot reach.
pub async fn load_full_channel_history(
    hub_url: &str,
    token: &str,
    channel_id: &str,
) -> error::Result<Vec<protocol::ChannelMessage>> {
    load_channel_history_bounded(hub_url, token, channel_id, None, false).await
}

/// Bounded tail reads within one Hub page bypass the daemon's full-channel
/// history cache: the cache always fetches 200 rows and walks the whole channel
/// on any `contentRevision` change, which turns `--limit 10` into a multi-megabyte
/// full read on active channels.
fn should_use_daemon_history_cache(limit: Option<usize>) -> bool {
    limit.is_none_or(|max_total| max_total > CHANNEL_HISTORY_PAGE_SIZE)
}

async fn load_channel_history_bounded(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    limit: Option<usize>,
    skip_work_activity: bool,
) -> error::Result<Vec<protocol::ChannelMessage>> {
    // The machine daemon holds a shared validated full-history cache; use it
    // only for unbounded or multi-page reads so small `--limit` reads stay
    // bounded to a single Hub page. Any failure degrades to the direct walk below.
    if should_use_daemon_history_cache(limit)
        && let Some((mut messages, repairs, unreadable)) =
            daemon_cached_channel_history(channel_id, token).await
    {
        report_repaired_history(hub_url, &repairs, unreadable).await;
        sort_channel_history(&mut messages);
        if skip_work_activity {
            messages.retain(|msg| !protocol::is_work_activity(msg.metadata.as_ref()));
        }
        if let Some(limit) = limit
            && messages.len() > limit
        {
            messages.drain(..messages.len() - limit);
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
    let mut cursor: Option<ChannelHistoryCursor> = None;
    let mut pages: Vec<Vec<protocol::ChannelMessage>> = Vec::new();
    let mut seen_message_ids = HashSet::new();
    let mut collected = 0usize;
    let mut page_repairs: Vec<wire_compat::WireRepair> = Vec::new();
    let mut unreadable_rows = 0usize;
    let mut first_unreadable: Option<String> = None;

    loop {
        let page_limit = match limit {
            Some(max_total) => max_total
                .saturating_sub(collected)
                .clamp(1, CHANNEL_HISTORY_PAGE_SIZE),
            None => CHANNEL_HISTORY_PAGE_SIZE,
        };
        let mut route = format!(
            "/api/channels/{}/history?{}limit={}",
            urlencoding::encode(channel_id),
            if by_position { "order=position&" } else { "" },
            page_limit
        );
        match &cursor {
            Some(ChannelHistoryCursor::Sequence(before_seq)) => {
                route.push_str("&beforeSequence=");
                route.push_str(&before_seq.to_string());
            }
            Some(ChannelHistoryCursor::Position(before_pos, before_id)) => {
                route.push_str("&beforePosition=");
                route.push_str(&urlencoding::encode(before_pos));
                route.push_str("&beforeMessageId=");
                route.push_str(&urlencoding::encode(before_id));
            }
            None => {}
        }

        let response: ChannelHistoryResponse =
            http::request_json(&with_route(hub_url, &route), "GET", Some(token), None).await?;
        if response.messages.is_empty() {
            if !by_position && response.has_more {
                return Err(CliError::Relay(
                    "Channel history reported another page without messages".to_string(),
                ));
            }
            break;
        }

        let (page, repairs, unreadable) =
            wire_compat::decode_rows_tolerant::<protocol::ChannelMessage>(&response.messages);
        page_repairs.extend(repairs);
        unreadable_rows += unreadable.len();
        if let Some(first) = unreadable.first()
            && first_unreadable.is_none()
        {
            first_unreadable = Some(first.clone());
        }
        if page.is_empty() {
            if !by_position {
                // Every row on this page was unreadable, so pagination has nothing
                // to advance on. Fail rather than silently truncate the history.
                return Err(CliError::Relay(format!(
                    "Channel history page could not be read by this xMatrix CLI: {}",
                    first_unreadable.unwrap_or_else(|| "unknown payload shape".to_string()),
                )));
            }
            break;
        }

        let next_cursor = if by_position {
            if response.has_more {
                page.first().and_then(|msg| {
                    msg.position
                        .clone()
                        .map(|pos| ChannelHistoryCursor::Position(pos, msg.message_id.clone()))
                })
            } else {
                None
            }
        } else {
            next_history_before_sequence(&page, response.has_more)?
                .map(ChannelHistoryCursor::Sequence)
        };
        let deduped: Vec<protocol::ChannelMessage> = page
            .into_iter()
            .filter(|msg| seen_message_ids.insert(msg.message_id.clone()))
            .filter(|msg| !skip_work_activity || !protocol::is_work_activity(msg.metadata.as_ref()))
            .collect();
        collected += deduped.len();
        pages.push(deduped);
        if limit.is_some_and(|max_total| collected >= max_total) {
            break;
        }

        let Some(next_cursor) = next_cursor else {
            break;
        };
        if cursor.as_ref() == Some(&next_cursor) {
            if !by_position {
                return Err(CliError::Relay(
                    "Channel history pagination did not advance its sequence cursor".to_string(),
                ));
            }
            break;
        }
        cursor = Some(next_cursor);
    }

    report_repaired_history(hub_url, &page_repairs, unreadable_rows).await;
    if by_position {
        pages.reverse();
    }
    let mut messages: Vec<protocol::ChannelMessage> = pages.into_iter().flatten().collect();
    if !by_position {
        sort_channel_history(&mut messages);
    }
    if let Some(max_total) = limit
        && messages.len() > max_total
    {
        messages.drain(..messages.len() - max_total);
    }
    Ok(messages)
}

/// Never silent: a read that only worked because this CLI repaired the payload
/// has to say so, and say what to do about it. The Hub's policy is read only
/// when there is something to report, so a clean read costs no extra request.
async fn report_repaired_history(
    hub_url: &str,
    repairs: &[wire_compat::WireRepair],
    unreadable_rows: usize,
) {
    let summary = wire_compat::repair_summary(repairs);
    if summary.is_empty() && unreadable_rows == 0 {
        return;
    }
    if let Some(report) = wire_compat::compatibility_report(
        &summary,
        unreadable_rows,
        hub_compatibility_policy(hub_url).await.as_ref(),
    ) {
        eprintln!("{report}");
    }
}

/// Best effort: the report is still actionable without the Hub's policy, so a
/// failed read here must never turn a working history read into an error.
async fn hub_compatibility_policy(hub_url: &str) -> Option<serde_json::Value> {
    http::request_json::<serde_json::Value>(
        &with_route(hub_url, protocol::CLIENT_COMPATIBILITY_PATH),
        "GET",
        None,
        None,
    )
    .await
    .ok()
}

fn sort_channel_history(messages: &mut [protocol::ChannelMessage]) {
    messages.sort_by(|left, right| {
        left.sent_at
            .cmp(&right.sent_at)
            .then_with(|| left.message_id.cmp(&right.message_id))
    });
}

const DAEMON_REQUEST_URL_ENV: &str = "XMATRIX_DAEMON_REQUEST_URL";
const DAEMON_REQUEST_CAPABILITY_ENV: &str = "XMATRIX_DAEMON_REQUEST_CAPABILITY";
const DAEMON_REQUEST_CAPABILITY_HEADER: &str = "x-xmatrix-request-capability";

#[derive(Deserialize)]
struct DaemonChannelHistoryResponse {
    /// Raw for the same reason the Hub page is: the daemon serves the Hub's
    /// shape, so it carries the Hub's forward-compatibility problem too.
    #[serde(default)]
    messages: Vec<serde_json::Value>,
}

/// Ask the machine daemon's request broker for the channel's full history.
/// `None` means "no usable broker answer" for any reason — env absent,
/// non-loopback URL, refusal, transport error, or an empty/error body — and
/// the caller falls back to the direct Hub walk, so this path can only ever
/// remove cost, never correctness. The daemon reads the Hub with this run's
/// own token, so authorization is unchanged.
async fn daemon_cached_channel_history(
    channel_id: &str,
    token: &str,
) -> Option<(
    Vec<protocol::ChannelMessage>,
    Vec<wire_compat::WireRepair>,
    usize,
)> {
    let url = xmatrix_cli_core::run_env::var(DAEMON_REQUEST_URL_ENV).ok()?;
    let capability = xmatrix_cli_core::run_env::var(DAEMON_REQUEST_CAPABILITY_ENV).ok()?;
    let url = url.trim();
    let capability = capability.trim();
    if url.is_empty() || capability.is_empty() {
        return None;
    }
    let parsed = reqwest::Url::parse(url).ok()?;
    if !matches!(
        parsed.host_str(),
        Some("127.0.0.1") | Some("localhost") | Some("[::1]")
    ) {
        return None;
    }
    let response = reqwest::Client::new()
        .post(format!(
            "{}/request/channel-history",
            url.trim_end_matches('/')
        ))
        .header(DAEMON_REQUEST_CAPABILITY_HEADER, capability)
        .json(&serde_json::json!({ "channelId": channel_id, "runToken": token }))
        .timeout(std::time::Duration::from_secs(180))
        .send()
        .await
        .ok()?;
    if !response.status().is_success() {
        return None;
    }
    let body: DaemonChannelHistoryResponse = response.json().await.ok()?;
    if body.messages.is_empty() {
        return None;
    }
    let (messages, repairs, unreadable) =
        wire_compat::decode_rows_tolerant::<protocol::ChannelMessage>(&body.messages);
    if messages.is_empty() {
        // Nothing survived, so the broker answer is unusable; the direct walk
        // reports the incompatibility itself.
        return None;
    }
    Some((messages, repairs, unreadable.len()))
}

async fn cmd_channel_history(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    limit: Option<usize>,
    order: Option<ChannelHistoryOrder>,
) -> error::Result<()> {
    let history_future = async {
        if order == Some(ChannelHistoryOrder::Position) {
            load_hub_channel_history_pages(hub_url, token, channel_id, limit, true, true).await
        } else {
            load_channel_history_bounded(hub_url, token, channel_id, limit, true).await
        }
    };
    let (messages_result, context_result) = join(
        history_future,
        load_channel_read_context(hub_url, token, channel_id),
    )
    .await;
    let messages = messages_result?;
    let mut out = io::stdout();
    let threads = match context_result {
        Ok(context) => {
            if !write_history_chunk(&mut out, format_args!("{}\n", context.text))? {
                return Ok(());
            }
            context.threads
        }
        Err(error) => {
            eprintln!("Channel context unavailable: {error}");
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
    for message in &messages {
        if protocol::is_work_activity(message.metadata.as_ref()) {
            continue;
        }
        let text = format_history_message_with_local_images(
            message,
            &local_images,
            xmatrix_cli_core::instant::now_utc_rfc3339().as_deref(),
            &threads,
        );
        if !write_history_chunk(&mut out, format_args!("{text}"))? {
            break;
        }
    }

    Ok(())
}

fn history_page_before_sequence(messages: &[protocol::ChannelMessage]) -> Option<u64> {
    messages
        .iter()
        .filter_map(|message| message.sequence)
        // Thread roots are projected with sequence zero and are not valid Authority
        // beforeSequence cursors. They can appear on every page.
        .filter(|sequence| *sequence > 0)
        .min()
}

fn next_history_before_sequence(
    messages: &[protocol::ChannelMessage],
    has_more: bool,
) -> error::Result<Option<u64>> {
    if !has_more {
        return Ok(None);
    }
    history_page_before_sequence(messages)
        .map(Some)
        .ok_or_else(|| {
            CliError::Relay(
                "Channel history reported another page without a positive sequence cursor"
                    .to_string(),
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
    for message in messages {
        if !seen.insert(message.message_id.clone()) {
            continue;
        }
        if let Some(sequence) = message.sequence {
            *last_sequence = (*last_sequence).max(sequence);
        }
        if !protocol::is_work_activity(message.metadata.as_ref()) {
            print!("{}", format_history_message(&message));
        }
        printed += 1;
    }
    printed
}

/// Read the current full body for a document edit. A legacy Hub can ignore
/// messageId, so accept only the requested Channel and immutable block handle.
pub async fn fetch_channel_block(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    raw: &str,
) -> error::Result<Option<protocol::ChannelMessage>> {
    let sequence = raw.strip_prefix('#').and_then(|s| s.parse::<u64>().ok());
    let query = match sequence {
        Some(seq) => format!("afterSequence={}", seq.saturating_sub(1)),
        None => format!("messageId={}", urlencoding::encode(raw)),
    };
    let rows = fetch_history_rows(hub_url, token, channel_id, 1, Some(&query)).await?;
    Ok(rows.into_iter().find(|row| {
        row.channel_id == channel_id
            && sequence.map_or_else(|| row.message_id == raw, |seq| row.sequence == Some(seq))
    }))
}

pub async fn fetch_recent_channel_messages(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    limit: u32,
) -> error::Result<Vec<protocol::ChannelMessage>> {
    let resolved_channel_id = resolve_channel_reference(hub_url, token, channel_id).await?;
    fetch_channel_chat_history(hub_url, token, &resolved_channel_id, limit, None).await
}

pub(crate) async fn fetch_channel_chat_history(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    limit: u32,
    after_sequence: Option<u64>,
) -> error::Result<Vec<protocol::ChannelMessage>> {
    let query = after_sequence.map(|seq| format!("afterSequence={seq}"));
    fetch_history_rows(hub_url, token, channel_id, limit, query.as_deref()).await
}

async fn fetch_history_rows(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    limit: u32,
    query: Option<&str>,
) -> error::Result<Vec<protocol::ChannelMessage>> {
    #[derive(Deserialize)]
    struct HistoryResponse {
        messages: Vec<serde_json::Value>,
    }

    let mut route = format!(
        "/api/channels/{}/history?limit={}",
        urlencoding::encode(channel_id),
        limit.clamp(1, 500)
    );
    if let Some(query) = query {
        route.push('&');
        route.push_str(query);
    }
    let response: HistoryResponse =
        http::request_json(&with_route(hub_url, &route), "GET", Some(token), None).await?;
    let (rows, _, _) =
        wire_compat::decode_rows_tolerant::<protocol::ChannelMessage>(&response.messages);
    Ok(rows)
}

async fn cmd_channel_chat(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    limit: u32,
) -> error::Result<()> {
    let limit = limit.clamp(1, 500);
    let mut seen = HashSet::new();
    let mut last_sequence = 0u64;
    let owner_user_id = config::load_session_for_hub(hub_url)
        .await
        .map(|session| session.user.id)
        .unwrap_or_default();
    let mut human = HumanConnectionClient::connect_with_owner(
        hub_url,
        token.to_string(),
        "xmatrix-cli-chat".to_string(),
        &owner_user_id,
    )
    .await?;
    human.focus_channel(Some(channel_id.to_string()))?;

    let initial = fetch_channel_chat_history(hub_url, token, channel_id, limit, None).await?;
    print_channel_chat_messages(&mut seen, &mut last_sequence, initial);

    println!(
        "{} Opening Human chat {}. Commands: /refresh, /history, /help, /quit",
        "●".green().bold(),
        channel_id.dimmed()
    );

    let stdin = tokio::io::stdin();
    let mut lines = BufReader::new(stdin).lines();

    loop {
        print!("xmatrix:{}> ", short_channel_id(channel_id));
        std::io::stdout()
            .flush()
            .map_err(|err| CliError::Launch(format!("flush stdout: {err}")))?;

        tokio::select! {
            line = lines.next_line() => {
                let Some(line) = line.map_err(|err| CliError::Launch(format!("read stdin: {err}")))? else {
                    break;
                };
                let input = line.trim();
                if input.is_empty() {
                    continue;
                }

                match input {
                    "/quit" | "/exit" => break,
                    "/help" => {
                        println!("/refresh  fetch messages after the latest local sequence");
                        println!("/history  reload the latest {limit} messages through relay");
                        println!("/quit     exit chat");
                    }
                    "/refresh" => {
                        let messages = fetch_channel_chat_history(
                            hub_url,
                            token,
                            channel_id,
                            limit,
                            Some(last_sequence),
                        ).await?;
                        let entry_count = messages.len();
                        if print_channel_chat_messages(&mut seen, &mut last_sequence, messages) == 0 {
                            println!("No new messages.");
                        }
                        if entry_count >= limit as usize {
                            println!(
                                "{} Refresh returned {entry_count} messages; run /refresh again if more may be pending.",
                                "⚠".yellow().bold()
                            );
                        }
                    }
                    "/history" => {
                        let messages = fetch_channel_chat_history(
                            hub_url,
                            token,
                            channel_id,
                            limit,
                            None,
                        ).await?;
                        if print_channel_chat_messages(&mut seen, &mut last_sequence, messages) == 0 {
                            println!("No unseen messages in the latest window.");
                        }
                    }
                    command if command.starts_with('/') => {
                        println!("Unknown command: {command}. Try /help.");
                    }
                    body => {
                        cmd_send(
                            hub_url,
                            token,
                            channel_id,
                            SendOptions { message_parts: &[body.to_string()], attachment_paths: &[],
                                read_stdin: false, body_file: None, escape_newlines: false, message_id: None, final_for: None, reply_to: None, wait: false,
                                // A person typing here starts the Agents they summon, as in the web composer.
                                launch: true },
                        ).await?;
                    }
                }
            }
            event = human.event_rx.recv() => {
                let Some(event) = event else {
                    break;
                };
                match event {
                    HumanConnectionEvent::ChannelMessageReceived { message }
                        if message.channel_id == channel_id => {
                        print_channel_chat_messages(&mut seen, &mut last_sequence, vec![message]);
                    }
                    HumanConnectionEvent::Connected { reconnected: true, .. } => {
                        println!("{} Reconnected; use /refresh to fetch any missed messages.", "↻".cyan().bold());
                    }
                    HumanConnectionEvent::Disconnected { reason } => {
                        println!("{} Disconnected: {reason}", "⚠".yellow().bold());
                    }
                    HumanConnectionEvent::ChannelMessageUpdated { channel_id: event_channel_id, message }
                        if event_channel_id == channel_id => {
                        seen.remove(&message.message_id);
                        print_channel_chat_messages(&mut seen, &mut last_sequence, vec![message]);
                    }
                    HumanConnectionEvent::Error { message } => {
                        println!("{} Human connection error: {message}", "⚠".yellow().bold());
                    }
                    _ => {}
                }
            }
        }
    }

    let _ = human.focus_channel(None);
    human.close().await;
    Ok(())
}

/// A short reader such as head can finish after the context or any message.
/// Stop rendering further rows in that case, but surface other output errors.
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
/// Render one history line against a fixed clock, so a whole transcript shares
/// one anchor and a test can pin the ages it asserts on.
pub(crate) fn format_history_message_at(
    message: &protocol::ChannelMessage,
    read_at: Option<&str>,
) -> String {
    format_history_message_with_local_images(message, &HashMap::new(), read_at, &[])
}

/// Format one history entry. When Relay V2 attachments only carry identity
/// coordinates (no data URL / signed URL), prefer a materialized local path so
/// agents and humans do not see a false "missing data" state for successful
/// uploads.
pub(crate) fn format_history_message_with_local_images(
    message: &protocol::ChannelMessage,
    local_images: &HashMap<(String, String), PathBuf>,
    read_at: Option<&str>,
    threads: &[OpenedChannelThread],
) -> String {
    let sequence = message
        .sequence
        .map(|value| format!("#{value} "))
        .unwrap_or_default();
    // A thread root says so on its own line: a reader who never turns back to
    // the `Opened threads` block must still see that this message was picked
    // up, and whether the thread was archived.
    let thread_marker = thread_root_marker(threads, &message.message_id)
        .map(|marker| format!(" {marker}"))
        .unwrap_or_default();
    // `sentAt` is UTC and says so, but a reader in another zone still has to
    // subtract to learn how stale a message is — and that subtraction against a
    // local clock is wrong by the zone offset. The age removes the need.
    let age = read_at
        .and_then(|now| xmatrix_cli_core::instant::relative_age(&message.sent_at, now))
        .map(|age| format!("({age}) "))
        .unwrap_or_default();
    // A link message's ordinal belongs to the Channel it came from, and a reply
    // to it is how an answer returns there; a reader of history needs both.
    let origin = match protocol::cross_channel_reply_source(message.metadata.as_ref()) {
        Some(source) => format!(
            " replying in Channel {}{}",
            source.channel_id,
            source
                .message_id
                .map(|id| format!(" [sourceMessageId={id}]"))
                .unwrap_or_default()
        ),
        None => message
            .from
            .origin_channel_id
            .as_deref()
            .map(str::trim)
            .filter(|channel| !channel.is_empty())
            .map(|channel| format!(" via Channel {channel}"))
            .unwrap_or_default(),
    };
    let reply = message
        .reply_to_message_id
        .as_deref()
        .map(|id| format!(" [replyToMessageId={id}]"))
        .unwrap_or_default();
    let placement = protocol::block_placement_tags(message);
    // Activity folds to one line, as it does on the web
    // (docs/design/conversation-activity.md §4.3).
    if let Some(folded) = protocol::folded_history_line(message) {
        return format!(
            "{} {}{}{}{origin} [messageId={}]{reply}{placement}{thread_marker} {}\n\n",
            message.sent_at.dimmed(),
            age.dimmed(),
            sequence.dimmed(),
            message.from.label.bold(),
            message.message_id,
            folded.dimmed()
        );
    }
    let mut output = format!(
        "{} {}{}{}{origin} [messageId={}]{reply}{placement}{thread_marker}\n",
        message.sent_at.dimmed(),
        age.dimmed(),
        sequence.dimmed(),
        message.from.label.bold(),
        message.message_id
    );

    if message.deleted_at.is_some() {
        output.push_str("  [message deleted]\n");
    } else if message.recalled_at.is_some() {
        output.push_str("  [message recalled]\n");
    } else if message.body.is_empty() {
        output.push('\n');
    } else {
        for line in message.body.lines() {
            output.push_str(&format!("  {line}\n"));
        }
        if let Some(edited_at) = message.edited_at.as_deref() {
            output.push_str(&format!("  [edited {edited_at}]\n"));
        }
    }
    if let Some(attachments) = message.attachments.as_deref() {
        for attachment in attachments {
            let url = attachment.url.as_deref().filter(|value| !value.is_empty());
            let local_path = local_images
                .get(&(message.message_id.clone(), attachment.id.clone()))
                .map(|path| path.display().to_string());
            let has_identity = attachment
                .channel_id
                .as_deref()
                .is_some_and(|value| !value.is_empty())
                && attachment
                    .message_id
                    .as_deref()
                    .is_some_and(|value| !value.is_empty())
                && !attachment.id.is_empty();
            let has_data = if local_path.is_some() {
                "local"
            } else if !attachment.data_url.is_empty() {
                "data"
            } else if url.is_some() {
                "url"
            } else if has_identity {
                "identity"
            } else {
                "missing data"
            };
            output.push_str(&format!(
                "  [attachment] {} ({} bytes, {}, {})\n",
                attachment.name, attachment.size, attachment.mime_type, has_data
            ));
            // What commands that name a Channel file take (`@x:publish_video`,
            // a program's `X.prepareVideo`): `<message id>/<attachment id>`.
            if !attachment.id.is_empty() {
                output.push_str(&format!(
                    "    ref: {}/{}\n",
                    attachment
                        .message_id
                        .as_deref()
                        .filter(|value| !value.is_empty())
                        .unwrap_or(message.message_id.as_str()),
                    attachment.id
                ));
            }
            if let Some(path) = local_path.as_deref() {
                output.push_str(&format!("    local: {path}\n"));
            }
            if let Some(url) = url {
                output.push_str(&format!("    url: {url}\n"));
                if url.starts_with("http://") || url.starts_with("https://") {
                    output.push_str(&format!(
                        "    fetch: xmatrix attachment fetch {}\n",
                        shell_quote(url)
                    ));
                }
            } else if has_identity && local_path.is_none() {
                let channel_id = attachment
                    .channel_id
                    .as_deref()
                    .unwrap_or(message.channel_id.as_str());
                let message_id = attachment
                    .message_id
                    .as_deref()
                    .unwrap_or(message.message_id.as_str());
                output.push_str(&format!(
                    "    identity: channel={channel_id} message={message_id} attachment={}\n",
                    attachment.id
                ));
                output.push_str(
                    "    fetch: product-media (POST /api/relay-v2/message-attachments/product-media)\n",
                );
            }
        }
    }
    if message.recalled_at.is_none() && message.deleted_at.is_none() {
        if let Some((title, href)) = protocol::browser_page(message.metadata.as_ref()) {
            let title = if title.is_empty() {
                href.clone()
            } else {
                title
            };
            output.push_str(&format!(
                "  Viewing in Chrome: {title} <{href}> (`xmatrix browse` reads this page from their browser)\n"
            ));
        }
        for line in command_result_lines(message.command_result.as_ref()) {
            output.push_str(&format!("  [result] {line}\n"));
        }
    }
    output.push('\n');
    output
}

/// What the Hub recorded a message's commands came to, one line per statement
/// or note. The web draws these on the command itself; a reader of history
/// has no other place to learn whether a `/model` switch took effect.
fn command_result_lines(result: Option<&serde_json::Value>) -> Vec<String> {
    let Some(result) = result else {
        return Vec::new();
    };
    let text = |value: &serde_json::Value, key: &str| {
        value
            .get(key)
            .and_then(serde_json::Value::as_str)
            .map(str::trim)
            .filter(|text| !text.is_empty())
            .map(str::to_string)
    };
    let mut lines = Vec::new();
    for control in result
        .get("controls")
        .and_then(serde_json::Value::as_array)
        .into_iter()
        .flatten()
    {
        let statement = format!(
            "/{} @{}",
            text(control, "kind").unwrap_or_else(|| "control".to_string()),
            text(control, "target").unwrap_or_default()
        );
        let outcome = match text(control, "status").as_deref() {
            Some("switched") => text(control, "summary").unwrap_or_else(|| {
                format!(
                    "{} {}",
                    if control.get("onWake").and_then(serde_json::Value::as_bool) == Some(true) {
                        "asleep; starts when it wakes on"
                    } else if control
                        .get("nextTurn")
                        .and_then(serde_json::Value::as_bool)
                        == Some(true)
                    {
                        "next turn:"
                    } else {
                        "switched to"
                    },
                    text(control, "selected").unwrap_or_default()
                )
            }),
            Some("catalog") => {
                let options = control
                    .get("options")
                    .and_then(serde_json::Value::as_array)
                    .into_iter()
                    .flatten()
                    .filter_map(serde_json::Value::as_str)
                    .collect::<Vec<_>>()
                    .join(", ");
                let used_up = control
                    .get("usedUp")
                    .and_then(serde_json::Value::as_array)
                    .into_iter()
                    .flatten()
                    .filter_map(|entry| {
                        Some(format!(
                            "{} until {}",
                            text(entry, "option")?,
                            text(entry, "resetsAt")?
                        ))
                    })
                    .collect::<Vec<_>>();
                let offers = if options.is_empty() {
                    "has reported no options yet".to_string()
                } else {
                    format!("offers {options}")
                };
                let listed = match text(control, "current") {
                    Some(current) => format!("current {current}; {offers}"),
                    None => offers,
                };
                if used_up.is_empty() {
                    listed
                } else {
                    format!("{listed}; used up: {}", used_up.join(", "))
                }
            }
            Some("no_instance") => "not applied: no such running Instance".to_string(),
            Some("error") => text(control, "summary").unwrap_or_else(|| {
                format!(
                    "not applied: {}",
                    text(control, "message").unwrap_or_default()
                )
            }),
            other => other.unwrap_or("unknown").to_string(),
        };
        lines.push(format!("{statement}: {outcome}"));
    }
    for note in result
        .get("notes")
        .and_then(serde_json::Value::as_array)
        .into_iter()
        .flatten()
    {
        if let Some(note) = text(note, "text") {
            lines.push(note.replace('\n', " "));
        }
    }
    for interrupt in result
        .get("interrupts")
        .and_then(serde_json::Value::as_array)
        .into_iter()
        .flatten()
    {
        if let Some(name) = text(interrupt, "agentName") {
            let target = match text(interrupt, "channelInstanceId") {
                Some(ordinal) => format!("@{name}:{ordinal}"),
                None => format!("@{name}"),
            };
            lines.push(format!("Interrupted {target}"));
        }
    }
    lines
}

/// Materialize identity-backed image attachments via the product-media read path
/// so recent history entries point at real local files without eagerly pulling
/// dozens of older uncached attachments across long conversations.
async fn materialize_history_image_attachments(
    hub_url: &str,
    token: &str,
    messages: &[protocol::ChannelMessage],
) -> HashMap<(String, String), PathBuf> {
    let mut seen = HashSet::new();
    let mut targets = Vec::new();
    let mut uncached_selected = 0usize;
    // Walk newest-first so recent attachments get the eager download budget while
    // already-cached older attachments still resolve locally with zero network I/O.
    for message in messages.iter().rev() {
        let Some(attachments) = message.attachments.as_deref() else {
            continue;
        };
        for attachment in attachments.iter().rev() {
            if !attachment.data_url.is_empty()
                || attachment
                    .url
                    .as_deref()
                    .is_some_and(|value| !value.is_empty())
            {
                continue;
            }
            let channel_id = attachment
                .channel_id
                .as_deref()
                .filter(|value| !value.is_empty())
                .unwrap_or(message.channel_id.as_str());
            let message_id = attachment
                .message_id
                .as_deref()
                .filter(|value| !value.is_empty())
                .unwrap_or(message.message_id.as_str());
            if channel_id.is_empty() || message_id.is_empty() || attachment.id.is_empty() {
                continue;
            }
            let key = (message.message_id.clone(), attachment.id.clone());
            if !seen.insert(key.clone()) {
                continue;
            }
            let stem = xmatrix_cli_core::attachment_cache::cache_stem_for_identity(
                channel_id,
                message_id,
                &attachment.id,
                attachment.size,
            );
            let cached_path = xmatrix_cli_core::attachment_cache::cached_attachment_path(&stem);
            let is_cached = std::fs::metadata(&cached_path).is_ok_and(|meta| {
                meta.is_file() && meta.len() > 0 && meta.len() == attachment.size
            });
            if !is_cached {
                if uncached_selected >= HISTORY_EAGER_ATTACHMENT_LIMIT {
                    continue;
                }
                uncached_selected += 1;
            }
            targets.push((key, channel_id, message_id, attachment));
        }
    }
    let mut local = HashMap::with_capacity(targets.len());
    let mut downloads = stream::iter(targets)
        .map(|(key, channel_id, message_id, attachment)| async move {
            let result = download_message_attachment_product_media(
                hub_url,
                token,
                channel_id,
                message_id,
                &attachment.id,
                attachment.size,
                &attachment.mime_type,
                &attachment.name,
            )
            .await;
            (key, attachment, result)
        })
        .buffer_unordered(MEDIA_FETCH_CONCURRENCY);
    while let Some((key, attachment, result)) = downloads.next().await {
        match result {
            Ok(path) => {
                local.insert(key, path);
            }
            Err(err) => {
                eprintln!(
                    "{} failed to materialize attachment {} ({}): {err}",
                    "⚠".yellow().bold(),
                    attachment.name,
                    attachment.id
                );
            }
        }
    }
    local
}

async fn download_message_attachment_product_media(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    message_id: &str,
    attachment_id: &str,
    expected_size: u64,
    expected_mime: &str,
    name: &str,
) -> error::Result<PathBuf> {
    let media = CachedMedia {
        stem: xmatrix_cli_core::attachment_cache::cache_stem_for_identity(
            channel_id,
            message_id,
            attachment_id,
            expected_size,
        ),
        expected_size: Some(expected_size),
        content_hash: None,
        mime_type: expected_mime,
        copy: LocalCopy::Named {
            prefix: "history",
            id: attachment_id,
            name,
        },
    };
    let url = with_route(hub_url, HubRoutes::MESSAGE_ATTACHMENT_PRODUCT_MEDIA);
    let body = serde_json::json!({
        "channelId": channel_id,
        "messageId": message_id,
        "attachmentId": attachment_id,
    });
    media
        .fetch(|| async {
            http::client()?
                .post(&url)
                .bearer_auth(token)
                .header(reqwest::header::CONTENT_TYPE, "application/json")
                .header(reqwest::header::CACHE_CONTROL, "no-store")
                .json(&body)
                .send()
                .await
                .map_err(|err| CliError::Http(format!("product-media request failed: {err}")))
        })
        .await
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
    let Some(presence) = channel.member_presence.as_ref() else {
        return "-".into();
    };
    if presence.is_empty() {
        return "-".into();
    }

    let mut entries = presence
        .iter()
        .filter(|(member, presence)| !is_daemon_channel_presence(member, presence))
        .collect::<Vec<_>>();
    if entries.is_empty() {
        return "-".into();
    }

    entries.sort_by(|(left_member, left), (right_member, right)| {
        let left_label = channel_presence_label(left_member, left);
        let right_label = channel_presence_label(right_member, right);
        channel_presence_rank(left)
            .cmp(&channel_presence_rank(right))
            .then_with(|| left_label.cmp(&right_label))
    });

    entries
        .into_iter()
        .map(|(member, presence)| {
            let label = channel_presence_label(member, presence);
            let kind = if presence.kind == "agent" {
                "ai"
            } else {
                presence.kind.as_str()
            };
            match (presence.kind.as_str(), presence.status.as_deref()) {
                ("agent", _) | (_, None) => format!("{}({})", label, kind),
                (_, Some(status)) => format!("{}({}:{})", label, kind, status),
            }
        })
        .collect::<Vec<_>>()
        .join(", ")
}

fn channel_presence_label(member: &str, presence: &protocol::ChannelMemberPresence) -> String {
    presence
        .label
        .as_ref()
        .filter(|name| !name.trim().is_empty())
        .cloned()
        .unwrap_or_else(|| fallback_member_label(member))
}

fn presence_status_rank(status: &str) -> u8 {
    match status {
        "online" | "busy" => 0,
        "idle" => 1,
        _ => 2,
    }
}

fn channel_presence_rank(presence: &protocol::ChannelMemberPresence) -> u8 {
    if presence.kind == "agent" {
        return 2;
    }
    presence
        .status
        .as_deref()
        .map(presence_status_rank)
        .unwrap_or(2)
}

fn is_daemon_channel_presence(member: &str, presence: &protocol::ChannelMemberPresence) -> bool {
    if !member.starts_with("agent:") {
        return false;
    }
    let label = presence
        .label
        .as_deref()
        .unwrap_or(member)
        .trim()
        .to_ascii_lowercase();
    label == "xmatrix-daemon" || label.starts_with("xmatrix-daemon-")
}

fn fallback_member_label(member: &str) -> String {
    member
        .strip_prefix("user:")
        .map(|id| format!("web:{}", short_channel_id(id)))
        .unwrap_or_else(|| member.to_string())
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
        .and_then(|guard| guard.get(channel_id).cloned())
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

    use super::{
        OpenedChannelThread, agent_sender_env_value, attachment_visibility_scope_id,
        build_send_message_body, channel_create_body, channel_entity_token, cmd_channel_create,
        command_refusal_message, decode_send_newline_escapes, format_history_message_at,
        is_agent_execution_context, is_intake, missing_body_message,
        process_descends_from_tracked_pid, resolve_channel_selector, run_job_owner_pid,
        should_refuse_user_attributed_send_without_agent_identity, tracked_ancestor_pid,
    };
    use std::collections::{HashMap, HashSet};
    use xmatrix_test_support::{EnvGuard, TempDir};

    #[test]
    fn a_command_that_did_nothing_says_so_and_how_to_address_it() {
        let message = command_refusal_message(&[
            "xMatrix could not find @deepseek:45789d7f:3 to reborn.".into(),
        ]);
        assert!(message.starts_with("The message was sent, but its command did nothing:\n"));
        assert!(message.contains("- xMatrix could not find @deepseek:45789d7f:3 to reborn.\n"));
        assert!(message.contains("`@deepseek:3`"));
    }
    use xmatrix_cli_core::protocol::{
        ChannelAttachment, ChannelMessage, MessageSender, SerializedChannel,
    };


    fn test_channel(id: &str, name: &str) -> SerializedChannel {
        SerializedChannel {
            id: id.to_string(),
            space_id: Some("space-1".to_string()),
            name: Some(name.to_string()),
            topic: None,
            summary: None,
            summary_source: None,
            mode: "open".to_string(),
            message_count: Some(0),
            member_presence: None,
            metadata: None,
            created_by: "user:owner".to_string(),
            created_by_agent: None,
            created_at: "2026-07-10T00:00:00Z".to_string(),
            updated_at: "2026-07-10T00:00:00Z".to_string(),
        }
    }

    #[test]
    fn intake_is_a_conversation_a_participant_started() {
        let mut question = test_channel("c-1", "question");
        assert!(!is_intake(&question));
        question.metadata = Some(serde_json::json!({ "intakeOf": "participant-1" }));
        assert!(is_intake(&question));
        question.metadata = Some(serde_json::json!({ "intakeOf": null }));
        assert!(!is_intake(&question));
    }

    /* An open Channel's messages live in the Space scope, so an attachment
    registered under channel:<id> is rejected at bind time with "verified
    canonical attachment ref is unavailable". Agent sends used to hardcode the
    channel scope and could therefore never attach a file to an open Channel. */
    #[test]
    fn attachment_scope_follows_space_for_open_channels() {
        assert_eq!(
            attachment_visibility_scope_id("channel-1", Some("open"), Some("space-1"))
                .expect("open channel resolves to its Space scope"),
            "space:space-1"
        );
    }

    #[test]
    fn attachment_scope_isolates_closed_channels() {
        assert_eq!(
            attachment_visibility_scope_id("channel-1", Some("closed"), Some("space-1"))
                .expect("closed channel resolves to its own scope"),
            "channel:channel-1"
        );
    }

    #[test]
    fn attachment_scope_falls_back_when_channel_is_unknown() {
        assert_eq!(
            attachment_visibility_scope_id("channel-1", None, None)
                .expect("unknown mode keeps the channel-scoped guess"),
            "channel:channel-1"
        );
    }

    #[test]
    fn attachment_scope_rejects_open_channel_without_space() {
        assert!(attachment_visibility_scope_id("channel-1", Some("open"), None).is_err());
    }

    #[test]
    fn channel_selector_resolves_canonical_web_urls() {
        let channel_id = "3971448a-1c8d-40b2-8d94-9a98d67af4b9";
        let channels = vec![test_channel(channel_id, "workspace instance")];

        assert_eq!(channel_entity_token(channel_id), "c3efck6xm5n");
        for selector in [
            "workspace-instance-c3efck6xm5n",
            "https://xmatrix.sh/app/acme-team-so7livxfrfb/channels/workspace-instance-c3efck6xm5n",
            "https://xmatrix.sh/app/acme-team-so7livxfrfb/channels/workspace-instance-c3efck6xm5n?view=latest#message:test",
        ] {
            assert_eq!(
                resolve_channel_selector(&channels, selector)
                    .expect("canonical channel URL")
                    .id,
                channel_id,
            );
        }
    }

    #[test]
    fn channel_selector_resolves_exact_id_web_urls() {
        let channel_id = "3971448a-1c8d-40b2-8d94-9a98d67af4b9";
        let channels = vec![test_channel(channel_id, "workspace instance")];

        for selector in [
            "workspace-instance--3971448a-1c8d-40b2-8d94-9a98d67af4b9",
            "https://next.xmatrix.sh/app/acme-team-so7livxfrfb/channels/workspace-instance--3971448a-1c8d-40b2-8d94-9a98d67af4b9",
        ] {
            assert_eq!(
                resolve_channel_selector(&channels, selector)
                    .expect("exact-id channel URL")
                    .id,
                channel_id,
            );
        }
    }

    #[test]
    fn channel_selector_prioritizes_canonical_url_token_over_title_match() {
        let channel_id = "b0ffd02f-848e-4c10-8d5a-7f6ca9cc3ca2";
        let selector =
            "https://xmatrix.sh/app/acme-team-so7livxfrfb/channels/onboarding-cah8i79can7";
        let channels = vec![
            test_channel(channel_id, "onboarding gap"),
            test_channel(
                "37a4d64a-3319-42fa-8c1e-9810938b9a74",
                &format!("{selector} issue"),
            ),
        ];

        assert_eq!(channel_entity_token(channel_id), "cah8i79can7");
        assert_eq!(
            resolve_channel_selector(&channels, selector)
                .expect("canonical URL should resolve by its entity token")
                .id,
            channel_id,
        );
    }

    #[test]
    fn cli_send_file_builds_checksum_verified_upload_input() {
        let path =
            std::env::temp_dir().join(format!("xmatrix-cli-attachment-{}.png", std::process::id()));
        std::fs::write(&path, [137, 80, 78, 71]).unwrap();

        let attachments =
            super::load_channel_file_attachments(std::slice::from_ref(&path)).unwrap();

        assert_eq!(attachments.len(), 1);
        assert_eq!(
            attachments[0].name,
            path.file_name().unwrap().to_string_lossy()
        );
        assert_eq!(attachments[0].mime_type, "image/png");
        assert_eq!(attachments[0].size, 4);
        assert_eq!(
            attachments[0].content_hash,
            xmatrix_cli_core::hex::sha256_hex(&[137, 80, 78, 71])
        );

        let _ = std::fs::remove_file(path);
    }

    #[test]
    fn cli_send_file_accepts_markdown() {
        let path =
            std::env::temp_dir().join(format!("xmatrix-cli-attachment-{}.md", std::process::id()));
        std::fs::write(&path, b"# Deployment guide\n").unwrap();

        let attachments =
            super::load_channel_file_attachments(std::slice::from_ref(&path)).unwrap();

        assert_eq!(attachments.len(), 1);
        assert_eq!(attachments[0].mime_type, "text/markdown");
        assert_eq!(attachments[0].size, 19);

        let _ = std::fs::remove_file(path);
    }

    #[test]
    fn cli_send_places_uploaded_attachment_bindings_in_message_payload() {
        let uploaded = super::UploadedMessageAttachment {
            attachment_id: "attachment-1".to_string(),
            object_key: "objects/aaaaaaaa".to_string(),
            content_hash: "a".repeat(64),
            encoded_bytes: 20,
            mime_type: "text/markdown".to_string(),
            name: "deployment-guide.md".to_string(),
        };

        assert_eq!(
            super::uploaded_attachment_bindings(&[uploaded]),
            vec![serde_json::json!({
                "attachmentId": "attachment-1",
                "objectKey": "objects/aaaaaaaa",
                "contentHash": "a".repeat(64),
                "encodedBytes": 20,
                "mimeType": "text/markdown",
                "name": "deployment-guide.md",
            })],
        );
    }

    #[test]
    fn cli_send_uses_app_server_agent_identity_env() {
        let _env = EnvGuard::new()
            .set("XMATRIX_TEST_AGENT_IDENTITY_ID_OVERRIDE", "agent:user:codex")
            .set("XMATRIX_TEST_AGENT_NAME_OVERRIDE", "codex");

        assert_eq!(
            agent_sender_env_value(&[
                "XMATRIX_TEST_AGENT_ID",
                "XMATRIX_TEST_AGENT_IDENTITY_ID_OVERRIDE"
            ]),
            Some("agent:user:codex".to_string())
        );
        assert_eq!(
            agent_sender_env_value(&[
                "XMATRIX_TEST_AGENT_NAME",
                "XMATRIX_TEST_AGENT_NAME_OVERRIDE"
            ]),
            Some("codex".to_string())
        );
    }

    #[test]
    fn cli_send_refuses_human_fallback_inside_agent_context() {
        assert!(should_refuse_user_attributed_send_without_agent_identity(
            true, false, false
        ));
        assert!(should_refuse_user_attributed_send_without_agent_identity(
            false, true, false
        ));
        assert!(!should_refuse_user_attributed_send_without_agent_identity(
            true, true, true
        ));
        assert!(!should_refuse_user_attributed_send_without_agent_identity(
            false, false, false
        ));
    }

    #[test]
    fn channel_create_without_a_name_is_an_automatically_named_conversation() {
        let body = channel_create_body("", None, None, "open");
        assert_eq!(body["name"], "New conversation");
        assert_eq!(body["metadata"]["autoName"], true);
        let named = channel_create_body("plans", None, None, "open");
        assert!(named["metadata"].get("autoName").is_none());
    }

    #[test]
    fn channel_create_body_omits_ai_summary_and_claimed_sender_fields() {
        let body = channel_create_body("plans", None, Some("  weekly planning  "), "closed");
        let object = body.as_object().unwrap();
        assert!(!object.contains_key("summary"), "the Hub owns the Summary");
        assert!(
            !object.contains_key("spaceId"),
            "an omitted Space stays omitted"
        );
        for field in [
            "senderAgentId",
            "senderAgentName",
            "senderRunId",
            "senderExecutionKey",
        ] {
            assert!(
                !object.contains_key(field),
                "{field} is attributed by the Hub"
            );
        }
        assert!(!object.contains_key("parentChannelId"));
        assert_eq!(body["topic"], "weekly planning");
        assert_eq!(body["mode"], "closed");
        assert!(!object.contains_key("access") && !object.contains_key("memberName"));
    }

    #[tokio::test]
    async fn cli_channel_create_refuses_human_fallback_inside_agent_context() {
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
            "open".to_string(),
            None,
            vec!["test".to_string()],
        )
        .await
        .expect_err("agent sessions without agent identity must fail before HTTP");

        assert!(format!("{err}").contains("refusing to create a channel as the launching user"));
    }

    #[test]
    fn agent_execution_context_detected_from_any_signal() {
        // Any single signal marks an agent execution context so credential
        // resolution fails closed instead of using the human's saved session.
        assert!(is_agent_execution_context(true, false, false));
        assert!(is_agent_execution_context(false, true, false));
        // Even with all environment markers stripped, the tamper-resistant
        // daemon-run process lineage still recognizes the agent.
        assert!(is_agent_execution_context(false, false, true));
        // A genuine interactive human CLI session has no agent signals.
        assert!(!is_agent_execution_context(false, false, false));
    }

    #[test]
    fn cli_send_detects_daemon_agent_descendant_process() {
        let tracked_pids = HashSet::from([100]);
        let parents = HashMap::from([(500, 400), (400, 300), (300, 100), (100, 1)]);

        assert!(process_descends_from_tracked_pid(
            500,
            &tracked_pids,
            |pid| parents.get(&pid).copied()
        ));
        assert_eq!(
            tracked_ancestor_pid(500, &tracked_pids, |pid| parents.get(&pid).copied()),
            Some(100),
        );
    }

    #[test]
    fn a_run_job_names_its_wrapper_only_when_exactly_one_tracked_job_holds_this_process() {
        let tracked_pids = HashSet::from([100, 200, 300]);
        assert_eq!(
            run_job_owner_pid(&tracked_pids, |pid| pid == 200),
            Some(200)
        );
        assert_eq!(run_job_owner_pid(&tracked_pids, |_| false), None);
        assert_eq!(run_job_owner_pid(&tracked_pids, |pid| pid != 300), None);
    }

    #[test]
    fn cli_send_does_not_treat_unrelated_process_as_agent_descendant() {
        let tracked_pids = HashSet::from([100]);
        let parents = HashMap::from([(500, 400), (400, 300), (300, 1)]);

        assert!(!process_descends_from_tracked_pid(
            500,
            &tracked_pids,
            |pid| parents.get(&pid).copied()
        ));
    }

    #[test]
    fn cli_send_decodes_explicit_newline_escapes() {
        assert_eq!(
            decode_send_newline_escapes("Title\\n\\n- item\\r\\nnext"),
            "Title\n\n- item\nnext"
        );
    }

    #[tokio::test]
    async fn a_reply_written_to_a_file_is_sent_as_the_body() {
        let path =
            std::env::temp_dir().join(format!("xmatrix-send-body-{}.md", uuid::Uuid::new_v4()));
        std::fs::write(&path, "\u{feff}# 结论\n\n没有新回复。\n").unwrap();
        let body = build_send_message_body(&[], false, Some(&path), false).await;
        std::fs::remove_file(&path).unwrap();
        assert_eq!(body.unwrap(), "# 结论\n\n没有新回复。");
    }

    #[tokio::test]
    async fn a_file_beside_a_body_is_refused_and_points_at_attachment() {
        let path = std::path::Path::new("report.pdf");
        for (parts, stdin) in [(vec!["The report".to_string()], false), (vec![], true)] {
            let refusal = build_send_message_body(&parts, stdin, Some(path), false)
                .await
                .unwrap_err()
                .to_string();
            assert!(refusal.contains("--attachment report.pdf"), "{refusal}");
        }
    }

    #[test]
    fn an_attachment_sent_without_a_body_is_refused_with_both_ways_out() {
        let refusal = missing_body_message(&[std::path::PathBuf::from("reply.md")]);
        assert!(refusal.contains("--file reply.md"), "{refusal}");
        assert!(refusal.contains("add a body"), "{refusal}");
        assert!(missing_body_message(&[]).contains("--file <path>"));
    }

    #[test]
    fn authority_history_pagination_uses_has_more_and_sequence_cursor() {
        let attachment =
            attachment_fixture::image_attachment("att-1", "screen.jpg", "image/jpeg", 42);
        let page = vec![
            history_message(
                "thread-root",
                "chan-1",
                0,
                "root".to_string(),
                attachment.clone(),
                "2026-08-10T00:00:00.000Z",
            ),
            history_message(
                "message-42",
                "chan-1",
                42,
                "newer".to_string(),
                attachment.clone(),
                "2026-08-10T00:00:01.000Z",
            ),
            history_message(
                "message-17",
                "chan-1",
                17,
                "older".to_string(),
                attachment,
                "2026-08-10T00:00:02.000Z",
            ),
        ];

        assert_eq!(
            super::next_history_before_sequence(&page, true).expect("next Authority page"),
            Some(17)
        );
        assert_eq!(
            super::next_history_before_sequence(&page, false).expect("final Authority page"),
            None
        );
    }

    #[test]
    fn history_stops_on_a_closed_reader_and_reports_other_write_failures() {
        use std::io;

        let mut output = Vec::new();
        assert!(super::write_history_chunk(&mut output, format_args!("summary\n")).unwrap());
        assert_eq!(output, b"summary\n");

        let (reader, mut writer) = io::pipe().unwrap();
        drop(reader);
        assert!(!super::write_history_chunk(&mut writer, format_args!("row\n")).unwrap());

        let mut short = [0; 1];
        let err =
            super::write_history_chunk(&mut &mut short[..], format_args!("row\n")).unwrap_err();
        assert_eq!(err.kind(), io::ErrorKind::WriteZero);
    }

    #[test]
    fn channel_list_outputs_stop_cleanly_on_closed_pipe_and_surface_write_errors() {
        use std::io;

        let mut channel = test_channel("chan-1", "general");
        channel.summary = Some("team updates".to_string());
        channel.message_count = Some(3);
        let channels = vec![channel];

        let (reader, mut writer) = io::pipe().unwrap();
        drop(reader);
        super::write_channel_table(&mut writer, &channels).unwrap();
        super::write_found_channels(&mut writer, &channels).unwrap();

        let mut short = [0; 1];
        assert_eq!(
            super::write_channel_table(&mut &mut short[..], &channels)
                .unwrap_err()
                .kind(),
            io::ErrorKind::WriteZero
        );
        let mut short = [0; 1];
        assert_eq!(
            super::write_found_channels(&mut &mut short[..], &channels)
                .unwrap_err()
                .kind(),
            io::ErrorKind::WriteZero
        );
    }

    #[test]
    fn channel_history_output_shows_attachment_presence() {
        let attachment = ChannelAttachment {
            data_url: "data:image/jpeg;base64,abcd".to_string(),
            ..attachment_fixture::image_attachment("att-1", "screen.jpg", "image/jpeg", 42)
        };
        let mut message = history_message(
            "msg-1",
            "chan-1",
            7,
            "screenshot".to_string(),
            attachment,
            "2026-05-14T13:53:59.010Z",
        );
        message.from = MessageSender {
            identity_id: Some("agent:user:codex".to_string()),
            kind: "agent".to_string(),
            label: "codex".to_string(),
            agent_name: Some("codex".to_string()),
            ..message.from
        };

        let output = format_history_message_at(&message, None);

        // Label/sequence styling may insert ANSI codes between tokens.
        assert!(output.contains("#7"));
        assert!(output.contains("codex"));
        assert!(output.contains("screenshot"));
        assert!(output.contains("[attachment] screen.jpg (42 bytes, image/jpeg, data)"));
    }

    #[test]
    fn format_history_message_includes_browser_page_hint() {
        let mut message =
            bare_history_message("m-page", 2, "who is this?", "2026-09-18T20:00:00.000Z");
        message.metadata = Some(serde_json::json!({
            "browserPage": { "title": "Profile  Page", "href": "https://example.test/profile" }
        }));
        let output = format_history_message_at(&message, None);
        assert!(
            output.contains(
                "  Viewing in Chrome: Profile Page <https://example.test/profile> (`xmatrix browse` reads this page from their browser)\n"
            ),
            "{output}"
        );
    }

    #[test]
    fn a_thread_root_line_says_its_thread_was_archived_not_that_nobody_took_it() {
        let attachment = ChannelAttachment {
            id: "att-1".to_string(),
            kind: "image".to_string(),
            name: "screen.jpg".to_string(),
            mime_type: "image/jpeg".to_string(),
            size: 42,
            data_url: String::new(),
            channel_id: None,
            message_id: None,
            url: None,
        };
        let message = history_message(
            "root-1",
            "chan-1",
            9,
            "新消息点进去不消失提示".to_string(),
            attachment,
            "2026-09-18T20:00:00.000Z",
        );
        let threads = [OpenedChannelThread {
            channel_id: "a449feff".to_string(),
            root_message_id: "root-1".to_string(),
            name: Some("unread badge".to_string()),
        }];
        let output = super::format_history_message_with_local_images(
            &message,
            &HashMap::new(),
            None,
            &threads,
        );
        let header = output.lines().next().expect("header line");
        assert!(header.contains("[messageId=root-1]"));
        assert!(header.contains("[thread=a449feff: picked up; work continues in the thread]"));

        let other = super::format_history_message_with_local_images(
            &message,
            &HashMap::new(),
            None,
            &[OpenedChannelThread {
                root_message_id: "root-2".to_string(),
                ..threads[0].clone()
            }],
        );
        assert!(!other.contains("[thread="));
    }

    /// A history message in Channel `ch-a` that carries no attachment.
    fn bare_history_message(
        message_id: &str,
        sequence: u64,
        body: &str,
        sent_at: &str,
    ) -> ChannelMessage {
        let attachment: ChannelAttachment = serde_json::from_value(serde_json::json!({
            "id": "att-none", "kind": "file", "name": "a.txt", "mimeType": "text/plain", "size": 1
        }))
        .unwrap();
        let mut message = history_message(
            message_id,
            "ch-a",
            sequence,
            body.to_string(),
            attachment,
            sent_at,
        );
        message.attachments = None;
        message
    }

    /// One history message built in one place. These tests differ only in the
    /// attachment they render; re-declaring the whole message in each of them is
    /// the same hand-copied shape this module just finished removing.
    fn history_message(
        message_id: &str,
        channel_id: &str,
        sequence: u64,
        body: String,
        attachment: ChannelAttachment,
        sent_at: &str,
    ) -> ChannelMessage {
        serde_json::from_value(serde_json::json!({
            "messageId": message_id,
            "channelId": channel_id,
            "sequence": sequence,
            "from": {
                "identityId": "user:yiming",
                "kind": "user",
                "label": "Yiming Hu",
                "userId": "user-1",
                "email": "yiming@example.com"
            },
            "body": body,
            "attachments": [attachment],
            "sentAt": sent_at,
        }))
        .unwrap()
    }

    #[test]
    fn channel_history_output_names_a_link_origin_and_its_reply_target() {
        let attachment: ChannelAttachment = serde_json::from_value(serde_json::json!({
            "id": "att-link", "kind": "file", "name": "a.txt", "mimeType": "text/plain", "size": 1
        }))
        .unwrap();
        let mut message = history_message(
            "m-2",
            "ch-b",
            2,
            "answer".to_string(),
            attachment,
            "2026-09-25T18:00:00Z",
        );
        message.attachments = None;
        message.from.origin_channel_id = Some("ch-a".to_string());
        message.reply_to_message_id = Some("m-1".to_string());
        let output = format_history_message_at(&message, None);
        let header = output.lines().next().unwrap();
        assert!(header.contains(" via Channel ch-a "), "{header}");
        assert!(
            header.contains("[messageId=m-2] [replyToMessageId=m-1]"),
            "{header}"
        );
    }

    #[test]
    fn channel_history_output_folds_activity_to_one_line() {
        let mut message = bare_history_message(
            "activity:r-1",
            4,
            "✓ Run e2e · → Open PR 2",
            "2026-09-27T18:27:00Z",
        );
        message.metadata = Some(serde_json::json!({
            "xmatrixProvenance": "activity",
            "xmatrixActivity": { "kind": "plan", "completed": ["Run e2e"],
                "inProgress": "Open PR 2", "steps": [] },
        }));
        let output = format_history_message_at(&message, None);
        assert_eq!(
            output.lines().filter(|line| !line.is_empty()).count(),
            1,
            "{output}"
        );
        assert!(output.contains("[messageId=activity:r-1]"), "{output}");
        assert!(output.contains("▸ ✓ Run e2e · → Open PR 2"), "{output}");
    }

    #[test]
    fn channel_history_output_shows_what_a_command_came_to() {
        let mut message = bare_history_message(
            "m-1",
            5,
            "@claude:3 /model fable\n@claude:3 /effort\n@claude:9 /effort max",
            "2026-11-16T20:29:30Z",
        );
        message.command_result = Some(serde_json::json!({
            "controls": [
                { "kind": "model", "target": "claude:3", "status": "error",
                  "message": "the provider quota for fable on build-box is used up until 2026-11-19 18:00 UTC." },
                { "kind": "effort", "target": "claude:3", "status": "catalog",
                  "current": "high", "options": ["low", "high"],
                  "usedUp": [{ "option": "high", "resetsAt": "2026-11-19T18:00:00.000Z" }] },
                { "kind": "effort", "target": "claude:9", "status": "no_instance" },
                { "kind": "model", "target": "claude:4", "status": "switched", "selected": "fable", "onWake": true },
                { "kind": "model", "target": "claude:5", "status": "switched", "selected": "opus", "nextTurn": true, "summary": "下一轮起用 opus" },
                { "kind": "model", "target": "claude:6", "status": "error", "message": "已取消，仍是 sonnet（被后一条切换取代）", "summary": "已取消，仍是 sonnet（被后一条切换取代）" },
            ],
            "notes": [{ "id": "n-1", "text": "It closed without an answer.", "at": "2026-11-16T20:30:00Z" }],
        }));
        let output = format_history_message_at(&message, None);
        assert!(output.contains(
            "  [result] /model @claude:3: not applied: the provider quota for fable on build-box is used up until 2026-11-19 18:00 UTC.\n"
        ), "{output}");
        assert!(
            output.contains("  [result] /effort @claude:3: current high; offers low, high; used up: high until 2026-11-19T18:00:00.000Z\n"),
            "{output}"
        );
        assert!(
            output
                .contains("  [result] /effort @claude:9: not applied: no such running Instance\n"),
            "{output}"
        );
        assert!(
            output.contains("  [result] /model @claude:4: asleep; starts when it wakes on fable\n"),
            "{output}"
        );
        assert!(
            output.contains("  [result] /model @claude:5: 下一轮起用 opus\n"),
            "{output}"
        );
        assert!(
            output.contains("  [result] /model @claude:6: 已取消，仍是 sonnet（被后一条切换取代）\n"),
            "{output}"
        );
        assert!(
            output.contains("  [result] It closed without an answer.\n"),
            "{output}"
        );
        // A recalled command has no answer left to show.
        message.recalled_at = Some("2026-11-16T20:31:00Z".to_string());
        assert!(!format_history_message_at(&message, None).contains("[result]"));
    }

    #[test]
    fn channel_history_output_names_where_a_relayed_reply_was_written() {
        let attachment: ChannelAttachment = serde_json::from_value(serde_json::json!({
            "id": "att-relay", "kind": "file", "name": "a.txt", "mimeType": "text/plain", "size": 1
        }))
        .unwrap();
        let mut message = history_message(
            "link-reply:r-9",
            "ch-a",
            3,
            "confirmed".to_string(),
            attachment,
            "2026-09-25T18:00:00Z",
        );
        message.attachments = None;
        message.metadata = Some(serde_json::json!({
            "xmatrixProvenance": "cross_channel_reply",
            "crossChannelReply": { "sourceChannelId": "ch-b", "sourceMessageId": "r-9" },
        }));
        let output = format_history_message_at(&message, None);
        let header = output.lines().next().unwrap();
        assert!(
            header.contains(
                " replying in Channel ch-b [sourceMessageId=r-9] [messageId=link-reply:r-9]"
            ),
            "{header}"
        );
    }

    #[test]
    fn channel_history_output_marks_identity_backed_attachment_without_missing_data() {
        let attachment = ChannelAttachment {
            channel_id: Some("ch-1".to_string()),
            message_id: Some("msg-1".to_string()),
            ..attachment_fixture::image_attachment(
                "att-identity",
                "screen.png",
                "image/png",
                138_382,
            )
        };
        let message = history_message(
            "msg-1",
            "ch-1",
            1,
            String::new(),
            attachment,
            "2026-07-31T17:47:28.302Z",
        );

        let output = format_history_message_at(&message, None);
        assert!(output.contains("[attachment] screen.png (138382 bytes, image/png, identity)"));
        assert!(output.contains("identity: channel=ch-1 message=msg-1 attachment=att-identity"));
        assert!(!output.contains("missing data"));
    }

    #[test]
    fn channel_history_output_prefers_local_materialized_path() {
        let attachment = ChannelAttachment {
            channel_id: Some("ch-1".to_string()),
            message_id: Some("msg-1".to_string()),
            ..attachment_fixture::image_attachment("att-local", "screen.png", "image/png", 12)
        };
        let message = history_message(
            "msg-1",
            "ch-1",
            1,
            String::new(),
            attachment,
            "2026-07-31T17:47:28.302Z",
        );
        let mut local = std::collections::HashMap::new();
        local.insert(
            ("msg-1".to_string(), "att-local".to_string()),
            std::path::PathBuf::from("/tmp/xmatrix-history-screen.png"),
        );
        let output = super::format_history_message_with_local_images(&message, &local, None, &[]);
        assert!(output.contains("image/png, local"));
        assert!(output.contains("local: /tmp/xmatrix-history-screen.png"));
        // A cached file still names the reference commands take.
        assert!(output.contains("ref: msg-1/att-local"));
        assert!(!output.contains("missing data"));
    }

    #[test]
    fn channel_history_output_marks_url_backed_attachment_as_url() {
        let attachment = attachment_fixture::stored_url_attachment();
        let message = history_message(
            "msg-1",
            "chan-1",
            1,
            String::new(),
            attachment,
            "2026-05-26T19:22:06.960Z",
        );

        let output = format_history_message_at(&message, None);

        assert!(output.contains("[attachment] stored.png (309777 bytes, image/png, url)"));
        assert!(output.contains(
            "url: https://xmatrix.sh/api/xmatrix/channels/ch-1/attachments/att-url?token=t"
        ));
        assert!(output.contains(
            "fetch: xmatrix attachment fetch 'https://xmatrix.sh/api/xmatrix/channels/ch-1/attachments/att-url?token=t'"
        ));
        assert!(!output.contains("missing data"));
    }

    #[test]
    fn channel_history_output_omits_fetch_command_for_non_http_url() {
        let attachment = ChannelAttachment {
            id: "att-blob".to_string(),
            kind: "image".to_string(),
            name: "mobile-shot.png".to_string(),
            mime_type: "image/png".to_string(),
            size: 136_866,
            channel_id: None,
            message_id: None,
            data_url: String::new(),
            url: Some("blob:https://xmatrix.sh/abc123".to_string()),
        };
        let message = history_message(
            "msg-1",
            "chan-1",
            1,
            String::new(),
            attachment,
            "2026-05-26T19:22:06.960Z",
        );

        let output = format_history_message_at(&message, None);

        assert!(output.contains("[attachment] mobile-shot.png (136866 bytes, image/png, url)"));
        assert!(output.contains("url: blob:https://xmatrix.sh/abc123"));
        assert!(!output.contains("xmatrix attachment fetch"));
    }

    #[test]
    fn channel_history_fetch_command_quotes_single_quotes_in_url() {
        assert_eq!(
            super::shell_quote("https://example.com/attachment?token=one'two"),
            "'https://example.com/attachment?token=one'\\''two'"
        );
    }

    #[tokio::test]
    async fn materialize_history_image_attachments_downloads_concurrently() {
        let _ = rustls::crypto::ring::default_provider().install_default();
        let cache_root = TempDir::new("history-parallel");
        let _env = EnvGuard::new().set("XMATRIX_CONFIG_DIR", &cache_root);

        let (hub, server) =
            super::http_fixture::spawn_barrier_server(2, "image/png", |_headers, body| {
                let payload: serde_json::Value = serde_json::from_slice(body).unwrap();
                match payload["attachmentId"].as_str().unwrap() {
                    "att-a" => b"png-bytes-a!".to_vec(),
                    "att-b" => b"png-bytes-b!".to_vec(),
                    other => panic!("unexpected attachment {other}"),
                }
            });

        let messages = vec![
            history_message(
                "msg-a",
                "ch-par",
                1,
                String::new(),
                ChannelAttachment {
                    channel_id: Some("ch-par".into()),
                    message_id: Some("msg-a".into()),
                    ..attachment_fixture::image_attachment("att-a", "a.png", "image/png", 12)
                },
                "2026-11-24T20:00:00Z",
            ),
            history_message(
                "msg-b",
                "ch-par",
                2,
                String::new(),
                ChannelAttachment {
                    channel_id: Some("ch-par".into()),
                    message_id: Some("msg-b".into()),
                    ..attachment_fixture::image_attachment("att-b", "b.png", "image/png", 12)
                },
                "2026-11-24T20:00:01Z",
            ),
        ];

        let local = tokio::time::timeout(
            std::time::Duration::from_secs(5),
            super::materialize_history_image_attachments(&hub, "test-token", &messages),
        )
        .await
        .expect("concurrent attachment downloads must not deadlock on the 2-way barrier");
        server.join().unwrap();

        assert_eq!(
            std::fs::read(&local[&("msg-a".into(), "att-a".into())]).unwrap(),
            b"png-bytes-a!"
        );
        assert_eq!(
            std::fs::read(&local[&("msg-b".into(), "att-b".into())]).unwrap(),
            b"png-bytes-b!"
        );
    }

    #[tokio::test]
    async fn bounded_history_limit_skips_hidden_work_activity_rows() {
        let _ = rustls::crypto::ring::default_provider().install_default();
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = listener.local_addr().unwrap();
        let server = std::thread::spawn(move || {
            use std::io::{Read, Write};
            for request_index in 0..2 {
                let (mut stream, _) = listener.accept().unwrap();
                let mut buf = [0u8; 4096];
                let n = stream.read(&mut buf).unwrap();
                let req = String::from_utf8_lossy(&buf[..n]);
                let body = if request_index == 0 {
                    assert!(req.contains("limit=2"), "{req}");
                    serde_json::json!({
                        "messages": [
                            {
                                "messageId": "m-2", "channelId": "ch-1", "sequence": 2,
                                "from": { "kind": "agent", "label": "claude:1" },
                                "body": "reply", "sentAt": "2026-12-02T09:56:39Z"
                            },
                            {
                                "messageId": "m-3", "channelId": "ch-1", "sequence": 3,
                                "from": { "kind": "agent", "label": "claude:1" },
                                "body": "working", "sentAt": "2026-12-02T09:56:40Z",
                                "metadata": {
                                    "xmatrixProvenance": "activity",
                                    "xmatrixActivity": { "kind": "work", "startedAt": "2026-12-02T09:56:40Z", "steps": [] }
                                }
                            }
                        ],
                        "hasMore": true
                    })
                } else {
                    assert!(req.contains("beforeSequence=2"), "{req}");
                    serde_json::json!({
                        "messages": [
                            {
                                "messageId": "m-1", "channelId": "ch-1", "sequence": 1,
                                "from": { "kind": "user", "label": "Daniel" },
                                "body": "with screenshot", "sentAt": "2026-12-02T09:56:33Z"
                            }
                        ],
                        "hasMore": false
                    })
                }
                .to_string();
                let response = format!(
                    "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                    body.len(),
                    body
                );
                stream.write_all(response.as_bytes()).unwrap();
            }
        });

        let messages = super::load_hub_channel_history_pages(
            &format!("http://{addr}"),
            "test-token",
            "ch-1",
            Some(2),
            false,
            true,
        )
        .await
        .unwrap();
        server.join().unwrap();

        let ids: Vec<&str> = messages.iter().map(|m| m.message_id.as_str()).collect();
        assert_eq!(ids, vec!["m-1", "m-2"]);
    }

    #[test]
    fn small_bounded_history_reads_bypass_daemon_full_channel_cache() {
        assert!(!super::should_use_daemon_history_cache(Some(1)));
        assert!(!super::should_use_daemon_history_cache(Some(50)));
        assert!(!super::should_use_daemon_history_cache(Some(
            super::CHANNEL_HISTORY_PAGE_SIZE
        )));
        assert!(super::should_use_daemon_history_cache(Some(
            super::CHANNEL_HISTORY_PAGE_SIZE + 1
        )));
        assert!(super::should_use_daemon_history_cache(None));
    }

    #[test]
    fn message_payload_keys_are_all_listed_in_journaled_allowlist() {
        let sender = super::AgentSenderIdentity {
            agent_name: Some("antigravity".to_string()),
            agent_id: Some("agent:1".to_string()),
            instance_id: Some("ch-1:1".to_string()),
            run_id: Some("ch-1:1#1".to_string()),
            execution_key: Some("exec-key".to_string()),
        };
        let message = super::OutgoingMessage {
            channel_id: "ch-1",
            client_message_id: "client-1",
            body: "hello".to_string(),
            final_for: Some("exec-1"),
            reply_to: Some("msg-0"),
            after: Some("msg-1"),
            under: Some("msg-2"),
            wait: true,
            launch: true,
            attachments: vec![serde_json::json!({ "attachmentId": "att-1" })],
        };
        let payload = super::message_payload(sender, message);
        for key in payload.keys() {
            assert!(
                super::JOURNALED_MESSAGE_PAYLOAD_FIELDS.contains(&key.as_str()),
                "message_payload emitted key `{key}` missing from JOURNALED_MESSAGE_PAYLOAD_FIELDS"
            );
        }
    }
}
