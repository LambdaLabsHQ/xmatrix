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
#[cfg(test)]
static TEST_STARTED_FOR_OVERRIDE: std::sync::Mutex<Option<ChannelMessage>> =
    std::sync::Mutex::new(None);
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
    (!disabled && !resume_requested && !join_replayed_history)
        .then(|| auto_join_channel_id.and_then(crate::non_empty_trimmed))
        .flatten()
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
    serde_json::from_str::<xmatrix_cli_channel::LaunchContext>(
        raw.and_then(crate::non_empty_trimmed)?,
    )
    .ok()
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
        crate::runtime_marked_reply::remember_history_block(channel_id, &started_for);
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
                eprintln!("⚠ Could not load the Channel document for {channel_id}: {error}");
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
    #[cfg(test)]
    if let Some(override_msg) = TEST_STARTED_FOR_OVERRIDE
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .clone()
    {
        return render_started_for(Some(&override_msg), None, body);
    }
    render_started_for(
        STARTED_FOR.get(),
        STARTED_FOR_PROMPT.get().map(String::as_str),
        body,
    )
}

#[cfg(test)]
pub(crate) struct TestStartedForGuard(Option<ChannelMessage>);

#[cfg(test)]
impl Drop for TestStartedForGuard {
    fn drop(&mut self) {
        *TEST_STARTED_FOR_OVERRIDE
            .lock()
            .unwrap_or_else(|e| e.into_inner()) = self.0.take();
    }
}

#[cfg(test)]
pub(crate) fn with_started_for_for_test(message: ChannelMessage) -> TestStartedForGuard {
    let prior = TEST_STARTED_FOR_OVERRIDE
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .replace(message);
    TestStartedForGuard(prior)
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
        .map(|parent| format!(" [replyToBlockId={parent}]"))
        .unwrap_or_default();
    let placement = xmatrix_cli_core::protocol::block_placement_tags(message);
    // Activity folds to one line, as it does on the web.
    if let Some(folded) = xmatrix_cli_core::protocol::folded_history_line(message) {
        return format!(
            "{}{age}{sequence} {} [{}] [blockId={}]{reply}{placement}: {folded}\n",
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
        "{}{age}{sequence} {} [{}] [blockId={}]{reply}{placement}{mutation_tag}:\n",
        message.sent_at, message.from.label, message.from.kind, message.message_id
    );
    if message.recalled_at.is_some() || message.deleted_at.is_some() {
        entry.push_str("  (deleted)\n");
        return entry;
    }
    // Compare the full bodies. A clipped preview would turn its missing tail into a deletion.
    let diff = message.previous_body.as_deref().and_then(|prev| {
        format_compact_edit_diff(
            &message.message_id,
            message.entity_version,
            prev,
            &message.body,
        )
    });
    let body = &message.body;
    let preview = body
        .char_indices()
        .nth(CONTEXT_ENTRY_MAX_CHARS)
        .map(|(end, _)| {
            let mut text = format!("{}…", &body[..end]);
            if message.edited_at.is_some() {
                text.push_str(&format!(
                    " [truncated — run `xmatrix channel doc read {}` for current text]",
                    message.channel_id
                ));
            }
            text
        });
    let preview = preview.as_deref().unwrap_or(body);
    for line in diff.iter().flat_map(|d| d.lines()).chain(preview.lines()) {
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
            crate::runtime_marked_reply::remember_history_block(channel_id, message);
            render_history_entry(message, read_at)
        })
        .collect();
    let resync_note = if evicted_count > 0 {
        format!(
            "Note: {evicted_count} earlier update(s) in channel {channel_id} were evicted before \
             this turn; run `xmatrix channel doc read {channel_id}` for the current document window.\n\n"
        )
    } else {
        String::new()
    };
    Some(format!(
        "Also in channel {channel_id} since your last turn — {} block update(s). `xmatrix list` \
         shows who is live now; `xmatrix agent list` shows which harnesses each machine runs.\n\
         \n\
         {resync_note}\
         {entries}\
         End of channel context.",
        shown.len()
    ))
}

const CONTEXT_ENTRY_MAX_CHARS: usize = 600;

/// Local context and frames without a Hub prompt only. The range covers the
/// replacement in the current block, including the gap for a pure deletion.
pub(crate) fn format_compact_edit_diff(
    block: &str,
    version: Option<u64>,
    previous: &str,
    current: &str,
) -> Option<String> {
    if previous == current {
        return None;
    }
    // Compare Unicode scalars so neither edge can bisect a surrogate pair.
    fn common_bytes(pairs: impl Iterator<Item = (char, char)>) -> usize {
        pairs
            .take_while(|(a, b)| a == b)
            .map(|(a, _)| a.len_utf8())
            .sum()
    }
    let start = common_bytes(previous.chars().zip(current.chars()));
    let (before, after) = current.split_at(start);
    let old = &previous[start..];
    let suffix = common_bytes(old.chars().rev().zip(after.chars().rev()));
    let (added, tail) = after.split_at(after.len() - suffix);
    let removed = &old[..old.len() - suffix];
    let offset = before.encode_utf16().count();
    let end = offset + added.encode_utf16().count();
    let v = version.map(|v| format!(" v{v}")).unwrap_or_default();
    let left = before.char_indices().rev().nth(79).map_or(0, |(i, _)| i);
    let mut diff = format!("[Edit diff]\nblockId={block}{v} charOffset=[{offset},{end}) UTF-16");
    for (sign, text, limit) in [
        (' ', &before[left..], 80),
        ('-', removed, 600),
        ('+', added, 600),
        (' ', tail, 80),
    ] {
        let cut = text.char_indices().nth(limit).map(|(i, _)| i);
        let excerpt = &text[..cut.unwrap_or(text.len())];
        if !excerpt.is_empty() {
            diff.push_str(&format!(
                "\n{sign} {}",
                excerpt.replace('\r', "\\r").replace('\n', "\\n")
            ));
            if cut.is_some() {
                diff.push('…');
            }
        }
    }
    Some(diff)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn message(message_id: &str, sequence: u64, label: &str, body: &str) -> ChannelMessage {
        serde_json::from_value(json!({
            "messageId": message_id,
            "channelId": "channel-1",
            "sequence": sequence,
            "from": { "kind": "user", "label": label, "userId": "user-1", "email": "a@b.c" },
            "body": body,
            "sentAt": format!("2026-08-10T17:0{sequence}:00.000Z"),
        }))
        .unwrap()
    }

    #[test]
    fn bootstrap_gating_inline_context_started_for_and_attachments() {
        assert!(resumed_without_message(true, None) && resumed_without_message(true, Some("  ")));
        assert!(
            !resumed_without_message(true, Some("continue"))
                && !resumed_without_message(false, None)
        );

        for (ch, resumed, replayed, disabled, expected) in [
            (Some("channel-1"), false, false, false, Some("channel-1")),
            (Some("channel-1"), true, false, false, None),
            (Some("channel-1"), false, true, false, None),
            (None, false, false, false, None),
            (Some("  "), false, false, false, None),
            (Some("channel-1"), false, false, true, None),
        ] {
            assert_eq!(
                channel_history_bootstrap_target(ch, resumed, replayed, disabled).as_deref(),
                expected
            );
        }

        // Summon render & started_for attachments backfill.
        let mut summon = message("xmatrix-summon:m1", 2, "xMatrix", "@codex launch:force");
        summon.from.kind = "system".into();
        summon.reply_to_message_id = Some("m1".into());
        let turn = render_started_for(Some(&summon), None, "@codex launch:force");
        assert!(
            turn.starts_with(
                "xMatrix channel channel-1 blockId=xmatrix-summon:m1 replyToBlockId=m1"
            )
        );
        assert!(
            turn.contains(" from xMatrix [system]:")
                && !turn.contains("Reply context:")
                && turn.ends_with("@codex launch:force")
        );
        assert_eq!(render_started_for(None, None, "hello"), "hello");
        assert_eq!(
            render_started_for(Some(&summon), Some("Hub envelope"), "@codex launch:force"),
            "Hub envelope"
        );
        assert!(
            render_started_for(Some(&summon), Some("Old envelope"), "Recovery input")
                .ends_with("Recovery input")
        );

        let mut bare = message("m-launch", 1, "Daniel", "check this");
        assert!(started_for_attachments_from(&bare).is_none());
        bare.attachments = Some(vec![crate::protocol::ChannelAttachment {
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
        let atts = started_for_attachments_from(&bare).unwrap();
        assert_eq!(
            (
                atts.len(),
                atts[0].id.as_str(),
                atts[0].channel_id.as_deref(),
                atts[0].message_id.as_deref()
            ),
            (1, "att-shot", Some("channel-1"), Some("m-launch"))
        );

        // Inline launch context JSON & file read-and-unlink.
        let parsed = parse_inline_launch_context(Some(
            r#"{"text":"Recent","throughSequence":17,"startedForPrompt":"P"}"#,
        ))
        .unwrap();
        assert_eq!(
            (
                parsed.text.as_deref(),
                parsed.through_sequence,
                parsed.started_for_prompt.as_deref()
            ),
            (Some("Recent"), Some(17), Some("P"))
        );
        for bad in [None, Some("   "), Some("{not json")] {
            assert!(parse_inline_launch_context(bad).is_none());
        }
        let path =
            std::env::temp_dir().join(format!("xmatrix-inline-ctx-{}.json", uuid::Uuid::new_v4()));
        std::fs::write(
            &path,
            json!({"text": "h".repeat(260 * 1024), "throughSequence": 401}).to_string(),
        )
        .unwrap();
        let raw = read_and_unlink_inline_launch_context_file(&path).unwrap();
        assert!(!path.exists() && read_and_unlink_inline_launch_context_file(&path).is_none());
        let p2 = parse_inline_launch_context(Some(&raw)).unwrap();
        assert_eq!(
            (p2.through_sequence, p2.text.as_deref().map(str::len)),
            (Some(401), Some(260 * 1024))
        );
    }

    #[test]
    fn channel_context_rendering_marks_edits_deletes_inserts_diffs_and_indexes_full_body() {
        assert_eq!(render_channel_context_block("channel-1", &[], None), None);
        let stop = message("m-7", 7, "Yiming Hu", "@codex:2:stop wrong branch");
        let notice = message("m-8", 8, "xMatrix", &"x".repeat(700));
        let block = render_channel_context_block(
            "channel-1",
            &[stop, notice],
            Some("2026-08-10T17:09:00.000Z"),
        )
        .unwrap();
        assert!(
            block.starts_with("Also in channel channel-1 since your last turn — 2 block update(s)")
        );
        assert!(block.contains(
            "(2m ago) #7 Yiming Hu [user] [blockId=m-7]:\n  @codex:2:stop wrong branch\n"
        ));
        assert!(
            block.contains(&format!("  {}…\n", "x".repeat(600)))
                && block.ends_with("End of channel context.")
        );

        let mut browser = message("m1", 1, "Daniel", "who?");
        browser.metadata = Some(
            json!({ "browserPage": { "title": "Profile  Page", "href": "https://example.test/profile" } }),
        );
        assert!(
            render_channel_context_block("channel-1", &[browser], None)
                .unwrap()
                .contains("Viewing in Chrome: Profile Page <https://example.test/profile>")
        );

        let mut edited = message("m-edit", 2, "Daniel", "line1\nnew line\nline3");
        edited.entity_version = Some(6);
        edited.edited_at = Some("2026-08-10T17:02:30.000Z".into());
        edited.edited_by = Some(
            serde_json::from_value(
                json!({"kind":"agent","userId":"u","email":"","agentId":"a","label":"codex:2"}),
            )
            .unwrap(),
        );
        edited.previous_body = Some("line1\nold line\nline3".into());
        let mut deleted = message("m-del", 3, "Daniel", "");
        deleted.deleted_at = Some("2026-08-10T17:03:30.000Z".into());
        let mut after = message("m-after", 5, "Alice", "inserted");
        after.after_message_id = Some("m-1".into());
        let mut under = message("m-under", 6, "Bob", "nested");
        under.parent_message_id = Some("m-1".into());
        let mut moved = message("m-moved", 7, "Bob", "moved");
        moved.entity_version = Some(4);
        moved.after_message_id = Some("m-2".into());
        moved.moved_at = Some("2026-08-10T17:05:00.000Z".into());
        let rendered = render_channel_context_block(
            "channel-1",
            &[edited, deleted, after, under, moved],
            None,
        )
        .unwrap();
        assert!(
            rendered.contains("[edited v6 by codex:2]:")
                && rendered.contains("[Edit diff]")
                && rendered.contains("- old\n  + new")
                && rendered.contains("blockId=m-edit v6 charOffset=[6,9) UTF-16")
        );
        assert!(rendered.contains("[blockId=m-del]:\n  (deleted)"));
        assert!(
            rendered.contains("[blockId=m-after] [after=m-1]:")
                && rendered.contains("[blockId=m-under] [under=m-1]:")
        );
        assert!(rendered.contains("[blockId=m-moved] [after=m-2] [moved v4]:"));
        let diff = |a: &str, b: &str| format_compact_edit_diff("m", Some(7), a, b);
        assert_eq!(diff("same", "same"), None);
        assert_eq!(
            diff("a\nold\nc", "a\nnew\nc").as_deref(),
            Some("[Edit diff]\nblockId=m v7 charOffset=[2,5) UTF-16\n  a\\n\n- old\n+ new\n  \\nc")
        );
        assert!(diff("😀a", "🙂a").unwrap().contains("[0,2) UTF-16"));
        assert!(
            diff("😀abc", "😀c")
                .unwrap()
                .contains("[2,2) UTF-16\n  😀\n- ab\n  c")
        );
        let prefix = "题".repeat(17_000);
        let mut tail = message("long", 5, "Daniel", &format!("{prefix}😀附近上下文"));
        tail.previous_body = Some(format!("{prefix}😀上下文"));
        let context = render_channel_context_block("channel-1", &[tail], None).unwrap();
        assert!(context.contains("charOffset=[17002,17004) UTF-16"));
        assert!(context.contains("😀\n  + 附近\n    上下文"));
        assert!(!context.contains("- 题") && context.chars().count() < 1500);

        let mut big = message("m-big", 4, "Daniel", &"a".repeat(700));
        big.entity_version = Some(5);
        big.edited_at = Some("2026-08-10T17:04:00.000Z".into());
        let ev = render_channel_context_block_with_evictions("channel-1", &[big], None, 3).unwrap();
        assert!(ev.contains("Note: 3 earlier update(s) in channel channel-1 were evicted"));
        assert!(
            ev.contains("[truncated — run `xmatrix channel doc read channel-1` for current text]")
        );

        let long_body = format!("{}TAIL_MARKER", "a".repeat(800));
        let mut long_msg = message("m-long-311", 311, "antigravity:8", &long_body);
        long_msg.channel_id = "chan-long-test".into();
        assert!(
            render_channel_context_block("chan-long-test", &[long_msg], None)
                .unwrap()
                .contains('…')
        );
        assert_eq!(
            crate::runtime_marked_reply::resolve_known_block_id("chan-long-test", "#311")
                .as_deref(),
            Some("m-long-311")
        );
        assert_eq!(
            crate::runtime_marked_reply::known_block_body("chan-long-test", "m-long-311")
                .as_deref(),
            Some(long_body.as_str())
        );
    }

    #[tokio::test(start_paused = true)]
    async fn register_while_priming_overlaps_waits_for_read_and_aborts_on_error() {
        use std::sync::atomic::{AtomicBool, Ordering};
        use std::time::Duration;
        let t0 = tokio::time::Instant::now();
        let ok = register_while_priming(
            async {
                tokio::time::sleep(Duration::from_secs(5)).await;
                Ok::<_, ()>("agent")
            },
            async { tokio::time::sleep(Duration::from_secs(4)).await },
        )
        .await;
        assert_eq!((ok, t0.elapsed()), (Ok("agent"), Duration::from_secs(5)));

        let done = AtomicBool::new(false);
        let t1 = tokio::time::Instant::now();
        assert_eq!(
            register_while_priming(
                async {
                    tokio::time::sleep(Duration::from_secs(1)).await;
                    Ok::<_, ()>(())
                },
                async {
                    tokio::time::sleep(Duration::from_secs(3)).await;
                    done.store(true, Ordering::SeqCst);
                },
            )
            .await,
            Ok(())
        );
        assert!(done.load(Ordering::SeqCst) && t1.elapsed() == Duration::from_secs(3));

        let t2 = tokio::time::Instant::now();
        assert_eq!(
            register_while_priming(
                async {
                    tokio::time::sleep(Duration::from_secs(1)).await;
                    Err::<(), _>("rejected")
                },
                async { tokio::time::sleep(Duration::from_secs(30)).await },
            )
            .await,
            Err("rejected")
        );
        assert_eq!(t2.elapsed(), Duration::from_secs(1));
    }
}
