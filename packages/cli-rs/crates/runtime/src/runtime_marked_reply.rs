//! Sends the replies an Agent marks in its text (`⟦say⟧ … ⟦/say⟧`) as
//! Channel messages, once each closes, watched or not.
//!
//! The message is the one `xmatrix send` would send from inside the Run
//! (`xmatrix_cli_channel::send_marked_reply`): mentions start no one unless
//! the marker carries `launch`, `channel:<id>` routes to another Channel, and
//! `attach:<path>` uploads local files. Replies go one at a time, in the order
//! they closed, and a turn's end waits for them ([`settle`]), as it would for
//! a send the Agent ran. What did not go through is never dropped silently:
//! watchers are told a local reply was given up, and the Agent hears why as
//! its conversation's next turn, the way it hears what did not reach a page.

use std::collections::{HashMap, VecDeque};
use std::path::PathBuf;
use std::sync::{Arc, LazyLock, Mutex};
use std::time::Duration;

use tokio::sync::{mpsc, oneshot};
use xmatrix_cli_channel::{
    EditMessageOptions, MarkedControl, MarkedQuestionReceipt, MarkedReply, MoveTarget,
    ReplyAuthor, edit_marked_reply_with_options, execute_marked_control,
    fetch_recent_channel_messages, send_marked_question, send_marked_reply,
};
use xmatrix_cli_core::agent_instance_connection::{
    AgentInstanceConnectionClient, BlockStreamCloseError, BlockStreamCloseRequest,
};
use xmatrix_cli_core::page_co_write::{PageWritePart, page_write_parts};
use xmatrix_cli_core::protocol::{BLOCK_STREAM_V1_CAPABILITY, BlockStreamMode, SerializedAgent};

use crate::runtime_live_output::{ClosedReply, ReplyEnd};
use crate::runtime_page_stream_write::{locked, tell};
use crate::runtime_say_marker::SayAttrs;

/// Longer than a send waits for the Run's first presentation and its append.
const SETTLE_WITHIN: Duration = Duration::from_secs(45);
/// Bounded wait for the daemon auth refresh loop to rotate an expired Run token.
const AUTH_REFRESH_WAIT: Duration = Duration::from_secs(5);
const AUTH_REFRESH_POLL: Duration = Duration::from_millis(50);
/// Keep coalesced progress blocks comfortably under the Hub's 64 KiB body limit.
const MAX_COALESCED_BODY_BYTES: usize = 60 * 1024;

#[derive(Debug, Clone, PartialEq, Eq)]
struct ProgressBlock {
    execution_id: String,
    message_id: String,
    body: String,
}

struct Outgoing {
    relay: Arc<AgentInstanceConnectionClient>,
    agent: SerializedAgent,
    channel_id: String,
    reply: ClosedReply,
    /// The execution active when the reply closed, for progress-block coalescing.
    execution_id: Option<String>,
    /// The execution the reply ends, as it stood when the reply closed.
    final_for: Option<String>,
}

enum Job {
    Send(Box<Outgoing>),
    /// Answered once every reply queued before it was sent or refused.
    Settled(oneshot::Sender<()>),
    /// Emits a bounded non-final inline-call execution receipt after all
    /// preceding `Send` jobs from that turn have settled on this FIFO queue.
    NotifyNonFinal {
        relay: Arc<AgentInstanceConnectionClient>,
        channel_id: String,
        target_block_id: Option<String>,
    },
}

static QUEUE: LazyLock<Mutex<Option<mpsc::UnboundedSender<Job>>>> = LazyLock::new(Default::default);
/// The Channel whose turn is running, and the execution a final reply in it
/// ends: what the turn's prompt names as its execution reference.
static FINAL_REFERENCE: LazyLock<Mutex<Option<(String, String)>>> = LazyLock::new(Default::default);
/// Per-Channel tracked progress block for the active execution so subsequent
/// non-final progress `⟦say⟧` segments append in place instead of creating
/// separate messages.
static PROGRESS_BLOCKS: LazyLock<Mutex<HashMap<String, ProgressBlock>>> =
    LazyLock::new(Default::default);

/// Bounded memory of execution references that already received a turn-end
/// unmarked-reply recovery notice so a silent turn can never loop.
const MAX_RECOVERED_UNMARKED_EXECUTIONS: usize = 64;
static RECOVERED_UNMARKED_EXECUTIONS: LazyLock<Mutex<VecDeque<String>>> =
    LazyLock::new(Default::default);
/// Bounded memory of execution references that already received a turn-end
/// non-final continuation reminder so a finished turn without `final` never loops.
static RECOVERED_NON_FINAL_EXECUTIONS: LazyLock<Mutex<VecDeque<String>>> =
    LazyLock::new(Default::default);

const MAX_INDEXED_BLOCKS_PER_CHANNEL: usize = 256;
pub(crate) const SELF_BLOCK_REF: &str = "self";

struct IndexedBody {
    text: String,
    /// Placement of a confirmed local create. A prompt hint only, never a
    /// write target inferred from a previous execution's `self`.
    local_placement_anchor: Option<String>,
}

#[derive(Default)]
struct ChannelBlockIndex {
    seq_to_id: HashMap<u64, String>,
    bodies: HashMap<String, IndexedBody>,
    order: VecDeque<String>,
    /// Latest non-control block authored by this Run in the active execution,
    /// targeted by `edit:self` / `patch:self` so an Agent can update its living
    /// progress block in place mid-turn without waiting for a receipt.
    own_execution_id: Option<String>,
    own_block_id: Option<String>,
}

static BLOCK_INDEX: LazyLock<Mutex<HashMap<String, ChannelBlockIndex>>> =
    LazyLock::new(Default::default);

fn with_channel_block(
    channel_id: &str,
    message_id: &str,
    record: impl FnOnce(&mut ChannelBlockIndex),
) {
    if !channel_id.is_empty() && !message_id.is_empty() {
        record(locked(&BLOCK_INDEX).entry(channel_id.into()).or_default());
    }
}

/// Records a Channel block's sequence -> messageId and latest body so short
/// `#seq` references (`edit:#109`, `patch:#109`, `after:#109`) and `patch:`
/// hunks resolve locally with zero extra Hub round-trips.
pub(crate) fn remember_channel_block(
    channel_id: &str,
    message_id: &str,
    sequence: Option<u64>,
    body: Option<&str>,
) {
    with_channel_block(channel_id, message_id, |entry| {
        if let Some(seq) = sequence {
            entry.seq_to_id.insert(seq, message_id.to_string());
        }
        if let Some(body) = body {
            if let Some(indexed) = entry.bodies.get_mut(message_id) {
                body.clone_into(&mut indexed.text);
            } else {
                entry.bodies.insert(
                    message_id.into(),
                    IndexedBody { text: body.into(), local_placement_anchor: None },
                );
                entry.order.push_back(message_id.to_string());
                while entry.order.len() > MAX_INDEXED_BLOCKS_PER_CHANNEL {
                    if let Some(evicted) = entry.order.pop_front() {
                        entry.bodies.remove(&evicted);
                    }
                }
            }
        }
    });
}

pub(crate) fn remember_history_block(
    channel_id: &str,
    message: &xmatrix_cli_core::protocol::ChannelMessage,
) {
    let key = if message.channel_id.is_empty() {
        channel_id
    } else {
        &message.channel_id
    };
    if message.recalled_at.is_some() || message.deleted_at.is_some() {
        forget_channel_block(key, &message.message_id);
    } else {
        remember_channel_block(key, &message.message_id, message.sequence, Some(&message.body));
    }
}

/// Records the living block authored by this Run for the active execution so
/// `edit:self` and `patch:self` update it in place without needing a receipt.
pub(crate) fn remember_own_channel_block(
    channel_id: &str,
    execution_id: Option<&str>,
    message_id: &str,
    source: Option<&str>,
) {
    with_channel_block(channel_id, message_id, |entry| {
        entry.own_execution_id = execution_id.map(str::to_string);
        entry.own_block_id = Some(message_id.to_string());
        if let Some(source) = source
            && let Some(block) = entry.bodies.get_mut(message_id)
        {
            block.local_placement_anchor = Some(source.into());
        }
    });
}

fn forget_channel_block(channel_id: &str, id: &str) {
    let mut index = locked(&BLOCK_INDEX);
    if let Some(entry) = index.get_mut(channel_id) {
        if entry.bodies.remove(id).is_some() {
            entry.order.retain(|key| key != id);
        }
        if entry.own_block_id.as_deref() == Some(id) {
            entry.own_block_id = None;
            entry.own_execution_id = None;
        }
    }
}

/// Resolves `#<seq>` or `self` to its known `messageId` in `channel_id`, or
/// returns ordinary identifiers unchanged. Returns `None` when `#<seq>` or
/// `self` is unknown for the active execution.
pub(crate) fn resolve_known_block_id(channel_id: &str, raw_ref: &str) -> Option<String> {
    if raw_ref == SELF_BLOCK_REF {
        let active_exec = final_reference(channel_id);
        return locked(&BLOCK_INDEX)
            .get(channel_id)
            .filter(|entry| entry.own_execution_id == active_exec)
            .and_then(|entry| entry.own_block_id.clone());
    }
    if let Some(digits) = raw_ref.strip_prefix('#') {
        let seq = digits.parse::<u64>().ok()?;
        return locked(&BLOCK_INDEX)
            .get(channel_id)
            .and_then(|entry| entry.seq_to_id.get(&seq).cloned());
    }
    Some(raw_ref.to_string())
}

fn resolve_block_ref(channel_id: &str, raw_ref: &str) -> Result<String, String> {
    resolve_known_block_id(channel_id, raw_ref).ok_or_else(|| {
        if raw_ref == SELF_BLOCK_REF {
            "No living block exists yet for this turn; create one first with `⟦doc edit:self⟧` or `⟦doc under:#seq⟧`.".to_string()
        } else {
            format!("Unknown block reference {raw_ref} in this Channel; use its messageId or read channel history first")
        }
    })
}

pub(crate) fn known_block_body(channel_id: &str, message_id: &str) -> Option<String> {
    locked(&BLOCK_INDEX)
        .get(channel_id)
        .and_then(|entry| entry.bodies.get(message_id).map(|body| body.text.clone()))
}

pub(crate) fn known_block_sequence(channel_id: &str, message_id: &str) -> Option<u64> {
    locked(&BLOCK_INDEX).get(channel_id).and_then(|entry| {
        entry
            .seq_to_id
            .iter()
            .find_map(|(seq, id)| (id == message_id).then_some(*seq))
    })
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct EditContextBlock {
    pub(crate) sequence: Option<u64>,
    pub(crate) message_id: String,
    pub(crate) preview: String,
    pub(crate) placed_here: bool,
}

fn compact_block_preview(body: &str, max_chars: usize) -> String {
    let collapsed = body
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    if collapsed.chars().count() <= max_chars {
        return collapsed;
    }
    let truncated: String = collapsed.chars().take(max_chars.saturating_sub(1)).collect();
    format!("{truncated}…")
}

/// Include the Run's placements at this anchor even when other activity
/// fills the preview window. Index order is observation order, so these
/// excerpts provide context only. The Channel owns current document order.
pub(crate) fn edit_context_blocks(
    channel_id: &str,
    anchor_message_id: &str,
    max_blocks: usize,
) -> Vec<EditContextBlock> {
    if channel_id.is_empty() || anchor_message_id.is_empty() || max_blocks == 0 {
        return Vec::new();
    }
    let index = locked(&BLOCK_INDEX);
    let Some(entry) = index.get(channel_id) else {
        return Vec::new();
    };
    let anchor_pos = entry.order.iter().position(|id| id == anchor_message_id);
    let mut excerpts = Vec::new();
    for (pos, id) in entry.order.iter().enumerate() {
        if id.starts_with("xmatrix-summon:") || id == anchor_message_id {
            continue;
        }
        let Some(block) = entry.bodies.get(id) else { continue };
        let placed_here = block.local_placement_anchor.as_deref() == Some(anchor_message_id);
        if (placed_here || anchor_pos.is_some_and(|anchor| pos > anchor))
            && !block.text.trim().is_empty()
        {
            excerpts.push((id, block, placed_here));
        }
    }
    // Reserve space for anchored passages, then retain the other excerpts
    // in their original order. Each block occurs at most once.
    let mut spare = max_blocks.saturating_sub(excerpts.iter().filter(|item| item.2).count());
    let id_to_seq: HashMap<&str, u64> = entry.seq_to_id.iter()
        .map(|(seq, id)| (id.as_str(), *seq))
        .collect();
    excerpts.into_iter()
        .filter(|(_, _, here)| {
            if *here { return true; }
            if spare == 0 { return false; }
            spare -= 1;
            true
        })
        .take(max_blocks)
        .map(|(id, block, placed_here)| EditContextBlock {
            sequence: id_to_seq.get(id.as_str()).copied(),
            message_id: id.clone(),
            preview: compact_block_preview(&block.text, 160),
            placed_here,
        })
        .collect()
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

/// Applies one or more `<<< / === / >>>` (or `<<<<<<< / ======= / >>>>>>>`)
/// search/replace hunks onto `current_body`. Splits cleanly glued consecutive
/// hunk boundaries (such as `>>><<<`) and fails closed if any hunk is malformed,
/// contains unexpected patch delimiters, has text outside hunks, is missing, or
/// is ambiguous (matches more than once).
pub(crate) fn apply_doc_patch(current_body: &str, patch_spec: &str) -> Result<String, String> {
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
    let mut working = current_body.replace("\r\n", "\n");
    for (idx, (old, new)) in hunks.iter().enumerate() {
        if old.is_empty() {
            return Err(format!("Patch hunk {} has an empty target block.", idx + 1));
        }
        let matches: Vec<_> = working.match_indices(old.as_str()).collect();
        match matches.len() {
            0 => {
                return Err(format!(
                    "Patch hunk {} target text not found in block; reread the block or use edit:.",
                    idx + 1
                ));
            }
            1 => {
                let (at, _) = matches[0];
                working.replace_range(at..at + old.len(), new);
            }
            n => {
                return Err(format!(
                    "Patch hunk {} matched {n} places in block; include more surrounding context.",
                    idx + 1
                ));
            }
        }
    }
    Ok(working)
}

fn resolve_control_refs(channel_id: &str, control: &MarkedControl) -> Result<MarkedControl, String> {
    match control {
        MarkedControl::CommentCreate {
            target_message_id,
            quote,
            before,
            after,
            channel,
            launch,
            wait,
        } => {
            let target_channel = channel.as_deref().unwrap_or(channel_id);
            let resolved_target = match target_message_id.as_deref() {
                Some(id) => Some(resolve_block_ref(target_channel, id)?),
                None => None,
            };
            Ok(MarkedControl::CommentCreate {
                target_message_id: resolved_target,
                quote: quote.clone(),
                before: before.clone(),
                after: after.clone(),
                channel: channel.clone(),
                launch: *launch,
                wait: *wait,
            })
        }
        MarkedControl::CommentReply {
            comment_id,
            channel,
            launch,
            wait,
        } => {
            let target_channel = channel.as_deref().unwrap_or(channel_id);
            Ok(MarkedControl::CommentReply {
                comment_id: resolve_block_ref(target_channel, comment_id)?,
                channel: channel.clone(),
                launch: *launch,
                wait: *wait,
            })
        }
        MarkedControl::CommentResolve {
            comment_id,
            reopen,
            channel,
        } => {
            let target_channel = channel.as_deref().unwrap_or(channel_id);
            Ok(MarkedControl::CommentResolve {
                comment_id: resolve_block_ref(target_channel, comment_id)?,
                reopen: *reopen,
                channel: channel.clone(),
            })
        }
        MarkedControl::CommentCrystallize {
            comment_id,
            to,
            channel,
            launch,
            wait,
        } => {
            let target_channel = channel.as_deref().unwrap_or(channel_id);
            Ok(MarkedControl::CommentCrystallize {
                comment_id: resolve_block_ref(target_channel, comment_id)?,
                to: to.clone(),
                channel: channel.clone(),
                launch: *launch,
                wait: *wait,
            })
        }
        MarkedControl::DeleteMessage {
            message_id,
            channel,
            permanent,
        } => {
            let target_channel = channel.as_deref().unwrap_or(channel_id);
            Ok(MarkedControl::DeleteMessage {
                message_id: resolve_block_ref(target_channel, message_id)?,
                channel: channel.clone(),
                permanent: *permanent,
            })
        }
        MarkedControl::MoveMessage { message_id, target } => {
            let resolved_id = resolve_block_ref(channel_id, message_id)?;
            let resolved_target = match target {
                MoveTarget::After(anchor) => {
                    MoveTarget::After(resolve_block_ref(channel_id, anchor)?)
                }
                MoveTarget::Under(anchor) => {
                    MoveTarget::Under(resolve_block_ref(channel_id, anchor)?)
                }
                MoveTarget::Revert => MoveTarget::Revert,
            };
            Ok(MarkedControl::MoveMessage {
                message_id: resolved_id,
                target: resolved_target,
            })
        }
        MarkedControl::ReactMessage {
            message_id,
            emoji,
            channel,
        } => {
            let target_channel = channel.as_deref().unwrap_or(channel_id);
            Ok(MarkedControl::ReactMessage {
                message_id: resolve_block_ref(target_channel, message_id)?,
                emoji: emoji.clone(),
                channel: channel.clone(),
            })
        }
        MarkedControl::ChannelSubscribe {
            url,
            channel,
            under,
            after,
        } => {
            let target_channel = channel.as_deref().unwrap_or(channel_id);
            let resolved_under = match under.as_deref() {
                Some(anchor) => Some(resolve_block_ref(target_channel, anchor)?),
                None if after.is_none() => resolve_block_ref(target_channel, "self").ok(),
                None => None,
            };
            let resolved_after = match after.as_deref() {
                Some(anchor) => Some(resolve_block_ref(target_channel, anchor)?),
                None => None,
            };
            Ok(MarkedControl::ChannelSubscribe {
                url: url.clone(),
                channel: channel.clone(),
                under: resolved_under,
                after: resolved_after,
            })
        }
        other => Ok(other.clone()),
    }
}

/// The Run's execution changed. `reference`: the Channel it answers, and its id.
pub(crate) fn set_final_reference(reference: Option<(String, String)>) {
    if let Some((channel_id, execution_id)) = reference.as_ref() {
        let mut blocks = locked(&PROGRESS_BLOCKS);
        if blocks
            .get(channel_id)
            .is_some_and(|block| block.execution_id != *execution_id)
        {
            blocks.remove(channel_id);
        }
        let mut index = locked(&BLOCK_INDEX);
        if let Some(entry) = index.get_mut(channel_id)
            && entry.own_execution_id.as_deref() != Some(execution_id.as_str())
        {
            entry.own_block_id = None;
            entry.own_execution_id = None;
        }
    }
    *locked(&FINAL_REFERENCE) = reference;
}

fn final_reference(channel_id: &str) -> Option<String> {
    locked(&FINAL_REFERENCE)
        .as_ref()
        .filter(|(channel, _)| channel == channel_id)
        .map(|(_, execution)| execution.clone())
}

fn attrs_eligible_for_progress_coalesce(attrs: &SayAttrs) -> bool {
    !attrs.final_reply
        && attrs.edit.is_none()
        && attrs.patch.is_none()
        && attrs.control.is_none()
        && attrs.reply_to.is_none()
        && attrs.channel.is_none()
        && !attrs.launch
        && !attrs.wait
        && !attrs.explicit_append
        && attrs.after.is_none()
        && attrs.under.is_none()
        && attrs.attachments.is_empty()
}

fn reply_eligible_for_progress_coalesce(reply: &ClosedReply, body: &str) -> bool {
    !reply.final_reply
        && reply.edit.is_none()
        && reply.patch.is_none()
        && reply.control.is_none()
        && reply.reply.reply_to.is_none()
        && reply.channel.is_none()
        && !reply.launch
        && !reply.wait
        && !reply.explicit_placement
        && reply.attachments.is_empty()
        && !contains_wake_mention(body)
}

/// Returns the existing progress block id for `channel_id` when a newly opened
/// `⟦say⟧` draft is structurally eligible to append into it, so live output
/// avoids opening a duplicate temporary message bubble.
pub(crate) fn coalesced_progress_target(channel_id: &str, attrs: &SayAttrs) -> Option<String> {
    if !attrs_eligible_for_progress_coalesce(attrs) {
        return None;
    }
    let execution_id = final_reference(channel_id)?;
    locked(&PROGRESS_BLOCKS)
        .get(channel_id)
        .filter(|block| block.execution_id == execution_id)
        .map(|block| block.message_id.clone())
}

fn is_mention_open_boundary(ch: char) -> bool {
    ch.is_whitespace()
        || matches!(
            ch,
            '(' | '['
                | '{'
                | '"'
                | '\''
                | '“'
                | '”'
                | '‘'
                | '’'
                | '（'
                | '）'
                | '【'
                | '】'
                | '《'
                | '》'
                | '「'
                | '」'
                | '『'
                | '』'
                | '、'
                | '，'
                | '。'
                | '；'
                | '：'
                | '！'
                | '？'
        )
}

/// Whether `body` contains an operational `@mention` outside code spans,
/// fenced code blocks, and blockquotes that may notify or wake someone.
/// Replies that address someone stay standalone messages rather than coalescing
/// into the execution's progress block.
pub(crate) fn contains_wake_mention(body: &str) -> bool {
    if !body.contains('@') && !body.contains('＠') {
        return false;
    }
    let mut fence: Option<(char, usize)> = None;
    for raw_line in body.lines() {
        let trimmed_indent = raw_line.trim_start_matches(' ');
        let indent = raw_line.len() - trimmed_indent.len();
        if let Some((mark, len)) = fence {
            if indent <= 3 {
                let run = trimmed_indent.chars().take_while(|&c| c == mark).count();
                if run >= len && trimmed_indent[run..].trim().is_empty() {
                    fence = None;
                }
            }
            continue;
        }
        if indent <= 3
            && let Some(first) = trimmed_indent.chars().next()
            && (first == '`' || first == '~')
        {
            let run = trimmed_indent.chars().take_while(|&c| c == first).count();
            if run >= 3 && !(first == '`' && trimmed_indent[run..].contains('`')) {
                fence = Some((first, run));
                continue;
            }
        }
        // Blockquoted text is non-operational in xMatrix's mention scanner.
        if indent <= 3 && trimmed_indent.starts_with('>') {
            continue;
        }
        let chars: Vec<char> = raw_line.chars().collect();
        let mut i = 0;
        let mut inline_ticks: Option<usize> = None;
        while i < chars.len() {
            if chars[i] == '`' {
                let start = i;
                while i < chars.len() && chars[i] == '`' {
                    i += 1;
                }
                let run = i - start;
                match inline_ticks {
                    None => inline_ticks = Some(run),
                    Some(open) if open == run => inline_ticks = None,
                    Some(_) => {}
                }
                continue;
            }
            if inline_ticks.is_none() && (chars[i] == '@' || chars[i] == '＠') {
                let boundary_ok = i == 0 || is_mention_open_boundary(chars[i - 1]);
                let target_ok = chars
                    .get(i + 1)
                    .is_some_and(|next| next.is_alphanumeric() || *next == '_');
                if boundary_ok && target_ok {
                    return true;
                }
            }
            i += 1;
        }
    }
    false
}

fn is_missing_or_uneditable(reason: &str) -> bool {
    let lower = reason.to_ascii_lowercase();
    lower.contains("not found")
        || lower.contains("cannot be edited")
        || lower.contains("not editable")
        || lower.contains("recalled")
        || lower.contains("deleted")
        || lower.contains("tombstone")
        || lower.contains("404")
        || lower.contains("410")
}

#[derive(Default)]
struct Sent {
    replies: Vec<String>,
    questions: Vec<String>,
    controls: Vec<String>,
    refused: bool,
}

/// Actions that reached each Channel since its Agent was last given input.
static SENT: LazyLock<Mutex<HashMap<String, Sent>>> = LazyLock::new(Default::default);
/// A receipt names this many replies; an Agent that wrote more is told how many.
const RECEIPTS_SHOWN: usize = 10;
const RECEIPT_WORDS: usize = 60;

/// A reply was published as `message_id`: its Agent hears so with its next input.
fn excerpt(body: &str) -> String {
    let line = body.split_whitespace().collect::<Vec<_>>().join(" ");
    let words: String = line.chars().take(RECEIPT_WORDS).collect();
    let more = if line.chars().count() > RECEIPT_WORDS {
        "…"
    } else {
        ""
    };
    format!("{words}{more}")
}

fn format_address_handle(message_id: &str, sequence: Option<u64>) -> String {
    match sequence.filter(|seq| *seq > 0) {
        Some(seq) => format!("#{seq} ({message_id})"),
        None => message_id.to_string(),
    }
}

fn sent(channel_id: &str, message_id: &str, sequence: Option<u64>, body: &str) {
    let resolved_seq = sequence.or_else(|| known_block_sequence(channel_id, message_id));
    let handle = format_address_handle(message_id, resolved_seq);
    locked(&SENT)
        .entry(channel_id.to_string())
        .or_default()
        .replies
        .push(format!("- {handle}: {}", excerpt(body)));
}

fn record_refusal(channel_id: &str) {
    locked(&SENT)
        .entry(channel_id.to_string())
        .or_default()
        .refused = true;
}

fn notify_refusal(
    relay: &AgentInstanceConnectionClient,
    channel_id: &str,
    target: &str,
    reason: &str,
) {
    record_refusal(channel_id);
    notify(relay, channel_id, refusal_prompt(target, reason));
}

fn asked(channel_id: &str, who: &str, receipt: &MarkedQuestionReceipt, body: &str) {
    let prefix = match receipt.message_id.as_deref() {
        Some(message_id) => {
            remember_channel_block(channel_id, message_id, receipt.sequence, None);
            let resolved_seq = receipt
                .sequence
                .or_else(|| known_block_sequence(channel_id, message_id));
            format!("{} {who}", format_address_handle(message_id, resolved_seq))
        }
        None => who.to_string(),
    };
    locked(&SENT)
        .entry(channel_id.to_string())
        .or_default()
        .questions
        .push(format!("- {prefix}: {}", excerpt(body)));
}

fn controlled(channel_id: &str, summary: &str) {
    locked(&SENT)
        .entry(channel_id.to_string())
        .or_default()
        .controls
        .push(format!("- {}", excerpt(summary)));
}

/// What the Agent's next input in `channel_id` says of the replies it marked
/// since the last one: each that was published, by the id it has as a message.
/// An Agent's output is confirmed by its input, so a reply it wrote and does
/// not find here was not sent, however that came about.
pub(crate) fn take_receipts(channel_id: &str) -> Option<String> {
    take_receipts_and_refusal(channel_id).0
}

/// Hard upper bound on consecutive automatic in-turn continuations when a model
/// emits non-final `⟦doc …⟧` blocks with zero tool progress in between
/// (prevents runaway ping-pong loops).
pub(crate) const MAX_CONSECUTIVE_NO_PROGRESS_NON_FINAL_CONTINUATIONS: u8 = 2;

/// Hard upper bound on total automatic in-turn continuations within one logical
/// execution so long multi-hour autonomous runs can write many live document
/// progress updates and receive their `[Reply]` receipts as first-class input.
pub(crate) const MAX_TOTAL_NON_FINAL_CONTINUATIONS: u8 = 24;

#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
pub(crate) struct NonFinalContinuationBudget {
    pub(crate) total_continuations: u8,
    pub(crate) consecutive_no_progress: u8,
}

impl NonFinalContinuationBudget {
    pub(crate) fn record_continuation(
        &mut self,
        pending: crate::runtime_live_output::PendingNonFinalContinuation,
    ) {
        self.total_continuations = self.total_continuations.saturating_add(1);
        self.consecutive_no_progress = if pending.made_tool_progress {
            0
        } else {
            self.consecutive_no_progress.saturating_add(1)
        };
    }
}

/// Pure, bounded decision for continuing a turn in place when the model
/// ended a step right after writing a non-final prose `⟦doc …⟧` block without
/// yielding, opening a question/human card, or leaving active background work.
/// Tool progress resets the consecutive no-progress counter while preserving a
/// bounded total safety ceiling for the execution.
pub(crate) fn should_continue_non_final_turn(
    pending: Option<crate::runtime_live_output::PendingNonFinalContinuation>,
    budget: NonFinalContinuationBudget,
    has_background_work: bool,
    has_queued_channel_delivery: bool,
    writes_page: bool,
) -> bool {
    let Some(pending) = pending else {
        return false;
    };
    let next_no_progress = if pending.made_tool_progress {
        0
    } else {
        budget.consecutive_no_progress
    };
    budget.total_continuations < MAX_TOTAL_NON_FINAL_CONTINUATIONS
        && next_no_progress < MAX_CONSECUTIVE_NO_PROGRESS_NON_FINAL_CONTINUATIONS
        && !has_background_work
        && !has_queued_channel_delivery
        && !writes_page
}

pub(crate) fn format_non_final_continuation_prompt(
    display_name: &str,
    receipts: Option<&str>,
) -> String {
    match receipts.map(str::trim).filter(|text| !text.is_empty()) {
        Some(receipts) => format!(
            "{receipts}\n\n[xMatrix] Your non-final `⟦doc …⟧` call(s) above succeeded (`self` targets your block). \
Continue your work (pair any further mid-turn non-final `⟦doc …⟧` update with your next tool call in the same response to avoid an extra round-trip). \
When finished, mark your block `final` (for example `⟦doc patch:self final⟧`) or stop with a short local note if nothing more is needed."
        ),
        None => format!(
            "[xMatrix] Your previous {display_name} response posted a non-final `⟦doc …⟧` block without any tool calls, which ended the turn in this harness. \
If your work is still in progress, continue executing now (pair any mid-turn non-final `⟦doc …⟧` update with your next tool call in the same response so the turn does not end prematurely). \
If your work is already complete, mark your block `final` (for example `⟦doc patch:self final⟧`) or stop with a short local note without repeating it."
        ),
    }
}

/// Combined gate + receipt settle for all runtimes (ACP, Claude, Codex):
/// drains the pending non-final state for `channel_id`, checks progress-aware
/// bounded continuation rules, waits for in-flight inline `⟦doc …⟧` calls to
/// commit, drains their addressable receipts, preserves `LiveSyncWatchdog`
/// prior-doc awareness across the continuation boundary, and builds the
/// in-turn receipt continuation prompt. Returns `None` if continuation is
/// ineligible or the turn only produced refusals (which already notified the
/// Agent).
pub(crate) async fn maybe_prepare_non_final_continuation(
    channel_id: Option<&str>,
    display_name: &str,
    budget: &mut NonFinalContinuationBudget,
    has_background_work: bool,
    has_queued_channel_delivery: bool,
) -> Option<String> {
    let channel_id = channel_id?;
    let pending = crate::runtime_live_output::take_pending_non_final_continuation(channel_id);
    if !should_continue_non_final_turn(
        pending,
        *budget,
        has_background_work,
        has_queued_channel_delivery,
        crate::runtime_live_output::writes_a_page(channel_id),
    ) {
        return None;
    }
    let pending = pending.expect("checked Some in should_continue_non_final_turn");
    settle().await;
    let (receipts, had_refusal) = take_receipts_and_refusal(channel_id);
    if receipts.is_none() && had_refusal {
        return None;
    }
    budget.record_continuation(pending);
    crate::runtime_live_output::carry_live_sync_across_continuation(
        channel_id,
        pending.last_channel_say_at,
    );
    eprintln!(
        "↻ {display_name} continuing unfinished non-final turn (step {}/{}, no-progress {}/{})",
        budget.total_continuations,
        MAX_TOTAL_NON_FINAL_CONTINUATIONS,
        budget.consecutive_no_progress,
        MAX_CONSECUTIVE_NO_PROGRESS_NON_FINAL_CONTINUATIONS,
    );
    Some(format_non_final_continuation_prompt(
        display_name,
        receipts.as_deref(),
    ))
}

/// Drains pending execution receipts for `channel_id` and also reports whether
/// any inline `⟦doc …⟧` call failed with a refusal notice since the last drain.
pub(crate) fn take_receipts_and_refusal(channel_id: &str) -> (Option<String>, bool) {
    let Some(Sent {
        replies,
        questions,
        controls,
        refused,
    }) = locked(&SENT).remove(channel_id)
    else {
        return (None, false);
    };
    let mut receipt = Vec::new();
    if !replies.is_empty() {
        let (earlier, shown) = receipt_lines(&replies);
        receipt.push(format!(
            "[Reply] Sent from your ⟦doc⟧ blocks since your last input{earlier}, by message id:\n{shown}\nReceipts can still be pending or omitted. Check the Channel before retrying a missing reply."
        ));
    }
    if !questions.is_empty() {
        let (earlier, shown) = receipt_lines(&questions);
        receipt.push(format!(
            "[Question] Opened request cards from your marked questions since your last input{earlier}:\n{shown}\nThe answers come back in this Channel."
        ));
    }
    if !controls.is_empty() {
        let (earlier, shown) = receipt_lines(&controls);
        receipt.push(format!(
            "[Control] Executed marked control actions since your last input{earlier}:\n{shown}"
        ));
    }
    let formatted = (!receipt.is_empty()).then(|| receipt.join("\n\n"));
    (formatted, refused)
}

fn receipt_lines(lines: &[String]) -> (String, String) {
    let earlier = lines.len().saturating_sub(RECEIPTS_SHOWN);
    let shown = lines[earlier..].join("\n");
    let earlier = if earlier > 0 {
        format!(" ({earlier} earlier ones too)")
    } else {
        String::new()
    };
    (earlier, shown)
}

fn enqueue(job: Job) {
    let mut queue = locked(&QUEUE);
    let job = match queue.as_ref() {
        Some(jobs) => match jobs.send(job) {
            Ok(()) => return,
            // The task that took the jobs is gone with its runtime.
            Err(unsent) => unsent.0,
        },
        None => job,
    };
    let (jobs, mut waiting) = mpsc::unbounded_channel();
    let _ = jobs.send(job);
    *queue = Some(jobs);
    tokio::spawn(async move {
        while let Some(job) = waiting.recv().await {
            match job {
                Job::Send(send) => {
                    let channel = send.channel_id.clone();
                    let id = send.reply.reply.message_id.clone();
                    deliver(*send).await;
                    crate::runtime_live_output::reply_settled(&channel, &id);
                }
                Job::Settled(done) => {
                    let _ = done.send(());
                }
                Job::NotifyNonFinal {
                    relay,
                    channel_id,
                    target_block_id,
                } => {
                    let (receipts, had_refusal) = take_receipts_and_refusal(&channel_id);
                    if receipts.is_none() && had_refusal {
                        // A refusal notice was already delivered by `deliver()`; do not double-wake.
                        continue;
                    }
                    let block_ref = target_block_id
                        .or_else(|| resolve_known_block_id(&channel_id, SELF_BLOCK_REF));
                    let final_target = block_ref
                        .map(|id| format!("`⟦doc patch:{id} final⟧` or `⟦doc edit:{id} final⟧`"))
                        .unwrap_or_else(|| "`final` on your target `⟦doc …⟧` block".to_string());
                    let prompt = match receipts {
                        Some(receipts) => format!(
                            "{receipts}\n\n[Reply] Your non-final `⟦doc …⟧` call(s) above succeeded. Continue your work (pair any further mid-turn non-final `⟦doc …⟧` update with your next tool call in the same response). If your work is already complete, mark it final with {final_target} or stop without repeating it."
                        ),
                        None => format!(
                            "[Reply] Your previous response posted a non-final `⟦doc …⟧` block without tool calls, which ended the turn. If your work is still in progress, continue executing now (pair any mid-turn non-final `⟦doc …⟧` update with your next tool call in the same response). If your answer is already complete, mark it final with {final_target} or stop without repeating it."
                        ),
                    };
                    notify(&relay, &channel_id, prompt);
                }
            }
        }
    });
}

/// Marked replies in `channel_id` stopped being written. `tell_unclosed`:
/// whether the Agent hears of one its turn left open.
pub(crate) fn ended(
    relay: &Arc<AgentInstanceConnectionClient>,
    agent: &SerializedAgent,
    channel_id: &str,
    ends: Vec<ReplyEnd>,
    tell_unclosed: bool,
) {
    for end in ends {
        match end {
            ReplyEnd::Closed(reply) => {
                // Capture the active execution id when the reply closes so both
                // `final` resolution and progress-block coalescing stay immune to
                // turn teardown clearing `FINAL_REFERENCE` while the queue drains.
                let execution_id = reply
                    .targets_channel(channel_id)
                    .then(|| final_reference(channel_id))
                    .flatten();
                let is_self_edit = reply.edit.as_deref() == Some(SELF_BLOCK_REF);
                let final_for = (reply.final_reply
                    && (reply.edit.is_none() || is_self_edit)
                    && reply.patch.is_none())
                .then(|| execution_id.clone())
                .flatten();
                enqueue(Job::Send(Box::new(Outgoing {
                    relay: relay.clone(),
                    agent: agent.clone(),
                    channel_id: channel_id.to_string(),
                    reply,
                    execution_id,
                    final_for,
                })));
            }
            ReplyEnd::Empty => notify(
                relay,
                channel_id,
                "[Reply] Your marked block was empty, so nothing was sent.".into(),
            ),
            ReplyEnd::Unclosed if tell_unclosed => notify(
                relay,
                channel_id,
                "[Reply] Your turn ended inside a marked block that was never closed with ⟦/doc⟧ (or ⟦/say⟧), so that reply was not sent. Write it again and close it.".into(),
            ),
            ReplyEnd::Unclosed => {}
            ReplyEnd::Invalid { header, reason } => notify(
                relay,
                channel_id,
                format!("[Doc] {reason} ({header})"),
            ),
        }
    }
}

/// Remind the Agent at most once per execution reference if a multi-step turn
/// completed with no Channel progress block.
pub(crate) fn maybe_notify_unmarked_turn(
    relay: &Arc<AgentInstanceConnectionClient>,
    channel_id: &str,
) {
    let Some(execution_id) = final_reference(channel_id) else {
        return;
    };
    {
        let mut recovered = locked(&RECOVERED_UNMARKED_EXECUTIONS);
        if recovered.iter().any(|id| id == &execution_id) {
            return;
        }
        if recovered.len() >= MAX_RECOVERED_UNMARKED_EXECUTIONS {
            recovered.pop_front();
        }
        recovered.push_back(execution_id);
    }
    notify(
        relay,
        channel_id,
        "[Reply] Your turn completed after multi-step tool work with no Channel document block (`⟦doc …⟧`), so nothing reached people in the Channel. Plain text outside `⟦doc <target> …⟧ … ⟦/doc⟧` stays local, and `⟦status⟧` is cursor-only. Send your concrete status or result now inside `⟦doc edit:self final⟧ … ⟦/doc⟧` (or `⟦doc under:#seq final⟧ … ⟦/doc⟧`; if you intentionally stayed silent, do nothing).".into(),
    );
}

/// Feed the execution result back at most once per execution reference if a
/// turn completed right after executing a non-final prose `⟦doc …⟧` call
/// without yielding or finalizing (for runtimes without an in-turn ACP loop).
/// Runs on the FIFO delivery queue strictly after preceding `Job::Send` items
/// so real `#seq`/`messageId` receipts are settled first and refusals never
/// double-wake.
pub(crate) fn maybe_notify_non_final_turn(
    relay: &Arc<AgentInstanceConnectionClient>,
    channel_id: &str,
) {
    let Some(execution_id) = final_reference(channel_id) else {
        return;
    };
    {
        let mut recovered = locked(&RECOVERED_NON_FINAL_EXECUTIONS);
        if recovered.iter().any(|id| id == &execution_id) {
            return;
        }
        if recovered.len() >= MAX_RECOVERED_UNMARKED_EXECUTIONS {
            recovered.pop_front();
        }
        recovered.push_back(execution_id);
    }
    let target_block_id = resolve_known_block_id(channel_id, SELF_BLOCK_REF);
    enqueue(Job::NotifyNonFinal {
        relay: relay.clone(),
        channel_id: channel_id.to_string(),
        target_block_id,
    });
}

/// Wait until the replies marked so far were sent or refused, so that what
/// follows a turn's end finds them in the Channel. Bounded: a send that
/// hangs does not hold the Run.
pub(crate) async fn settle() {
    if locked(&QUEUE).as_ref().is_none_or(|jobs| jobs.is_closed()) {
        return;
    }
    let (done, settled) = oneshot::channel();
    enqueue(Job::Settled(done));
    let _ = tokio::time::timeout(SETTLE_WITHIN, settled).await;
}

fn notify(relay: &AgentInstanceConnectionClient, channel_id: &str, prompt: String) {
    tell(&relay.local_event_sender(), channel_id, prompt);
}

fn is_auth_token_refusal(reason: &str) -> bool {
    let lower = reason.to_ascii_lowercase();
    lower.contains("invalid or expired auth token")
        || lower.contains("expired auth token")
        || lower.contains("401 unauthorized")
        || lower.contains("http 401")
}

async fn wait_for_refreshed_token(
    relay: &AgentInstanceConnectionClient,
    previous_token: &str,
    within: Duration,
) -> Option<(String, String)> {
    relay.request_auth_refresh();
    let deadline = tokio::time::Instant::now() + within;
    loop {
        if let Some((hub_url, token)) = relay.hub_http_credential()
            && token != previous_token
        {
            return Some((hub_url, token));
        }
        if tokio::time::Instant::now() >= deadline {
            return None;
        }
        tokio::time::sleep(AUTH_REFRESH_POLL).await;
    }
}

async fn with_auth_refresh_retry<T, F, Fut>(
    relay: &AgentInstanceConnectionClient,
    within: Duration,
    mut action: F,
) -> Result<T, String>
where
    F: FnMut(String, String) -> Fut,
    Fut: std::future::Future<Output = Result<T, String>>,
{
    let Some((hub_url, token)) = relay.hub_http_credential() else {
        return Err("this Run's credential is unavailable".into());
    };
    match action(hub_url, token.clone()).await {
        Err(reason) if is_auth_token_refusal(&reason) => {
            if let Some((fresh_hub_url, fresh_token)) =
                wait_for_refreshed_token(relay, &token, within).await
            {
                action(fresh_hub_url, fresh_token).await
            } else {
                Err(reason)
            }
        }
        other => other,
    }
}

const BLOCK_INDEX_REFRESH_LIMIT: u32 = 200;

async fn refresh_channel_block_index(
    relay: &AgentInstanceConnectionClient,
    channel_id: &str,
) -> Result<(), String> {
    let messages = with_auth_refresh_retry(relay, AUTH_REFRESH_WAIT, |hub_url, token| {
        let channel_id = channel_id.to_string();
        async move {
            fetch_recent_channel_messages(&hub_url, &token, &channel_id, BLOCK_INDEX_REFRESH_LIMIT)
                .await
                .map_err(|error| error.to_string())
        }
    })
    .await?;
    for message in messages {
        remember_history_block(channel_id, &message);
    }
    Ok(())
}

async fn resolve_block_ref_with_refresh(
    relay: &AgentInstanceConnectionClient,
    channel_id: &str,
    raw_ref: &str,
) -> Result<String, String> {
    match resolve_block_ref(channel_id, raw_ref) {
        Ok(id) => Ok(id),
        Err(first_err) if raw_ref.trim().starts_with('#') => {
            let _ = refresh_channel_block_index(relay, channel_id).await;
            resolve_block_ref(channel_id, raw_ref).map_err(|_| first_err)
        }
        Err(err) => Err(err),
    }
}

async fn resolve_optional_block_ref_with_refresh(
    relay: &AgentInstanceConnectionClient,
    channel_id: &str,
    raw_ref: Option<&str>,
) -> Result<Option<String>, String> {
    match raw_ref {
        Some(raw) => resolve_block_ref_with_refresh(relay, channel_id, raw)
            .await
            .map(Some),
        None => Ok(None),
    }
}

fn should_notify_agents_on_edit(launch: bool, final_reply: bool, effective_body: &str) -> bool {
    launch || final_reply || contains_wake_mention(effective_body)
}

async fn deliver(send: Outgoing) {
    let Outgoing {
        relay,
        agent,
        channel_id,
        reply,
        execution_id,
        final_for,
    } = send;
    if let Some(control) = reply.control.as_deref() {
        match control {
            MarkedControl::Question(question) => {
                let result = with_auth_refresh_retry(&relay, AUTH_REFRESH_WAIT, |hub_url, token| {
                    let body = reply.body.clone();
                    async move { send_marked_question(&hub_url, &token, question, &body).await }
                })
                .await;
                match result {
                    Ok(receipt) => asked(&channel_id, &question.who, &receipt, &reply.body),
                    Err(reason) => notify(
                        &relay,
                        &channel_id,
                        format!(
                            "[Question] Your card for {} was not confirmed: {reason}. Check `xmatrix requests` for an open request before asking again.",
                            question.who
                        ),
                    ),
                }
            }
            MarkedControl::GoalSet => {
                match crate::runtime_goal_inbox::enqueue_marked_goal_set(&reply.body) {
                    Ok(summary) => controlled(&channel_id, &summary),
                    Err(reason) => notify(
                        &relay,
                        &channel_id,
                        format!("[Control] Your goal set failed: {reason}."),
                    ),
                }
            }
            MarkedControl::GoalClear => {
                match crate::runtime_goal_inbox::enqueue_marked_goal_clear() {
                    Ok(summary) => controlled(&channel_id, &summary),
                    Err(reason) => notify(
                        &relay,
                        &channel_id,
                        format!("[Control] Your goal clear failed: {reason}."),
                    ),
                }
            }
            other => {
                let resolved_control = match resolve_control_refs(&channel_id, other) {
                    Ok(resolved) => resolved,
                    Err(first_err) => {
                        let control_channel = match other {
                            MarkedControl::CommentCreate { channel, .. }
                            | MarkedControl::CommentReply { channel, .. }
                            | MarkedControl::CommentResolve { channel, .. }
                            | MarkedControl::CommentCrystallize { channel, .. }
                            | MarkedControl::DeleteMessage { channel, .. }
                            | MarkedControl::ReactMessage { channel, .. }
                            | MarkedControl::ChannelSubscribe { channel, .. } => {
                                channel.as_deref().unwrap_or(&channel_id)
                            }
                            _ => channel_id.as_str(),
                        };
                        let _ = refresh_channel_block_index(&relay, control_channel).await;
                        match resolve_control_refs(&channel_id, other) {
                            Ok(resolved) => resolved,
                            Err(_) => {
                                notify(
                                    &relay,
                                    &channel_id,
                                    format!(
                                        "[Control] Your {} action failed: {first_err}.",
                                        other.label()
                                    ),
                                );
                                return;
                            }
                        }
                    }
                };
                let result = with_auth_refresh_retry(&relay, AUTH_REFRESH_WAIT, |hub_url, token| {
                    let author = ReplyAuthor {
                        agent_name: &agent.name,
                        agent_id: &agent.id,
                        instance_id: agent.instance_id.as_deref(),
                    };
                    let channel_id = &channel_id;
                    let body = &reply.body;
                    let resolved_control = &resolved_control;
                    let final_for = final_for.as_deref();
                    async move {
                        execute_marked_control(
                            &hub_url,
                            &token,
                            channel_id,
                            author,
                            resolved_control,
                            body,
                            final_for,
                        )
                        .await
                    }
                })
                .await;
                match result {
                    Ok(outcome) => {
                        if let MarkedControl::DeleteMessage {
                            message_id,
                            channel,
                            ..
                        } = &resolved_control
                        {
                            let target = channel.as_deref().unwrap_or(&channel_id);
                            let mut blocks = locked(&PROGRESS_BLOCKS);
                            if blocks
                                .get(target)
                                .is_some_and(|block| block.message_id == *message_id)
                            {
                                blocks.remove(target);
                            }
                            forget_channel_block(target, message_id);
                        }
                        if let Some(block_id) = outcome.block_id.as_deref() {
                            let target = outcome.block_channel.as_deref().unwrap_or_else(|| {
                                match &resolved_control {
                                    MarkedControl::CommentCreate { channel, .. }
                                    | MarkedControl::CommentReply { channel, .. }
                                    | MarkedControl::CommentResolve { channel, .. }
                                    | MarkedControl::CommentCrystallize { channel, .. }
                                    | MarkedControl::PageCommentCrystallize { channel, .. }
                                    | MarkedControl::ChannelSubscribe { channel, .. } => {
                                        channel.as_deref().unwrap_or(&channel_id)
                                    }
                                    _ => channel_id.as_str(),
                                }
                            });
                            remember_channel_block(target, block_id, outcome.sequence, None);
                        }
                        controlled(&channel_id, &outcome.summary);
                    }
                    Err(reason) => notify(
                        &relay,
                        &channel_id,
                        format!("[Control] Your {} action failed: {reason}.", other.label()),
                    ),
                }
            }
        }
        return;
    }
    let local_streamed = reply.streamed;
    let target_channel = reply.channel.as_deref().unwrap_or(&channel_id);
    let rendered_body = message_body(&reply.body);
    let coalesce_exec_id = execution_id
        .as_deref()
        .filter(|_| reply_eligible_for_progress_coalesce(&reply, &rendered_body));
    // Unified single-writer DO stream (`block_stream_v1`): close directly over the
    // same FIFO Agent WS without an extra HTTP POST/PATCH round-trip. Falls back to
    // HTTP only if the WS transport dropped mid-stream.
    if let Some(bs) = reply.block_stream.as_ref()
        && target_channel == channel_id
        && relay.hub_accepts(BLOCK_STREAM_V1_CAPABILITY)
    {
        let close_req = BlockStreamCloseRequest {
            channel_id: channel_id.clone(),
            block_id: bs.block_id.clone(),
            final_body: Some(rendered_body.clone()),
            final_reply_execution_id: (bs.mode == BlockStreamMode::Create)
                .then(|| final_for.clone())
                .flatten(),
            launch: (bs.mode == BlockStreamMode::Create && reply.launch).then_some(true),
            wait: (bs.mode == BlockStreamMode::Create && reply.wait).then_some(true),
            notify_agents: match bs.mode {
                BlockStreamMode::Append => Some(false),
                BlockStreamMode::Replace => Some(should_notify_agents_on_edit(
                    reply.launch,
                    reply.final_reply,
                    &rendered_body,
                )),
                BlockStreamMode::Create => None,
            },
            read_through_sequence: None,
        };
        match relay.close_block_stream(close_req).await {
            Ok(outcome) => {
                let committed_body = outcome.body.as_deref().unwrap_or(&rendered_body);
                remember_channel_block(
                    &channel_id,
                    &bs.block_id,
                    outcome.sequence,
                    Some(committed_body),
                );
                let targets_self = reply.edit.as_deref() == Some(SELF_BLOCK_REF);
                let has_own = resolve_known_block_id(&channel_id, SELF_BLOCK_REF).is_some();
                if bs.mode == BlockStreamMode::Create || targets_self || !has_own {
                    remember_own_channel_block(
                        &channel_id,
                        execution_id.as_deref(),
                        &bs.block_id,
                        reply.under.as_deref().or(reply.after.as_deref()),
                    );
                }
                record_progress_block_commit(
                    &channel_id,
                    &bs.block_id,
                    bs.mode != BlockStreamMode::Create,
                    coalesce_exec_id,
                    reply.final_reply,
                    execution_id.as_deref(),
                    committed_body,
                );
                self::sent(&channel_id, &bs.block_id, outcome.sequence, &rendered_body);
                if let Some(notice) = outcome.notice {
                    notify(&relay, &channel_id, format!("[Reply] {notice}"));
                }
                return;
            }
            Err(BlockStreamCloseError::Refused { code, error }) => {
                if matches!(
                    code.as_deref(),
                    Some("block_stream_not_open") | Some("block_stream_unavailable")
                ) {
                    // Transient WS reconnect or DO hibernation closed the ephemeral stream before
                    // close arrived: fall through to HTTP so the AI reply is never silently lost.
                } else if bs.mode == BlockStreamMode::Append && is_missing_or_uneditable(&error) {
                    locked(&PROGRESS_BLOCKS).remove(&channel_id);
                } else {
                    if bs.mode != BlockStreamMode::Create && is_missing_or_uneditable(&error) {
                        forget_channel_block(&channel_id, &bs.block_id);
                    }
                    notify_refusal(&relay, &channel_id, &bs.block_id, &error);
                    return;
                }
            }
            Err(BlockStreamCloseError::Transport(_)) => {
                // Socket dropped mid-stream: fall through to HTTP so the reply is never lost.
            }
        }
    }
    // Runtime-enforced progress coalescing: within the same execution reference,
    // subsequent qualifying non-final progress segments append (separated by a
    // blank line) onto the first progress block instead of appending new blocks.
    if let Some(exec_id) = coalesce_exec_id {
        let existing = locked(&PROGRESS_BLOCKS)
            .get(&channel_id)
            .filter(|block| block.execution_id == exec_id)
            .cloned();
        if let Some(prev) = existing {
            let combined = format!("{}\n\n{}", prev.body, rendered_body);
            if combined.len() <= MAX_COALESCED_BODY_BYTES {
                let edit_result =
                    with_auth_refresh_retry(&relay, AUTH_REFRESH_WAIT, |hub_url, token| {
                        let channel_id = &channel_id;
                        let prev_id = &prev.message_id;
                        let combined = &combined;
                        async move {
                            edit_marked_reply_with_options(
                                &hub_url,
                                &token,
                                channel_id,
                                prev_id,
                                combined,
                                EditMessageOptions {
                                    base_body: None,
                                    notify_agents: false,
                                },
                            )
                            .await
                        }
                    })
                    .await;
                match edit_result {
                    Ok(outcome) => {
                        let committed_body = outcome.body.unwrap_or(combined);
                        remember_channel_block(
                            &channel_id,
                            &prev.message_id,
                            outcome.sequence,
                            Some(&committed_body),
                        );
                        if let Some(block) = locked(&PROGRESS_BLOCKS).get_mut(&channel_id)
                            && block.execution_id == exec_id
                            && block.message_id == prev.message_id
                        {
                            block.body = committed_body;
                        }
                        if local_streamed {
                            crate::runtime_live_output::reply_abandoned(
                                &relay,
                                &channel_id,
                                &reply.reply,
                            );
                        }
                        self::sent(&channel_id, &prev.message_id, outcome.sequence, &reply.body);
                        return;
                    }
                    Err(reason) if is_missing_or_uneditable(&reason) => {
                        // The progress block was deleted or recalled; clear it and
                        // fall through to post a fresh block so nothing is lost.
                        locked(&PROGRESS_BLOCKS).remove(&channel_id);
                    }
                    Err(reason) => {
                        abandon_streamed_preview(&relay, &channel_id, local_streamed, &reply);
                        notify_refusal(&relay, &channel_id, &prev.message_id, &reason);
                        return;
                    }
                }
            }
        }
    }
    let resolved_edit_id = match reply.edit.as_deref() {
        // Keep the preview's target through queueing, even if the first send
        // failed or the turn ended. An edit must never fall through to a POST.
        Some(SELF_BLOCK_REF) if target_channel == channel_id => reply
            .streamed_edit
            .clone()
            .or_else(|| {
                reply.block_stream.as_ref()
                    .filter(|stream| stream.mode == BlockStreamMode::Replace)
                    .map(|stream| stream.block_id.clone())
            })
            .or_else(|| resolve_known_block_id(target_channel, SELF_BLOCK_REF)),
        Some(SELF_BLOCK_REF) => resolve_known_block_id(target_channel, SELF_BLOCK_REF),
        Some(raw) => match resolve_block_ref_with_refresh(&relay, target_channel, raw).await {
            Ok(id) => Some(id),
            Err(reason) => {
                abandon_streamed_preview(&relay, &channel_id, false, &reply);
                notify_refusal(&relay, &channel_id, raw, &reason);
                return;
            }
        },
        None => None,
    };
    let resolved_patch = match reply.patch.as_deref() {
        Some(raw) => {
            // Pull the latest Channel blocks from Hub before patching so freshly
            // launched instances resolve `#seq`, long blocks are never truncated,
            // and concurrent peer edits stay fresh ahead of 3-way merge.
            let _ = refresh_channel_block_index(&relay, target_channel).await;
            let id = match resolve_block_ref(target_channel, raw) {
                Ok(id) => id,
                Err(reason) => {
                    notify_refusal(&relay, &channel_id, raw, &reason);
                    return;
                }
            };
            let current = match known_block_body(target_channel, &id) {
                Some(body) => body,
                None => {
                    notify_refusal(
                        &relay,
                        &channel_id,
                        &id,
                        "Current text for this block is not in local context; reread history or use edit:",
                    );
                    return;
                }
            };
            match apply_doc_patch(&current, &rendered_body) {
                Ok(patched) => Some((id, current, patched)),
                Err(reason) => {
                    notify_refusal(&relay, &channel_id, &id, &reason);
                    return;
                }
            }
        }
        None => None,
    };
    let (resolved_after, resolved_under, resolved_reply_to) = match (
        resolve_optional_block_ref_with_refresh(&relay, target_channel, reply.after.as_deref())
            .await,
        resolve_optional_block_ref_with_refresh(&relay, target_channel, reply.under.as_deref())
            .await,
        resolve_optional_block_ref_with_refresh(
            &relay,
            target_channel,
            reply.reply.reply_to.as_deref(),
        )
        .await,
    ) {
        (Ok(after), Ok(under), Ok(reply_to)) => (after, under, reply_to),
        (Err(reason), _, _) | (_, Err(reason), _) | (_, _, Err(reason)) => {
            if local_streamed {
                crate::runtime_live_output::reply_abandoned(&relay, &channel_id, &reply.reply);
            }
            notify_refusal(&relay, &channel_id, &reply.reply.message_id, &reason);
            return;
        }
    };
    let effective_edit_id = resolved_patch
        .as_ref()
        .map(|(id, _, _)| id.as_str())
        .or(resolved_edit_id.as_deref());
    let effective_final_for = effective_edit_id.is_none().then_some(final_for).flatten();
    let patch_base_body = resolved_patch
        .as_ref()
        .map(|(_, base, _)| base.as_str());
    let effective_body = resolved_patch
        .as_ref()
        .map(|(_, _, body)| body.as_str())
        .unwrap_or(&rendered_body);
    let delivered_id = effective_edit_id.unwrap_or(&reply.reply.message_id);
    let attachment_paths: Vec<PathBuf> = reply.attachments.iter().map(PathBuf::from).collect();
    let sent = with_auth_refresh_retry(&relay, AUTH_REFRESH_WAIT, |hub_url, token| {
        let edit_id = effective_edit_id;
        let attachment_paths = &attachment_paths;
        let reply = &reply;
        let agent = &agent;
        let final_for = effective_final_for.as_deref();
        let resolved_reply_to = resolved_reply_to.as_deref();
        let resolved_after = resolved_after.as_deref();
        let resolved_under = resolved_under.as_deref();
        async move {
            if let Some(edit_id) = edit_id {
                edit_marked_reply_with_options(
                    &hub_url,
                    &token,
                    target_channel,
                    edit_id,
                    effective_body,
                    EditMessageOptions {
                        base_body: patch_base_body,
                        notify_agents: should_notify_agents_on_edit(
                            reply.launch,
                            reply.final_reply,
                            effective_body,
                        ),
                    },
                )
                .await
                .map(|outcome| (None, outcome.body, outcome.sequence))
            } else {
                send_marked_reply(
                    &hub_url,
                    &token,
                    target_channel,
                    ReplyAuthor {
                        agent_name: &agent.name,
                        agent_id: &agent.id,
                        instance_id: agent.instance_id.as_deref(),
                    },
                    MarkedReply {
                        message_id: &reply.reply.message_id,
                        body: effective_body,
                        reply_to: resolved_reply_to,
                        after: resolved_after,
                        under: resolved_under,
                        final_for,
                        launch: reply.launch,
                        wait: reply.wait,
                        attachments: attachment_paths,
                    },
                )
                .await
                .map(|receipt| (receipt.notice, None, receipt.sequence))
            }
        }
    })
    .await;
    match sent {
        Ok((notice, merged_body, committed_seq)) => {
            let committed_body = merged_body.as_deref().unwrap_or(effective_body);
            remember_channel_block(
                target_channel,
                delivered_id,
                committed_seq,
                Some(committed_body),
            );
            if target_channel == channel_id {
                let targets_self = reply.edit.as_deref() == Some(SELF_BLOCK_REF)
                    || reply.patch.as_deref() == Some(SELF_BLOCK_REF);
                let has_own = resolve_known_block_id(target_channel, SELF_BLOCK_REF).is_some();
                if effective_edit_id.is_none() || targets_self || !has_own {
                    remember_own_channel_block(
                        target_channel,
                        execution_id.as_deref(),
                        delivered_id,
                        resolved_under.as_deref().or(resolved_after.as_deref()),
                    );
                }
            }
            if effective_edit_id.is_some() && local_streamed {
                crate::runtime_live_output::reply_abandoned(&relay, &channel_id, &reply.reply);
            }
            record_progress_block_commit(
                target_channel,
                delivered_id,
                effective_edit_id.is_some(),
                coalesce_exec_id,
                reply.final_reply,
                execution_id.as_deref(),
                committed_body,
            );
            self::sent(&channel_id, delivered_id, committed_seq, effective_body);
            if let Some(notice) = notice {
                notify(&relay, &channel_id, format!("[Reply] {notice}"));
            }
        }
        Err(reason) => {
            if let Some(id) = effective_edit_id
                && is_missing_or_uneditable(&reason)
            {
                forget_channel_block(target_channel, id);
            }
            abandon_streamed_preview(&relay, &channel_id, local_streamed, &reply);
            notify_refusal(&relay, &channel_id, delivered_id, &reason);
        }
    }
}

fn record_progress_block_commit(
    channel_id: &str,
    block_id: &str,
    was_edit: bool,
    coalesce_exec_id: Option<&str>,
    final_reply: bool,
    execution_id: Option<&str>,
    committed_body: &str,
) {
    if was_edit {
        if let Some(block) = locked(&PROGRESS_BLOCKS).get_mut(channel_id)
            && block.message_id == block_id
        {
            block.body = committed_body.to_string();
        }
    } else if let Some(exec_id) = coalesce_exec_id {
        locked(&PROGRESS_BLOCKS).insert(
            channel_id.to_string(),
            ProgressBlock {
                execution_id: exec_id.to_string(),
                message_id: block_id.to_string(),
                body: committed_body.to_string(),
            },
        );
    } else if final_reply
        && let Some(exec_id) = execution_id
    {
        let mut blocks = locked(&PROGRESS_BLOCKS);
        if blocks
            .get(channel_id)
            .is_some_and(|block| block.execution_id == exec_id)
        {
            blocks.remove(channel_id);
        }
    }
}

fn abandon_streamed_preview(
    relay: &Arc<AgentInstanceConnectionClient>,
    channel_id: &str,
    local_streamed: bool,
    reply: &ClosedReply,
) {
    if local_streamed {
        crate::runtime_live_output::reply_abandoned(relay, channel_id, &reply.reply);
    }
    if let Some(edit_block_id) = reply.streamed_edit.as_deref() {
        crate::runtime_live_output::edit_abandoned(
            relay,
            channel_id,
            edit_block_id,
            &reply.reply.segment_id,
        );
    }
}

fn refusal_prompt(message_id: &str, reason: &str) -> String {
    format!(
        "[Reply] Your ⟦doc⟧ reply (message {message_id}) did not go through: {reason}. It is not shown as sent. If it still applies, write the ⟦doc⟧ block again."
    )
}

/// The reply as the message says it. What it wrote into a page went there as
/// it was written (`runtime_page_stream_write`), so the message notes where
/// instead of repeating the words, as a sent message does.
fn message_body(reply: &str) -> String {
    page_write_parts(reply)
        .into_iter()
        .map(|part| match part {
            PageWritePart::Text(text) => text,
            PageWritePart::Write { page, .. } => format!("(written into page:{page})"),
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_reply_notes_what_it_wrote_into_a_page_instead_of_repeating_it() {
        let page = "3f2a9c1e-5b7d-4e8f-9a0b-1c2d3e4f5a6b";
        assert_eq!(
            message_body(&format!(
                "Added the risks. ⟦write page:{page}⟧⟦after \"## Risks\"⟧\n- one vendor⟦/write⟧ Done."
            )),
            format!("Added the risks. (written into page:{page}) Done.")
        );
        assert_eq!(
            message_body("plain ⟦after \"x\"⟧ text"),
            "plain ⟦after \"x\"⟧ text"
        );
    }

    #[test]
    fn the_next_input_names_each_reply_that_was_sent_once() {
        let channel = "receipts-channel";
        assert_eq!(take_receipts(channel), None, "nothing was sent");
        sent(channel, "m-1", None, "On it:\n  reading the dock.");
        sent(channel, "m-2", Some(6), &"长".repeat(80));
        let receipts = take_receipts(channel).expect("two replies were sent");
        assert!(
            receipts.contains("- m-1: On it: reading the dock.\n"),
            "{receipts}"
        );
        assert!(
            receipts.contains(&format!("- #6 (m-2): {}…", "长".repeat(60))),
            "{receipts}"
        );
        assert!(receipts.contains("Check the Channel before retrying"));
        assert_eq!(take_receipts(channel), None, "a receipt is given once");
        for index in 0..12 {
            sent(channel, &format!("m-{index}"), None, "x");
        }
        let receipts = take_receipts(channel).unwrap();
        assert!(
            receipts.contains("(2 earlier ones too)") && !receipts.contains("- m-1: x\n"),
            "{receipts}"
        );
        assert!(
            receipts.contains("- m-2: x") && receipts.contains("- m-11: x"),
            "{receipts}"
        );
    }

    #[test]
    fn the_next_input_acknowledges_opened_question_cards_alongside_replies() {
        let channel = "question-receipts-channel";
        assert_eq!(take_receipts(channel), None);
        asked(
            channel,
            "@Daniel",
            &MarkedQuestionReceipt {
                message_id: Some("norn-ask:q1".into()),
                sequence: Some(12),
            },
            "Proceed with the cutover?",
        );
        let receipts = take_receipts(channel).expect("question card was opened");
        assert!(
            receipts.starts_with("[Question] Opened request cards"),
            "{receipts}"
        );
        assert!(
            receipts.contains("- #12 (norn-ask:q1) @Daniel: Proceed with the cutover?"),
            "{receipts}"
        );
        assert_eq!(
            resolve_known_block_id(channel, "#12").as_deref(),
            Some("norn-ask:q1")
        );
        assert!(!receipts.contains("[Reply]"), "{receipts}");
        assert_eq!(take_receipts(channel), None);

        remember_channel_block(channel, "m-9", Some(9), Some("old"));
        sent(channel, "m-9", None, "Queued the card.");
        asked(channel, "@Daniel", &MarkedQuestionReceipt::default(), "Ship beta?");
        controlled(channel, "deleted message m-1");
        let receipts = take_receipts(channel).expect("reply, question, and control");
        assert!(receipts.contains("[Reply]") && receipts.contains("- #9 (m-9): Queued the card."));
        assert!(receipts.contains("[Question]") && receipts.contains("- @Daniel: Ship beta?"));
        assert!(receipts.contains("[Control]") && receipts.contains("- deleted message m-1"));
    }

    #[test]
    fn missing_or_uneditable_distinguishes_tombstones_from_version_conflicts() {
        assert!(is_missing_or_uneditable("Message not found (404)"));
        assert!(is_missing_or_uneditable("Message cannot be edited"));
        assert!(is_missing_or_uneditable("Block was recalled"));
        assert!(is_missing_or_uneditable("tombstone rejected edit"));
        assert!(is_missing_or_uneditable("HTTP 410 Gone"));
        assert!(
            !is_missing_or_uneditable("409 message_version_conflict: Message version changed"),
            "transient 409 version/merge conflict must not clear self binding"
        );
        assert!(!is_missing_or_uneditable("idempotency_conflict (409)"));
    }

    #[tokio::test]
    async fn a_turn_end_waits_for_replies_queued_before_it_and_not_forever() {
        // Nothing was ever queued: there is nothing to wait for.
        tokio::time::timeout(Duration::from_secs(1), settle())
            .await
            .expect("settles at once");
        let (done, first) = oneshot::channel();
        enqueue(Job::Settled(done));
        first.await.expect("the queue answers in order");
        tokio::time::timeout(Duration::from_secs(5), settle())
            .await
            .expect("settles once the queue is through");
    }

    #[tokio::test]
    async fn auth_refusal_triggers_refresh_and_retries_once_with_rotated_token() {
        let relay = Arc::new(AgentInstanceConnectionClient::new(
            "ws://127.0.0.1:1/ws/agent-instances".into(),
            "expired-token".into(),
            "antigravity".into(),
            "acp".into(),
            None,
        ));
        let refresher_relay = relay.clone();
        let refresher = tokio::spawn(async move {
            refresher_relay.auth_refresh_requested().await;
            refresher_relay
                .update_auth_token("fresh-token".into())
                .unwrap();
        });

        let seen = Arc::new(Mutex::new(Vec::new()));
        let seen_attempts = seen.clone();
        let outcome = with_auth_refresh_retry(&relay, Duration::from_secs(2), move |_, token| {
            let seen_attempts = seen_attempts.clone();
            async move {
                seen_attempts.lock().unwrap().push(token.clone());
                if token == "expired-token" {
                    Err("Invalid or expired auth token".into())
                } else {
                    Ok("delivered")
                }
            }
        })
        .await;
        refresher.await.unwrap();
        assert_eq!(outcome.as_deref(), Ok("delivered"));
        assert_eq!(
            *seen.lock().unwrap(),
            vec!["expired-token".to_string(), "fresh-token".to_string()]
        );
    }

    #[test]
    fn wake_mention_detection_distinguishes_operational_mentions_from_code_and_emails() {
        for waking in [
            "@Daniel please review",
            "请 @claude:7 看看",
            "（@everyone）全员同步",
            "ping ＠张三 now",
            "line 1\n@builder:2 done",
        ] {
            assert!(
                contains_wake_mention(waking),
                "expected wake mention in: {waking}"
            );
        }
        for non_waking in [
            "plain progress update",
            "contact ada@example.com for details",
            "mention syntax is `@claude:7` in code",
            "```\n@Daniel inside fence\n```",
            "> @claude:7 inside blockquote",
            "bare @ sign without name",
        ] {
            assert!(
                !contains_wake_mention(non_waking),
                "did not expect wake mention in: {non_waking}"
            );
        }
    }

    static TEST_FINAL_REF_LOCK: LazyLock<tokio::sync::Mutex<()>> =
        LazyLock::new(|| tokio::sync::Mutex::new(()));

    #[tokio::test]
    async fn progress_coalescing_excludes_targeted_and_mention_replies_and_suppresses_live_bubble() {
        let _guard = TEST_FINAL_REF_LOCK.lock().await;
        let channel = "coalesce-eligibility-channel";
        let exec_id = "11111111-1111-4111-8111-111111111111";
        set_final_reference(Some((channel.into(), exec_id.into())));
        locked(&PROGRESS_BLOCKS).insert(
            channel.into(),
            ProgressBlock {
                execution_id: exec_id.into(),
                message_id: "prog-1".into(),
                body: "Step 1".into(),
            },
        );
        assert_eq!(
            coalesced_progress_target(channel, &SayAttrs::default()).as_deref(),
            Some("prog-1")
        );
        for excluded in [
            SayAttrs {
                final_reply: true,
                ..SayAttrs::default()
            },
            SayAttrs {
                reply_to: Some("m-1".into()),
                ..SayAttrs::default()
            },
            SayAttrs {
                channel: Some("other".into()),
                ..SayAttrs::default()
            },
            SayAttrs {
                launch: true,
                ..SayAttrs::default()
            },
            SayAttrs {
                wait: true,
                ..SayAttrs::default()
            },
            SayAttrs {
                after: Some("m-1".into()),
                ..SayAttrs::default()
            },
            SayAttrs {
                under: Some("m-1".into()),
                ..SayAttrs::default()
            },
            SayAttrs {
                attachments: vec!["/tmp/a.png".into()],
                ..SayAttrs::default()
            },
            SayAttrs {
                edit: Some("m-1".into()),
                ..SayAttrs::default()
            },
        ] {
            assert_eq!(coalesced_progress_target(channel, &excluded), None);
        }

        // Reporter skips streaming a duplicate bubble when coalescing onto `prog-1`.
        let mut reporter = crate::runtime_live_output::Reporter::new(channel);
        let ends = reporter.text("⟦say⟧Step 2⟦/say⟧");
        assert_eq!(ends.len(), 1);
        match &ends[0] {
            ReplyEnd::Closed(closed) => {
                assert!(!closed.streamed, "coalesced progress draft must not stream a duplicate bubble");
                assert!(reply_eligible_for_progress_coalesce(closed, "Step 2"));
                assert!(!reply_eligible_for_progress_coalesce(closed, "@claude:7 check this"));
            }
            other => panic!("expected closed reply, got {other:?}"),
        }

        // Switching to a new execution clears the prior progress block.
        set_final_reference(Some((
            channel.into(),
            "22222222-2222-4222-8222-222222222222".into(),
        )));
        assert_eq!(coalesced_progress_target(channel, &SayAttrs::default()), None);
        set_final_reference(None);
    }

    async fn spawn_mock_message_hub(
        expected_requests: usize,
        channel_id: &'static str,
    ) -> (
        Arc<AgentInstanceConnectionClient>,
        Arc<Mutex<Vec<(String, String, serde_json::Value)>>>,
        tokio::task::JoinHandle<()>,
    ) {
        use tokio::io::{AsyncReadExt, AsyncWriteExt};
        use tokio::net::TcpListener;

        crate::ensure_reqwest_crypto_provider();
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let recorded = Arc::new(Mutex::new(Vec::<(String, String, serde_json::Value)>::new()));
        let recorded_server = recorded.clone();
        let server = tokio::spawn(async move {
            for _ in 0..expected_requests {
                let Ok(Ok((mut stream, _))) =
                    tokio::time::timeout(Duration::from_secs(5), listener.accept()).await
                else {
                    break;
                };
                let mut raw = Vec::new();
                let mut chunk = [0u8; 8192];
                let mut content_length = 0usize;
                let mut header_end = None;
                loop {
                    let n = stream.read(&mut chunk).await.unwrap_or(0);
                    if n == 0 {
                        break;
                    }
                    raw.extend_from_slice(&chunk[..n]);
                    if header_end.is_none()
                        && let Some(pos) = raw.windows(4).position(|w| w == b"\r\n\r\n")
                    {
                        header_end = Some(pos + 4);
                        for line in String::from_utf8_lossy(&raw[..pos]).lines() {
                            if let Some((k, v)) = line.split_once(':')
                                && k.eq_ignore_ascii_case("content-length")
                            {
                                content_length = v.trim().parse().unwrap_or(0);
                            }
                        }
                    }
                    if let Some(end) = header_end
                        && raw.len() >= end + content_length
                    {
                        break;
                    }
                }
                let end = header_end.unwrap_or(raw.len());
                let head = String::from_utf8_lossy(&raw[..end]).to_string();
                let body_str = String::from_utf8_lossy(&raw[end..]).to_string();
                let mut tokens = head.lines().next().unwrap_or_default().split_whitespace();
                let method = tokens.next().unwrap_or_default().to_string();
                let path = tokens.next().unwrap_or_default().to_string();
                let json_body: serde_json::Value =
                    serde_json::from_str(&body_str).unwrap_or(serde_json::Value::Null);
                recorded_server
                    .lock()
                    .unwrap()
                    .push((method.clone(), path.clone(), json_body.clone()));
                let resp_body = if method == "POST" {
                    let msg_id = json_body["clientMessageId"].as_str().unwrap_or("m-x");
                    serde_json::json!({
                        "message": { "messageId": msg_id, "channelId": channel_id, "sequence": 1 }
                    })
                    .to_string()
                } else {
                    serde_json::json!({ "ok": true }).to_string()
                };
                let response = format!(
                    "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                    resp_body.len(),
                    resp_body
                );
                let _ = stream.write_all(response.as_bytes()).await;
            }
        });
        let relay = Arc::new(AgentInstanceConnectionClient::new(
            format!("ws://{addr}/ws/agent-instances"),
            "test-token".into(),
            "antigravity".into(),
            "acp".into(),
            None,
        ));
        (relay, recorded, server)
    }

    fn mock_serialized_agent(instance_id: &str) -> SerializedAgent {
        SerializedAgent {
            id: "agent-1".into(),
            instance_id: Some(instance_id.into()),
            user_id: "user-1".into(),
            name: "antigravity".into(),
            agent_type: "acp".into(),
            lifetime: None,
            email: "agent@example.com".into(),
            metadata: serde_json::json!({}),
            connected_at: "2026-12-02T00:00:00Z".into(),
            last_seen_at: "2026-12-02T00:00:00Z".into(),
            status: "busy".into(),
            avatar_url: None,
            runtime_state: None,
            model: None,
            usage: None,
            instances: None,
        }
    }

    fn parse_single_closed(
        reporter: &mut crate::runtime_live_output::Reporter,
        text: &str,
    ) -> ClosedReply {
        match reporter.text(text).into_iter().next().unwrap() {
            ReplyEnd::Closed(reply) => reply,
            other => panic!("expected closed reply, got {other:?}"),
        }
    }

    async fn deliver_test_replies(
        relay: &Arc<AgentInstanceConnectionClient>,
        agent: &SerializedAgent,
        channel: &str,
        exec_id: &str,
        replies: impl IntoIterator<Item = ClosedReply>,
    ) {
        for reply in replies {
            deliver(Outgoing {
                relay: relay.clone(),
                agent: agent.clone(),
                channel_id: channel.into(),
                reply,
                execution_id: Some(exec_id.into()),
                final_for: None,
            })
            .await;
        }
    }

    #[tokio::test]
    async fn live_edit_keeps_each_local_placement_distinct_across_turns() {
        let channel = "83333333-3333-4333-8333-333333333333";
        let (relay, _, server) = spawn_mock_message_hub(2, channel).await;
        let agent = mock_serialized_agent("live-edit:1");
        let mut reporter = crate::runtime_live_output::Reporter::new(channel);
        remember_channel_block(channel, "section", Some(11), Some("Navigation"));
        remember_channel_block(channel, "other", Some(12), Some("Appearance"));
        let scroll = parse_single_closed(&mut reporter, "⟦doc under:#11⟧Follow text.⟦/doc⟧");
        let id = scroll.reply.message_id.clone();
        let other = parse_single_closed(&mut reporter, "⟦doc under:other⟧Dark mode.⟦/doc⟧");
        let other_id = other.reply.message_id.clone();
        deliver_test_replies(&relay, &agent, channel, "earlier-turn", [scroll, other]).await;
        server.await.unwrap();

        let mut edited = crate::tests::test_inbound_message("section", channel, "Page navigation");
        edited.entity_version = Some(3);
        let prompt = edited.prompt_text(&agent, None);
        let local = format!("[id={id}] [placed here by you]");
        assert!(prompt.contains(&local), "{prompt}");
        assert!(!prompt.contains(&format!("[id={other_id}] [placed here by you]")));
        assert!(!prompt.contains("patch:section"), "{prompt}");
        assert!(!prompt.contains("write it again"), "{prompt}");

        // A second passage placed here still belongs in the bounded context,
        // even after more than a preview window of intervening activity.
        for i in 0..15 {
            remember_channel_block(channel, &format!("update-{i}"), None, Some("Activity"));
        }
        remember_channel_block(channel, "sibling", Some(28), Some("Keyboard shortcuts"));
        remember_own_channel_block(channel, None, "sibling", Some("section"));
        let multiple = edited.prompt_text(&agent, None);
        assert!(multiple.contains(&local), "{multiple}");
        assert!(multiple.contains("[id=sibling] [placed here by you]: Keyboard shortcuts"));
        assert_eq!(multiple.matches("[id=").count(), 12);
        assert_eq!(multiple.matches("Follow text.").count(), 1);
        assert!(!multiple.contains(&format!("patch:{id}")));
        assert!(!multiple.contains("patch:sibling"));
        forget_channel_block(channel, "sibling");
        let remaining = edited.prompt_text(&agent, None);
        assert!(!remaining.contains("Keyboard shortcuts"));
        assert!(remaining.contains(&local));
        forget_channel_block(channel, &id);
        assert!(!edited.prompt_text(&agent, None).contains(&id));
    }

    #[tokio::test]
    async fn live_edit_fallback_keeps_the_original_target_after_turn_teardown() {
        let channel = "82333333-3333-4333-8333-333333333333";
        let (relay, requests, server) = spawn_mock_message_hub(2, channel).await;
        let agent = mock_serialized_agent("fallback:1");
        let mut reporter = crate::runtime_live_output::Reporter::new(channel);
        reporter.set_use_block_stream(true);
        let first = parse_single_closed(&mut reporter, "⟦doc under:q⟧Partial⟦/doc⟧");
        let id = first.reply.message_id.clone();
        let revision = parse_single_closed(&mut reporter, "⟦doc edit:self final⟧Complete⟦/doc⟧");
        reporter.turn_ended();
        // No stream transport and no active execution when the queue drains.
        deliver_test_replies(&relay, &agent, channel, "finished", [first, revision]).await;
        server.await.unwrap();
        let requests = requests.lock().unwrap();
        assert_eq!(requests.len(), 2);
        assert_eq!(requests[0].0, "POST");
        assert_eq!(requests[1].0, "PATCH");
        assert!(requests[1].1.ends_with(&format!("/messages/{id}")));
        assert_eq!(requests[1].2["body"], "Complete");
    }

    #[tokio::test]
    async fn progress_replies_append_in_place_and_skip_mentions_and_final() {
        let _guard = TEST_FINAL_REF_LOCK.lock().await;
        let channel = "99999999-9999-4999-8999-999999999999";
        let exec_id = "33333333-3333-4333-8333-333333333333";
        let (relay, recorded, server) = spawn_mock_message_hub(4, channel).await;
        let agent = mock_serialized_agent("chan-coalesce:1");
        locked(&PROGRESS_BLOCKS).remove(channel);
        set_final_reference(Some((channel.into(), exec_id.into())));

        let mut reporter = crate::runtime_live_output::Reporter::new(channel);
        let r1 = parse_single_closed(&mut reporter, "⟦say⟧Found root cause.⟦/say⟧");
        let first_id = r1.reply.message_id.clone();
        deliver_test_replies(&relay, &agent, channel, exec_id, [r1]).await;

        let r2 = parse_single_closed(
            &mut reporter,
            "⟦say⟧Applied fix and running tests.⟦/say⟧",
        );
        assert!(!r2.streamed);
        let r3 = parse_single_closed(
            &mut reporter,
            "⟦say⟧@claude:7 please verify this edge case.⟦/say⟧",
        );
        let r4 = parse_single_closed(&mut reporter, "⟦say final⟧All checks green.⟦/say⟧");
        deliver_test_replies(&relay, &agent, channel, exec_id, [r2, r3, r4]).await;
        server.await.unwrap();

        let ops = recorded.lock().unwrap();
        assert_eq!(ops.len(), 4, "recorded ops: {ops:?}");
        assert_eq!(ops[0].0, "POST");
        assert_eq!(ops[0].2["body"], "Found root cause.");
        assert_eq!(ops[1].0, "PATCH");
        assert!(ops[1].1.ends_with(&format!("/messages/{first_id}")));
        assert_eq!(
            ops[1].2["body"],
            "Found root cause.\n\nApplied fix and running tests."
        );
        assert_eq!(ops[2].0, "POST");
        assert_eq!(ops[2].2["body"], "@claude:7 please verify this edge case.");
        assert_eq!(ops[3].0, "POST");
        assert_eq!(ops[3].2["body"], "All checks green.");
        assert_eq!(coalesced_progress_target(channel, &SayAttrs::default()), None);
        set_final_reference(None);
    }

    #[tokio::test]
    async fn progress_overflow_opens_one_new_block_and_continues_appending_to_it() {
        let _guard = TEST_FINAL_REF_LOCK.lock().await;
        let channel = "88888888-8888-4888-8888-888888888888";
        let exec_id = "44444444-4444-4444-8444-444444444444";
        let (relay, recorded, server) = spawn_mock_message_hub(3, channel).await;
        let agent = mock_serialized_agent("chan-overflow:1");
        locked(&PROGRESS_BLOCKS).remove(channel);
        set_final_reference(Some((channel.into(), exec_id.into())));

        let mut reporter = crate::runtime_live_output::Reporter::new(channel);
        let big = "a".repeat(59 * 1024);
        let seg2 = "b".repeat(3 * 1024);
        let r1 = parse_single_closed(&mut reporter, &format!("⟦say⟧{big}⟦/say⟧"));
        let r2 = parse_single_closed(&mut reporter, &format!("⟦say⟧{seg2}⟦/say⟧"));
        let second_id = r2.reply.message_id.clone();
        let r3 = parse_single_closed(&mut reporter, "⟦say⟧third segment⟦/say⟧");
        deliver_test_replies(&relay, &agent, channel, exec_id, [r1, r2, r3]).await;
        server.await.unwrap();

        let ops = recorded.lock().unwrap();
        assert_eq!(ops.len(), 3, "recorded ops: {ops:?}");
        assert_eq!(ops[0].0, "POST");
        assert_eq!(ops[1].0, "POST");
        assert_eq!(ops[2].0, "PATCH");
        assert!(ops[2].1.ends_with(&format!("/messages/{second_id}")));
        assert_eq!(ops[2].2["body"], format!("{seg2}\n\nthird segment"));
        set_final_reference(None);
    }

    #[tokio::test]
    async fn unmarked_turn_recovery_notifies_at_most_once_per_execution() {
        let _guard = TEST_FINAL_REF_LOCK.lock().await;
        let channel = "77777777-7777-4777-8777-777777777777";
        let exec_id = "55555555-5555-4555-8555-555555555555";
        let mut client = AgentInstanceConnectionClient::new(
            "ws://127.0.0.1:1/ws/agent-instances".into(),
            "test-token".into(),
            "grok".into(),
            "acp".into(),
            None,
        );
        let mut events = client.event_rx.take().expect("event receiver");
        let relay = Arc::new(client);
        locked(&RECOVERED_UNMARKED_EXECUTIONS).clear();
        set_final_reference(Some((channel.into(), exec_id.into())));

        maybe_notify_unmarked_turn(&relay, channel);
        let first = events
            .try_recv()
            .expect("first unmarked-turn recovery notice must be delivered");
        match first {
            xmatrix_cli_core::agent_instance_connection::AgentInstanceConnectionEvent::PageCoWrite(
                xmatrix_cli_core::page_co_write::PageCoWriteEvent::Outcome {
                    channel_id,
                    prompt,
                },
            ) => {
                assert_eq!(channel_id, channel);
                assert!(prompt.contains("[Reply]"));
                assert!(prompt.contains("⟦doc edit:self final⟧"));
            }
            other => panic!("expected PageCoWrite::Outcome, got {other:?}"),
        }

        // Calling again for the same execution reference must not loop.
        maybe_notify_unmarked_turn(&relay, channel);
        assert!(
            events.try_recv().is_err(),
            "recovery notice must fire at most once per execution reference"
        );
        set_final_reference(None);
    }

    #[tokio::test]
    async fn non_final_turn_recovery_notifies_at_most_once_per_execution_and_names_self_block() {
        let _guard = TEST_FINAL_REF_LOCK.lock().await;
        let channel = "77777777-7777-4777-8777-777777777778";
        let exec_id = "55555555-5555-4555-8555-555555555556";
        let mut client = AgentInstanceConnectionClient::new(
            "ws://127.0.0.1:1/ws/agent-instances".into(),
            "test-token".into(),
            "claude".into(),
            "claude".into(),
            None,
        );
        let mut events = client.event_rx.take().expect("event receiver");
        let relay = Arc::new(client);
        locked(&RECOVERED_NON_FINAL_EXECUTIONS).clear();
        set_final_reference(Some((channel.into(), exec_id.into())));
        remember_own_channel_block(channel, Some(exec_id), "msg-progress-6", None);
        sent(channel, "msg-progress-6", Some(6), "Current step: creating branch.");

        maybe_notify_non_final_turn(&relay, channel);
        settle().await;
        let first = events
            .try_recv()
            .expect("first non-final continuation notice must be delivered");
        match first {
            xmatrix_cli_core::agent_instance_connection::AgentInstanceConnectionEvent::PageCoWrite(
                xmatrix_cli_core::page_co_write::PageCoWriteEvent::Outcome {
                    channel_id,
                    prompt,
                },
            ) => {
                assert_eq!(channel_id, channel);
                assert!(
                    prompt.contains("- #6 (msg-progress-6): Current step: creating branch."),
                    "{prompt}"
                );
                assert!(prompt.contains("non-final `⟦doc …⟧`"), "{prompt}");
                assert!(
                    prompt.contains("⟦doc patch:msg-progress-6 final⟧"),
                    "{prompt}"
                );
            }
            other => panic!("expected PageCoWrite::Outcome, got {other:?}"),
        }

        maybe_notify_non_final_turn(&relay, channel);
        settle().await;
        assert!(
            events.try_recv().is_err(),
            "second non-final recovery for the same execution must be suppressed"
        );

        // When the non-final block was refused (and `deliver()` already sent a refusal),
        // `maybe_notify_non_final_turn` must not stack a duplicate continuation notice.
        let refused_exec = "55555555-5555-4555-8555-555555555557";
        set_final_reference(Some((channel.into(), refused_exec.into())));
        record_refusal(channel);
        maybe_notify_non_final_turn(&relay, channel);
        settle().await;
        assert!(
            events.try_recv().is_err(),
            "refusal-only turn must not emit a duplicate non-final continuation notice"
        );
        forget_channel_block(channel, "msg-progress-6");
        set_final_reference(None);
    }

    #[test]
    fn block_index_resolves_short_seq_and_apply_doc_patch_replaces_uniquely() {
        let channel = "chan-patch-test";
        remember_channel_block(channel, "msg-uuid-109", Some(109), Some("## Plan\n- step 1: pending\n- step 2: pending"));
        assert_eq!(
            resolve_known_block_id(channel, "#109").as_deref(),
            Some("msg-uuid-109")
        );
        assert_eq!(resolve_known_block_id(channel, "#999"), None);
        assert_eq!(
            resolve_known_block_id(channel, "msg-uuid-109").as_deref(),
            Some("msg-uuid-109")
        );

        let patched = apply_doc_patch(
            known_block_body(channel, "msg-uuid-109").unwrap().as_str(),
            "<<<\n- step 1: pending\n===\n- step 1: done\n>>>",
        )
        .expect("unique patch succeeds");
        assert_eq!(patched, "## Plan\n- step 1: done\n- step 2: pending");

        // Missing or ambiguous hunks fail closed.
        assert!(apply_doc_patch(&patched, "<<<\nmissing\n===\nx\n>>>").is_err());
        assert!(apply_doc_patch("dup\ndup", "<<<\ndup\n===\none\n>>>").is_err());
        assert!(apply_doc_patch(&patched, "not a patch").is_err());
    }

    #[test]
    fn apply_doc_patch_splits_glued_hunk_boundaries_and_rejects_malformed_delimiters() {
        let base = "Summary: old\n\n- Service: v1\n| Row | old |";

        // Glued `>>><<<` between consecutive hunks (the exact multi-hunk bug that
        // previously swallowed later hunks into hunk 1 and rendered `>>>` as nested
        // Markdown blockquotes) splits cleanly and applies every hunk.
        let glued_three = "\
<<<
Summary: old
===
Summary: new
>>><<<
- Service: v1
===
- Service: v2
>>><<<
| Row | old |
===
| Row | new |
>>>";
        let applied = apply_doc_patch(base, glued_three).expect("glued >>><<< hunks succeed");
        assert_eq!(applied, "Summary: new\n\n- Service: v2\n| Row | new |");
        assert!(!applied.contains(">>>"));
        assert!(!applied.contains("<<<"));
        assert!(!applied.contains("==="));

        // Variants with whitespace, labels, and 7-char conflict markers also split cleanly.
        for separator in [
            ">>> <<<",
            ">>> NEW<<< OLD",
            ">>>>>>><<<<<<<",
            ">>>>>>> <<<<<<<",
            ">>>>>>> NEW <<<<<<< OLD",
        ] {
            let patch = format!(
                "<<<\nSummary: old\n===\nSummary: new\n{separator}\n- Service: v1\n===\n- Service: v2\n>>>>>>>"
            );
            let out = apply_doc_patch(base, &patch)
                .unwrap_or_else(|e| panic!("separator {separator:?} failed: {e}"));
            assert_eq!(out, "Summary: new\n\n- Service: v2\n| Row | old |");
        }

        // Malformed / unclosed / stray delimiter sequences must fail closed rather
        // than leaking raw patch syntax into the document body.
        let malformed_cases = [
            // Missing `>>>` before second `<<<`
            "<<<\nSummary: old\n===\nSummary: new\n<<<\n- Service: v1\n===\n- Service: v2\n>>>",
            // `>>>` glued onto the end of replacement text
            "<<<\nSummary: old\n===\nSummary: new>>>\n<<<\n- Service: v1\n===\n- Service: v2\n>>>",
            // `>>><<<` glued onto the end of replacement text
            "<<<\nSummary: old\n===\nSummary: new>>><<<\n- Service: v1\n===\n- Service: v2\n>>>",
            // Text glued onto `>>><<<`
            "<<<\nSummary: old\n===\nSummary: new\n>>><<<- Service: v1\n===\n- Service: v2\n>>>",
            // Stray `>>>` inside target block before `===`
            "<<<\nSummary: old\n>>>\n<<<\n- Service: v1\n===\n- Service: v2\n>>>",
            // Stray `<<<` inside target block
            "<<<\nSummary: old\n<<<\n===\nSummary: new\n>>>",
            // Forgotten `<<<` on hunk 1 (previously silently dropped hunk 1)
            "Summary: old\n===\nSummary: new\n>>>\n<<<\n- Service: v1\n===\n- Service: v2\n>>>",
            // Non-whitespace prose between hunks
            "<<<\nSummary: old\n===\nSummary: new\n>>>\nstray text\n<<<\n- Service: v1\n===\n- Service: v2\n>>>",
            // Trailing `>>><<<` without a second hunk body
            "<<<\nSummary: old\n===\nSummary: new\n>>><<<",
        ];
        for patch in malformed_cases {
            assert!(
                apply_doc_patch(base, patch).is_err(),
                "malformed patch must fail closed: {patch:?}"
            );
        }

        // Legitimate Markdown blockquotes, Python REPL prompts, and long setext underlines stay intact.
        let markdown_body = "Intro\n>>> keep quote\n========\n";
        let safe_patch = "<<<\nIntro\n>>> keep quote\n========\n===\nUpdated\n>>> keep quote\n>>> print(1)\n========\n>>>";
        assert_eq!(
            apply_doc_patch(markdown_body, safe_patch).expect("ordinary >>> lines preserved"),
            "Updated\n>>> keep quote\n>>> print(1)\n========\n"
        );
    }

    #[tokio::test]
    async fn self_block_ref_tracks_active_execution_and_resets_across_turns() {
        let _guard = TEST_FINAL_REF_LOCK.lock().await;
        let channel = "chan-self-ref-test";
        set_final_reference(Some((channel.into(), "exec-1".into())));

        assert_eq!(resolve_known_block_id(channel, SELF_BLOCK_REF), None);
        assert!(
            resolve_block_ref(channel, SELF_BLOCK_REF)
                .unwrap_err()
                .contains("No living block exists yet")
        );

        remember_own_channel_block(channel, Some("exec-1"), "msg-progress-1", None);
        assert_eq!(
            resolve_known_block_id(channel, SELF_BLOCK_REF).as_deref(),
            Some("msg-progress-1")
        );

        // Switching to a new execution resets `self` so a new turn never overwrites an old turn's block.
        set_final_reference(Some((channel.into(), "exec-2".into())));
        assert_eq!(resolve_known_block_id(channel, SELF_BLOCK_REF), None);

        remember_own_channel_block(channel, Some("exec-2"), "msg-progress-2", None);
        assert_eq!(
            resolve_known_block_id(channel, SELF_BLOCK_REF).as_deref(),
            Some("msg-progress-2")
        );

        forget_channel_block(channel, "msg-progress-2");
        assert_eq!(resolve_known_block_id(channel, SELF_BLOCK_REF), None);

        // A block recorded with execution_id=None must never leak into a subsequent execution.
        set_final_reference(None);
        remember_own_channel_block(channel, None, "msg-unscoped", None);
        assert_eq!(
            resolve_known_block_id(channel, SELF_BLOCK_REF).as_deref(),
            Some("msg-unscoped")
        );
        set_final_reference(Some((channel.into(), "exec-3".into())));
        assert_eq!(resolve_known_block_id(channel, SELF_BLOCK_REF), None);
        set_final_reference(None);
    }

    #[test]
    fn agent_doc_edits_notify_live_peers_on_final_mentions_or_launch_but_not_silent_progress() {
        assert!(!should_notify_agents_on_edit(false, false, "interim progress"));
        assert!(should_notify_agents_on_edit(false, true, "final collaborative edit"));
        assert!(should_notify_agents_on_edit(false, false, "ping @claude:1 please review"));
        assert!(should_notify_agents_on_edit(true, false, "summon @codex"));
    }

    #[test]
    fn edit_context_without_local_placements_shows_only_later_blocks() {
        let channel = "ch-downstream-test";
        remember_channel_block(channel, "msg-1", Some(1), Some("Initial goal"));
        remember_channel_block(channel, "xmatrix-summon:msg-1", Some(2), Some("@agent"));
        remember_channel_block(channel, "msg-2", Some(3), Some("Plan A\nwith details"));
        remember_channel_block(channel, "msg-3", Some(4), Some("Schedule depends on Plan A"));

        let downstream = edit_context_blocks(channel, "msg-1", 12);
        assert_eq!(downstream.len(), 2);
        assert_eq!(downstream[0].message_id, "msg-2");
        assert_eq!(downstream[0].sequence, Some(3));
        assert_eq!(downstream[0].preview, "Plan A with details");
        assert_eq!(downstream[1].message_id, "msg-3");
        assert_eq!(downstream[1].sequence, Some(4));

        assert!(edit_context_blocks(channel, "msg-3", 12).is_empty());
        assert!(edit_context_blocks(channel, "unknown", 12).is_empty());
    }
}
