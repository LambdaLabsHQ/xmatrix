//! What an Instance is doing and writing right now, for the people watching
//! its Channel. Cursor frames are paced while the Hub requests them
//! (`live_output_wanted`). A marked block opens as soon as there is text,
//! independently of cursor demand. Later deltas are paced until close.
//!
//! The harness's text passes through the reply markers (`runtime_say_marker`).
//! Only a marked reply's text is ever sent as text: it becomes a Channel
//! message anyway. Text outside a marker stays local to the Run, so for it,
//! as for thinking and tool calls, a frame says only what the Instance is
//! doing (`thinking`, `writing`, `tool` with the tool's name, `idle`), never
//! the words, the reasoning, or a tool's input or output.
//!
//! Someone who starts watching in the middle of a reply gets a fresh segment
//! that carries the reply so far, and so does a watcher who missed a frame.

use crate::runtime_marked_reply::{SELF_BLOCK_REF, TurnWrites, active_turn, progress_size};
use std::collections::{HashMap, VecDeque};
use std::sync::{Arc, LazyLock, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde_json::Value;
use xmatrix_cli_channel::MarkedControl;
use xmatrix_cli_core::agent_instance_connection::AgentInstanceConnectionClient;
use xmatrix_cli_core::protocol::{
    AgentInstanceClientMessage, BLOCK_STREAM_BODY_MAX_BYTES, BLOCK_STREAM_DELTA_MAX_CHARS,
    BLOCK_STREAM_V1_CAPABILITY,
    BlockStreamMode, BlockStreamPlacement, ChannelActivity, LIVE_OUTPUT_APPEND_MAX_CHARS,
    LIVE_OUTPUT_TOOL_DETAIL_MAX_CHARS, LIVE_OUTPUT_TOOL_DIFF_MAX_CHARS, LiveOutputFrame,
    LiveOutputState, SerializedAgent, WORK_ACTIVITY_MAX_STEPS,
    WORK_ACTIVITY_MAX_TOTAL_DIFF_CHARS, WorkActivityStep, WorkingPresenceInput,
};

use crate::runtime_channel_activity::publish_work_activity;
use crate::runtime_live_output_diff::{
    extract_acp_tool_diff, extract_codex_tool_diff, extract_tool_diff_from_input,
    sanitize_tool_diff, truncate_diff,
};
use crate::runtime_live_sync::{LiveSyncWatchdog, UnmarkedTurnSummary};
use crate::runtime_page_stream_write::locked;
use crate::runtime_say_marker::{SayAttrs, SayEvent, SayParser};

/// Normal cadence for cursor frames and steady-state block deltas.
const FRAME_EVERY: Duration = Duration::from_millis(80);
/// How often a working Instance nobody watches checks whether someone does.
const UNWATCHED_POLL: Duration = Duration::from_millis(250);
/// Coalesce delay before persisting the first durable checkpoint of a work span.
const WORK_CHECKPOINT_FIRST_DELAY: Duration = Duration::from_millis(800);
/// Minimum interval between subsequent durable checkpoints of the same work span.
/// Live viewers receive 80ms WebSocket frames; durable checkpoints are only for
/// refresh/crash recovery and should not amplify PostgreSQL edits and egress.
const WORK_CHECKPOINT_EVERY: Duration = Duration::from_secs(10);
const TOOL_NAME_MAX_CHARS: usize = 80;
/// Upper bound on concurrently tracked active tool calls per Channel turn.
const ACTIVE_TOOLS_MAX: usize = 64;
/// Claude's text and tool starts are reported from its stream as they come
/// (`runtime_claude_stream_io`), ahead of the traces that gather them.
const CLAUDE_SOURCE: &str = "claude_code";

/// One currently executing tool call tracked by optional provider call id so
/// parallel tool completions never flip the cursor prematurely to `Thinking`.
#[derive(Debug, Clone, PartialEq, Eq)]
struct ActiveTool {
    call_id: Option<String>,
    name: Option<String>,
    detail: Option<String>,
    diff: Option<String>,
    started_at_ms: u64,
}

/// A reply as watchers know it: what a later frame about it must name.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct ReplyRef {
    pub(crate) message_id: String,
    pub(crate) reply_to: Option<String>,
    pub(crate) segment_id: String,
}

/// Single-decision placement computed once when a `⟦say …⟧` block opens and
/// shared identically by live streaming frames and the committed HTTP write.
#[derive(Debug, Clone, PartialEq, Eq)]
enum DraftPlacement {
    Edit { block_id: String, mode: &'static str },
    After(String),
    Under(String),
    Append,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum ReplyAnchor<'a> {
    After(&'a str),
    Under(&'a str),
}

impl<'a> ReplyAnchor<'a> {
    pub(crate) fn marker(self) -> (&'static str, &'a str) {
        match self {
            Self::After(id) => ("after", id),
            Self::Under(id) => ("under", id),
        }
    }
}

/// Unified single-writer DO stream opened for this reply (`block_stream_v1`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct ClosedBlockStream {
    pub(crate) block_id: String,
    pub(crate) mode: BlockStreamMode,
}

/// A marked reply whose closing marker came: the message to send.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct ClosedReply {
    pub(crate) reply: ReplyRef,
    pub(crate) after: Option<String>,
    pub(crate) under: Option<String>,
    /// True only when `after:` or `under:` was written explicitly on the `⟦say⟧`
    /// marker (distinct from turn-level default mid-channel anchoring so plain
    /// progress milestones can still coalesce cleanly).
    pub(crate) explicit_placement: bool,
    pub(crate) final_reply: bool,
    pub(crate) launch: bool,
    pub(crate) wait: bool,
    pub(crate) channel: Option<String>,
    pub(crate) attachments: Vec<String>,
    pub(crate) edit: Option<String>,
    pub(crate) patch: Option<String>,
    /// Bound at marker open. Queueing never resolves against the next turn.
    pub(crate) target_block_id: Option<String>,
    pub(crate) turn: TurnWrites,
    pub(crate) control: Option<Box<MarkedControl>>,
    pub(crate) body: String,
    /// Whether live streaming frames were eligible for this draft.
    pub(crate) streamed: bool,
    /// Target block id when live streaming frames streamed an in-place edit.
    pub(crate) streamed_edit: Option<String>,
    /// Present when this draft streamed over unified `block_stream_v1` and should
    /// close via `block_stream_close` instead of HTTP `POST`/`PATCH`.
    pub(crate) block_stream: Option<ClosedBlockStream>,
}

impl ClosedReply {
    /// Whether this reply targets the Run's current Channel.
    pub(crate) fn targets_channel(&self, channel_id: &str) -> bool {
        self.channel
            .as_deref()
            .is_none_or(|channel| channel == channel_id)
    }
}

/// How a marked reply stopped being written.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum ReplyEnd {
    Closed(ClosedReply),
    /// Closed with nothing in it: there is nothing to send.
    Empty,
    /// The turn ended before its closing marker.
    Unclosed,
    /// A `⟦doc …⟧` marker rejected for missing a required target/position parameter.
    Invalid { header: String, reason: String },
}

struct ActiveBlockStream {
    block_id: String,
    mode: BlockStreamMode,
    placement: Option<BlockStreamPlacement>,
    base_body: Option<String>,
    expected_entity_version: Option<u64>,
    opened: bool,
    sent_bytes: usize,
    seq: u64,
    /// Connection generation on which `BlockStreamOpen` was transmitted; a mismatch
    /// after a transient WS reconnect forces a clean reopen with the full accumulated draft.
    ws_generation: u64,
    /// True after a transient WS drop/reconnect reset; reopen sends the full accumulated
    /// prefix (up to `BLOCK_STREAM_BODY_MAX_BYTES`) so viewers never see visible truncation.
    reopening: bool,
}

fn utf8_prefix_max_bytes(text: &str, max_bytes: usize) -> &str {
    if text.len() <= max_bytes {
        return text;
    }
    let mut end = max_bytes;
    while end > 0 && !text.is_char_boundary(end) {
        end -= 1;
    }
    &text[..end]
}

impl ActiveBlockStream {
    /// First text, registration during a draft, retry and close must all agree
    /// on the exact UTF-8 prefix consumed by the opening frame.
    fn open_frame(&mut self, channel_id: &str, text: &str) -> Option<AgentInstanceClientMessage> {
        if self.opened || text.is_empty() {
            return None;
        }
        let initial = if self.reopening {
            utf8_prefix_max_bytes(text, BLOCK_STREAM_BODY_MAX_BYTES)
        } else {
            piece_max_utf16(text, BLOCK_STREAM_DELTA_MAX_CHARS)
        };
        self.sent_bytes = initial.len();
        self.opened = true;
        self.reopening = false;
        Some(AgentInstanceClientMessage::BlockStreamOpen {
            request_id: None,
            channel_id: channel_id.to_string(),
            block_id: self.block_id.clone(),
            mode: self.mode,
            placement: self.placement.clone(),
            initial_text: Some(initial.to_string()),
            base_body: self.base_body.clone(),
            expected_entity_version: self.expected_entity_version,
        })
    }

    fn next_delta_frame(
        &mut self,
        channel_id: &str,
        text: &str,
    ) -> Option<AgentInstanceClientMessage> {
        if self.sent_bytes >= text.len() || !text.is_char_boundary(self.sent_bytes) {
            return None;
        }
        let chunk = piece_max_utf16(&text[self.sent_bytes..], BLOCK_STREAM_DELTA_MAX_CHARS);
        if chunk.is_empty() {
            return None;
        }
        self.sent_bytes += chunk.len();
        self.seq += 1;
        Some(AgentInstanceClientMessage::BlockStreamDelta {
            channel_id: channel_id.to_string(),
            block_id: self.block_id.clone(),
            seq: self.seq,
            append: chunk.to_string(),
        })
    }
}

struct Draft {
    message_id: String,
    attrs: SayAttrs,
    target_block_id: Option<String>,
    progress_bytes: Option<usize>,
    /// The reply so far, without the whitespace it began with.
    text: String,
    /// Single resolved placement used by both live streaming and final commit.
    placement: DraftPlacement,
    /// Whether live preview frames stream as a new reply row (`reply_message_id`).
    streamed: bool,
    /// Whether live preview frames stream in place onto an existing block (`edit_message_id`).
    streamed_edit: bool,
    /// Whether `after:` or `under:` was explicitly specified on the marker.
    explicit_placement: bool,
    /// Active unified `block_stream_v1` stream state when connected Hub supports it.
    block_stream: Option<ActiveBlockStream>,
}

struct WorkSpan {
    message_id: String,
    started_at: String,
    steps: Vec<WorkActivityStep>,
    dirty: bool,
    dirty_since: Option<std::time::Instant>,
    last_checkpoint: Option<std::time::Instant>,
    subject_block_id: Option<String>,
    evaluation_id: Option<String>,
}

impl WorkSpan {
    fn mark_dirty(&mut self, now: std::time::Instant) {
        self.dirty = true;
        self.dirty_since.get_or_insert(now);
    }

    fn total_diff_chars(&self) -> usize {
        self.steps
            .iter()
            .filter_map(|step| step.diff.as_ref())
            .map(|diff| diff.chars().count())
            .sum()
    }

    fn diff_chars_excluding_last(&self) -> usize {
        self.steps
            .iter()
            .take(self.steps.len().saturating_sub(1))
            .filter_map(|step| step.diff.as_ref())
            .map(|diff| diff.chars().count())
            .sum()
    }

    fn fit_diff_within(&self, used_chars: usize, candidate: Option<String>) -> Option<String> {
        let diff = candidate?;
        let remaining = WORK_ACTIVITY_MAX_TOTAL_DIFF_CHARS.saturating_sub(used_chars);
        if diff.chars().count() <= remaining {
            Some(diff)
        } else if remaining >= 200 {
            truncate_diff(&diff, remaining)
        } else {
            None
        }
    }

    fn fit_new_diff(&self, candidate: Option<String>) -> Option<String> {
        self.fit_diff_within(self.total_diff_chars(), candidate)
    }

    fn fit_last_diff(&self, diff: Option<String>) -> Option<String> {
        self.fit_diff_within(self.diff_chars_excluding_last(), diff)
    }
}

/// A finished work span ready to commit as a `work` channel activity entry
/// under its pre-allocated `message_id`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct CommittedWork {
    pub(crate) message_id: String,
    pub(crate) activity: ChannelActivity,
}

/// One Channel's live output: what the harness reported, and how much of it
/// the watchers have. Pure state; [`drive`] moves frames out of it.
pub(crate) struct Reporter {
    channel_id: String,
    parser: SayParser,
    state: LiveOutputState,
    tool_name: Option<String>,
    tool_detail: Option<String>,
    tool_diff: Option<String>,
    anchor_message_id: Option<String>,
    trigger_message_id: Option<String>,
    /// Determined by the source block's document level.
    default_reply_placement: Option<DraftPlacement>,
    turn: TurnWrites,
    /// Epoch ms when the current live phase (`Thinking`, `Writing`, or current `Tool`) began.
    phase_since_ms: Option<u64>,
    /// Ordered set of currently running tool calls so parallel fast tool completions
    /// keep displaying any remaining long-running tool instead of falsely reporting `Thinking`.
    active_tools: Vec<ActiveTool>,
    work: Option<WorkSpan>,
    /// Stable logical `evaluationId` per `subjectBlockId` so multi-turn edits to
    /// the same block fold via Monoid upsert into ONE block-level proof record.
    evaluation_ids_by_subject: HashMap<String, String>,
    committed_work: Vec<CommittedWork>,
    draft: Option<Draft>,
    segment_id: String,
    /// How much of the draft the current segment's frames carried.
    sent: usize,
    /// Watchers have every frame of the current segment so far.
    synced: bool,
    /// A frame of the current segment went out.
    shown: bool,
    /// The state changed, or text came, since the last frame.
    dirty: bool,
    /// Frames about replies that ended, due before anything newer.
    outbox: VecDeque<LiveOutputFrame>,
    /// Whether the connected Hub advertises `block_stream_v1` single-stream writes.
    use_block_stream: bool,
    /// Ordered `block_stream_{open,delta,abort}` frames due on the Agent WS FIFO writer.
    block_stream_outbox: VecDeque<AgentInstanceClientMessage>,
    /// Block IDs whose `BlockStreamOpen` was dropped after `self.draft` was already taken by `close()`.
    closed_block_stream_drops: std::collections::HashSet<String>,
    /// Active-turn live-sync watchdog for mid-turn nudges and unmarked-turn recovery.
    live_sync: LiveSyncWatchdog,
    /// Active backend assistant message/item id (when the harness provides one) so
    /// switching to a new message after a mid-turn steer cleanly abandons any
    /// interrupted draft or code-fence state from the previous message.
    active_message_id: Option<String>,
}

impl Reporter {
    pub(crate) fn new(channel_id: &str) -> Self {
        Self {
            channel_id: channel_id.to_string(),
            parser: SayParser::default(),
            state: LiveOutputState::Idle,
            tool_name: None,
            tool_detail: None,
            tool_diff: None,
            anchor_message_id: None,
            trigger_message_id: trigger_message_for_channel(channel_id),
            default_reply_placement: default_reply_placement_for_channel(channel_id),
            turn: active_turn(channel_id).unwrap_or_default(),
            phase_since_ms: None,
            active_tools: Vec::new(),
            work: None,
            evaluation_ids_by_subject: HashMap::new(),
            committed_work: Vec::new(),
            draft: None,
            segment_id: new_id(),
            sent: 0,
            synced: false,
            shown: false,
            dirty: false,
            outbox: VecDeque::new(),
            use_block_stream: false,
            block_stream_outbox: VecDeque::new(),
            closed_block_stream_drops: std::collections::HashSet::new(),
            live_sync: LiveSyncWatchdog::default(),
            active_message_id: None,
        }
    }

    /// Drains work spans that finished and must be committed to the Channel.
    pub(crate) fn take_committed_work(&mut self) -> Vec<CommittedWork> {
        std::mem::take(&mut self.committed_work)
    }

    /// The harness wrote `delta`. The replies it closed are returned.
    pub(crate) fn text(&mut self, delta: &str) -> Vec<ReplyEnd> {
        let (parser, events) = std::mem::take(&mut self.parser).push(delta);
        self.parser = parser;
        self.apply(events)
    }

    /// The harness wrote `delta` belonging to `message_id`. When `message_id`
    /// changes mid-turn (for example, after a mid-turn steer interrupts an
    /// in-flight assistant message), any unfinished draft or parser state from
    /// the previous message is abandoned before parsing the new message.
    pub(crate) fn text_for_message(
        &mut self,
        message_id: Option<&str>,
        delta: &str,
    ) -> Vec<ReplyEnd> {
        let mut ends = Vec::new();
        if let Some(id) = message_id.filter(|id| !id.is_empty()) {
            if self
                .active_message_id
                .as_deref()
                .is_some_and(|prev| prev != id)
            {
                ends.extend(self.finish_message_boundary());
            }
            self.active_message_id = Some(id.to_string());
        }
        ends.extend(self.text(delta));
        ends
    }

    /// The harness wrote text that is never a reply (it goes to a page).
    pub(crate) fn local_text(&mut self) {
        self.ensure_work_span();
        self.set_state(LiveOutputState::Writing, None, None, None);
    }

    /// Ends any in-flight assistant message at a message/tool/thinking boundary.
    /// Abandons any steer-interrupted `⟦doc⟧`/`⟦say⟧` draft silently (without
    /// emitting a mid-turn `ReplyEnd::Unclosed` refusal), closes any unclosed
    /// `⟦status⟧`, emits local errors for unclosed `InvalidDoc`, and resets
    /// `SayParser` code/held state. Never commits bare text as a Channel body.
    pub(crate) fn finish_message_boundary(&mut self) -> Vec<ReplyEnd> {
        self.active_message_id = None;
        let mut ends = self.finish_text();
        ends.retain(|end| !matches!(end, ReplyEnd::Unclosed));
        ends
    }

    pub(crate) fn thinking(&mut self) -> Vec<ReplyEnd> {
        let ends = self.finish_message_boundary();
        self.active_tools.retain(|entry| entry.call_id.is_some());
        self.ensure_work_span();
        self.set_state(LiveOutputState::Thinking, None, None, None);
        ends
    }

    /// A marker-less control, with no placement of its own.
    fn unplaced_closed(&self, body: String, control: Option<Box<MarkedControl>>) -> ClosedReply {
        ClosedReply {
            reply: ReplyRef {
                message_id: new_id(),
                reply_to: None,
                segment_id: self.segment_id.clone(),
            },
            after: None,
            under: None,
            explicit_placement: false,
            final_reply: false,
            launch: false,
            wait: false,
            channel: None,
            attachments: Vec::new(),
            edit: None,
            patch: None,
            target_block_id: self.turn.target(),
            turn: self.turn.clone(),
            control,
            body,
            streamed: false,
            streamed_edit: None,
            block_stream: None,
        }
    }

    #[cfg(test)]
    pub(crate) fn tool(
        &mut self,
        name: Option<&str>,
        detail: Option<&str>,
        diff: Option<&str>,
    ) -> Vec<ReplyEnd> {
        self.tool_with_id(None, name, detail, diff, false)
    }

    pub(crate) fn tool_with_id(
        &mut self,
        call_id: Option<&str>,
        name: Option<&str>,
        detail: Option<&str>,
        diff: Option<&str>,
        already_finished: bool,
    ) -> Vec<ReplyEnd> {
        // End any in-flight assistant message (unclosed `⟦status⟧`, malformed
        // `InvalidDoc`, or a steer-interrupted `⟦doc …⟧` draft) and reset
        // code-quoting state so nothing before this tool call can swallow or
        // corrupt subsequent `⟦doc …⟧` blocks.
        let ends = self.finish_message_boundary();
        self.live_sync.on_tool();
        let call_id = call_id
            .map(str::trim)
            .filter(|id| !id.is_empty())
            .map(str::to_string);
        let name = name
            .map(|name| {
                name.chars()
                    .filter(|c| !c.is_control() && *c != '\u{FEFF}')
                    .take(TOOL_NAME_MAX_CHARS)
                    .collect::<String>()
            })
            .map(|name| name.trim().to_string())
            .filter(|name| !name.is_empty());
        let detail = detail.and_then(sanitize_tool_detail);
        let diff = diff.and_then(|raw| sanitize_tool_diff(raw, LIVE_OUTPUT_TOOL_DIFF_MAX_CHARS));
        self.ensure_work_span();
        let step_tool = name.clone().unwrap_or_else(|| "tool".to_string());
        let mut live_detail = detail.clone();
        let mut live_diff = diff.clone();
        if let Some(work) = self.work.as_mut() {
            let enrich_last = self.state == LiveOutputState::Tool
                && work.steps.last().is_some_and(|last| {
                    last.tool == step_tool
                        && ((last.detail.is_none() && detail.is_some())
                            || (last.diff.is_none() && diff.is_some()))
                });
            if enrich_last {
                let fitted_diff = work.fit_last_diff(diff);
                let mut changed = false;
                if let Some(last) = work.steps.last_mut() {
                    if last.detail.is_none() && detail.is_some() {
                        last.detail = detail.clone();
                        changed = true;
                    }
                    if let Some(fitted) = fitted_diff {
                        last.diff = Some(fitted);
                        changed = true;
                    }
                    live_detail = last.detail.clone();
                    live_diff = last.diff.clone();
                }
                if changed {
                    work.mark_dirty(std::time::Instant::now());
                }
            } else if work.steps.len() < WORK_ACTIVITY_MAX_STEPS {
                let fitted_diff = work.fit_new_diff(diff);
                live_diff = fitted_diff.clone();
                work.steps.push(WorkActivityStep {
                    tool: step_tool,
                    detail: detail.clone(),
                    diff: fitted_diff,
                    at: now_rfc3339(),
                });
                work.mark_dirty(std::time::Instant::now());
            }
        }
        if already_finished {
            self.remove_active_tool(call_id.as_deref());
            self.sync_active_tool_or_thinking();
            return ends;
        }
        let started_at_ms = self.upsert_active_tool(
            call_id,
            name.clone(),
            live_detail.clone(),
            live_diff.clone(),
        );
        self.set_state_at(
            LiveOutputState::Tool,
            name,
            live_detail,
            live_diff,
            Some(started_at_ms),
        );
        ends
    }

    fn upsert_active_tool(
        &mut self,
        call_id: Option<String>,
        name: Option<String>,
        detail: Option<String>,
        diff: Option<String>,
    ) -> u64 {
        if let Some(ref id) = call_id {
            if let Some(existing) = self
                .active_tools
                .iter_mut()
                .find(|entry| entry.call_id.as_deref() == Some(id.as_str()))
            {
                if name.is_some() {
                    existing.name = name;
                }
                if detail.is_some() {
                    existing.detail = detail;
                }
                if diff.is_some() {
                    existing.diff = diff;
                }
                return existing.started_at_ms;
            }
        } else {
            // Anonymous tool calls without a provider call id cannot be distinguished
            // concurrently; replace any prior anonymous entry so stale ones never stack.
            self.active_tools.retain(|entry| entry.call_id.is_some());
        }
        let started_at_ms = now_unix_ms();
        if self.active_tools.len() >= ACTIVE_TOOLS_MAX {
            self.active_tools.remove(0);
        }
        self.active_tools.push(ActiveTool {
            call_id,
            name,
            detail,
            diff,
            started_at_ms,
        });
        started_at_ms
    }

    fn remove_active_tool(&mut self, call_id: Option<&str>) {
        if let Some(id) = call_id.map(str::trim).filter(|id| !id.is_empty()) {
            if let Some(pos) = self
                .active_tools
                .iter()
                .rposition(|entry| entry.call_id.as_deref() == Some(id))
            {
                self.active_tools.remove(pos);
            }
            return;
        }
        let before = self.active_tools.len();
        self.active_tools.retain(|entry| entry.call_id.is_some());
        if self.active_tools.len() == before {
            self.active_tools.pop();
        }
    }

    fn sync_active_tool_or_thinking(&mut self) {
        if let Some(remaining) = self.active_tools.last().cloned() {
            self.set_state_at(
                LiveOutputState::Tool,
                remaining.name,
                remaining.detail,
                remaining.diff,
                Some(remaining.started_at_ms),
            );
        } else {
            self.set_state(LiveOutputState::Thinking, None, None, None);
        }
    }

    /// Marks one active tool call finished (e.g. Claude `tool_result`). Keeps
    /// showing any remaining concurrent tool instead of falsely flipping to `Thinking`.
    pub(crate) fn tool_finished(&mut self, call_id: Option<&str>) -> Vec<ReplyEnd> {
        let ends = self.finish_message_boundary();
        self.ensure_work_span();
        self.remove_active_tool(call_id);
        self.sync_active_tool_or_thinking();
        ends
    }

    /// Enriches the active tool step with late-arriving detail/diff (such as
    /// ACP `tool_call_update` or Codex `fileChange` `patchUpdated`/`completed`).
    /// When `finish_after` is true, queues the enriched tool frame for synced
    /// watchers before transitioning back to any remaining active tool or `Thinking`.
    #[cfg(test)]
    pub(crate) fn enrich_tool(
        &mut self,
        name: Option<&str>,
        detail: Option<&str>,
        diff: Option<&str>,
        finish_after: bool,
    ) -> Vec<ReplyEnd> {
        self.enrich_tool_with_id(None, name, detail, diff, finish_after)
    }

    pub(crate) fn enrich_tool_with_id(
        &mut self,
        call_id: Option<&str>,
        name: Option<&str>,
        detail: Option<&str>,
        diff: Option<&str>,
        finish_after: bool,
    ) -> Vec<ReplyEnd> {
        let mut ends = Vec::new();
        let clean_call_id = call_id.map(str::trim).filter(|id| !id.is_empty());
        let detail = detail.and_then(sanitize_tool_detail);
        let diff = diff.and_then(|raw| sanitize_tool_diff(raw, LIVE_OUTPUT_TOOL_DIFF_MAX_CHARS));
        if detail.is_some() || diff.is_some() {
            if self.work.as_ref().is_none_or(|work| work.steps.is_empty()) {
                ends.extend(self.tool_with_id(
                    clean_call_id,
                    name,
                    detail.as_deref(),
                    diff.as_deref(),
                    false,
                ));
            } else if let Some(work) = self.work.as_mut() {
                let fitted_diff = work.fit_last_diff(diff);
                let mut enriched_frame_data = None;
                if let Some(last) = work.steps.last_mut() {
                    let mut updated = false;
                    if let Some(detail) = detail.clone()
                        && last.detail.as_deref() != Some(detail.as_str())
                    {
                        last.detail = Some(detail);
                        updated = true;
                    }
                    if let Some(fitted) = fitted_diff.clone()
                        && last.diff.as_deref() != Some(fitted.as_str())
                    {
                        last.diff = Some(fitted);
                        updated = true;
                    }
                    if updated {
                        enriched_frame_data = Some((
                            self.tool_name.clone().or_else(|| Some(last.tool.clone())),
                            last.detail.clone(),
                            last.diff.clone(),
                        ));
                    }
                }
                if let Some(id) = clean_call_id
                    && let Some(active) = self
                        .active_tools
                        .iter_mut()
                        .find(|entry| entry.call_id.as_deref() == Some(id))
                {
                    if let Some(d) = detail.clone() {
                        active.detail = Some(d);
                    }
                    if let Some(df) = fitted_diff.clone() {
                        active.diff = Some(df);
                    }
                }
                if let Some((tool_name, step_detail, step_diff)) = enriched_frame_data {
                    work.mark_dirty(std::time::Instant::now());
                    self.set_state(LiveOutputState::Tool, tool_name, step_detail, step_diff);
                    if finish_after && self.synced {
                        let frame = self.frame(None, None);
                        self.outbox.push_back(frame);
                    }
                }
            }
        }
        if finish_after {
            let boundary_ends = self.finish_message_boundary();
            ends.extend(boundary_ends);
            self.ensure_work_span();
            self.remove_active_tool(clean_call_id);
            self.sync_active_tool_or_thinking();
        } else if self.state != LiveOutputState::Tool
            && let Some(active) = clean_call_id
                .and_then(|id| {
                    self.active_tools
                        .iter()
                        .find(|entry| entry.call_id.as_deref() == Some(id))
                        .cloned()
                })
                .or_else(|| self.active_tools.last().cloned())
        {
            self.set_state_at(
                LiveOutputState::Tool,
                active.name,
                active.detail,
                active.diff,
                Some(active.started_at_ms),
            );
        }
        ends
    }

    /// Updates the triggering Channel message id used as the final `blockId` fallback.
    pub(crate) fn set_trigger_message_id(&mut self, message_id: Option<String>) {
        self.trigger_message_id = message_id;
    }

    fn set_default_reply_placement(&mut self, placement: Option<DraftPlacement>) {
        self.default_reply_placement = placement;
    }

    /// A turn begins: whatever the last one left open is over.
    #[cfg(test)]
    pub(crate) fn turn_started(&mut self) -> Vec<ReplyEnd> {
        self.turn_started_with_prior_doc(None)
    }

    pub(crate) fn turn_started_with_prior_doc(
        &mut self,
        prior_channel_doc_at: Option<std::time::Instant>,
    ) -> Vec<ReplyEnd> {
        let ends = self.finish_text();
        self.active_message_id = None;
        self.active_tools.clear();
        self.finish_work_span();
        if let Some(turn) = active_turn(&self.channel_id) {
            self.turn = turn;
        } else if prior_channel_doc_at.is_none() || self.turn.execution_id.is_some() {
            self.turn = TurnWrites::default();
        }
        let now = std::time::Instant::now();
        if prior_channel_doc_at.is_some() {
            self.live_sync
                .on_continuation_turn_started(now, prior_channel_doc_at);
        } else {
            self.live_sync.on_turn_started(now);
        }
        if let Some(trigger) = trigger_message_for_channel(&self.channel_id) {
            self.trigger_message_id = Some(trigger);
        }
        if let Some(placement) = default_reply_placement_for_channel(&self.channel_id) {
            self.default_reply_placement = Some(placement);
        }
        self.ensure_work_span();
        self.set_state_at(LiveOutputState::Thinking, None, None, None, Some(now_unix_ms()));
        ends
    }

    /// The turn is over, however it ended.
    #[cfg(test)]
    pub(crate) fn turn_ended(&mut self) -> Vec<ReplyEnd> {
        self.turn_ended_with_summary().0
    }

    pub(crate) fn turn_ended_with_summary(&mut self) -> (Vec<ReplyEnd>, UnmarkedTurnSummary) {
        let ends = self.finish_text();
        self.active_message_id = None;
        self.active_tools.clear();
        let summary = self.live_sync.on_turn_ended();
        self.finish_work_span();
        self.anchor_message_id = None;
        self.default_reply_placement = None;
        self.set_state(LiveOutputState::Idle, None, None, None);
        (ends, summary)
    }

    pub(crate) fn take_live_sync_nudge(&mut self, now: std::time::Instant) -> Option<String> {
        self.live_sync.take_nudge(
            now,
            self.draft.is_some(),
            xmatrix_cli_core::bootstrap::marked_replies_enabled(),
        )
    }

    pub(crate) fn note_external_steer(&mut self, now: std::time::Instant) {
        self.live_sync.on_external_steer(now);
    }

    fn ensure_work_span(&mut self) {
        if self.work.is_none() {
            self.work = Some(WorkSpan {
                message_id: new_id(),
                started_at: now_rfc3339(),
                steps: Vec::new(),
                dirty: false,
                dirty_since: None,
                last_checkpoint: None,
                subject_block_id: None,
                evaluation_id: None,
            });
        }
    }

    fn bind_work_subject(&mut self, subject_block_id: Option<&str>) {
        let Some(subject) = subject_block_id.map(str::trim).filter(|s| !s.is_empty()) else {
            return;
        };
        let eval_id = self
            .evaluation_ids_by_subject
            .entry(subject.to_string())
            .or_insert_with(|| {
                self.work
                    .as_ref()
                    .map(|w| w.message_id.clone())
                    .unwrap_or_else(new_id)
            })
            .clone();
        if let Some(work) = self.work.as_mut() {
            work.subject_block_id = Some(subject.to_string());
            work.evaluation_id = Some(eval_id);
        }
    }

    /// Returns a coalesced in-progress checkpoint of the current work span when
    /// steps or diffs changed and the coalesce delay has elapsed.
    pub(crate) fn take_due_work_checkpoint(
        &mut self,
        now: std::time::Instant,
    ) -> Option<CommittedWork> {
        let work = self.work.as_mut()?;
        if !work.dirty || work.steps.is_empty() {
            return None;
        }
        let due = match work.last_checkpoint {
            None => work.dirty_since.unwrap_or(now) + WORK_CHECKPOINT_FIRST_DELAY,
            Some(last) => last + WORK_CHECKPOINT_EVERY,
        };
        if now < due {
            return None;
        }
        work.dirty = false;
        work.dirty_since = None;
        work.last_checkpoint = Some(now);
        let ended_at = xmatrix_cli_core::instant::clamp_utc_rfc3339_not_before(
            &work.started_at,
            now_rfc3339(),
        );
        let eval_id = work
            .evaluation_id
            .clone()
            .unwrap_or_else(|| work.message_id.clone());
        Some(CommittedWork {
            message_id: work.message_id.clone(),
            activity: ChannelActivity::Work {
                started_at: work.started_at.clone(),
                ended_at,
                steps: work.steps.clone(),
                in_progress: Some(true),
                evaluation_id: Some(eval_id),
                turn_id: Some(work.message_id.clone()),
                subject_block_id: work.subject_block_id.clone(),
            },
        })
    }

    /// Commits the current work span when it recorded at least one tool step,
    /// and clears it so any subsequent work starts under a fresh `workMessageId`.
    /// Silent-skip or zero-step spans are discarded without writing noise.
    fn finish_work_span(&mut self) {
        let Some(work) = self.work.take() else {
            return;
        };
        if work.steps.is_empty() {
            return;
        }
        let ended_at = xmatrix_cli_core::instant::clamp_utc_rfc3339_not_before(
            &work.started_at,
            now_rfc3339(),
        );
        let eval_id = work
            .evaluation_id
            .unwrap_or_else(|| work.message_id.clone());
        self.committed_work.push(CommittedWork {
            message_id: work.message_id.clone(),
            activity: ChannelActivity::Work {
                started_at: work.started_at,
                ended_at,
                steps: work.steps,
                in_progress: None,
                evaluation_id: Some(eval_id),
                turn_id: Some(work.message_id),
                subject_block_id: work.subject_block_id,
            },
        });
    }

    /// A reply already closed will not become a message after all.
    pub(crate) fn abandon(&mut self, reply: &ReplyRef) {
        let frame = self.abandoned_frame(reply);
        self.outbox.push_back(frame);
    }

    /// An in-place streamed edit will not commit after all: watchers retract its settling preview.
    pub(crate) fn abandon_edit(&mut self, block_id: &str, segment_id: &str) {
        let frame = self.abandoned_edit_frame(block_id, segment_id);
        self.outbox.push_back(frame);
    }

    /// Configures whether eligible drafts use unified single-writer `block_stream_v1`.
    /// When the relay finishes registering mid-turn after a draft already opened (parallel
    /// launch), upgrades any unshown eligible draft immediately so its first line streams
    /// over `block_stream_v1` without waiting for the entire reply to close.
    pub(crate) fn set_use_block_stream(&mut self, enabled: bool) {
        self.use_block_stream = enabled;
        if !enabled || self.shown {
            return;
        }
        if let Some(draft) = self.draft.as_mut()
            && draft.block_stream.is_none()
            && draft.attrs.targets_channel(&self.channel_id)
            && draft.attrs.patch.is_none()
            && draft.attrs.control.is_none()
            && draft.attrs.attachments.is_empty()
            && let Some(mut bs) = build_active_block_stream(
                &self.channel_id,
                &draft.message_id,
                &draft.placement,
                draft.attrs.reply_to.as_deref(),
                &self.turn,
            )
        {
            draft.streamed = false;
            draft.streamed_edit = false;
            self.block_stream_outbox.extend(bs.open_frame(&self.channel_id, &draft.text));
            draft.block_stream = Some(bs);
        }
    }

    pub(crate) fn has_pending_block_stream(&self) -> bool {
        !self.block_stream_outbox.is_empty()
            || self.draft.as_ref().is_some_and(|draft| {
                draft.block_stream.as_ref().is_some_and(|bs| {
                    !draft.text.is_empty() && (!bs.opened || draft.text.len() > bs.sent_bytes)
                })
            })
    }

    /// Queues the next paced `block_stream_open` / `block_stream_delta` chunk into
    /// `block_stream_outbox` without draining sibling frames.
    pub(crate) fn queue_next_block_stream_frame(&mut self) {
        if let Some(draft) = self.draft.as_mut()
            && let Some(bs) = draft.block_stream.as_mut()
        {
            if !bs.opened {
                self.block_stream_outbox
                    .extend(bs.open_frame(&self.channel_id, &draft.text));
            } else if let Some(frame) = bs.next_delta_frame(&self.channel_id, &draft.text) {
                self.block_stream_outbox.push_back(frame);
            }
        }
    }

    /// Drains immediately-due `block_stream_{open,abort}` frames (used by tests).
    #[cfg(test)]
    pub(crate) fn drain_block_stream_outbox(&mut self) -> Vec<AgentInstanceClientMessage> {
        self.block_stream_outbox.drain(..).collect()
    }

    /// Produces the next paced `block_stream_open` / `block_stream_delta` chunk plus any queued outbox frames (used by tests).
    #[cfg(test)]
    pub(crate) fn take_block_stream_frames(&mut self) -> Vec<AgentInstanceClientMessage> {
        self.queue_next_block_stream_frame();
        self.block_stream_outbox.drain(..).collect()
    }

    /// Halts an active `block_stream_v1` stream whose `BlockStreamOpen` was rejected
    /// by Hub, dropping any pending deltas for `block_id` so the reply falls back to HTTP on close.
    pub(crate) fn handle_block_stream_open_rejected(&mut self, block_id: &str) {
        if let Some(draft) = self.draft.as_mut()
            && draft
                .block_stream
                .as_ref()
                .is_some_and(|bs| bs.block_id == block_id)
        {
            draft.block_stream = None;
        }
        self.block_stream_outbox.retain(|frame| match frame {
            AgentInstanceClientMessage::BlockStreamOpen { block_id: id, .. }
            | AgentInstanceClientMessage::BlockStreamDelta { block_id: id, .. } => id != block_id,
            _ => true,
        });
    }

    /// Rolls back stream progress when a `BlockStreamOpen`/`BlockStreamDelta` frame could
    /// not be transmitted over a transiently disconnected WS, or when the WS reconnected
    /// under a new generation, allowing the next tick to reopen cleanly with full draft text.
    pub(crate) fn block_stream_open_dropped(&mut self, block_id: &str) {
        if let Some(draft) = self.draft.as_mut()
            && let Some(bs) = draft.block_stream.as_mut()
            && bs.block_id == block_id
        {
            bs.opened = false;
            bs.sent_bytes = 0;
            bs.seq = 0;
            bs.ws_generation = 0;
            bs.reopening = true;
        } else {
            if self.closed_block_stream_drops.len() >= 64 {
                self.closed_block_stream_drops.clear();
            }
            self.closed_block_stream_drops.insert(block_id.to_string());
        }
    }

    /// Records the WS connection generation that accepted `BlockStreamOpen` for `block_id`.
    pub(crate) fn note_block_stream_opened_generation(&mut self, block_id: &str, generation: u64) {
        if generation == 0 {
            return;
        }
        if let Some(draft) = self.draft.as_mut()
            && let Some(bs) = draft.block_stream.as_mut()
            && bs.block_id == block_id
        {
            bs.ws_generation = generation;
        }
    }

    /// If the Agent WS reconnected to a newer generation while a block stream was open,
    /// reset stream progress so the next tick re-sends `BlockStreamOpen` with full text.
    pub(crate) fn reset_block_stream_if_reconnected(&mut self, current_generation: u64) {
        if current_generation == 0 {
            return;
        }
        if let Some(draft) = self.draft.as_mut()
            && let Some(bs) = draft.block_stream.as_mut()
            && bs.opened
            && bs.ws_generation != 0
            && bs.ws_generation != current_generation
        {
            bs.opened = false;
            bs.sent_bytes = 0;
            bs.seq = 0;
            bs.ws_generation = 0;
            bs.reopening = true;
        }
    }

    /// Whether a frame is or may become due without anything new reported.
    pub(crate) fn active(&self) -> bool {
        self.state != LiveOutputState::Idle
            || self.dirty
            || !self.outbox.is_empty()
            || self.has_pending_block_stream()
            || self
                .work
                .as_ref()
                .is_some_and(|work| work.dirty && !work.steps.is_empty())
    }

    /// The frame to write now, if one is due. `wanted`: someone watches.
    pub(crate) fn next_frame(&mut self, wanted: bool) -> Option<LiveOutputFrame> {
        if !wanted {
            self.unsync();
            self.dirty = false;
            return None;
        }
        if let Some(frame) = self.outbox.pop_front() {
            return Some(frame);
        }
        if !self.synced {
            if self.state == LiveOutputState::Idle && self.draft.is_none() {
                // Nothing is happening that a new watcher could be shown.
                self.dirty = false;
                return None;
            }
            // The watcher has none of this text: it starts again, whole.
            self.open_segment();
            self.synced = true;
            self.dirty = true;
        }
        let local_draft = self.draft.as_ref().filter(|draft| {
            draft.block_stream.is_none()
                && (self.is_streamed_draft(draft) || draft.streamed_edit)
        });
        let append = local_draft
            .map(|draft| piece(&draft.text[self.sent..]).to_string())
            .filter(|text| !text.is_empty());
        if append.is_none() && !self.dirty {
            return None;
        }
        self.sent += append.as_ref().map_or(0, String::len);
        self.dirty = local_draft.is_some_and(|draft| draft.text.len() > self.sent);
        if local_draft.is_some() {
            self.shown = true;
        }
        let reply = local_draft
            .filter(|draft| self.is_streamed_draft(draft))
            .map(|draft| self.reply_ref(draft));
        Some(self.frame(reply.as_ref(), append))
    }

    /// The frame `next_frame` handed out was not written: watchers no longer
    /// have all of the segment.
    pub(crate) fn frame_dropped(&mut self) {
        self.unsync();
    }

    fn unsync(&mut self) {
        self.synced = false;
        self.outbox.clear();
    }

    fn open_segment(&mut self) {
        self.segment_id = new_id();
        self.sent = 0;
        self.shown = false;
    }

    /// The reply's text is over. Watchers who have its frames know all it
    /// said and that the Instance was writing, so nothing more is due.
    fn end_reply_segment(&mut self) {
        self.open_segment();
        self.dirty = false;
    }

    fn set_state(
        &mut self,
        state: LiveOutputState,
        tool_name: Option<String>,
        tool_detail: Option<String>,
        tool_diff: Option<String>,
    ) {
        self.set_state_at(state, tool_name, tool_detail, tool_diff, None);
    }

    fn set_state_at(
        &mut self,
        state: LiveOutputState,
        tool_name: Option<String>,
        tool_detail: Option<String>,
        tool_diff: Option<String>,
        explicit_phase_since: Option<u64>,
    ) {
        let (tool_detail, tool_diff) = if state == LiveOutputState::Tool {
            (tool_detail, tool_diff)
        } else {
            (None, None)
        };
        let same_phase = self.state == state
            && (state != LiveOutputState::Tool
                || (self.tool_name == tool_name
                    && (self.tool_detail == tool_detail
                        || (self.tool_detail.is_none() && tool_detail.is_some()))));
        let next_phase_since = if state == LiveOutputState::Idle {
            None
        } else if let Some(ts) = explicit_phase_since {
            Some(ts)
        } else if same_phase && self.phase_since_ms.is_some() {
            self.phase_since_ms
        } else {
            Some(now_unix_ms())
        };
        if self.state != state
            || self.tool_name != tool_name
            || self.tool_detail != tool_detail
            || self.tool_diff != tool_diff
            || self.phase_since_ms != next_phase_since
        {
            self.phase_since_ms = next_phase_since;
            self.state = state;
            self.tool_name = tool_name;
            self.tool_detail = tool_detail;
            self.tool_diff = tool_diff;
            self.dirty = true;
        }
    }

    fn finish_text(&mut self) -> Vec<ReplyEnd> {
        let (parser, events) = std::mem::take(&mut self.parser).finish();
        self.parser = parser;
        self.apply(events)
    }

    fn apply(&mut self, events: Vec<SayEvent>) -> Vec<ReplyEnd> {
        let mut ends = Vec::new();
        for event in events {
            match event {
                SayEvent::LocalText(text) => {
                    self.live_sync.on_local_text(&text);
                    if !text.trim().is_empty() {
                        self.ensure_work_span();
                        self.set_state(LiveOutputState::Writing, None, None, None);
                    }
                }
                SayEvent::ReplyOpened(attrs) => {
                    let targets_local = attrs.targets_channel(&self.channel_id);
                    let active = active_turn(&self.channel_id);
                    if active.as_ref().and_then(|turn| turn.execution_id.as_ref()) != self.turn.execution_id.as_ref() {
                        self.turn = active.unwrap_or_default();
                    }
                    let progress = self.turn.progress(&attrs);
                    let previous = targets_local.then(|| self.turn.target()).flatten();
                    let explicit_placement =
                        attrs.after.is_some() || attrs.under.is_some() || attrs.explicit_append;
                    let resolve_local = |raw: &str| {
                        crate::runtime_marked_reply::resolve_known_block_id(&self.channel_id, raw)
                            .unwrap_or_else(|| raw.to_string())
                    };
                    let target_block_id = match attrs.edit.as_deref().or(attrs.patch.as_deref()) {
                        Some(SELF_BLOCK_REF) => previous.clone(),
                        Some(raw) if targets_local => Some(resolve_local(raw)),
                        Some(raw) => Some(raw.to_string()),
                        None if attrs.control.is_some() => previous,
                        None => progress.as_ref().map(|(id, _)| id.clone()),
                    };
                    let placement = if attrs.edit.is_some() {
                        if let Some(block_id) = target_block_id.clone() {
                            DraftPlacement::Edit {
                                block_id,
                                mode: "replace",
                            }
                        } else if targets_local {
                            self.default_reply_placement
                                .clone()
                                .or_else(|| {
                                    self.trigger_message_id.clone().map(DraftPlacement::Under)
                                })
                                .unwrap_or(DraftPlacement::Append)
                        } else {
                            DraftPlacement::Append
                        }
                    } else if attrs.patch.is_some() {
                        DraftPlacement::Append
                    } else if let Some((ref target, _)) = progress {
                        DraftPlacement::Edit {
                            block_id: target.clone(),
                            mode: "append",
                        }
                    } else if let Some(under) = attrs.under.as_deref() {
                        DraftPlacement::Under(resolve_local(under))
                    } else if let Some(after) = attrs.after.as_deref() {
                        DraftPlacement::After(resolve_local(after))
                    } else if attrs.explicit_append {
                        DraftPlacement::Append
                    } else if targets_local {
                        self.default_reply_placement
                            .clone()
                            .unwrap_or(DraftPlacement::Append)
                    } else {
                        DraftPlacement::Append
                    };
                    let is_patch = attrs.patch.is_some();
                    let draft_message_id = new_id();
                    let causal_subject_block_id: Option<String> = if !targets_local {
                        None
                    } else if let DraftPlacement::Edit { ref block_id, .. } = placement {
                        Some(block_id.clone())
                    } else if is_patch {
                        target_block_id.clone()
                    } else {
                        Some(draft_message_id.clone())
                    };
                    let block_stream = if self.use_block_stream
                        && targets_local
                        && !is_patch
                        && attrs.control.is_none()
                        && attrs.attachments.is_empty()
                    {
                        build_active_block_stream(
                            &self.channel_id,
                            &draft_message_id,
                            &placement,
                            attrs.reply_to.as_deref(),
                            &self.turn,
                        )
                    } else {
                        None
                    };
                    let uses_block_stream = block_stream.is_some();
                    let is_new_block =
                        targets_local && !is_patch && !matches!(placement, DraftPlacement::Edit { .. });
                    let is_edit_block =
                        targets_local && !is_patch && matches!(placement, DraftPlacement::Edit { .. });
                    let streamed = !uses_block_stream && is_new_block;
                    let streamed_edit = !uses_block_stream && is_edit_block;
                    if is_new_block {
                        // Bind this work span to the reply block it produced before committing.
                        self.bind_work_subject(causal_subject_block_id.as_deref());
                        self.finish_work_span();
                        if !uses_block_stream {
                            self.open_segment();
                        }
                    } else if is_edit_block {
                        self.ensure_work_span();
                        self.bind_work_subject(causal_subject_block_id.as_deref());
                        if !uses_block_stream {
                            self.open_segment();
                        }
                    } else {
                        self.ensure_work_span();
                        self.bind_work_subject(causal_subject_block_id.as_deref());
                    }
                    self.draft = Some(Draft {
                        message_id: draft_message_id,
                        attrs,
                        target_block_id,
                        progress_bytes: progress.map(|(_, bytes)| bytes),
                        text: String::new(),
                        placement,
                        streamed,
                        streamed_edit,
                        explicit_placement,
                        block_stream,
                    });
                    self.set_state(LiveOutputState::Writing, None, None, None);
                    if streamed || streamed_edit || uses_block_stream {
                        self.dirty = true;
                    }
                }
                SayEvent::Status(summary) => {
                    let trimmed: String = summary
                        .trim()
                        .chars()
                        .take(LIVE_OUTPUT_TOOL_DETAIL_MAX_CHARS)
                        .collect();
                    if !trimmed.is_empty() {
                        self.ensure_work_span();
                        self.set_state(
                            LiveOutputState::Tool,
                            Some("status".to_string()),
                            Some(trimmed),
                            None,
                        );
                        self.live_sync.on_cursor_status();
                    }
                }
                SayEvent::InvalidMarker { header, reason } => {
                    ends.push(ReplyEnd::Invalid { header, reason });
                }
                SayEvent::ReplyText(text) => {
                    if let Some(draft) = self.draft.as_mut() {
                        draft.text.push_str(if draft.text.is_empty() {
                            text.trim_start()
                        } else {
                            &text
                        });
                        if let Some(bs) = draft.block_stream.as_mut() {
                            // The first words bypass the paced delta timer.
                            self.block_stream_outbox.extend(bs.open_frame(&self.channel_id, &draft.text));
                        } else if draft.streamed || draft.streamed_edit {
                            self.dirty = true;
                        }
                    }
                }
                SayEvent::ReplyClosed => {
                    if let Some(draft) = self.draft.take() {
                        let end = self.close(draft);
                        if let ReplyEnd::Closed(ref reply) = end
                            && reply.targets_channel(&self.channel_id)
                        {
                            let is_prose_doc = reply.control.is_none()
                                || reply
                                    .control
                                    .as_deref()
                                    .is_some_and(MarkedControl::counts_as_doc_contribution);
                            let yields_turn = reply.wait
                                || reply.launch
                                || reply
                                    .control
                                    .as_deref()
                                    .is_some_and(MarkedControl::yields_turn);
                            self.live_sync.on_channel_say(
                                std::time::Instant::now(),
                                reply.final_reply,
                                is_prose_doc,
                                yields_turn,
                            );
                        }
                        ends.push(end);
                    }
                }
                SayEvent::Control(control) => {
                    self.live_sync.on_channel_say(
                        std::time::Instant::now(),
                        false,
                        false,
                        control.yields_turn(),
                    );
                    self.ensure_work_span();
                    ends.push(ReplyEnd::Closed(
                        self.unplaced_closed(String::new(), Some(control)),
                    ));
                }
                SayEvent::ReplyUnclosed => {
                    if let Some(draft) = self.draft.take() {
                        if let Some(bs) = draft.block_stream {
                            if bs.opened {
                                self.block_stream_outbox.push_back(
                                    AgentInstanceClientMessage::BlockStreamAbort {
                                        request_id: None,
                                        channel_id: self.channel_id.clone(),
                                        block_id: bs.block_id,
                                        reason: Some("unclosed".to_string()),
                                    },
                                );
                            }
                        } else if self.is_streamed_draft(&draft) {
                            let reply = self.reply_ref(&draft);
                            if self.synced && self.shown {
                                self.abandon(&reply);
                            }
                            self.end_reply_segment();
                        } else if draft.streamed_edit {
                            if self.synced
                                && self.shown
                                && let DraftPlacement::Edit { ref block_id, .. } = draft.placement
                            {
                                let segment_id = self.segment_id.clone();
                                self.abandon_edit(block_id, &segment_id);
                            }
                            self.end_reply_segment();
                        }
                        ends.push(ReplyEnd::Unclosed);
                    }
                }
            }
        }
        ends
    }

    fn is_streamed_draft(&self, draft: &Draft) -> bool {
        draft.streamed
    }

    fn close(&mut self, mut draft: Draft) -> ReplyEnd {
        let body = draft.text.trim_end();
        let progress = self.turn.execution_id.as_ref()
            .and_then(|_| progress_size(&draft.attrs, draft.progress_bytes, body));
        // A mention or a full progress block needs a separate create. Retract
        // its speculative append before committing the independent passage.
        if draft.progress_bytes.is_some() && !body.is_empty()
            && progress.is_none_or(|size| size == body.len())
        {
            if let Some(bs) = draft.block_stream.take() {
                if bs.opened {
                    self.block_stream_outbox.push_back(AgentInstanceClientMessage::BlockStreamAbort {
                        request_id: None, channel_id: self.channel_id.clone(), block_id: bs.block_id,
                        reason: Some("separate".into()),
                    });
                }
            } else if draft.streamed_edit && let Some(id) = draft.target_block_id.as_deref() {
                self.abandon_edit(id, &self.segment_id.clone());
                self.end_reply_segment();
            }
            draft.target_block_id = None;
            draft.streamed_edit = false;
            draft.placement = self.default_reply_placement.clone().unwrap_or(DraftPlacement::Append);
        }
        let is_streamed = self.is_streamed_draft(&draft);
        let is_streamed_edit = draft.streamed_edit;
        let reply = self.reply_ref(&draft);
        let (closed_after, closed_under) = match &draft.placement {
            DraftPlacement::After(id) => (Some(id.clone()), None),
            DraftPlacement::Under(id) => (None, Some(id.clone())),
            DraftPlacement::Edit { .. } | DraftPlacement::Append => (None, None),
        };
        let streamed_edit_block_id = if is_streamed_edit {
            match &draft.placement {
                DraftPlacement::Edit { block_id, .. } => Some(block_id.clone()),
                _ => None,
            }
        } else {
            None
        };
        let mut closed_block_stream = None;
        if let Some(mut bs) = draft.block_stream {
            if body.is_empty() {
                if bs.opened {
                    self.block_stream_outbox.push_back(
                        AgentInstanceClientMessage::BlockStreamAbort {
                            request_id: None,
                            channel_id: self.channel_id.clone(),
                            block_id: bs.block_id,
                            reason: Some("empty".to_string()),
                        },
                    );
                }
            } else {
                self.block_stream_outbox.extend(bs.open_frame(&self.channel_id, body));
                while let Some(frame) = bs.next_delta_frame(&self.channel_id, body) {
                    self.block_stream_outbox.push_back(frame);
                }
                closed_block_stream = Some(ClosedBlockStream {
                    block_id: bs.block_id,
                    mode: bs.mode,
                });
            }
        } else if is_streamed || is_streamed_edit {
            if self.synced {
                // Watchers get the rest of the reply or in-place edit before anything
                // newer; the committed message replaces it when it lands.
                let reply_ref = is_streamed.then_some(&reply);
                let mut rest = &body[self.sent.min(body.len())..];
                while !rest.is_empty() {
                    let next = piece(rest);
                    let frame = self.frame_with_placement(
                        reply_ref,
                        Some(&draft.placement),
                        Some(next.to_string()),
                    );
                    self.outbox.push_back(frame);
                    rest = &rest[next.len()..];
                }
                if body.is_empty() && self.shown {
                    if is_streamed {
                        self.abandon(&reply);
                    } else if let Some(block_id) = streamed_edit_block_id.as_deref() {
                        let segment_id = self.segment_id.clone();
                        self.abandon_edit(block_id, &segment_id);
                    }
                }
            }
            self.end_reply_segment();
        }
        if !body.is_empty()
            && draft.attrs.targets_channel(&self.channel_id)
            && draft.attrs.control.is_none()
        {
            let creating = draft.target_block_id.is_none() && draft.attrs.patch.is_none();
            let anchor = draft.target_block_id.as_ref().or(creating.then_some(&draft.message_id));
            if let Some(id) = anchor {
                self.anchor_message_id = Some(id.clone());
                // The first explicit edit may establish self. Editing a different
                // passage later must not move an existing write cursor.
                if creating || self.turn.target().as_ref().is_none_or(|current| current == id) {
                    self.turn.stage(&draft.message_id, id, progress);
                }
            }
        }
        if (closed_block_stream.is_some() || is_streamed || is_streamed_edit)
            && !draft.attrs.final_reply
            && !body.is_empty()
        {
            // A non-final reply leaves the turn running: begin the next work
            // stretch and switch back to Thinking so watchers keep a live work
            // row even if local text or model thinking follows before any tool.
            self.ensure_work_span();
            self.set_state(LiveOutputState::Thinking, None, None, None);
        }
        if body.is_empty()
            && !draft
                .attrs
                .control
                .as_deref()
                .is_some_and(MarkedControl::allows_empty_body)
        {
            return ReplyEnd::Empty;
        }
        ReplyEnd::Closed(ClosedReply {
            reply,
            after: closed_after,
            under: closed_under,
            explicit_placement: draft.explicit_placement,
            final_reply: draft.attrs.final_reply,
            launch: draft.attrs.launch,
            wait: draft.attrs.wait,
            channel: draft.attrs.channel,
            attachments: draft.attrs.attachments,
            edit: draft.attrs.edit,
            patch: draft.attrs.patch,
            target_block_id: draft.target_block_id,
            turn: self.turn.clone(),
            control: draft.attrs.control,
            body: body.to_string(),
            streamed: is_streamed,
            streamed_edit: streamed_edit_block_id,
            block_stream: closed_block_stream,
        })
    }

    fn reply_ref(&self, draft: &Draft) -> ReplyRef {
        ReplyRef {
            message_id: draft.message_id.clone(),
            reply_to: draft.attrs.reply_to.clone(),
            segment_id: self.segment_id.clone(),
        }
    }

    fn frame(&self, reply: Option<&ReplyRef>, append: Option<String>) -> LiveOutputFrame {
        self.frame_with_placement(
            reply,
            self.draft.as_ref().map(|draft| &draft.placement),
            append,
        )
    }

    fn frame_with_placement(
        &self,
        reply: Option<&ReplyRef>,
        placement: Option<&DraftPlacement>,
        append: Option<String>,
    ) -> LiveOutputFrame {
        let active_bs = self
            .draft
            .as_ref()
            .and_then(|draft| draft.block_stream.as_ref());
        let is_tool = self.state == LiveOutputState::Tool;
        let is_idle = self.state == LiveOutputState::Idle;
        let work_message_id = if is_idle || reply.is_some() || active_bs.is_some() {
            None
        } else {
            self.work.as_ref().map(|work| work.message_id.clone())
        };
        let (reply_after_message_id, reply_under_message_id, edit_message_id, edit_mode) =
            if is_idle || active_bs.is_some() {
                (None, None, None, None)
            } else {
                match placement {
                    Some(DraftPlacement::After(id)) if reply.is_some() => {
                        (Some(id.clone()), None, None, None)
                    }
                    Some(DraftPlacement::Under(id)) if reply.is_some() => {
                        (None, Some(id.clone()), None, None)
                    }
                    Some(DraftPlacement::Edit { block_id, mode }) if reply.is_none() => {
                        (None, None, Some(block_id.clone()), Some((*mode).to_string()))
                    }
                    _ => (None, None, None, None),
                }
            };
        let anchor_message_id = if is_idle {
            None
        } else {
            edit_message_id
                .clone()
                .or_else(|| {
                    active_bs
                        .filter(|bs| bs.mode != BlockStreamMode::Create)
                        .map(|bs| bs.block_id.clone())
                })
                .or_else(|| {
                    if reply.is_some() || active_bs.is_some() {
                        None
                    } else {
                        self.anchor_message_id.clone()
                    }
                })
        };
        let reply_message_id = if active_bs.is_some() {
            None
        } else {
            reply.map(|reply| reply.message_id.clone())
        };
        let reply_to_message_id = if active_bs.is_some() {
            None
        } else {
            reply.and_then(|reply| reply.reply_to.clone())
        };
        let verb = match self.state {
            LiveOutputState::Idle => "idle",
            LiveOutputState::Tool => "tool",
            LiveOutputState::Thinking => "thinking",
            LiveOutputState::Writing => {
                if let Some(bs) = active_bs {
                    if bs.mode == BlockStreamMode::Create {
                        "writing"
                    } else {
                        "editing"
                    }
                } else if anchor_message_id.is_some() && reply_message_id.is_none() {
                    "editing"
                } else {
                    "writing"
                }
            }
        };
        let block_id = if is_idle {
            None
        } else {
            active_bs
                .map(|bs| bs.block_id.clone())
                .or_else(|| anchor_message_id.clone())
                .or_else(|| reply_message_id.clone())
                .or_else(|| work_message_id.clone())
                .or_else(|| reply_to_message_id.clone())
                .or_else(|| self.trigger_message_id.clone())
        };
        let object = if is_tool {
            match (self.tool_name.as_deref(), self.tool_detail.as_deref()) {
                (Some(name), Some(detail)) => {
                    Some(truncate_working_object(&format!("{name} · {detail}")))
                }
                (Some(name), None) => Some(truncate_working_object(name)),
                (None, Some(detail)) => Some(truncate_working_object(detail)),
                (None, None) => None,
            }
        } else {
            None
        };
        let phase_since = if is_idle { None } else { self.phase_since_ms };
        let working_presence = Some(WorkingPresenceInput {
            block_id,
            verb: verb.to_string(),
            object,
            waiting_on: None,
            since: phase_since,
        });
        LiveOutputFrame {
            channel_id: self.channel_id.clone(),
            segment_id: reply.map_or_else(|| self.segment_id.clone(), |r| r.segment_id.clone()),
            state: self.state,
            append,
            tool_name: self.tool_name.clone(),
            tool_detail: if is_tool {
                self.tool_detail.clone()
            } else {
                None
            },
            tool_diff: if is_tool {
                self.tool_diff.clone()
            } else {
                None
            },
            work_message_id,
            anchor_message_id,
            phase_since,
            working_presence,
            reply_message_id,
            reply_to_message_id,
            reply_after_message_id,
            reply_under_message_id,
            edit_message_id,
            edit_mode,
            reply_abandoned: None,
        }
    }

    fn abandoned_frame(&self, reply: &ReplyRef) -> LiveOutputFrame {
        LiveOutputFrame {
            reply_abandoned: Some(true),
            ..self.frame(Some(reply), None)
        }
    }

    fn abandoned_edit_frame(&self, block_id: &str, segment_id: &str) -> LiveOutputFrame {
        let mut frame = self.frame_with_placement(None, None, None);
        frame.segment_id = segment_id.to_string();
        frame.edit_message_id = Some(block_id.to_string());
        frame.reply_abandoned = Some(true);
        frame
    }
}

fn new_id() -> String {
    uuid::Uuid::new_v4().to_string()
}

use xmatrix_cli_core::instant::now_utc_rfc3339_or_epoch as now_rfc3339;

fn now_unix_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| u64::try_from(d.as_millis()).unwrap_or(u64::MAX))
        .unwrap_or(0)
}

fn truncate_working_object(text: &str) -> String {
    let trimmed = text.trim();
    if trimmed.chars().count() <= LIVE_OUTPUT_TOOL_DETAIL_MAX_CHARS {
        return trimmed.to_string();
    }
    let prefix: String = trimmed
        .chars()
        .take(LIVE_OUTPUT_TOOL_DETAIL_MAX_CHARS.saturating_sub(1))
        .collect();
    format!("{prefix}…")
}

/// The start of `text` one frame carries (bounded in UTF-16 code units to match JS `.length`).
fn piece(text: &str) -> &str {
    piece_max_utf16(text, LIVE_OUTPUT_APPEND_MAX_CHARS)
}

/// Slices a UTF-8 prefix whose UTF-16 code-unit length (matching JS `string.length`
/// validated by Hub `BLOCK_STREAM_DELTA_MAX_CHARS`) never exceeds `max_utf16_units`.
fn piece_max_utf16(text: &str, max_utf16_units: usize) -> &str {
    let mut units = 0usize;
    for (idx, ch) in text.char_indices() {
        let next = units + ch.len_utf16();
        if next > max_utf16_units {
            return &text[..idx];
        }
        units = next;
    }
    text
}

fn build_active_block_stream(
    channel_id: &str,
    draft_message_id: &str,
    placement: &DraftPlacement,
    reply_to: Option<&str>,
    turn: &TurnWrites,
) -> Option<ActiveBlockStream> {
    if reply_to.is_some_and(|id| id.starts_with('#')) {
        return None;
    }
    match placement {
        DraftPlacement::Edit { block_id, mode } => {
            // A second open on an uncommitted create could overtake its close.
            // Keep the in-place preview and serialize the PATCH behind the create.
            if block_id.starts_with('#') || turn.pending(block_id) {
                return None;
            }
            let (base_body, expected_entity_version) =
                match crate::runtime_marked_reply::known_block_snapshot(channel_id, block_id) {
                    Some((body, version)) => (Some(body), version),
                    None => (
                        None,
                        crate::runtime_marked_reply::known_block_version(channel_id, block_id),
                    ),
                };
            Some(ActiveBlockStream {
                block_id: block_id.clone(),
                mode: if *mode == "append" {
                    BlockStreamMode::Append
                } else {
                    BlockStreamMode::Replace
                },
                placement: None,
                base_body,
                expected_entity_version,
                opened: false,
                sent_bytes: 0,
                seq: 0,
                ws_generation: 0,
                reopening: false,
            })
        }
        DraftPlacement::After(target) => {
            if target.starts_with('#') {
                return None;
            }
            Some(ActiveBlockStream {
                block_id: draft_message_id.to_string(),
                mode: BlockStreamMode::Create,
                placement: Some(BlockStreamPlacement {
                    after_message_id: Some(target.clone()),
                    under_message_id: None,
                    reply_to_message_id: reply_to.map(str::to_string),
                }),
                base_body: None,
                expected_entity_version: None,
                opened: false,
                sent_bytes: 0,
                seq: 0,
                ws_generation: 0,
                reopening: false,
            })
        }
        DraftPlacement::Under(target) => {
            if target.starts_with('#') {
                return None;
            }
            Some(ActiveBlockStream {
                block_id: draft_message_id.to_string(),
                mode: BlockStreamMode::Create,
                placement: Some(BlockStreamPlacement {
                    after_message_id: None,
                    under_message_id: Some(target.clone()),
                    reply_to_message_id: reply_to.map(str::to_string),
                }),
                base_body: None,
                expected_entity_version: None,
                opened: false,
                sent_bytes: 0,
                seq: 0,
                ws_generation: 0,
                reopening: false,
            })
        }
        DraftPlacement::Append => Some(ActiveBlockStream {
            block_id: draft_message_id.to_string(),
            mode: BlockStreamMode::Create,
            placement: reply_to.map(|id| BlockStreamPlacement {
                after_message_id: None,
                under_message_id: None,
                reply_to_message_id: Some(id.to_string()),
            }),
            base_body: None,
            expected_entity_version: None,
            opened: false,
            sent_bytes: 0,
            seq: 0,
            ws_generation: 0,
            reopening: false,
        }),
    }
}


#[path = "runtime_live_output_tool_detail.rs"]
mod tool_detail;
#[allow(unused_imports)]
pub(crate) use tool_detail::{compact_path, redact_tool_detail_tokens, sanitize_tool_detail};
use tool_detail::{
    extract_acp_tool_detail, extract_codex_tool_detail, extract_tool_detail_from_input,
};

#[path = "runtime_live_output_dispatch.rs"]
mod dispatch;
#[allow(unused_imports)]
pub(crate) use dispatch::{
    PendingNonFinalContinuation, carry_live_sync_across_continuation, edit_abandoned,
    note_external_steer, observe_trace, reply_abandoned, set_default_reply_anchor, set_human_turn,
    set_trigger_message, take_live_sync_nudge, take_pending_non_final_continuation,
    text_with_message_id, thinking, tool, writes_a_page,
};
use dispatch::{default_reply_placement_for_channel, trigger_message_for_channel};
#[cfg(test)]
#[allow(unused_imports)]
use dispatch::{
    LIVE, Live, ToolEvent, enqueue_block_stream_frames, enrich_tool, report, report_non_final,
    set_pending_non_final_continuation, take_continuation_prior_doc_at, take_human_turn,
    tool_finished, tool_with_id,
};

#[cfg(test)]
#[path = "runtime_live_output_tests.rs"]
mod tests;
