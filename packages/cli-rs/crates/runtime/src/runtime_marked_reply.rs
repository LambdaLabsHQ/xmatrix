//! Commits closed Agent replies (`⟦doc …⟧ … ⟦/doc⟧`) to a Channel document.
//!
//! The message is the one `xmatrix send` would send from inside the Run
//! (`xmatrix_cli_channel::send_marked_reply`): mentions start no one unless
//! the marker carries `launch`, `channel:<id>` routes to another Channel, and
//! `attach:<path>` uploads local files. Replies go one at a time, in the order
//! they closed, and a turn's end waits for them ([`settle`]), as it would for
//! a send the Agent ran. What did not go through is never dropped silently:
//! watchers are told a local reply was given up, and the Agent hears why as
//! its conversation's next turn, the way it hears what did not reach a page.

use std::collections::{HashMap, HashSet, VecDeque};
use std::path::PathBuf;
use std::sync::{Arc, LazyLock, Mutex};
use std::time::Duration;

use tokio::sync::{mpsc, oneshot};
use xmatrix_cli_channel::{
    EditMessageOptions, MarkedControl, MarkedQuestionReceipt, MarkedReply, MoveTarget,
    ReplyAuthor, edit_marked_reply_with_options, execute_marked_control_with_version,
    fetch_document_section_snapshot, resolve_channel_sequence, send_marked_question,
    send_marked_reply,
};
use xmatrix_cli_core::agent_instance_connection::{
    AgentInstanceConnectionClient, BlockStreamCloseError, BlockStreamCloseRequest,
};
use xmatrix_cli_core::page_co_write::{PageWritePart, page_write_parts};
use xmatrix_cli_core::protocol::{BLOCK_STREAM_V1_CAPABILITY, BlockStreamMode, SerializedAgent};

use crate::MutexExt;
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

/// The only write cursor for an execution. A closed block is addressable
/// immediately. FIFO settlement keeps the last accepted write and every
/// outstanding write, so refusing B cannot detach an earlier A.
#[derive(Clone, Debug, Default)]
pub(crate) struct TurnWrites {
    pub(crate) execution_id: Option<String>,
    writes: Arc<Mutex<VecDeque<TurnWrite>>>,
}

impl PartialEq for TurnWrites {
    fn eq(&self, other: &Self) -> bool {
        Arc::ptr_eq(&self.writes, &other.writes)
    }
}
impl Eq for TurnWrites {}

#[derive(Debug)]
struct TurnWrite {
    draft_id: String,
    block_id: String,
    progress_bytes: Option<usize>,
    pending: bool,
}

impl TurnWrites {
    pub(crate) fn target(&self) -> Option<String> {
        self.writes.lock_unpoisoned().back().map(|write| write.block_id.clone())
    }

    pub(crate) fn pending(&self, id: &str) -> bool {
        self.writes.lock_unpoisoned().iter().any(|write| write.pending && write.block_id == id)
    }

    pub(crate) fn progress(&self, attrs: &SayAttrs) -> Option<(String, usize)> {
        if !attrs_eligible_for_progress_coalesce(attrs) {
            return None;
        }
        let writes = self.writes.lock_unpoisoned();
        let write = writes.back()?;
        Some((write.block_id.clone(), write.progress_bytes?))
    }

    pub(crate) fn stage(&self, draft_id: &str, block_id: &str, progress_bytes: Option<usize>) {
        self.writes.lock_unpoisoned().push_back(TurnWrite {
            draft_id: draft_id.into(), block_id: block_id.into(), progress_bytes, pending: true,
        });
    }

    fn confirm(&self, draft_id: &str, id: &str, bytes: usize) {
        let mut writes = self.writes.lock_unpoisoned();
        if let Some(index) = writes.iter().position(|write| write.draft_id == draft_id) {
            writes.drain(..index);
            let committed = &mut writes[0];
            committed.pending = false;
            id.clone_into(&mut committed.block_id);
            if committed.progress_bytes.is_some() {
                committed.progress_bytes = Some(bytes);
            }
        }
    }

    fn settle(&self, draft_id: &str) {
        let mut writes = self.writes.lock_unpoisoned();
        let Some(index) = writes.iter().position(|w| w.pending && w.draft_id == draft_id) else {
            return;
        };
        // A refused create invalidates every dependent cursor entry immediately.
        // The closed jobs keep their own immutable targets and never redirect.
        if writes.remove(index).is_some_and(|w| w.block_id == draft_id) {
            writes.retain(|w| w.block_id != draft_id);
        }
    }

    fn confirm_new_progress(&self, draft_id: &str, bytes: usize) {
        // The missing block and its pending appends were evicted together.
        // FIFO delivery means every other pending draft is newer than this POST.
        let mut writes = self.writes.lock_unpoisoned();
        writes.retain(|w| w.pending && w.draft_id != draft_id);
        writes.push_front(TurnWrite {
            draft_id: draft_id.into(),
            block_id: draft_id.into(),
            progress_bytes: Some(bytes),
            pending: false,
        });
    }

    fn forget(&self, id: &str) {
        self.writes.lock_unpoisoned().retain(|write| write.block_id != id);
    }
}

struct Outgoing {
    relay: Arc<AgentInstanceConnectionClient>,
    agent: SerializedAgent,
    channel_id: String,
    reply: ClosedReply,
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

/// The Channel and execution named by the current Run's prompt.
type ActiveTurn = Option<(String, TurnWrites)>;

fn with_active_turn<R>(access: impl FnOnce(&mut ActiveTurn) -> R) -> R {
    #[cfg(not(test))]
    {
        static ACTIVE_TURN: Mutex<ActiveTurn> = Mutex::new(None);
        access(&mut ACTIVE_TURN.lock_unpoisoned())
    }
    #[cfg(test)]
    {
        // Each libtest thread runs an independent CLI fixture. Current-thread
        // Tokio tests share its slot with their tasks. A different fixture's
        // tracker can persist or finish a turn during any HTTP await here.
        thread_local! {
            static ACTIVE_TURN: Mutex<ActiveTurn> = const { Mutex::new(None) };
        }
        ACTIVE_TURN.with(|turn| access(&mut turn.lock_unpoisoned()))
    }
}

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

#[derive(Default)]
struct ChannelBlockIndex {
    seq_to_id: HashMap<u64, String>,
    bodies: HashMap<String, String>,
    versions: HashMap<String, u64>,
    tombstoned: HashSet<String>,
    // FIFO eviction only. Placement and authorship come from the Hub.
    order: VecDeque<String>,
    tombstone_order: VecDeque<String>,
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

/// Cache legacy sequence aliases and the last body for progress appends.
/// Explicit patch hunks always read their base from the document.
pub(crate) fn remember_channel_block(
    channel_id: &str,
    message_id: &str,
    sequence: Option<u64>,
    body: Option<&str>,
) {
    remember_channel_block_versioned(channel_id, message_id, sequence, body, None);
}

/// Version-monotonic & tombstone-safe block index update (`D5-05`).
pub(crate) fn remember_channel_block_versioned(
    channel_id: &str,
    message_id: &str,
    sequence: Option<u64>,
    body: Option<&str>,
    entity_version: Option<u64>,
) {
    let incoming_version = entity_version.filter(|&v| v >= 1);
    with_channel_block(channel_id, message_id, |entry| {
        if entry.tombstoned.contains(message_id) {
            return;
        }
        if let (Some(incoming), Some(&held)) = (incoming_version, entry.versions.get(message_id))
            && incoming < held
        {
            return;
        }
        if let Some(version) = incoming_version {
            entry
                .versions
                .entry(message_id.to_string())
                .and_modify(|held| *held = (*held).max(version))
                .or_insert(version);
        }
        if let Some(seq) = sequence {
            entry.seq_to_id.insert(seq, message_id.to_string());
        }
        if let Some(body) = body {
            let is_new = entry.bodies.insert(message_id.into(), body.into()).is_none();
            if is_new {
                entry.order.push_back(message_id.to_string());
                while entry.order.len() > MAX_INDEXED_BLOCKS_PER_CHANNEL {
                    if let Some(evicted) = entry.order.pop_front() {
                        entry.bodies.remove(&evicted);
                        entry.versions.remove(&evicted);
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
        tombstone_channel_block(key, &message.message_id, message.entity_version);
    } else {
        remember_channel_block_versioned(
            key,
            &message.message_id,
            message.sequence,
            Some(&message.body),
            message.entity_version,
        );
    }
}

fn tombstone_channel_block(channel_id: &str, id: &str, entity_version: Option<u64>) {
    if let Some(turn) = active_turn(channel_id) {
        turn.forget(id);
    }
    with_channel_block(channel_id, id, |entry| {
        entry.bodies.remove(id);
        entry.order.retain(|key| key != id);
        entry.seq_to_id.retain(|_, value| value != id);
        if let Some(version) = entity_version.filter(|&v| v >= 1) {
            entry
                .versions
                .entry(id.to_string())
                .and_modify(|held| *held = (*held).max(version))
                .or_insert(version);
        }
        if entry.tombstoned.insert(id.to_string()) {
            entry.tombstone_order.push_back(id.to_string());
            while entry.tombstone_order.len() > MAX_INDEXED_BLOCKS_PER_CHANNEL {
                if let Some(evicted) = entry.tombstone_order.pop_front() {
                    entry.tombstoned.remove(&evicted);
                    entry.versions.remove(&evicted);
                }
            }
        }
    });
}

#[cfg(test)]
fn forget_channel_block(channel_id: &str, id: &str) {
    tombstone_channel_block(channel_id, id, None);
}

fn forget_cached_block(channel_id: &str, id: &str) {
    let mut index = locked(&BLOCK_INDEX);
    if let Some(entry) = index.get_mut(channel_id) {
        if entry.bodies.remove(id).is_some() {
            entry.order.retain(|key| key != id);
        }
        entry.seq_to_id.retain(|_, value| value != id);
    }
}

/// Resolves `#<seq>` or `self` to its known `messageId` in `channel_id`, or
/// returns ordinary identifiers unchanged. Returns `None` when `#<seq>` or
/// `self` is unknown for the active execution.
pub(crate) fn resolve_known_block_id(channel_id: &str, raw_ref: &str) -> Option<String> {
    if raw_ref == SELF_BLOCK_REF {
        return active_turn(channel_id)?.target();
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

#[cfg(test)]
pub(crate) fn known_block_body(channel_id: &str, message_id: &str) -> Option<String> {
    locked(&BLOCK_INDEX)
        .get(channel_id)
        .and_then(|entry| entry.bodies.get(message_id).cloned())
}

pub(crate) fn known_block_version(channel_id: &str, message_id: &str) -> Option<u64> {
    locked(&BLOCK_INDEX)
        .get(channel_id)
        .and_then(|entry| entry.versions.get(message_id).copied())
}

pub(crate) fn known_block_snapshot(channel_id: &str, message_id: &str) -> Option<(String, Option<u64>)> {
    let index = locked(&BLOCK_INDEX);
    let entry = index.get(channel_id)?;
    let body = entry.bodies.get(message_id)?.clone();
    let version = entry.versions.get(message_id).copied();
    Some((body, version))
}

pub(crate) fn known_block_sequence(channel_id: &str, message_id: &str) -> Option<u64> {
    locked(&BLOCK_INDEX).get(channel_id).and_then(|entry| {
        entry
            .seq_to_id
            .iter()
            .find_map(|(seq, id)| (id == message_id).then_some(*seq))
    })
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

fn resolve_control_refs(
    channel_id: &str,
    control: &MarkedControl,
    original_target: Option<&str>,
) -> Result<MarkedControl, String> {
    let resolve = |channel: &str, raw: &str| {
        if raw == SELF_BLOCK_REF {
            original_target.filter(|_| channel == channel_id).map(str::to_owned)
                .ok_or_else(|| "No living block was available for this control.".to_string())
        } else {
            resolve_block_ref(channel, raw)
        }
    };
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
                Some(id) => Some(resolve(target_channel, id)?),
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
                comment_id: resolve(target_channel, comment_id)?,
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
                comment_id: resolve(target_channel, comment_id)?,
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
                comment_id: resolve(target_channel, comment_id)?,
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
                message_id: resolve(target_channel, message_id)?,
                channel: channel.clone(),
                permanent: *permanent,
            })
        }
        MarkedControl::MoveMessage { message_id, target } => {
            let resolved_id = resolve(channel_id, message_id)?;
            let resolved_target = match target {
                MoveTarget::After(anchor) => {
                    MoveTarget::After(resolve(channel_id, anchor)?)
                }
                MoveTarget::Under(anchor) => {
                    MoveTarget::Under(resolve(channel_id, anchor)?)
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
                message_id: resolve(target_channel, message_id)?,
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
                Some(anchor) => Some(resolve(target_channel, anchor)?),
                None if after.is_none() => resolve(target_channel, "self").ok(),
                None => None,
            };
            let resolved_after = match after.as_deref() {
                Some(anchor) => Some(resolve(target_channel, anchor)?),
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
    with_active_turn(|active| {
        if let Some((channel, execution)) = reference {
            if active.as_ref().is_some_and(|(id, turn)| {
                *id == channel && turn.execution_id.as_ref() == Some(&execution)
            }) {
                return;
            }
            *active = Some((channel, TurnWrites { execution_id: Some(execution), ..Default::default() }));
        } else {
            *active = None;
        }
    });
}

pub(crate) fn active_turn(channel_id: &str) -> Option<TurnWrites> {
    with_active_turn(|active| {
        active.as_ref()
            .filter(|(channel, _)| channel == channel_id)
            .map(|(_, turn)| turn.clone())
    })
}

fn final_reference(channel_id: &str) -> Option<String> {
    active_turn(channel_id)?.execution_id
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

pub(crate) fn progress_size(attrs: &SayAttrs, prior: Option<usize>, body: &str) -> Option<usize> {
    if !attrs_eligible_for_progress_coalesce(attrs) || contains_wake_mention(body) {
        return None;
    }
    let size = prior.map_or(body.len(), |bytes| bytes + 2 + body.len());
    Some(if size <= MAX_COALESCED_BODY_BYTES { size } else { body.len() })
}

/// Whether `body` contains an operational `@mention` outside code spans,
/// fenced code blocks, and blockquotes that may notify or wake someone.
/// Backed by `xmatrix_cli_core::message_interaction::mention_boundaries_ok`
/// so CJK scripts, markdown emphasis wrappers, and close boundaries match
/// `message-interaction-grammar.json`.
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
        let chars: Vec<(usize, char)> = raw_line.char_indices().collect();
        let mut i = 0;
        let mut inline_ticks: Option<usize> = None;
        while i < chars.len() {
            if chars[i].1 == '`' {
                let start = i;
                while i < chars.len() && chars[i].1 == '`' {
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
            if inline_ticks.is_none() && (chars[i].1 == '@' || chars[i].1 == '＠') {
                let at_byte = chars[i].0;
                let mut end = i + 1;
                let target_ok = chars
                    .get(end)
                    .is_some_and(|(_, next)| next.is_alphanumeric() || *next == '_');
                if target_ok {
                    while let Some(&(_, ch)) = chars.get(end) {
                        if ch.is_alphanumeric()
                            || matches!(ch, '_' | '-')
                            || (ch == ':'
                                && chars.get(end + 1).is_some_and(|(_, next)| {
                                    next.is_alphanumeric() || *next == '_'
                                }))
                        {
                            end += 1;
                        } else {
                            break;
                        }
                    }
                    let tail_byte = chars
                        .get(end)
                        .map_or(raw_line.len(), |&(byte_idx, _)| byte_idx);
                    if xmatrix_cli_core::message_interaction::mention_boundaries_ok(
                        &raw_line[..at_byte],
                        &raw_line[tail_byte..],
                    ) {
                        return true;
                    }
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
        || ["404", "410"].iter().any(|status| {
            lower.starts_with(status)
                || lower.contains(&format!("http {status}"))
                || lower.contains(&format!("status {status}"))
                || lower.contains(&format!("({status})"))
        })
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
                Job::Send(send) => deliver(*send).await,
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
                    let block_ref = target_block_id;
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
                let execution_id = reply.targets_channel(channel_id)
                    .then(|| reply.turn.execution_id.clone()).flatten();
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

/// Remind the Agent at most once per execution reference if a turn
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
        "[Reply] Your turn completed with no Channel document block (`⟦doc …⟧`), so nothing reached people in the Channel. Plain text outside `⟦doc <target> …⟧ … ⟦/doc⟧` stays local, and `⟦status⟧` is cursor-only. Send your concrete status or result now inside `⟦doc edit:self final⟧ … ⟦/doc⟧` (or `⟦doc under:#seq final⟧ … ⟦/doc⟧`; if you intentionally stayed silent, do nothing).".into(),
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

async fn resolve_block_ref_with_refresh(
    relay: &AgentInstanceConnectionClient,
    channel_id: &str,
    raw_ref: &str,
) -> Result<String, String> {
    match resolve_block_ref(channel_id, raw_ref) {
        Ok(id) => Ok(id),
        Err(first_err) if raw_ref.trim().starts_with('#') => {
            let Ok(sequence) = raw_ref.trim()[1..].parse::<u64>() else {
                return Err(first_err);
            };
            let id = with_auth_refresh_retry(relay, AUTH_REFRESH_WAIT, |hub_url, token| async move {
                resolve_channel_sequence(&hub_url, &token, channel_id, sequence)
                    .await
                    .map_err(|error| error.to_string())
            }).await?.ok_or(first_err)?;
            remember_channel_block(channel_id, &id, Some(sequence), None);
            Ok(id)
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

async fn deliver(send: Outgoing) {
    let turn = send.reply.turn.clone();
    let draft_id = send.reply.reply.message_id.clone();
    send_reply(send).await;
    turn.settle(&draft_id);
}

async fn send_reply(send: Outgoing) {
    let Outgoing {
        relay,
        agent,
        channel_id,
        reply,
        final_for,
    } = send;
    // A refusal belongs to the execution that closed this write, even if a
    // new turn has since opened the same passage.
    let forget_target = |channel: &str, id: &str| {
        if channel == channel_id {
            reply.turn.forget(id);
        }
        forget_cached_block(channel, id);
    };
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
                let resolved_control = match resolve_control_refs(&channel_id, other, reply.target_block_id.as_deref()) {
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
                        if let Ok(messages) = with_auth_refresh_retry(&relay, AUTH_REFRESH_WAIT, |url, token| async move {
                            xmatrix_cli_channel::fetch_recent_channel_messages(&url, &token, control_channel, 200)
                                .await.map_err(|error| error.to_string())
                        }).await {
                            for message in messages {
                                remember_history_block(control_channel, &message);
                            }
                        }
                        match resolve_control_refs(&channel_id, other, reply.target_block_id.as_deref()) {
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
                let expected_control_version = match &resolved_control {
                    MarkedControl::MoveMessage { message_id, .. } => {
                        known_block_version(&channel_id, message_id)
                    }
                    MarkedControl::DeleteMessage {
                        message_id,
                        channel,
                        ..
                    } => {
                        let target = channel.as_deref().unwrap_or(&channel_id);
                        known_block_version(target, message_id)
                    }
                    _ => None,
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
                        execute_marked_control_with_version(
                            &hub_url,
                            &token,
                            channel_id,
                            author,
                            resolved_control,
                            body,
                            final_for,
                            expected_control_version,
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
                            tombstone_channel_block(target, message_id, expected_control_version);
                            forget_target(target, message_id);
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
    if target_channel != channel_id
        && reply.edit.as_deref().or(reply.patch.as_deref()) == Some(SELF_BLOCK_REF)
    {
        notify_refusal(&relay, &channel_id, SELF_BLOCK_REF, "Use a concrete block ID for another Channel.");
        return;
    }
    let rendered_body = message_body(&reply.body);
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
            read_through_sequence: None,
        };
        match relay.close_block_stream(close_req).await {
            Ok(outcome) => {
                let committed_body = outcome.body.as_deref().unwrap_or(&rendered_body);
                remember_channel_block_versioned(
                    &channel_id,
                    &bs.block_id,
                    outcome.sequence,
                    Some(committed_body),
                    outcome.entity_version,
                );
                reply.turn.confirm(&reply.reply.message_id, &bs.block_id, committed_body.len());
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
                    forget_target(&channel_id, &bs.block_id);
                } else {
                    if bs.mode != BlockStreamMode::Create && is_missing_or_uneditable(&error) {
                        forget_target(&channel_id, &bs.block_id);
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
    let target = reply.target_block_id.as_deref();
    let patch = reply.patch.is_some();
    let resolved_target = match resolve_optional_block_ref_with_refresh(&relay, target_channel, target).await {
        Ok(id) => id,
        Err(reason) => {
            abandon_streamed_preview(&relay, &channel_id, local_streamed, &reply);
            notify_refusal(&relay, &channel_id, target.unwrap_or(SELF_BLOCK_REF), &reason);
            return;
        }
    };
    let append = reply.edit.is_none() && !patch && resolved_target.is_some();
    // Pin the hunk and its eventual quote to the same authorized snapshot.
    // A failed refresh must not reuse a body from an earlier execution.
    let (base, expected_entity_version) = if patch && let Some(id) = resolved_target.as_deref() {
        match with_auth_refresh_retry(&relay, AUTH_REFRESH_WAIT, |hub_url, token| async move {
            fetch_document_section_snapshot(&hub_url, &token, target_channel, id).await
        }).await {
            Ok(snapshot) => (Some(snapshot.body), snapshot.entity_version),
            Err(reason) => {
                if is_missing_or_uneditable(&reason) {
                    forget_target(target_channel, id);
                }
                notify_refusal(&relay, &channel_id, id, &reason);
                return;
            }
        }
    } else if append {
        match resolved_target
            .as_deref()
            .and_then(|id| known_block_snapshot(target_channel, id))
        {
            Some((body, version)) => (Some(body), version),
            None => (None, None),
        }
    } else {
        (
            None,
            resolved_target
                .as_deref()
                .and_then(|id| known_block_version(target_channel, id)),
        )
    };
    let prepared = if patch {
        let Some(id) = resolved_target.as_deref() else {
            notify_refusal(&relay, &channel_id, SELF_BLOCK_REF, "No living block exists yet for this turn.");
            return;
        };
        let Some(current) = base.as_deref() else {
            notify_refusal(&relay, &channel_id, id, "Current text for this block is unavailable. Reread history before patching.");
            return;
        };
        match apply_doc_patch(current, &rendered_body) {
            Ok(body) => Some(body),
            Err(reason) => {
                notify_refusal(&relay, &channel_id, id, &reason);
                return;
            }
        }
    } else if append {
        base.as_ref().map(|body| format!("{body}\n\n{rendered_body}"))
            .filter(|body| body.len() <= MAX_COALESCED_BODY_BYTES)
    } else {
        None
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
    let edit = if let Some(id) = resolved_target.as_deref().filter(|_| !append || prepared.is_some()) {
        let body = prepared.as_deref().unwrap_or(&rendered_body);
        let options = EditMessageOptions {
            base_body: base.as_deref(),
            expected_entity_version,
        };
        let result = with_auth_refresh_retry(&relay, AUTH_REFRESH_WAIT, |hub_url, token| async move {
            edit_marked_reply_with_options(&hub_url, &token, target_channel, id, body, options)
                .await
                .map(|outcome| (None, outcome.body, outcome.sequence))
        }).await;
        if result.as_ref().is_err_and(|reason| is_missing_or_uneditable(reason)) {
            forget_target(target_channel, id);
            // Only an automatic progress append may become an independent
            // create. Explicit edits and patches must fail on their bound ID.
            (!append).then_some((id, body, result))
        } else {
            Some((id, body, result))
        }
    } else {
        None
    };
    let editing = edit.is_some();
    let (delivered_id, effective_body, sent) = if let Some(edit) = edit {
        edit
    } else {
        let attachment_paths: Vec<PathBuf> = reply.attachments.iter().map(PathBuf::from).collect();
        let body = rendered_body.as_str();
        let result = with_auth_refresh_retry(&relay, AUTH_REFRESH_WAIT, |hub_url, token| {
            let attachment_paths = &attachment_paths;
            let reply = &reply;
            let agent = &agent;
            let final_for = final_for.as_deref();
            let reply_to = resolved_reply_to.as_deref();
            let after = resolved_after.as_deref();
            let under = resolved_under.as_deref();
            async move {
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
                        body,
                        reply_to,
                        after,
                        under,
                        final_for,
                        launch: reply.launch,
                        wait: reply.wait,
                        attachments: attachment_paths,
                    },
                )
                .await
                .map(|receipt| (receipt.notice, None, receipt.sequence))
            }
        }).await;
        (reply.reply.message_id.as_str(), body, result)
    };
    match sent {
        Ok((notice, merged_body, committed_seq)) => {
            let committed_body = merged_body.as_deref().unwrap_or(effective_body);
            remember_channel_block(
                target_channel,
                delivered_id,
                committed_seq,
                Some(committed_body),
            );
            if append && !editing {
                reply.turn.confirm_new_progress(delivered_id, committed_body.len());
                abandon_streamed_preview(&relay, &channel_id, local_streamed, &reply);
            } else {
                reply.turn.confirm(&reply.reply.message_id, delivered_id, committed_body.len());
            }
            if editing && local_streamed {
                crate::runtime_live_output::reply_abandoned(&relay, &channel_id, &reply.reply);
            }
            self::sent(&channel_id, delivered_id, committed_seq, effective_body);
            if let Some(notice) = notice {
                notify(&relay, &channel_id, format!("[Reply] {notice}"));
            }
        }
        Err(reason) => {
            abandon_streamed_preview(&relay, &channel_id, local_streamed, &reply);
            notify_refusal(&relay, &channel_id, delivered_id, &reason);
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
        assert!(!is_missing_or_uneditable("timeout on /messages/a404-4102"));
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

    #[tokio::test]
    async fn independent_runtime_fixtures_cannot_clear_a_pending_reply() {
        let channel = "pending-progress";
        set_final_reference(Some((channel.into(), "original".into())));
        let turn = active_turn(channel).unwrap();
        turn.stage("draft", "target", None);

        std::thread::spawn(|| {
            let tracker = crate::AgentRuntimeStateTracker::new("other-fixture");
            let mut other = tracker.begin_turn(Some("other-channel"), None);
            other.finish_as("completed");
        }).join().unwrap();

        let pending = tokio::spawn(async move { active_turn(channel) }).await.unwrap();
        assert_eq!(pending, Some(turn));
        assert_eq!(resolve_known_block_id(channel, SELF_BLOCK_REF).as_deref(), Some("target"));
        set_final_reference(None);
    }

    #[tokio::test]
    async fn progress_coalescing_excludes_targeted_and_mention_replies_and_suppresses_live_bubble() {
        let channel = "coalesce-eligibility-channel";
        let exec_id = "11111111-1111-4111-8111-111111111111";
        set_final_reference(Some((channel.into(), exec_id.into())));
        let turn = active_turn(channel).unwrap();
        turn.stage("create", "prog-1", Some(6));
        turn.confirm("create", "prog-1", 6);
        assert_eq!(turn.progress(&SayAttrs::default()), Some(("prog-1".into(), 6)));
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
            assert_eq!(turn.progress(&excluded), None);
        }

        // Reporter skips streaming a duplicate bubble when coalescing onto `prog-1`.
        let mut reporter = crate::runtime_live_output::Reporter::new(channel);
        let ends = reporter.text("⟦say⟧Step 2⟦/say⟧");
        assert_eq!(ends.len(), 1);
        match &ends[0] {
            ReplyEnd::Closed(closed) => {
                assert!(!closed.streamed, "coalesced progress draft must not stream a duplicate bubble");
                assert_eq!(closed.target_block_id.as_deref(), Some("prog-1"));
            }
            other => panic!("expected closed reply, got {other:?}"),
        }

        // Switching to a new execution clears the prior progress block.
        set_final_reference(Some((
            channel.into(),
            "22222222-2222-4222-8222-222222222222".into(),
        )));
        assert_eq!(active_turn(channel).unwrap().progress(&SayAttrs::default()), None);
        set_final_reference(None);
    }

    async fn spawn_mock_document_hub(
        expected_requests: usize,
        channel_id: &'static str,
        missing_at: Option<usize>,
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
            let mut blocks = HashMap::<String, String>::new();
            for index in 0..expected_requests {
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
                let missing = Some(index) == missing_at;
                let status = if missing { "404 Not Found" } else { "200 OK" };
                let resp_body = if missing {
                    serde_json::json!({ "error": "Message not found" }).to_string()
                } else if method == "POST" && path.ends_with("/document/append") {
                    let id = json_body["opId"].as_str().unwrap();
                    let text = json_body["insertText"].as_str().unwrap();
                    assert!(blocks.insert(id.into(), text.into()).is_none());
                    serde_json::json!({
                        "message": { "messageId": id, "channelId": channel_id, "sequence": blocks.len() }
                    }).to_string()
                } else if method == "GET" {
                    let id = path.split_once("?anchorBlockId=").unwrap().1.split('&').next().unwrap();
                    assert_eq!(path, format!("/api/channels/{channel_id}/document?anchorBlockId={id}&focusBlockId={id}"));
                    let body = &blocks[id];
                    serde_json::json!({"ok": true, "document": {
                        "channelId": channel_id, "text": body,
                        "blocks": [{"blockId": id, "start": 0, "end": body.encode_utf16().count()}]
                    }}).to_string()
                } else {
                    assert_eq!(method, "POST");
                    assert_eq!(path, format!("/api/channels/{channel_id}/document/patch"));
                    assert_eq!(json_body["wholeBlock"], true);
                    let range = &json_body["range"];
                    let id = range["anchor"]["blockId"].as_str().unwrap();
                    assert_eq!(range["focus"]["blockId"], id);
                    let body = blocks.get_mut(id).unwrap();
                    assert_eq!(range["quote"], body.as_str());
                    assert_eq!(range["anchor"]["charOffset"], 0);
                    assert_eq!(range["focus"]["charOffset"], body.encode_utf16().count());
                    *body = json_body["text"].as_str().unwrap().into();
                    serde_json::json!({"ok": true, "updatedBlocks": [{"blockId":id,"body":body}]}).to_string()
                };
                let response = format!(
                    "HTTP/1.1 {status}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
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
        replies: impl IntoIterator<Item = ClosedReply>,
    ) {
        for reply in replies {
            deliver(Outgoing {
                relay: relay.clone(),
                agent: agent.clone(),
                channel_id: channel.into(),
                reply,
                final_for: None,
            })
            .await;
        }
    }

    #[test]
    fn live_edit_keeps_queued_targets_distinct_when_a_later_create_is_refused() {
        let mut reporter = crate::runtime_live_output::Reporter::new("separate-creates");
        let a = parse_single_closed(&mut reporter, "⟦doc under:one⟧A⟦/doc⟧");
        let edit_a = parse_single_closed(&mut reporter, "⟦doc edit:self⟧A2⟦/doc⟧");
        let b = parse_single_closed(&mut reporter, "⟦doc under:two⟧B⟦/doc⟧");
        let edit_b = parse_single_closed(&mut reporter, "⟦doc patch:self⟧B2⟦/doc⟧");
        let id = a.reply.message_id.as_str();
        a.turn.confirm(id, id, 1);
        edit_a.turn.confirm(&edit_a.reply.message_id, id, 2);
        assert_eq!(edit_a.target_block_id.as_deref(), Some(id));
        b.turn.settle(&b.reply.message_id);
        // The next write opens before the already bound patch on B drains.
        assert_eq!(edit_b.target_block_id, Some(b.reply.message_id));
        let next = parse_single_closed(&mut reporter, "⟦doc edit:self⟧A3⟦/doc⟧");
        assert_eq!(next.target_block_id.as_deref(), Some(id));
        edit_b.turn.settle(&edit_b.reply.message_id);
        assert_eq!(next.turn.target().as_deref(), Some(id));
    }

    #[tokio::test]
    async fn live_edit_fallback_keeps_the_original_target_after_turn_teardown() {
        let channel = "82333333-3333-4333-8333-333333333333";
        let (relay, requests, server) = spawn_mock_document_hub(5, channel, None).await;
        let agent = mock_serialized_agent("fallback:1");
        let mut reporter = crate::runtime_live_output::Reporter::new(channel);
        reporter.set_use_block_stream(true);
        let first = parse_single_closed(&mut reporter, "⟦doc under:q⟧Partial⟦/doc⟧");
        let id = first.reply.message_id.clone();
        let revision = parse_single_closed(&mut reporter, "⟦doc edit:self⟧完成😀⟦/doc⟧");
        let patch = parse_single_closed(
            &mut reporter, "⟦doc patch:self final⟧\n<<<\n完成😀\n===\nRevised\n>>>\n⟦/doc⟧",
        );
        reporter.turn_ended();
        // No stream transport and no active execution when the queue drains.
        deliver_test_replies(&relay, &agent, channel, [first, revision, patch]).await;
        server.await.unwrap();
        let requests = requests.lock().unwrap();
        assert_eq!(requests.len(), 5);
        assert!(requests[0].1.ends_with("/document/append"));
        assert_eq!(requests[0].2["underBlockId"], "q");
        assert_eq!(requests[1].0, "GET");
        assert_eq!(requests[2].2["range"]["anchor"]["blockId"], id);
        assert_eq!(requests[2].2["text"], "完成😀");
        assert_eq!(requests[3].1, requests[1].1);
        assert_eq!(requests[4].2["range"]["anchor"]["blockId"], id);
        assert_eq!(requests[4].2["text"], "Revised");
    }

    async fn assert_explicit_write_refused_on_missing_read(channel: &'static str, marker: &str) {
        let (relay, requests, server) = spawn_mock_document_hub(3, channel, Some(1)).await;
        let agent = mock_serialized_agent("unavailable:1");
        let mut reporter = crate::runtime_live_output::Reporter::new(channel);
        let first = parse_single_closed(&mut reporter, "⟦doc append⟧Cached⟦/doc⟧");
        let id = first.reply.message_id.clone();
        let edit = parse_single_closed(&mut reporter, marker);
        let turn = edit.turn.clone();
        deliver_test_replies(&relay, &agent, channel, [first, edit]).await;
        assert!(take_receipts_and_refusal(channel).1);
        assert_eq!(turn.target(), None);
        assert!(known_block_body(channel, &id).is_none());
        let last = parse_single_closed(&mut reporter, "⟦doc append⟧Separate⟦/doc⟧");
        deliver_test_replies(&relay, &agent, channel, [last]).await;
        server.await.unwrap();
        let ops = requests.lock().unwrap();
        assert_eq!(ops.len(), 3);
        assert_eq!(ops[1].0, "GET");
        assert!(ops[1].1.ends_with(&format!("/document?anchorBlockId={id}&focusBlockId={id}")));
        assert_eq!(ops[2].2["insertText"], "Separate");
    }

    #[tokio::test]
    async fn refused_document_read_cannot_patch_from_the_cached_body() {
        assert_explicit_write_refused_on_missing_read(
            "82333333-3333-4333-8333-333333333334",
            "⟦doc patch:self⟧\n<<<\nCached\n===\nUnconfirmed\n>>>\n⟦/doc⟧",
        ).await;
    }

    #[tokio::test]
    async fn progress_replies_append_in_place_and_skip_mentions_and_final() {
        let channel = "99999999-9999-4999-8999-999999999999";
        let exec_id = "33333333-3333-4333-8333-333333333333";
        let (relay, recorded, server) = spawn_mock_document_hub(4, channel, None).await;
        let agent = mock_serialized_agent("chan-coalesce:1");
        set_final_reference(Some((channel.into(), exec_id.into())));

        let mut reporter = crate::runtime_live_output::Reporter::new(channel);
        let r1 = parse_single_closed(&mut reporter, "⟦say⟧Found root cause.⟦/say⟧");
        let first_id = r1.reply.message_id.clone();
        deliver_test_replies(&relay, &agent, channel, [r1]).await;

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
        deliver_test_replies(&relay, &agent, channel, [r2, r3, r4]).await;
        server.await.unwrap();

        let ops = recorded.lock().unwrap();
        assert_eq!(ops.len(), 4, "recorded ops: {ops:?}");
        assert_eq!(ops[0].0, "POST");
        assert_eq!(ops[0].2["insertText"], "Found root cause.");
        assert_eq!(ops[1].2["range"]["anchor"]["blockId"], first_id);
        assert_eq!(
            ops[1].2["text"],
            "Found root cause.\n\nApplied fix and running tests."
        );
        assert_eq!(ops[2].0, "POST");
        assert_eq!(ops[2].2["insertText"], "@claude:7 please verify this edge case.");
        assert_eq!(ops[3].0, "POST");
        assert_eq!(ops[3].2["insertText"], "All checks green.");
        assert_eq!(active_turn(channel).unwrap().progress(&SayAttrs::default()), None);
        set_final_reference(None);
    }

    #[tokio::test]
    async fn live_edit_missing_explicit_target_is_refused_without_posting_a_copy() {
        assert_explicit_write_refused_on_missing_read(
            "99999999-9999-4999-8999-999999999992",
            "⟦doc edit:self⟧Revision⟦/doc⟧",
        ).await;
    }

    #[tokio::test]
    async fn progress_lost_http_target_creates_only_the_new_segment_then_resumes() {
        let channel = "99999999-9999-4999-8999-999999999991";
        let (relay, requests, server) = spawn_mock_document_hub(4, channel, Some(1)).await;
        let agent = mock_serialized_agent("lost-progress:1");
        set_final_reference(Some((channel.into(), "11111111-1111-4111-8111-111111111111".into())));
        let mut reporter = crate::runtime_live_output::Reporter::new(channel);
        let first = parse_single_closed(&mut reporter, "⟦say⟧Deleted⟦/say⟧");
        let second = parse_single_closed(&mut reporter, "⟦say⟧Retained⟦/say⟧");
        let id = second.reply.message_id.clone();
        deliver_test_replies(&relay, &agent, channel, [first, second]).await;
        let next = parse_single_closed(&mut reporter, "⟦say⟧Last⟦/say⟧");
        set_final_reference(None);
        assert_eq!(next.target_block_id.as_deref(), Some(id.as_str()));
        deliver_test_replies(&relay, &agent, channel, [next]).await;
        server.await.unwrap();
        let ops = requests.lock().unwrap();
        assert_eq!(ops.len(), 4);
        assert!(ops[1].1.ends_with("/document/patch"));
        assert_eq!(ops[2].0, "POST");
        assert_eq!(ops[2].2["insertText"], "Retained");
        assert_eq!(ops[3].2["range"]["anchor"]["blockId"], id);
        assert_eq!(ops[3].2["text"], "Retained\n\nLast");
    }

    #[tokio::test]
    async fn progress_overflow_opens_one_new_block_and_continues_appending_to_it() {
        let channel = "88888888-8888-4888-8888-888888888888";
        let exec_id = "44444444-4444-4444-8444-444444444444";
        let (relay, recorded, server) = spawn_mock_document_hub(3, channel, None).await;
        let agent = mock_serialized_agent("chan-overflow:1");
        set_final_reference(Some((channel.into(), exec_id.into())));

        let mut reporter = crate::runtime_live_output::Reporter::new(channel);
        let big = "a".repeat(59 * 1024);
        let seg2 = "b".repeat(3 * 1024);
        let r1 = parse_single_closed(&mut reporter, &format!("⟦say⟧{big}⟦/say⟧"));
        let r2 = parse_single_closed(&mut reporter, &format!("⟦say⟧{seg2}⟦/say⟧"));
        let second_id = r2.reply.message_id.clone();
        let r3 = parse_single_closed(&mut reporter, "⟦say⟧third segment⟦/say⟧");
        deliver_test_replies(&relay, &agent, channel, [r1, r2, r3]).await;
        server.await.unwrap();

        let ops = recorded.lock().unwrap();
        assert_eq!(ops.len(), 3, "recorded ops: {ops:?}");
        assert_eq!(ops[0].0, "POST");
        assert_eq!(ops[1].0, "POST");
        assert_eq!(ops[2].2["range"]["anchor"]["blockId"], second_id);
        assert_eq!(ops[2].2["text"], format!("{seg2}\n\nthird segment"));
        set_final_reference(None);
    }

    #[tokio::test]
    async fn unmarked_turn_recovery_notifies_at_most_once_per_execution() {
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
        active_turn(channel).unwrap().stage("create", "msg-progress-6", None);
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
        let channel = "chan-self-ref-test";
        set_final_reference(Some((channel.into(), "exec-1".into())));

        assert_eq!(resolve_known_block_id(channel, SELF_BLOCK_REF), None);
        assert!(
            resolve_block_ref(channel, SELF_BLOCK_REF)
                .unwrap_err()
                .contains("No living block exists yet")
        );

        active_turn(channel).unwrap().stage("create", "msg-progress-1", None);
        assert_eq!(
            resolve_known_block_id(channel, SELF_BLOCK_REF).as_deref(),
            Some("msg-progress-1")
        );

        // Switching to a new execution resets `self` so a new turn never overwrites an old turn's block.
        set_final_reference(Some((channel.into(), "exec-2".into())));
        assert_eq!(resolve_known_block_id(channel, SELF_BLOCK_REF), None);

        active_turn(channel).unwrap().stage("create", "msg-progress-2", None);
        assert_eq!(
            resolve_known_block_id(channel, SELF_BLOCK_REF).as_deref(),
            Some("msg-progress-2")
        );

        forget_channel_block(channel, "msg-progress-2");
        assert_eq!(resolve_known_block_id(channel, SELF_BLOCK_REF), None);

        set_final_reference(None);
        assert_eq!(resolve_known_block_id(channel, SELF_BLOCK_REF), None);
        set_final_reference(Some((channel.into(), "exec-3".into())));
        assert_eq!(resolve_known_block_id(channel, SELF_BLOCK_REF), None);
        set_final_reference(None);
    }

    #[test]
    fn block_index_versioned_updates_are_monotonic_and_tombstones_never_resurrect() {
        let channel = "chan-monotonic-version-test";
        let block_id = "blk-mono-1";
        remember_channel_block_versioned(channel, block_id, Some(10), Some("v2"), Some(2));
        assert_eq!(
            known_block_snapshot(channel, block_id),
            Some(("v2".to_string(), Some(2)))
        );
        // Stale v1 must not regress cached body or version.
        remember_channel_block_versioned(channel, block_id, Some(10), Some("v1-stale"), Some(1));
        assert_eq!(
            known_block_snapshot(channel, block_id),
            Some(("v2".to_string(), Some(2)))
        );
        // Newer v3 advances monotonically.
        remember_channel_block_versioned(channel, block_id, Some(10), Some("v3"), Some(3));
        assert_eq!(
            known_block_snapshot(channel, block_id),
            Some(("v3".to_string(), Some(3)))
        );
        // Tombstone permanently prevents stale resurrection.
        tombstone_channel_block(channel, block_id, Some(4));
        assert_eq!(known_block_snapshot(channel, block_id), None);
        remember_channel_block_versioned(channel, block_id, Some(10), Some("v4-zombie"), Some(4));
        assert_eq!(known_block_snapshot(channel, block_id), None);
    }

    #[test]
    fn wake_mention_detection_matches_cjk_and_markdown_boundaries() {
        assert!(contains_wake_mention("请@claude:1看一下"));
        assert!(contains_wake_mention("**@claude:1** 请确认"));
        assert!(contains_wake_mention("（@codex:2）继续"));
        assert!(!contains_wake_mention("user@example.com"));
        assert!(!contains_wake_mention("`@claude:1`"));
    }
}
