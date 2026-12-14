// Channel history bootstrap for a newly woken Agent instance.
//
// A daemon-spawned run joins its channel with `historyLimit` 0, so a brand new
// instance starts knowing nothing about what the channel has been discussing
// and re-asks questions the channel already answered. Read the channel history
// once, up front, and fold it into the first prompt as read-only context.
//
// Deliberately not a join replay: replayed history arrives as channel messages
// and every one of them becomes a runtime turn, so the instance would answer
// months-old messages one by one. This reads history out of band instead and
// hands it to the runtime as prompt text.
//
// The Hub renders what goes in front of the first turn
// (`/api/channels/:id/launch-context`): which messages, in what words and
// within what budget. This file only places that text and records what it
// covers, so changing what a new Run reads first is a Hub deploy.
//
// A reborn skips this. Reborn resumes the provider session (`resume: true` on
// the Hub spawn command, which is what sets `XMATRIX_RESUME_REQUESTED`), so the
// replacement already has the conversation it was reading before; re-reading
// the channel would only duplicate it. The live-update rejoin sets the same
// flag for the same reason.
//
// A resumed run with no message of its own goes further and carries no
// bootstrap prompt at all: the resumed session already holds it, and a
// bootstrap-only first prompt is a model turn nobody asked for. A version
// handoff or a reborn comes back silent, and the next channel message is its
// first turn.

use crate::protocol::ChannelMessage;
use std::sync::OnceLock;

/// The Hub's rendering of the channel at the initial join, read where the Hub
/// token and the join's history limit are both in hand, and consumed when
/// each backend builds its first prompt.
static CHANNEL_HISTORY_BLOCK: OnceLock<String> = OnceLock::new();
/// The message this run was started for, as the same read returned it: who
/// wrote it and what it replies to, which the launch passes only as a body.
static STARTED_FOR: OnceLock<ChannelMessage> = OnceLock::new();
static STARTED_FOR_PROMPT: OnceLock<String> = OnceLock::new();
// The prompt read advances the join floor past these controls. Preserve their
// latest typed state for the runtime instead of leaving them only in prose.
static CHANNEL_CO_WRITE: OnceLock<crate::protocol::ChannelPageCoWrite> = OnceLock::new();

pub(crate) fn has_bootstrap_co_write() -> bool {
    CHANNEL_CO_WRITE
        .get()
        .is_some_and(|instruction| instruction.active)
}

pub(crate) fn follow_bootstrap_co_write(
    relay: &xmatrix_cli_core::agent_instance_connection::AgentInstanceConnectionClient,
    channel_id: &str,
) {
    if let Some(instruction) = CHANNEL_CO_WRITE.get() {
        crate::runtime_page_co_write::follow(
            relay,
            channel_id,
            instruction,
            crate::non_empty_env("XMATRIX_INITIAL_MESSAGE").is_some(),
        );
    }
}

/// Whether this run only resumes a session and has nothing to say: then it
/// is prompted with nothing, not even the bootstrap. Pure so the rule is
/// testable.
fn resumed_without_message(resume_requested: bool, initial_message: Option<&str>) -> bool {
    resume_requested && initial_message.is_none_or(|message| message.trim().is_empty())
}

/// The channel this instance should read before its first turn, or `None` when
/// the bootstrap does not apply. Pure so the launch-path rule is testable.
fn channel_history_bootstrap_target(
    auto_join_channel_id: Option<&str>,
    resume_requested: bool,
    join_replayed_history: bool,
    disabled: bool,
) -> Option<String> {
    if disabled || resume_requested || join_replayed_history {
        return None;
    }
    auto_join_channel_id
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
}

const INITIAL_LAUNCH_CONTEXT_FILE_ENV: &str = "XMATRIX_INITIAL_LAUNCH_CONTEXT_FILE";
const INITIAL_LAUNCH_CONTEXT_ENV: &str = "XMATRIX_INITIAL_LAUNCH_CONTEXT_JSON";

fn resolve_channel_history_bootstrap_target(
    auto_join_channel_id: &str,
    join_history_limit: u32,
) -> Option<String> {
    channel_history_bootstrap_target(
        Some(auto_join_channel_id),
        crate::env_flag("XMATRIX_RESUME_REQUESTED"),
        join_history_limit > 0,
        matches!(
            xmatrix_cli_core::run_env::var("XMATRIX_CHANNEL_HISTORY_BOOTSTRAP")
                .unwrap_or_default()
                .trim(),
            "0" | "false" | "no" | "off"
        ),
    )
}

fn parse_inline_launch_context(raw: Option<&str>) -> Option<xmatrix_cli_channel::LaunchContext> {
    let raw = raw.map(str::trim).filter(|value| !value.is_empty())?;
    serde_json::from_str::<xmatrix_cli_channel::LaunchContext>(raw).ok()
}

fn apply_launch_context(channel_id: &str, context: xmatrix_cli_channel::LaunchContext) {
    if let Some(instruction) = context.co_write {
        let _ = CHANNEL_CO_WRITE.set(instruction);
    }
    if let Some(through) = context.through_sequence {
        xmatrix_cli_core::agent_instance_connection::record_prompt_carried_history_snapshot(
            xmatrix_cli_core::agent_instance_connection::PromptCarriedHistory {
                channel_id: channel_id.to_string(),
                through_sequence: through,
                content_revision: context.content_revision,
                snapshot_at: context.snapshot_at,
                snapshot_from_sequence: context.snapshot_from_sequence,
                edited_versions: context.edited_versions,
            },
        );
    }
    if let Some(started_for) = context.started_for {
        if started_for.recalled_at.is_none() && started_for.deleted_at.is_none() {
            crate::runtime_marked_reply::remember_channel_block(
                if started_for.channel_id.is_empty() {
                    channel_id
                } else {
                    &started_for.channel_id
                },
                &started_for.message_id,
                started_for.sequence,
                Some(&started_for.body),
            );
        }
        let _ = STARTED_FOR.set(started_for);
    }
    if let Some(prompt) = context.started_for_prompt {
        let _ = STARTED_FOR_PROMPT.set(prompt);
    }
    if let Some(text) = context.text.filter(|text| !text.is_empty()) {
        let _ = CHANNEL_HISTORY_BLOCK.set(text);
    }
}

fn read_and_unlink_inline_launch_context_file(path: &std::path::Path) -> Option<String> {
    let raw = std::fs::read_to_string(path).ok();
    let _ = std::fs::remove_file(path);
    raw
}

/// Prime the channel history bootstrap synchronously when either no bootstrap
/// read is needed (e.g. resume) or the Hub already delivered `launch-context`
/// inline via `XMATRIX_INITIAL_LAUNCH_CONTEXT_FILE` (or the legacy JSON env).
/// Returns `true` when the HTTP bootstrap read can be skipped and
/// `afterSequence` is already ready for an inline `agent_instance_connect.joinChannel`.
pub(crate) fn try_prime_channel_history_bootstrap_inline(
    auto_join_channel_id: &str,
    join_history_limit: u32,
) -> bool {
    let file_path = xmatrix_cli_core::run_env::var(INITIAL_LAUNCH_CONTEXT_FILE_ENV)
        .ok()
        .filter(|value| !value.trim().is_empty());
    let Some(channel_id) =
        resolve_channel_history_bootstrap_target(auto_join_channel_id, join_history_limit)
    else {
        if let Some(path) = file_path {
            let _ = std::fs::remove_file(path);
        }
        return true;
    };
    let raw = file_path
        .as_deref()
        .and_then(|path| read_and_unlink_inline_launch_context_file(std::path::Path::new(path)))
        .or_else(|| xmatrix_cli_core::run_env::var(INITIAL_LAUNCH_CONTEXT_ENV).ok());
    let Some(context) = parse_inline_launch_context(raw.as_deref()) else {
        return false;
    };
    apply_launch_context(&channel_id, context);
    true
}

/// Read the channel this instance was started in, once, at join time. The Hub
/// chooses and renders what goes in front of the first turn
/// (`/api/channels/:id/launch-context`); this keeps only where it goes. Any
/// failure is reported and dropped: an instance that cannot read history must
/// still start.
pub(crate) async fn prime_channel_history_bootstrap(
    hub_url: &str,
    token: &str,
    auto_join_channel_id: &str,
    join_history_limit: u32,
) {
    let Some(channel_id) =
        resolve_channel_history_bootstrap_target(auto_join_channel_id, join_history_limit)
    else {
        return;
    };
    let started_for =
        xmatrix_cli_core::run_env::var("XMATRIX_INITIAL_MESSAGE_ID").unwrap_or_default();
    let started_for = Some(started_for.trim()).filter(|value| !value.is_empty());
    let context =
        match xmatrix_cli_channel::load_launch_context(hub_url, token, &channel_id, started_for)
            .await
        {
            Ok(context) => context,
            Err(error) => {
                eprintln!("⚠ Could not read channel history for {channel_id}: {error}");
                return;
            }
        };
    apply_launch_context(&channel_id, context);
}

/// The message this run was started for, written as every later turn writes
/// a channel message: its channel and id, who sent it, and what it replies
/// to. The launch hands the body over on its own, so a message xMatrix posted
/// in reply to someone (a first message's summon) otherwise reads as a bare
/// command with nothing to answer. Unchanged when the read did not find it.
pub(crate) fn initial_message_turn(body: &str) -> String {
    render_started_for(
        STARTED_FOR.get(),
        STARTED_FOR_PROMPT.get().map(String::as_str),
        body,
    )
}

/// Attachments on the message this run was started for, with owner coordinates
/// backfilled from that message so the runtime can materialize them even when
/// the spawn command itself omitted `attachments`.
pub(crate) fn started_for_attachments() -> Option<Vec<crate::protocol::ChannelAttachment>> {
    started_for_attachments_from(STARTED_FOR.get()?)
}

fn started_for_attachments_from(
    message: &ChannelMessage,
) -> Option<Vec<crate::protocol::ChannelAttachment>> {
    let attachments = message
        .attachments
        .as_deref()
        .filter(|items| !items.is_empty())?;
    Some(
        attachments
            .iter()
            .cloned()
            .map(|mut attachment| {
                if attachment
                    .channel_id
                    .as_deref()
                    .is_none_or(|value| value.trim().is_empty())
                    && !message.channel_id.trim().is_empty()
                {
                    attachment.channel_id = Some(message.channel_id.clone());
                }
                if attachment
                    .message_id
                    .as_deref()
                    .is_none_or(|value| value.trim().is_empty())
                    && !message.message_id.trim().is_empty()
                {
                    attachment.message_id = Some(message.message_id.clone());
                }
                attachment
            })
            .collect(),
    )
}

fn render_started_for(
    started_for: Option<&ChannelMessage>,
    hub_prompt: Option<&str>,
    body: &str,
) -> String {
    let Some(message) = started_for else {
        return body.to_string();
    };
    if let Some(prompt) = hub_prompt.filter(|_| message.body.trim() == body) {
        return prompt.to_string();
    }
    crate::format_incoming_channel_message_with_context(
        &message.channel_id,
        Some(&message.message_id),
        message.reply_to_message_id.as_deref(),
        message.reply_to.as_ref(),
        false,
        &message.from,
        message.metadata.as_ref(),
        body,
        None,
        None,
    )
}

/// Register with the Hub while the channel history bootstrap reads, instead of
/// reading only after registration returns.
///
/// Neither depends on the other: the bootstrap is plain HTTP reads authorized
/// by the run credential, which the Hub verifies without the Agent socket. The
/// one ordering the protocol needs is that the bootstrap finishes before the
/// initial join, because the join's `afterSequence` comes from what the
/// bootstrap read; this returns only after both are done, so the caller's join
/// still follows the read. A failed registration returns at once and drops the
/// read, since nothing will join.
pub(crate) async fn register_while_priming<T, E>(
    register: impl std::future::Future<Output = Result<T, E>>,
    prime: impl std::future::Future<Output = ()>,
) -> Result<T, E> {
    tokio::pin!(register);
    tokio::pin!(prime);
    let mut primed = false;
    loop {
        tokio::select! {
            registered = &mut register => {
                let registered = registered?;
                if !primed {
                    prime.await;
                }
                return Ok(registered);
            }
            () = &mut prime, if !primed => primed = true,
        }
    }
}

/// Append the channel's history to the bootstrap prompt so the first turn
/// carries it.
pub(crate) fn with_channel_history_bootstrap(bootstrap_prompt: Option<String>) -> Option<String> {
    if resumed_without_message(
        crate::env_flag("XMATRIX_RESUME_REQUESTED"),
        xmatrix_cli_core::run_env::var("XMATRIX_INITIAL_MESSAGE")
            .ok()
            .as_deref(),
    ) {
        return None;
    }
    let Some(block) = CHANNEL_HISTORY_BLOCK.get() else {
        return bootstrap_prompt;
    };
    Some(match bootstrap_prompt {
        Some(prompt) => format!("{prompt}\n\n{block}"),
        None => block.clone(),
    })
}

/// One transcript line: the UTC instant, then how long before the read it was.
///
/// The age is the part that matters. An instance that only repeats "3m ago"
/// cannot be wrong about it, where one that subtracts `sentAt` from whatever
/// clock it believes in is wrong by its machine's UTC offset.
fn render_history_entry(message: &ChannelMessage, read_at: Option<&str>) -> String {
    let sequence = message
        .sequence
        .map(|value| format!(" #{value}"))
        .unwrap_or_default();
    let age = read_at
        .and_then(|now| xmatrix_cli_core::instant::relative_age(&message.sent_at, now))
        .map(|age| format!(" ({age})"))
        .unwrap_or_default();
    // Who answers whom is read from replies, so a reply says which message it
    // answers, as a live turn's header does.
    let reply = message
        .reply_to_message_id
        .as_deref()
        .map(|parent| format!(" [replyToMessageId={parent}]"))
        .unwrap_or_default();
    let placement = xmatrix_cli_core::protocol::block_placement_tags(message);
    // Activity folds to one line, as it does on the web.
    if let Some(folded) = xmatrix_cli_core::protocol::folded_history_line(message) {
        return format!(
            "{}{age}{sequence} {} [{}] [messageId={}]{reply}{placement}: {folded}\n",
            message.sent_at, message.from.label, message.from.kind, message.message_id
        );
    }
    let mutation_tag = if message.recalled_at.is_none() && message.deleted_at.is_none() {
        let label = if xmatrix_cli_core::protocol::latest_mutation_is_move(message) {
            Some("moved")
        } else if message.edited_at.is_some() {
            Some("edited")
        } else {
            None
        };
        let editor_suffix = if label == Some("edited") {
            message
                .edited_by
                .as_ref()
                .map(|editor| editor.label.trim())
                .filter(|name| !name.is_empty())
                .map(|name| format!(" by {name}"))
                .unwrap_or_default()
        } else {
            String::new()
        };
        match (label, message.entity_version) {
            (Some(kind), Some(version)) => format!(" [{kind} v{version}{editor_suffix}]"),
            (Some(kind), None) => format!(" [{kind}{editor_suffix}]"),
            (None, _) => String::new(),
        }
    } else {
        String::new()
    };
    let mut entry = format!(
        "{}{age}{sequence} {} [{}] [messageId={}]{reply}{placement}{mutation_tag}:\n",
        message.sent_at, message.from.label, message.from.kind, message.message_id
    );
    if message.recalled_at.is_some() {
        entry.push_str("  (recalled)\n");
        return entry;
    }
    if message.deleted_at.is_some() {
        entry.push_str("  (deleted)\n");
        return entry;
    }
    if let Some(prev) = message.previous_body.as_deref()
        && let Some(diff) = format_compact_edit_diff(prev, &message.body)
    {
        entry.push_str("  [diff]\n");
        for line in diff.lines() {
            entry.push_str("  ");
            entry.push_str(line);
            entry.push('\n');
        }
    }
    for line in message.body.lines() {
        entry.push_str("  ");
        entry.push_str(line);
        entry.push('\n');
    }
    // A bare count told the instance a file existed but not what it was or how
    // to open it, so it asked the sender to resend. Name each one and point at
    // the read that saves it locally; downloading every image in the channel
    // up front would slow every launch for files most turns never look at.
    for attachment in message.attachments.as_deref().unwrap_or_default() {
        entry.push_str(&format!(
            "  [attachment] {} ({}, {} bytes) — run `xmatrix channel history {}` to save it \
             locally and read it from the printed `local:` path\n",
            attachment.name, attachment.mime_type, attachment.size, message.channel_id
        ));
    }
    if let Some((title, href)) = xmatrix_cli_core::protocol::browser_page(message.metadata.as_ref())
    {
        let title = if title.is_empty() {
            href.clone()
        } else {
            title
        };
        entry.push_str(&format!(
            "  Viewing in Chrome: {title} <{href}> (`xmatrix browse` reads this page from their browser)\n"
        ));
    }
    entry
}

/// What a channel saw since this run's last turn without starting a turn
/// here, rendered to go in front of the turn that does run.
///
/// A stop, reborn or handoff, a model switch, a summon for another Agent and
/// the Hub's own notices start no turn here, and a run that never read them
/// kept addressing an Instance that was gone. Each body is cut short: the run
/// needs to know it happened, and `xmatrix channel history` has the rest. The
/// messages say what each one was, so the block adds no reading of its own.
#[cfg(test)]
pub(crate) fn render_channel_context_block(
    channel_id: &str,
    messages: &[ChannelMessage],
    read_at: Option<&str>,
) -> Option<String> {
    render_channel_context_block_with_evictions(channel_id, messages, read_at, 0)
}

pub(crate) fn render_channel_context_block_with_evictions(
    channel_id: &str,
    messages: &[ChannelMessage],
    read_at: Option<&str>,
    evicted_count: usize,
) -> Option<String> {
    let shown: Vec<&ChannelMessage> = messages
        .iter()
        .filter(|message| !xmatrix_cli_core::protocol::is_work_activity(message.metadata.as_ref()))
        .collect();
    if shown.is_empty() && evicted_count == 0 {
        return None;
    }
    let entries: String = shown
        .iter()
        .map(|message| {
            // Always index the full untruncated block body before building the
            // bounded 600-char context preview so `⟦doc patch:#seq⟧` never sees
            // a truncated snapshot in `BlockIndex`.
            if message.recalled_at.is_none() && message.deleted_at.is_none() {
                crate::runtime_marked_reply::remember_channel_block(
                    if message.channel_id.is_empty() {
                        channel_id
                    } else {
                        &message.channel_id
                    },
                    &message.message_id,
                    message.sequence,
                    Some(&message.body),
                );
            }
            let mut brief = (*message).clone();
            if brief.body.chars().count() > CONTEXT_ENTRY_MAX_CHARS {
                brief.body = brief.body.chars().take(CONTEXT_ENTRY_MAX_CHARS).collect();
                if brief.edited_at.is_some()
                    && brief.recalled_at.is_none()
                    && brief.deleted_at.is_none()
                {
                    brief.body.push_str(&format!(
                        "… [truncated — run `xmatrix channel history {channel_id}` for full block]"
                    ));
                } else {
                    brief.body.push('…');
                }
            }
            render_history_entry(&brief, read_at)
        })
        .collect();
    let resync_note = if evicted_count > 0 {
        format!(
            "Note: {evicted_count} earlier update(s) in channel {channel_id} were evicted before \
             this turn; run `xmatrix channel history {channel_id}` if you need a fresh full snapshot.\n\n"
        )
    } else {
        String::new()
    };
    Some(format!(
        "Also in channel {channel_id} since your last turn — {} message(s). `xmatrix list` \
         shows who is live now; `xmatrix agent list` shows which harnesses each machine runs.\n\
         \n\
         {resync_note}\
         {entries}\
         End of channel context.",
        shown.len()
    ))
}

const CONTEXT_ENTRY_MAX_CHARS: usize = 600;

/// Builds a bounded, readable line-level diff between `previous` and `current`
/// for in-place block edits (identical for Human and peer Agent edits).
pub(crate) fn format_compact_edit_diff(previous: &str, current: &str) -> Option<String> {
    if previous == current {
        return None;
    }
    const MAX_DIFF_LINES: usize = 24;
    const MAX_DIFF_CHARS: usize = 1_600;
    let prev_lines: Vec<&str> = previous.lines().collect();
    let curr_lines: Vec<&str> = current.lines().collect();
    let mut prefix = 0;
    while prefix < prev_lines.len()
        && prefix < curr_lines.len()
        && prev_lines[prefix] == curr_lines[prefix]
    {
        prefix += 1;
    }
    let mut suffix = 0;
    while suffix + prefix < prev_lines.len()
        && suffix + prefix < curr_lines.len()
        && prev_lines[prev_lines.len() - 1 - suffix] == curr_lines[curr_lines.len() - 1 - suffix]
    {
        suffix += 1;
    }
    let removed = &prev_lines[prefix..prev_lines.len() - suffix];
    let added = &curr_lines[prefix..curr_lines.len() - suffix];
    if removed.is_empty() && added.is_empty() {
        return None;
    }
    let mut out = Vec::new();
    let mut chars = 0usize;
    let mut omitted = 0usize;
    for (sign, slice) in [('-', removed), ('+', added)] {
        for line in slice {
            let formatted = format!("{sign} {line}");
            let line_chars = formatted.chars().count() + 1;
            if out.len() >= MAX_DIFF_LINES || chars + line_chars > MAX_DIFF_CHARS {
                omitted += 1;
                continue;
            }
            chars += line_chars;
            out.push(formatted);
        }
    }
    if omitted > 0 {
        out.push(format!("... ({omitted} more changed line(s))"));
    }
    Some(out.join("\n"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_resumed_run_with_nothing_to_say_is_not_prompted() {
        assert!(resumed_without_message(true, None));
        assert!(resumed_without_message(true, Some("  ")));
        assert!(!resumed_without_message(true, Some("continue the review")));
        assert!(!resumed_without_message(false, None));
    }

    fn message(message_id: &str, sequence: u64, label: &str, body: &str) -> ChannelMessage {
        serde_json::from_value(serde_json::json!({
            "messageId": message_id,
            "channelId": "channel-1",
            "sequence": sequence,
            "from": { "kind": "user", "label": label, "userId": "user-1", "email": "a@b.c" },
            "body": body,
            "sentAt": format!("2026-08-10T17:0{sequence}:00.000Z"),
        }))
        .expect("channel message fixture")
    }

    /// A peer never got a turn for a stop, so its next turn has to say it.
    #[test]
    fn context_since_the_last_turn_names_the_stop() {
        assert_eq!(render_channel_context_block("channel-1", &[], None), None);
        let stop = message("m-7", 7, "Yiming Hu", "@codex:2:stop wrong branch");
        let notice = message("m-8", 8, "xMatrix", &"x".repeat(700));
        let block = render_channel_context_block(
            "channel-1",
            &[stop, notice],
            Some("2026-08-10T17:09:00.000Z"),
        )
        .expect("context block");
        assert!(
            block.starts_with("Also in channel channel-1 since your last turn — 2 message(s)"),
            "{block}"
        );
        assert!(
            block.contains(
                "(2m ago) #7 Yiming Hu [user] [messageId=m-7]:\n  @codex:2:stop wrong branch\n"
            ),
            "{block}"
        );
        assert!(
            block.contains(&format!("  {}…\n", "x".repeat(600))),
            "{block}"
        );
        assert!(block.ends_with("End of channel context."), "{block}");
    }

    #[test]
    fn a_new_instance_reads_the_channel_it_was_started_in() {
        assert_eq!(
            channel_history_bootstrap_target(Some("channel-1"), false, false, false),
            Some("channel-1".to_string())
        );
    }

    #[test]
    fn a_reborn_keeps_its_resumed_context_instead_of_re_reading() {
        assert_eq!(
            channel_history_bootstrap_target(Some("channel-1"), true, false, false),
            None
        );
    }

    #[test]
    fn a_join_that_already_replayed_history_is_not_duplicated() {
        assert_eq!(
            channel_history_bootstrap_target(Some("channel-1"), false, true, false),
            None
        );
    }

    #[test]
    fn a_run_without_a_channel_or_with_the_bootstrap_disabled_reads_nothing() {
        assert_eq!(
            channel_history_bootstrap_target(None, false, false, false),
            None
        );
        assert_eq!(
            channel_history_bootstrap_target(Some("  "), false, false, false),
            None
        );
        assert_eq!(
            channel_history_bootstrap_target(Some("channel-1"), false, false, true),
            None
        );
    }

    /// A new conversation's first message that names no Agent: xMatrix picks
    /// one and summons it by replying to that message.
    fn first_message_and_its_summon() -> (ChannelMessage, ChannelMessage) {
        let question = message("m1", 1, "Wei", "Is this safe? Does it cost anything?");
        let mut summon = message("xmatrix-summon:m1", 2, "xMatrix", "@codex launch:force");
        summon.from.kind = "system".into();
        summon.reply_to_message_id = Some("m1".into());
        summon.reply_to = Some(
            serde_json::from_value(serde_json::json!({
                "messageId": "m1",
                "from": question.from,
                "bodyPreview": question.body,
                "sentAt": question.sent_at,
            }))
            .expect("reply context fixture"),
        );
        (question, summon)
    }

    /// Started for a summon, a run was handed `@codex launch:force` alone and
    /// read that as its whole task: it reported itself ready and left the
    /// question unanswered. The message now carries who sent it and the
    /// question it replies to, as a later turn's message does.
    #[test]
    fn the_message_a_run_was_started_for_reads_like_any_later_turn() {
        let (_, summon) = first_message_and_its_summon();
        let turn = render_started_for(Some(&summon), None, "@codex launch:force");
        assert!(
            turn.starts_with(
                "xMatrix channel channel-1 messageId=xmatrix-summon:m1 replyToMessageId=m1"
            ),
            "{turn}"
        );
        assert!(turn.contains(" from xMatrix [system]:"), "{turn}");
        assert!(!turn.contains("Reply context:"), "{turn}");
        assert!(turn.ends_with("@codex launch:force"), "{turn}");
        assert_eq!(render_started_for(None, None, "hello"), "hello");
        assert_eq!(
            render_started_for(Some(&summon), Some("Hub envelope"), "@codex launch:force"),
            "Hub envelope"
        );
        assert!(
            render_started_for(Some(&summon), Some("Old envelope"), "Recovery input")
                .ends_with("Recovery input")
        );
    }

    #[test]
    fn channel_context_block_carries_browser_page_hint() {
        let mut question = message("m1", 1, "Daniel", "who is this?");
        question.metadata = Some(serde_json::json!({
            "browserPage": { "title": "Profile  Page", "href": "https://example.test/profile" }
        }));
        let block =
            render_channel_context_block("channel-1", &[question], None).expect("context block");
        assert!(
            block.contains(
                "  Viewing in Chrome: Profile Page <https://example.test/profile> (`xmatrix browse` reads this page from their browser)\n"
            ),
            "{block}"
        );
    }

    // Registration and the history read each take seconds against the
    // production Hub. Run one after the other, a launch paid for both before
    // it could join.
    #[tokio::test(start_paused = true)]
    async fn the_history_read_overlaps_registration_instead_of_following_it() {
        use std::time::Duration;
        let started = tokio::time::Instant::now();
        let registered = register_while_priming(
            async {
                tokio::time::sleep(Duration::from_secs(5)).await;
                Ok::<_, ()>("agent")
            },
            async { tokio::time::sleep(Duration::from_secs(4)).await },
        )
        .await;
        assert_eq!(registered, Ok("agent"));
        assert_eq!(started.elapsed(), Duration::from_secs(5));
    }

    // The join's afterSequence comes from the read, so the join may only start
    // once the read is done, even when registration answers first.
    #[tokio::test(start_paused = true)]
    async fn registration_that_answers_first_still_waits_for_the_read() {
        use std::sync::atomic::{AtomicBool, Ordering};
        use std::time::Duration;
        let read_done = AtomicBool::new(false);
        let started = tokio::time::Instant::now();
        let registered = register_while_priming(
            async {
                tokio::time::sleep(Duration::from_secs(1)).await;
                Ok::<_, ()>(())
            },
            async {
                tokio::time::sleep(Duration::from_secs(3)).await;
                read_done.store(true, Ordering::SeqCst);
            },
        )
        .await;
        assert_eq!(registered, Ok(()));
        assert!(read_done.load(Ordering::SeqCst));
        assert_eq!(started.elapsed(), Duration::from_secs(3));
    }

    // Nothing joins after a failed registration, so the read is not waited on.
    #[tokio::test(start_paused = true)]
    async fn a_failed_registration_returns_without_waiting_for_the_read() {
        use std::time::Duration;
        let started = tokio::time::Instant::now();
        let registered = register_while_priming(
            async {
                tokio::time::sleep(Duration::from_secs(1)).await;
                Err::<(), _>("rejected")
            },
            async { tokio::time::sleep(Duration::from_secs(30)).await },
        )
        .await;
        assert_eq!(registered, Err("rejected"));
        assert_eq!(started.elapsed(), Duration::from_secs(1));
    }

    #[test]
    fn parse_inline_launch_context_decodes_valid_json_and_ignores_invalid() {
        let parsed = parse_inline_launch_context(Some(
            r#"{"text":"Recent channel context","throughSequence":17,"startedForPrompt":"Prompt"}"#,
        ))
        .expect("valid inline launch context");
        assert_eq!(parsed.text.as_deref(), Some("Recent channel context"));
        assert_eq!(parsed.through_sequence, Some(17));
        assert_eq!(parsed.started_for_prompt.as_deref(), Some("Prompt"));
        assert!(parse_inline_launch_context(None).is_none());
        assert!(parse_inline_launch_context(Some("   ")).is_none());
        assert!(parse_inline_launch_context(Some("{not json")).is_none());
    }

    #[test]
    fn read_and_unlink_inline_launch_context_file_reads_large_payload_and_removes_file() {
        let path = std::env::temp_dir().join(format!(
            "xmatrix-inline-launch-context-test-{}.json",
            uuid::Uuid::new_v4()
        ));
        let large_text = "h".repeat(260 * 1024);
        let body = serde_json::json!({
            "text": large_text,
            "throughSequence": 401,
            "startedForPrompt": "Latest prompt"
        })
        .to_string();
        std::fs::write(&path, body).expect("write test context file");

        let raw = read_and_unlink_inline_launch_context_file(&path).expect("read context file");
        assert!(!path.exists(), "context file should be unlinked after read");
        let parsed = parse_inline_launch_context(Some(&raw)).expect("parse context");
        assert_eq!(parsed.through_sequence, Some(401));
        assert_eq!(parsed.text.as_deref().map(str::len), Some(260 * 1024));
        assert!(read_and_unlink_inline_launch_context_file(&path).is_none());
    }

    #[test]
    fn render_channel_context_block_marks_edited_and_deleted_blocks() {
        let mut edited = message("m-edit", 2, "Daniel", "updated requirement");
        edited.entity_version = Some(3);
        edited.edited_at = Some("2026-08-10T17:02:30.000Z".into());

        let mut deleted = message("m-del", 3, "Daniel", "");
        deleted.deleted_at = Some("2026-08-10T17:03:30.000Z".into());

        let block = render_channel_context_block("channel-1", &[edited, deleted], None)
            .expect("context block");
        assert!(block.contains("[messageId=m-edit] [edited v3]:"), "{block}");
        assert!(block.contains("  updated requirement"), "{block}");
        assert!(block.contains("[messageId=m-del]:\n  (deleted)"), "{block}");
    }

    #[test]
    fn render_channel_context_block_adds_resync_hints_for_truncated_edits_and_evictions() {
        let mut big_edit = message("m-big-edit", 4, "Daniel", &"a".repeat(700));
        big_edit.entity_version = Some(5);
        big_edit.edited_at = Some("2026-08-10T17:04:00.000Z".into());

        let block = render_channel_context_block_with_evictions("channel-1", &[big_edit], None, 3)
            .expect("context block with resync hints");
        assert!(
            block.contains("Note: 3 earlier update(s) in channel channel-1 were evicted"),
            "{block}"
        );
        assert!(
            block.contains("[truncated — run `xmatrix channel history channel-1` for full block]"),
            "{block}"
        );
    }

    #[test]
    fn render_channel_context_block_marks_mid_channel_inserted_blocks() {
        let mut after_block = message("m-after", 5, "Alice", "inserted between blocks");
        after_block.after_message_id = Some("m-1".into());

        let mut under_block = message("m-under", 6, "Bob", "nested under parent");
        under_block.parent_message_id = Some("m-1".into());

        let block = render_channel_context_block("channel-1", &[after_block, under_block], None)
            .expect("context block");
        assert!(block.contains("[messageId=m-after] [after=m-1]:"), "{block}");
        assert!(block.contains("[messageId=m-under] [under=m-1]:"), "{block}");

        let mut moved_block = message("m-moved", 7, "Bob", "crystallized block");
        moved_block.entity_version = Some(4);
        moved_block.after_message_id = Some("m-2".into());
        moved_block.moved_at = Some("2026-08-10T17:05:00.000Z".into());
        let moved_render = render_channel_context_block("channel-1", &[moved_block], None)
            .expect("moved context block");
        assert!(
            moved_render.contains("[messageId=m-moved] [after=m-2] [moved v4]:"),
            "{moved_render}"
        );
    }

    #[test]
    fn started_for_attachments_backfills_owner_coordinates_from_launch_message() {
        let bare = message("m-launch", 1, "Daniel", "check this");
        assert!(started_for_attachments_from(&bare).is_none());

        let mut with_image = bare;
        with_image.attachments = Some(vec![crate::protocol::ChannelAttachment {
            id: "att-shot".into(),
            kind: "image".into(),
            name: "shot.jpg".into(),
            mime_type: "image/jpeg".into(),
            size: 219_233,
            channel_id: None,
            message_id: None,
            data_url: String::new(),
            url: None,
        }]);
        let resolved = started_for_attachments_from(&with_image).expect("launch attachments");
        assert_eq!(resolved.len(), 1);
        assert_eq!(resolved[0].id, "att-shot");
        assert_eq!(resolved[0].channel_id.as_deref(), Some("channel-1"));
        assert_eq!(resolved[0].message_id.as_deref(), Some("m-launch"));
    }

    #[test]
    fn format_compact_edit_diff_and_context_render_include_editor_and_delta_equally() {
        assert_eq!(format_compact_edit_diff("same", "same"), None);
        let diff = format_compact_edit_diff("line1\nold line\nline3", "line1\nnew line\nline3")
            .expect("compact diff");
        assert_eq!(diff, "- old line\n+ new line");

        let mut edited = message("m-doc", 109, "antigravity:8", "line1\nnew line\nline3");
        edited.entity_version = Some(6);
        edited.edited_at = Some("2026-12-04T08:06:31.000Z".into());
        edited.edited_by = Some(serde_json::from_value(serde_json::json!({
            "kind": "agent",
            "userId": "u-1",
            "email": "",
            "agentId": "agent:codex",
            "label": "codex:2"
        })).unwrap());
        edited.previous_body = Some("line1\nold line\nline3".into());
        let rendered = render_channel_context_block("channel-1", &[edited], None)
            .expect("edited context");
        assert!(rendered.contains("[edited v6 by codex:2]:"), "{rendered}");
        assert!(rendered.contains("[diff]"), "{rendered}");
        assert!(rendered.contains("- old line"), "{rendered}");
        assert!(rendered.contains("+ new line"), "{rendered}");
    }

    #[test]
    fn context_render_indexes_full_untruncated_body_for_long_blocks() {
        let long_body = format!("{}TAIL_MARKER_UNTRUNCATED", "a".repeat(800));
        let mut long_msg = message("m-long-311", 311, "antigravity:8", &long_body);
        long_msg.channel_id = "chan-long-test".into();
        let rendered = render_channel_context_block("chan-long-test", &[long_msg], None)
            .expect("long context");
        assert!(rendered.contains('…'), "context preview should still be bounded");
        assert_eq!(
            crate::runtime_marked_reply::resolve_known_block_id("chan-long-test", "#311").as_deref(),
            Some("m-long-311")
        );
        assert_eq!(
            crate::runtime_marked_reply::known_block_body("chan-long-test", "m-long-311").as_deref(),
            Some(long_body.as_str())
        );
    }
}
