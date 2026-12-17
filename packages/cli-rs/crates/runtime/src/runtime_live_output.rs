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
    extract_acp_diff_path, extract_acp_tool_diff, extract_codex_changes_detail,
    extract_codex_tool_diff, extract_tool_diff_from_input, sanitize_tool_diff, truncate_diff,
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
    Append,
}

impl<'a> ReplyAnchor<'a> {
    pub(crate) fn marker(self) -> Option<(&'static str, &'a str)> {
        match self {
            Self::After(id) => Some(("after", id)),
            Self::Under(id) => Some(("under", id)),
            Self::Append => None,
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
            base_body: None,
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

    /// Drains immediately-due `block_stream_{open,abort}` frames queued on block close/unclose.
    pub(crate) fn drain_block_stream_outbox(&mut self) -> Vec<AgentInstanceClientMessage> {
        self.block_stream_outbox.drain(..).collect()
    }

    /// Produces the next paced `block_stream_open` / `block_stream_delta` chunk plus any queued outbox frames.
    pub(crate) fn take_block_stream_frames(&mut self) -> Vec<AgentInstanceClientMessage> {
        let mut frames: Vec<AgentInstanceClientMessage> =
            self.block_stream_outbox.drain(..).collect();
        if let Some(draft) = self.draft.as_mut()
            && let Some(bs) = draft.block_stream.as_mut()
        {
            if !bs.opened {
                frames.extend(bs.open_frame(&self.channel_id, &draft.text));
            } else if draft.text.len() > bs.sent_bytes {
                let chunk =
                    piece_max_utf16(&draft.text[bs.sent_bytes..], BLOCK_STREAM_DELTA_MAX_CHARS)
                        .to_string();
                if !chunk.is_empty() {
                    bs.sent_bytes += chunk.len();
                    bs.seq += 1;
                    frames.push(AgentInstanceClientMessage::BlockStreamDelta {
                        channel_id: self.channel_id.clone(),
                        block_id: bs.block_id.clone(),
                        seq: bs.seq,
                        append: chunk,
                    });
                }
            }
        }
        frames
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
                while bs.sent_bytes < body.len() {
                    if !body.is_char_boundary(bs.sent_bytes) {
                        break;
                    }
                    let chunk =
                        piece_max_utf16(&body[bs.sent_bytes..], BLOCK_STREAM_DELTA_MAX_CHARS)
                            .to_string();
                    if chunk.is_empty() {
                        break;
                    }
                    bs.sent_bytes += chunk.len();
                    bs.seq += 1;
                    self.block_stream_outbox.push_back(
                        AgentInstanceClientMessage::BlockStreamDelta {
                            channel_id: self.channel_id.clone(),
                            block_id: bs.block_id.clone(),
                            seq: bs.seq,
                            append: chunk,
                        },
                    );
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

/// The start of `text` one frame carries.
fn piece(text: &str) -> &str {
    piece_max(text, LIVE_OUTPUT_APPEND_MAX_CHARS)
}

fn piece_max(text: &str, max_chars: usize) -> &str {
    text.char_indices()
        .nth(max_chars)
        .map_or(text, |(end, _)| &text[..end])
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
            Some(ActiveBlockStream {
                block_id: block_id.clone(),
                mode: if *mode == "append" {
                    BlockStreamMode::Append
                } else {
                    BlockStreamMode::Replace
                },
                placement: None,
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
            opened: false,
            sent_bytes: 0,
            seq: 0,
            ws_generation: 0,
            reopening: false,
        }),
    }
}

/// Sanitizes a tool target summary into a single-line, redacted string of at
/// most `LIVE_OUTPUT_TOOL_DETAIL_MAX_CHARS` chars. Never returns secrets or
/// control characters.
pub(crate) fn sanitize_tool_detail(raw: &str) -> Option<String> {
    let first_line = raw.lines().find(|line| !line.trim().is_empty())?;
    let collapsed: String = first_line
        .chars()
        .map(|c| {
            if c.is_control() || c.is_whitespace() || c == '\u{FEFF}' {
                ' '
            } else {
                c
            }
        })
        .collect();
    let redacted = redact_tool_detail_tokens(&collapsed);
    let trimmed = redacted.trim();
    if trimmed.is_empty() {
        return None;
    }
    if trimmed.chars().count() <= LIVE_OUTPUT_TOOL_DETAIL_MAX_CHARS {
        return Some(trimmed.to_string());
    }
    let mut out: String = trimmed
        .chars()
        .take(LIVE_OUTPUT_TOOL_DETAIL_MAX_CHARS - 1)
        .collect();
    out.push('…');
    Some(out)
}

fn is_secret_key(key: &str) -> bool {
    let lower = key.trim_start_matches('-').to_ascii_lowercase();
    [
        "token",
        "secret",
        "password",
        "passwd",
        "api_key",
        "apikey",
        "api-key",
        "auth",
        "cookie",
        "credential",
        "private_key",
        "private-key",
    ]
    .iter()
    .any(|needle| lower.contains(needle))
}

fn is_secret_token(word: &str) -> bool {
    let clean = word.trim_matches(|c: char| matches!(c, '"' | '\'' | ',' | ';' | ')' | '('));
    const PREFIXES: &[&str] = &[
        "sk-",
        "sk_live_",
        "sk_test_",
        "rk_live_",
        "rk_test_",
        "whsec_",
        "ghp_",
        "gho_",
        "ghu_",
        "ghs_",
        "ghr_",
        "github_pat_",
        "xoxb-",
        "xoxp-",
        "xoxa-",
        "xoxs-",
        "glpat-",
        "AKIA",
        "AIza",
    ];
    PREFIXES.iter().any(|prefix| clean.starts_with(prefix))
        || (clean.starts_with("eyJ") && clean.len() >= 20 && clean.contains('.'))
}

fn redact_url_secrets(word: &str) -> Option<String> {
    let scheme_end = word.find("://")?;
    let after_scheme = &word[scheme_end + 3..];
    let authority_end = after_scheme
        .find(['/', '?', '#'])
        .unwrap_or(after_scheme.len());
    let authority = &after_scheme[..authority_end];
    let mut result = String::with_capacity(word.len());
    result.push_str(&word[..scheme_end + 3]);
    if let Some(at) = authority.rfind('@') {
        result.push_str("[redacted]@");
        result.push_str(&authority[at + 1..]);
    } else {
        result.push_str(authority);
    }
    let rest = &after_scheme[authority_end..];
    if let Some(q) = rest.find('?') {
        result.push_str(&rest[..=q]);
        let (query, frag) = match rest[q + 1..].find('#') {
            Some(f) => (&rest[q + 1..q + 1 + f], Some(&rest[q + 1 + f..])),
            None => (&rest[q + 1..], None),
        };
        let parts: Vec<String> = query
            .split('&')
            .map(|pair| match pair.split_once('=') {
                Some((k, _)) if is_secret_key(k) => format!("{k}=[redacted]"),
                _ => pair.to_string(),
            })
            .collect();
        result.push_str(&parts.join("&"));
        if let Some(frag) = frag {
            result.push_str(frag);
        }
    } else {
        result.push_str(rest);
    }
    Some(result)
}

pub(crate) fn redact_tool_detail_tokens(text: &str) -> String {
    let mut out = Vec::new();
    let mut redact_next = false;
    for raw_word in text.split_whitespace() {
        if redact_next {
            let suffix: String = raw_word
                .chars()
                .rev()
                .take_while(|c| matches!(c, '\'' | '"' | ',' | ';'))
                .collect::<String>()
                .chars()
                .rev()
                .collect();
            out.push(format!("[redacted]{suffix}"));
            redact_next = false;
            continue;
        }
        let lower = raw_word.to_ascii_lowercase();
        if lower == "bearer" || lower == "basic" {
            out.push(raw_word.to_string());
            redact_next = true;
            continue;
        }
        if raw_word.starts_with('-') && !raw_word.contains('=') && is_secret_key(raw_word) {
            out.push(raw_word.to_string());
            redact_next = true;
            continue;
        }
        if let Some(redacted_url) = redact_url_secrets(raw_word) {
            out.push(redacted_url);
            continue;
        }
        if let Some((key, val)) = raw_word.split_once('=')
            && !key.is_empty()
            && (is_secret_key(key) || is_secret_token(val))
        {
            out.push(format!("{key}=[redacted]"));
            continue;
        }
        if is_secret_token(raw_word) {
            out.push("[redacted]".to_string());
            continue;
        }
        out.push(raw_word.to_string());
    }
    out.join(" ")
}

/// Compact display form of a filesystem path (keeps at most the trailing 3
/// segments for long absolute paths so the relevant filename stays visible).
pub(crate) fn compact_path(path: &str) -> String {
    let trimmed = path.trim();
    let sep = if trimmed.contains('\\') && !trimmed.contains('/') {
        '\\'
    } else {
        '/'
    };
    let parts: Vec<&str> = trimmed.split(sep).filter(|part| !part.is_empty()).collect();
    if parts.len() > 4 && (trimmed.starts_with('/') || trimmed.chars().nth(1) == Some(':')) {
        parts[parts.len() - 3..].join("/")
    } else {
        trimmed.to_string()
    }
}

/// Extracts a safe, allowlisted target summary from structured tool arguments.
/// Never reads tool outputs or file contents.
fn extract_tool_detail_from_input(input: Option<&Value>) -> Option<String> {
    let map = input?.as_object()?;
    for key in ["toolSummary", "description"] {
        if let Some(value) = map.get(key).and_then(Value::as_str)
            && let Some(detail) = sanitize_tool_detail(value)
        {
            return Some(detail);
        }
    }
    for key in [
        "file_path",
        "path",
        "Path",
        "TargetFile",
        "notebook_path",
        "SearchPath",
        "DirectoryPath",
    ] {
        if let Some(value) = map.get(key).and_then(Value::as_str)
            && !value.trim().is_empty()
        {
            return sanitize_tool_detail(&compact_path(value));
        }
    }
    for key in ["pattern", "Pattern", "query", "Query", "url", "Url", "uri"] {
        if let Some(value) = map.get(key).and_then(Value::as_str)
            && let Some(detail) = sanitize_tool_detail(value)
        {
            return Some(detail);
        }
    }
    for key in ["command", "CommandLine"] {
        match map.get(key) {
            Some(Value::String(command)) => {
                if let Some(detail) = sanitize_tool_detail(command) {
                    return Some(detail);
                }
            }
            Some(Value::Array(words)) => {
                let joined = words
                    .iter()
                    .filter_map(Value::as_str)
                    .collect::<Vec<_>>()
                    .join(" ");
                if let Some(detail) = sanitize_tool_detail(&joined) {
                    return Some(detail);
                }
            }
            _ => {}
        }
    }
    None
}

fn extract_acp_tool_detail(update: Option<&Value>) -> Option<String> {
    let update = update?;
    if let Some(path) = update
        .get("locations")
        .and_then(Value::as_array)
        .and_then(|items| items.first())
        .and_then(|loc| loc.get("path"))
        .and_then(Value::as_str)
        .filter(|path| !path.trim().is_empty())
    {
        return sanitize_tool_detail(&compact_path(path));
    }
    if let Some(path) = extract_acp_diff_path(Some(update)) {
        return sanitize_tool_detail(&path);
    }
    extract_tool_detail_from_input(update.get("rawInput").or_else(|| update.get("args")))
}

fn extract_codex_tool_detail(payload: &Value) -> Option<String> {
    let details = payload.get("details");
    extract_codex_changes_detail(payload)
        .and_then(|path| sanitize_tool_detail(&path))
        .or_else(|| extract_tool_detail_from_input(details))
        .or_else(|| extract_tool_detail_from_input(details.and_then(|d| d.get("input"))))
        .or_else(|| extract_tool_detail_from_input(details.and_then(|d| d.get("args"))))
        .or_else(|| {
            details
                .and_then(|d| d.get("arguments"))
                .and_then(Value::as_str)
                .and_then(|raw| serde_json::from_str::<Value>(raw).ok())
                .and_then(|parsed| extract_tool_detail_from_input(Some(&parsed)))
        })
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct PendingNonFinalContinuation {
    pub(crate) made_tool_progress: bool,
    pub(crate) last_channel_say_at: Option<std::time::Instant>,
}

struct Live {
    reporter: Reporter,
    /// A [`drive`] task is running for this Channel.
    driving: bool,
    last_frame: Option<tokio::time::Instant>,
    /// Set on `turn_completed` when the runtime requested deferred handling
    /// (`deferNonFinalContinuation: true`) and the turn ended right after a
    /// non-final prose `⟦doc …⟧` block without yielding or finalizing.
    pending_non_final_continuation: Option<PendingNonFinalContinuation>,
    /// Preserves the last Channel doc timestamp across an in-turn non-final
    /// continuation so `LiveSyncWatchdog` does not falsely reset to "nothing
    /// written yet" on the resumed sub-turn.
    continuation_prior_doc_at: Option<std::time::Instant>,
}

static LIVE: LazyLock<Mutex<HashMap<String, Live>>> = LazyLock::new(Default::default);
static TRIGGER_MESSAGES: LazyLock<Mutex<HashMap<String, String>>> = LazyLock::new(Default::default);
static DEFAULT_REPLY_PLACEMENTS: LazyLock<Mutex<HashMap<String, DraftPlacement>>> =
    LazyLock::new(Default::default);
static HUMAN_TURNS: LazyLock<Mutex<HashMap<String, bool>>> = LazyLock::new(Default::default);

fn trigger_message_for_channel(channel_id: &str) -> Option<String> {
    locked(&TRIGGER_MESSAGES).get(channel_id).cloned()
}

fn default_reply_placement_for_channel(channel_id: &str) -> Option<DraftPlacement> {
    locked(&DEFAULT_REPLY_PLACEMENTS).get(channel_id).cloned()
}

pub(crate) fn set_human_turn(channel_id: Option<&str>, is_human: bool) {
    let Some(channel_id) = channel_id.map(str::trim).filter(|id| !id.is_empty()) else {
        return;
    };
    let mut turns = locked(&HUMAN_TURNS);
    if is_human {
        turns.insert(channel_id.to_string(), true);
    } else {
        turns.remove(channel_id);
    }
}

fn take_human_turn(channel_id: &str) -> bool {
    locked(&HUMAN_TURNS).remove(channel_id).unwrap_or(false)
}

fn update_channel_slot<T: Clone + 'static>(
    table: &'static Mutex<HashMap<String, T>>,
    channel_id: Option<&str>,
    next: Option<T>,
    apply_live: impl FnOnce(&mut Reporter, Option<T>),
) {
    let Some(channel_id) = channel_id.map(str::trim).filter(|id| !id.is_empty()) else {
        return;
    };
    {
        let mut slots = locked(table);
        if let Some(id) = next.clone() {
            slots.insert(channel_id.to_string(), id);
        } else {
            slots.remove(channel_id);
        }
    }
    if let Some(live) = locked(&LIVE).get_mut(channel_id) {
        apply_live(&mut live.reporter, next);
    }
}

/// Records or clears the turn's default reply location for an edit or insert.
pub(crate) fn set_default_reply_anchor(channel_id: Option<&str>, anchor: Option<ReplyAnchor<'_>>) {
    let placement = anchor.map(|anchor| match anchor {
        ReplyAnchor::After(id) => DraftPlacement::After(id.to_owned()),
        ReplyAnchor::Under(id) => DraftPlacement::Under(id.to_owned()),
        ReplyAnchor::Append => DraftPlacement::Append,
    });
    update_channel_slot(
        &DEFAULT_REPLY_PLACEMENTS,
        channel_id,
        placement,
        Reporter::set_default_reply_placement,
    );
}

/// Records or clears the triggering Channel message id for `channel_id` so live
/// working-presence frames can anchor to it as the final `blockId` fallback.
pub(crate) fn set_trigger_message(channel_id: Option<&str>, message_id: Option<&str>) {
    let message_id = message_id
        .map(str::trim)
        .filter(|id| !id.is_empty())
        .map(str::to_owned);
    update_channel_slot(
        &TRIGGER_MESSAGES,
        channel_id,
        message_id,
        Reporter::set_trigger_message_id,
    );
}

/// Keep stream progress and the non-blocking writer enqueue under the same LIVE
/// lock. Otherwise the timer can enqueue a delta before report enqueues its open,
/// or a close can overtake the timer's last delta. No network I/O is awaited.
fn enqueue_block_stream_frames(
    reporter: &mut Reporter,
    relay: &AgentInstanceConnectionClient,
    frames: Vec<AgentInstanceClientMessage>,
) -> bool {
    let mut sent_any = false;
    let generation = relay.connection_generation();
    for frame in frames {
        let (is_open, is_abort, stream_block_id) = match &frame {
            AgentInstanceClientMessage::BlockStreamOpen { block_id, .. } => {
                (true, false, Some(block_id.clone()))
            }
            AgentInstanceClientMessage::BlockStreamDelta { block_id, .. } => {
                (false, false, Some(block_id.clone()))
            }
            AgentInstanceClientMessage::BlockStreamAbort { block_id, .. } => {
                (false, true, Some(block_id.clone()))
            }
            _ => (false, false, None),
        };
        if is_abort {
            let frame_retry = frame.clone();
            if relay.send_block_stream_frame(frame) {
                sent_any = true;
            } else {
                // Re-queue failed Abort at front of outbox so reconnect clears stale viewer preview.
                reporter.block_stream_outbox.push_front(frame_retry);
                break;
            }
        } else if relay.send_block_stream_frame(frame) {
            sent_any = true;
            if is_open && let Some(block_id) = stream_block_id {
                reporter.note_block_stream_opened_generation(&block_id, generation);
            }
        } else {
            if let Some(block_id) = stream_block_id {
                reporter.block_stream_open_dropped(&block_id);
            }
            // Do not enqueue subsequent orphan Deltas after an Open or Delta failed to send.
            break;
        }
    }
    sent_any
}

/// Change what `channel_id` reports, see that its frames go out, and publish
/// any finished work spans to the Channel activity timeline.
fn report<T>(
    relay: &Arc<AgentInstanceConnectionClient>,
    channel_id: &str,
    change: impl FnOnce(&mut Reporter) -> T,
) -> T {
    let block_stream_enabled = relay.hub_accepts(BLOCK_STREAM_V1_CAPABILITY);
    let (changed, committed, wake_driver) = {
        let mut all = locked(&LIVE);
        let live = all.entry(channel_id.to_string()).or_insert_with(|| Live {
            reporter: Reporter::new(channel_id),
            driving: false,
            last_frame: None,
            pending_non_final_continuation: None,
            continuation_prior_doc_at: None,
        });
        live.reporter.set_use_block_stream(block_stream_enabled);
        live.reporter
            .reset_block_stream_if_reconnected(relay.connection_generation());
        let changed = change(&mut live.reporter);
        let committed = live.reporter.take_committed_work();
        let frames = live.reporter.drain_block_stream_outbox();
        enqueue_block_stream_frames(&mut live.reporter, relay, frames);
        let wake_driver = live.driving && live.reporter.has_pending_block_stream();
        if live.reporter.active() && !live.driving {
            live.driving = true;
            tokio::spawn(drive(
                relay.clone(),
                channel_id.to_string(),
                live.last_frame,
            ));
        }
        (changed, committed, wake_driver)
    };
    if wake_driver {
        relay.live_output_wanted_notify().notify_one();
    }
    for work in committed {
        publish_work_activity(relay, channel_id, work.message_id, work.activity);
    }
    changed
}

/// Writes `channel_id`'s frames on a timer, so text reaches a watcher within
/// [`FRAME_EVERY`] whether or not more follows it, and ends once the Instance
/// is idle and nothing is left to say.
async fn drive(
    relay: Arc<AgentInstanceConnectionClient>,
    channel_id: String,
    last_frame: Option<tokio::time::Instant>,
) {
    if let Some(last) = last_frame {
        tokio::time::sleep_until(last + FRAME_EVERY).await;
    }
    let notify = relay.live_output_wanted_notify();
    loop {
        let notified = notify.notified();
        tokio::pin!(notified);
        notified.as_mut().enable();
        let wanted = relay.live_output_wanted(&channel_id);
        let block_stream_enabled = relay.hub_accepts(BLOCK_STREAM_V1_CAPABILITY);
        let (checkpoint, more_block_stream, stop) = {
            let mut all = locked(&LIVE);
            let Some(live) = all.get_mut(&channel_id) else {
                return;
            };
            live.reporter.set_use_block_stream(block_stream_enabled);
            live.reporter
                .reset_block_stream_if_reconnected(relay.connection_generation());
            let block_stream_frames = live.reporter.take_block_stream_frames();
            let sent_bs = enqueue_block_stream_frames(&mut live.reporter, &relay, block_stream_frames);
            if let Some(frame) = live.reporter.next_frame(wanted) {
                live.last_frame = Some(tokio::time::Instant::now());
                if !relay.send_live_output(frame) {
                    live.reporter.frame_dropped();
                }
            } else if sent_bs {
                live.last_frame = Some(tokio::time::Instant::now());
            }
            let checkpoint = live
                .reporter
                .take_due_work_checkpoint(std::time::Instant::now());
            // A token arriving just after a delta must not wake a sleeping
            // unwatched driver for every token and bypass the normal frame rate.
            let more_block_stream = sent_bs || live.reporter.has_pending_block_stream();
            let stop = !live.reporter.active();
            if stop {
                live.driving = false;
            }
            (checkpoint, more_block_stream, stop)
        };
        if let Some(work) = checkpoint {
            publish_work_activity(&relay, &channel_id, work.message_id, work.activity);
        }
        if stop {
            return;
        }
        if wanted || more_block_stream {
            tokio::time::sleep(FRAME_EVERY).await;
        } else {
            tokio::select! {
                _ = tokio::time::sleep(UNWATCHED_POLL) => {}
                _ = notified => {}
            }
        }
    }
}

/// Whether the harness's text in `channel_id` is answering a Page co-write turn:
/// all of its output goes to that Page rather than the Channel, so markers in it
/// are the Page's business and not Channel replies.
///
/// Do not gate on `runtime_page_output::enabled(channel_id)`: the Hub advertises
/// `page_assistant_output_v1` for every Channel so it can scan ordinary turns for
/// inline `⟦write page:...⟧` blocks, and gating on it swallows every `⟦say⟧` reply.
pub(crate) fn writes_a_page(channel_id: &str) -> bool {
    crate::runtime_page_co_write::answering(channel_id)
}

/// The harness wrote `delta` in its turn for `channel_id`.
pub(crate) fn text_with_message_id(
    relay: &Arc<AgentInstanceConnectionClient>,
    agent: &SerializedAgent,
    channel_id: &str,
    message_id: Option<&str>,
    delta: &str,
) {
    if delta.is_empty() {
        return;
    }
    let ends = report(relay, channel_id, |reporter| {
        if writes_a_page(channel_id) {
            reporter.local_text();
            Vec::new()
        } else {
            reporter.text_for_message(message_id, delta)
        }
    });
    crate::runtime_marked_reply::ended(relay, agent, channel_id, ends, true);
}

pub(crate) fn thinking(
    relay: &Arc<AgentInstanceConnectionClient>,
    agent: &SerializedAgent,
    channel_id: &str,
) {
    let ends = report(relay, channel_id, Reporter::thinking);
    crate::runtime_marked_reply::ended(relay, agent, channel_id, ends, false);
}

fn report_non_final(
    relay: &Arc<AgentInstanceConnectionClient>,
    agent: &SerializedAgent,
    channel_id: &str,
    change: impl FnOnce(&mut Reporter) -> Vec<ReplyEnd>,
) {
    let ends = report(relay, channel_id, change);
    crate::runtime_marked_reply::ended(relay, agent, channel_id, ends, false);
}

/// The harness started a tool with an optional sanitized target detail and file diff.
pub(crate) fn tool(
    relay: &Arc<AgentInstanceConnectionClient>,
    agent: &SerializedAgent,
    channel_id: &str,
    name: Option<&str>,
    detail: Option<&str>,
    diff: Option<&str>,
) {
    report_non_final(relay, agent, channel_id, |r| {
        r.tool_with_id(None, name, detail, diff, false)
    });
}

struct ToolEvent<'a> {
    call_id: Option<&'a str>,
    name: Option<&'a str>,
    detail: Option<&'a str>,
    diff: Option<&'a str>,
    finished: bool,
}

fn tool_with_id(
    relay: &Arc<AgentInstanceConnectionClient>,
    agent: &SerializedAgent,
    channel_id: &str,
    event: ToolEvent<'_>,
) {
    report_non_final(relay, agent, channel_id, |r| {
        r.tool_with_id(event.call_id, event.name, event.detail, event.diff, event.finished)
    });
}

fn tool_finished(
    relay: &Arc<AgentInstanceConnectionClient>,
    agent: &SerializedAgent,
    channel_id: &str,
    call_id: Option<&str>,
) {
    report_non_final(relay, agent, channel_id, |r| r.tool_finished(call_id));
}

fn enrich_tool(
    relay: &Arc<AgentInstanceConnectionClient>,
    agent: &SerializedAgent,
    channel_id: &str,
    event: ToolEvent<'_>,
) {
    report_non_final(relay, agent, channel_id, |r| {
        r.enrich_tool_with_id(event.call_id, event.name, event.detail, event.diff, event.finished)
    });
}

/// Returns a mid-turn live-sync nudge when `channel_id`'s active turn has gone
/// silent during multi-step tool work or dropped bare narration outside `⟦say⟧`.
pub(crate) fn take_live_sync_nudge(channel_id: &str) -> Option<String> {
    if writes_a_page(channel_id) {
        return None;
    }
    locked(&LIVE)
        .get_mut(channel_id)
        .and_then(|live| live.reporter.take_live_sync_nudge(std::time::Instant::now()))
}

/// Records that an external human steer entered `channel_id`'s active turn so
/// the live-sync watchdog backs off instead of stacking a reminder on top.
pub(crate) fn note_external_steer(channel_id: &str) {
    if let Some(live) = locked(&LIVE).get_mut(channel_id) {
        live.reporter.note_external_steer(std::time::Instant::now());
    }
}

/// Consumes whether `channel_id`'s most recent completed turn ended right after
/// a non-final prose `⟦doc …⟧` block and asked the caller to continue in-turn.
pub(crate) fn take_pending_non_final_continuation(
    channel_id: &str,
) -> Option<PendingNonFinalContinuation> {
    locked(&LIVE)
        .get_mut(channel_id)
        .and_then(|live| live.pending_non_final_continuation.take())
}

fn set_pending_non_final_continuation(
    channel_id: &str,
    pending: Option<PendingNonFinalContinuation>,
) {
    if let Some(live) = locked(&LIVE).get_mut(channel_id) {
        live.pending_non_final_continuation = pending;
    }
}

/// Preserves prior Channel document awareness into the next `turn_started`
/// event for an in-turn non-final continuation so `LiveSyncWatchdog` keeps
/// using extended silence thresholds instead of firing "nothing written yet".
pub(crate) fn carry_live_sync_across_continuation(
    channel_id: &str,
    last_channel_say_at: Option<std::time::Instant>,
) {
    if let Some(live) = locked(&LIVE).get_mut(channel_id) {
        live.continuation_prior_doc_at =
            Some(last_channel_say_at.unwrap_or_else(std::time::Instant::now));
    }
}

fn take_continuation_prior_doc_at(channel_id: &str) -> Option<std::time::Instant> {
    locked(&LIVE)
        .get_mut(channel_id)
        .and_then(|live| live.continuation_prior_doc_at.take())
}

/// The reply `reply` was refused: watchers showing it drop it.
pub(crate) fn reply_abandoned(
    relay: &Arc<AgentInstanceConnectionClient>,
    channel_id: &str,
    reply: &ReplyRef,
) {
    report(relay, channel_id, |reporter| reporter.abandon(reply));
}

/// The streamed in-place edit onto `block_id` was refused: watchers retract its settling preview.
pub(crate) fn edit_abandoned(
    relay: &Arc<AgentInstanceConnectionClient>,
    channel_id: &str,
    block_id: &str,
    segment_id: &str,
) {
    report(relay, channel_id, |reporter| {
        reporter.abandon_edit(block_id, segment_id)
    });
}

/// A trace this runtime publishes for a turn in `channel_id`: every backend
/// reports its turn's start and end, its text, its reasoning and its tool
/// calls this way. Returns whether the trace ends a turn.
pub(crate) fn observe_trace(
    relay: &Arc<AgentInstanceConnectionClient>,
    agent: &SerializedAgent,
    channel_id: &str,
    phase: &str,
    source: &str,
    payload: &Value,
) -> bool {
    let field = |pointer: &str| payload.pointer(pointer).and_then(Value::as_str);
    match phase {
        "assistant_delta"
            if source != CLAUDE_SOURCE
                && payload.get("liveStreamed") != Some(&Value::Bool(true)) =>
        {
            if let Some(delta) = field("/delta") {
                text_with_message_id(relay, agent, channel_id, field("/messageId"), delta);
            }
        }
        "tool_call_started" => {
            let call_id = field("/item/id");
            let tool_name = field("/item/name");
            let input = payload
                .pointer("/item/input")
                .or_else(|| payload.pointer("/item/arguments"));
            let detail = extract_tool_detail_from_input(input);
            let diff = extract_tool_diff_from_input(tool_name, input);
            tool_with_id(relay, agent, channel_id, ToolEvent {
                call_id,
                name: tool_name,
                detail: detail.as_deref(),
                diff: diff.as_deref(),
                finished: false,
            });
        }
        // An ACP tool call names its kind (read, edit, execute); its title can
        // quote raw input, so detail and diff are taken only from allowlisted
        // locations, diff content blocks, and rawInput fields.
        "tool_call" => {
            let update = payload.get("update");
            let call_id = field("/update/toolCallId");
            let detail = extract_acp_tool_detail(update);
            let diff = extract_acp_tool_diff(update);
            let finished = matches!(
                field("/update/status"),
                Some("completed" | "failed" | "cancelled" | "canceled" | "error")
            );
            tool_with_id(relay, agent, channel_id, ToolEvent {
                call_id,
                name: field("/update/kind"),
                detail: detail.as_deref(),
                diff: diff.as_deref(),
                finished,
            });
        }
        "tool_call_update" => {
            let update = payload.get("update");
            let call_id = field("/update/toolCallId");
            let detail = extract_acp_tool_detail(update);
            let diff = extract_acp_tool_diff(update);
            let status = field("/update/status");
            let finished = matches!(
                status,
                Some("completed" | "failed" | "cancelled" | "canceled" | "error")
            );
            if detail.is_some() || diff.is_some() || finished {
                enrich_tool(relay, agent, channel_id, ToolEvent {
                    call_id,
                    name: field("/update/kind"),
                    detail: detail.as_deref(),
                    diff: diff.as_deref(),
                    finished,
                });
            }
        }
        "tool_result" => {
            let call_id = field("/item/tool_use_id").or_else(|| field("/item/id"));
            tool_finished(relay, agent, channel_id, call_id);
        }
        "runtime_event" => match (field("/category"), field("/status")) {
            (Some("reasoning"), _) => thinking(relay, agent, channel_id),
            (Some("tool"), Some("started")) => {
                let call_id = field("/itemId")
                    .or_else(|| field("/details/itemId"))
                    .or_else(|| field("/details/callId"));
                let name = field("/toolName").or_else(|| field("/itemType"));
                let detail = extract_codex_tool_detail(payload);
                let diff = extract_codex_tool_diff(payload);
                tool_with_id(relay, agent, channel_id, ToolEvent {
                    call_id,
                    name,
                    detail: detail.as_deref(),
                    diff: diff.as_deref(),
                    finished: false,
                });
            }
            (Some("tool"), Some(status @ ("delta" | "completed"))) => {
                let call_id = field("/itemId")
                    .or_else(|| field("/details/itemId"))
                    .or_else(|| field("/details/callId"));
                let finished = status == "completed";
                let detail = extract_codex_tool_detail(payload);
                let diff = extract_codex_tool_diff(payload);
                if detail.is_some() || diff.is_some() {
                    let name = field("/toolName").or_else(|| field("/itemType"));
                    enrich_tool(relay, agent, channel_id, ToolEvent {
                        call_id,
                        name,
                        detail: detail.as_deref(),
                        diff: diff.as_deref(),
                        finished,
                    });
                } else if finished {
                    tool_finished(relay, agent, channel_id, call_id);
                }
            }
            _ => {}
        },
        "turn_started" if payload.get("continued").and_then(Value::as_bool) != Some(true) => {
            set_pending_non_final_continuation(channel_id, None);
            let prior_doc_at = take_continuation_prior_doc_at(channel_id);
            let ends = report(relay, channel_id, |r| {
                r.turn_started_with_prior_doc(prior_doc_at)
            });
            crate::runtime_marked_reply::ended(relay, agent, channel_id, ends, false);
        }
        "turn_completed" | "turn_interrupted" | "turn_cancelled" | "turn_failed" => {
            let (ends, summary) = report(relay, channel_id, Reporter::turn_ended_with_summary);
            set_default_reply_anchor(Some(channel_id), None);
            let human_turn = take_human_turn(channel_id);
            // Only a turn that ran to its end hears of the reply it left
            // open: one a person stopped is not started again to be told.
            let completed = phase == "turn_completed";
            crate::runtime_marked_reply::ended(relay, agent, channel_id, ends, completed);
            let background_work = payload
                .get("backgroundWork")
                .and_then(Value::as_bool)
                .unwrap_or(false);
            let defer_non_final = payload
                .get("deferNonFinalContinuation")
                .and_then(Value::as_bool)
                .unwrap_or(false);
            let can_recover_base = completed && !writes_a_page(channel_id) && !background_work;
            let recover_unmarked = can_recover_base
                && xmatrix_cli_core::bootstrap::marked_replies_enabled()
                && summary.needs_recovery_for_turn(human_turn);
            let pending_non_final =
                can_recover_base && !recover_unmarked && summary.needs_non_final_continuation();
            set_pending_non_final_continuation(
                channel_id,
                (pending_non_final && defer_non_final).then_some(PendingNonFinalContinuation {
                    made_tool_progress: summary.total_tools > 0,
                    last_channel_say_at: summary.last_channel_say_at,
                }),
            );
            if recover_unmarked {
                crate::runtime_marked_reply::maybe_notify_unmarked_turn(relay, channel_id);
            } else if pending_non_final && !defer_non_final {
                crate::runtime_marked_reply::maybe_notify_non_final_turn(relay, channel_id);
            }
            return true;
        }
        _ => {}
    }
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    const CHANNEL: &str = "channel:1";

    fn reporter() -> Reporter {
        Reporter::new(CHANNEL)
    }

    /// Every frame due now, as a watcher would get them tick after tick.
    fn frames(reporter: &mut Reporter) -> Vec<LiveOutputFrame> {
        std::iter::from_fn(|| reporter.next_frame(true)).collect()
    }

    fn closed(ends: Vec<ReplyEnd>) -> ClosedReply {
        match ends.as_slice() {
            [ReplyEnd::Closed(reply)] => reply.clone(),
            other => panic!("expected one closed reply, got {other:?}"),
        }
    }

    #[test]
    fn text_outside_a_reply_is_reported_as_a_state_and_never_as_words() {
        let mut reporter = reporter();
        assert!(reporter.turn_started().is_empty());
        let first = reporter.next_frame(true).expect("a turn began");
        assert_eq!(
            (
                first.state,
                first.append.clone(),
                first.reply_message_id.clone()
            ),
            (LiveOutputState::Thinking, None, None)
        );
        assert!(reporter.next_frame(true).is_none(), "nothing changed");

        assert!(reporter.text("Let me check the secret config.").is_empty());
        reporter.text(" It says so.");
        let writing = frames(&mut reporter);
        assert_eq!(writing.len(), 1, "more local text is not another frame");
        assert_eq!(
            (writing[0].state, writing[0].append.clone()),
            (LiveOutputState::Writing, None)
        );

        reporter.tool(Some("Bash"), Some("cargo test"), None);
        let tool = reporter.next_frame(true).unwrap();
        assert_eq!(
            (
                tool.state,
                tool.tool_name.as_deref(),
                tool.tool_detail.as_deref(),
            ),
            (LiveOutputState::Tool, Some("Bash"), Some("cargo test"))
        );
        reporter.thinking();
        let thinking = reporter.next_frame(true).unwrap();
        assert_eq!(
            (thinking.state, thinking.tool_name, thinking.tool_detail),
            (LiveOutputState::Thinking, None, None)
        );

        reporter.turn_ended();
        assert_eq!(
            reporter.next_frame(true).unwrap().state,
            LiveOutputState::Idle
        );
        assert!(
            !reporter.active(),
            "an idle Instance has nothing more to say"
        );
    }

    #[test]
    fn a_marked_reply_streams_under_its_message_id_and_closes_into_a_message() {
        let mut reporter = reporter();
        reporter.turn_started();
        let local_segment = reporter.next_frame(true).unwrap().segment_id;
        assert!(
            reporter
                .text("Checking.\n⟦say reply:m-0 final⟧\nThe fix ")
                .is_empty()
        );
        let opened = reporter.next_frame(true).unwrap();
        assert_ne!(opened.segment_id, local_segment, "a reply is its own text");
        assert_eq!(opened.append.as_deref(), Some("The fix "));
        assert_eq!(opened.reply_to_message_id.as_deref(), Some("m-0"));
        let message_id = opened.reply_message_id.clone().expect("the chosen id");

        reporter.text("is ");
        reporter.text("merged.\n");
        let more = reporter.next_frame(true).unwrap();
        assert_eq!(
            more.append.as_deref(),
            Some("is merged.\n"),
            "deltas coalesce"
        );
        assert_eq!(
            (more.segment_id.as_str(), more.reply_message_id.as_deref()),
            (opened.segment_id.as_str(), Some(message_id.as_str()))
        );

        let reply = closed(reporter.text("Done.\n⟦/say⟧ local afterthought"));
        assert_eq!(reply.body, "The fix is merged.\nDone.");
        assert_eq!(reply.reply.message_id, message_id);
        assert_eq!(reply.reply.reply_to.as_deref(), Some("m-0"));
        assert!(reply.final_reply);
        let tail = frames(&mut reporter);
        assert_eq!(tail.len(), 1, "the rest of the reply, and no local words");
        assert_eq!(tail[0].append.as_deref(), Some("Done."));
        assert_eq!(
            tail[0].reply_message_id.as_deref(),
            Some(message_id.as_str())
        );

        // What follows the reply is a new text, and not a reply.
        reporter.tool(Some("Read"), None, None);
        let after = reporter.next_frame(true).unwrap();
        assert_ne!(after.segment_id, opened.segment_id);
        assert_eq!(after.reply_message_id, None);
    }

    #[test]
    fn goal_sentinels_never_leak_into_streamed_preview_or_committed_reply() {
        let mut reporter = reporter();
        reporter.turn_started();
        reporter.next_frame(true);

        reporter.text("⟦say final⟧All verified. <!-");
        let first = reporter.next_frame(true).unwrap();
        assert_eq!(
            first.append.as_deref(),
            Some("All verified. "),
            "partial sentinel prefix must be held back from live preview"
        );

        reporter.text("- GOAL_COM");
        assert!(
            reporter.next_frame(true).is_none(),
            "streaming sentinel chunks must not emit any preview frame"
        );

        let reply = closed(reporter.text("PLETE -->⟦/say⟧"));
        assert_eq!(reply.body, "All verified.");
        assert!(
            frames(&mut reporter)
                .into_iter()
                .filter_map(|frame| frame.append)
                .all(|chunk| !chunk.contains("GOAL_COMPLETE") && !chunk.contains("<!--")),
            "no live frame may carry sentinel text"
        );

        // A reply containing only a goal sentinel closes as empty and sends nothing.
        let ends = reporter.text("⟦say final⟧<!-- GOAL_COMPLETE -->⟦/say⟧");
        assert_eq!(ends, [ReplyEnd::Empty]);
    }

    #[test]
    fn nothing_is_reported_while_no_one_watches_but_the_reply_is_still_closed() {
        let mut reporter = reporter();
        reporter.turn_started();
        reporter.text("⟦say⟧Hello ");
        assert!(reporter.next_frame(false).is_none());
        reporter.text("there.");
        assert!(reporter.next_frame(false).is_none());
        let reply = closed(reporter.text("⟦/say⟧"));
        assert_eq!(reply.body, "Hello there.");
        assert!(reporter.next_frame(false).is_none());
        reporter.turn_ended();
        assert!(reporter.next_frame(false).is_none());
        assert!(!reporter.active());
        assert!(
            reporter.next_frame(true).is_none(),
            "a watcher who comes once it is idle is shown nothing"
        );
    }

    #[test]
    fn a_watcher_who_comes_mid_reply_gets_the_whole_reply_in_a_fresh_segment() {
        let mut reporter = reporter();
        reporter.turn_started();
        reporter.text("⟦say⟧The first half");
        let first = reporter.next_frame(true).unwrap();
        assert_eq!(first.append.as_deref(), Some("The first half"));
        // The watch lapsed while more was written.
        reporter.text(", the middle");
        assert!(reporter.next_frame(false).is_none());
        reporter.text(", the end");
        let again = reporter.next_frame(true).unwrap();
        assert_ne!(again.segment_id, first.segment_id);
        assert_eq!(
            again.append.as_deref(),
            Some("The first half, the middle, the end")
        );
        assert_eq!(again.reply_message_id, first.reply_message_id);
        // A frame the socket had no room for is made up the same way.
        reporter.text(".");
        let lost = reporter.next_frame(true).unwrap();
        assert_eq!(lost.append.as_deref(), Some("."));
        reporter.frame_dropped();
        let whole = reporter.next_frame(true).unwrap();
        assert_ne!(whole.segment_id, again.segment_id);
        assert_eq!(
            whole.append.as_deref(),
            Some("The first half, the middle, the end.")
        );
    }

    #[test]
    fn a_watcher_who_comes_while_it_works_is_shown_what_it_is_doing() {
        let mut reporter = reporter();
        reporter.turn_started();
        reporter.tool(Some("Bash"), None, None);
        assert!(reporter.next_frame(false).is_none());
        assert!(reporter.active(), "it keeps checking while it works");
        let late = reporter.next_frame(true).unwrap();
        assert_eq!(
            (late.state, late.tool_name.as_deref()),
            (LiveOutputState::Tool, Some("Bash"))
        );
    }

    #[test]
    fn long_text_is_split_into_frames_of_bounded_size() {
        let mut reporter = reporter();
        reporter.turn_started();
        frames(&mut reporter);
        let long = "é".repeat(LIVE_OUTPUT_APPEND_MAX_CHARS * 2 + 10);
        reporter.text(&format!("⟦say⟧{long}"));
        let first = reporter.next_frame(true).unwrap();
        assert_eq!(
            first.append.as_ref().map(|text| text.chars().count()),
            Some(LIVE_OUTPUT_APPEND_MAX_CHARS)
        );
        assert!(reporter.active(), "the rest is due on the next tick");
        // Closed with text still unsent: the rest follows, in order, then work resumes.
        let reply = closed(reporter.text("⟦/say⟧"));
        let rest = frames(&mut reporter);
        let (reply_tail, after_reply): (Vec<_>, Vec<_>) = rest
            .iter()
            .partition(|frame| frame.reply_message_id.is_some());
        let sizes: Vec<usize> = reply_tail
            .iter()
            .map(|frame| frame.append.as_ref().unwrap().chars().count())
            .collect();
        assert_eq!(sizes, [LIVE_OUTPUT_APPEND_MAX_CHARS, 10]);
        let shown: String = std::iter::once(&first)
            .chain(reply_tail.iter().copied())
            .filter_map(|frame| frame.append.clone())
            .collect();
        assert_eq!(shown, reply.body);
        assert!(
            reply_tail
                .iter()
                .all(|frame| frame.segment_id == first.segment_id)
        );
        assert_eq!(after_reply.len(), 1);
        assert_eq!(after_reply[0].state, LiveOutputState::Thinking);
        assert_ne!(after_reply[0].segment_id, first.segment_id);
        assert!(after_reply[0].work_message_id.is_some());
    }

    #[test]
    fn a_non_final_reply_resumes_thinking_so_watchers_never_go_blank_mid_turn() {
        let mut reporter = reporter();
        reporter.turn_started();
        let initial_work = reporter.next_frame(true).unwrap().work_message_id.unwrap();

        assert!(reporter.text("⟦say⟧Ack, checking now.").is_empty());
        let streamed = reporter.next_frame(true).unwrap();
        assert_eq!(streamed.append.as_deref(), Some("Ack, checking now."));
        let reply_id = streamed.reply_message_id.clone().unwrap();

        // Closing a non-final reply with no remaining text still emits a fresh Thinking frame.
        let closed_reply = closed(reporter.text("⟦/say⟧"));
        assert_eq!(closed_reply.reply.message_id, reply_id);
        assert!(!closed_reply.final_reply);
        let resumed = reporter
            .next_frame(true)
            .expect("work row resumes immediately");
        assert_eq!(resumed.state, LiveOutputState::Thinking);
        assert_eq!(resumed.reply_message_id, None);
        assert_ne!(resumed.segment_id, streamed.segment_id);
        assert_ne!(
            resumed.work_message_id.as_deref(),
            Some(initial_work.as_str())
        );
        assert!(resumed.work_message_id.is_some());

        // Subsequent local text transitions Thinking -> Writing instead of being silently dropped.
        assert!(reporter.text("Thinking aloud locally.").is_empty());
        let writing = reporter
            .next_frame(true)
            .expect("local text reports Writing");
        assert_eq!(writing.state, LiveOutputState::Writing);
        assert_eq!(writing.append, None);
        assert_eq!(writing.work_message_id, resumed.work_message_id);
    }

    #[test]
    fn a_reply_left_open_or_refused_is_abandoned_for_those_who_saw_it() {
        let mut reporter = reporter();
        reporter.turn_started();
        reporter.text("⟦say⟧half a rep");
        let shown = reporter.next_frame(true).unwrap();
        assert_eq!(reporter.turn_ended(), [ReplyEnd::Unclosed]);
        let after = frames(&mut reporter);
        assert_eq!(after.len(), 2);
        assert_eq!(after[0].reply_abandoned, Some(true));
        assert_eq!(after[0].reply_message_id, shown.reply_message_id);
        assert_eq!(after[0].segment_id, shown.segment_id);
        assert_eq!(after[0].append, None);
        assert_eq!(
            (after[1].state, after[1].reply_message_id.clone()),
            (LiveOutputState::Idle, None)
        );

        // A reply that closed and was then refused.
        reporter.turn_started();
        let reply = closed(reporter.text("⟦say⟧whole⟦/say⟧"));
        frames(&mut reporter);
        reporter.abandon(&reply.reply);
        assert!(reporter.active());
        let refused = reporter.next_frame(true).unwrap();
        assert_eq!(refused.reply_abandoned, Some(true));
        assert_eq!(
            refused.reply_message_id.as_deref(),
            Some(reply.reply.message_id.as_str())
        );

        // No one saw the next one: no one is told it was given up.
        reporter.text("⟦say⟧unseen");
        assert!(reporter.next_frame(false).is_none());
        assert_eq!(reporter.turn_ended(), [ReplyEnd::Unclosed]);
        assert!(reporter.next_frame(false).is_none());
        assert!(reporter.next_frame(true).is_none());
    }

    #[test]
    fn an_empty_reply_sends_nothing_and_a_new_turn_ends_what_was_open() {
        let mut reporter = reporter();
        reporter.turn_started();
        assert_eq!(reporter.text("⟦say⟧ \n ⟦/say⟧"), [ReplyEnd::Empty]);
        reporter.text("⟦say⟧left open");
        // The last turn's end was never reported; the next one's start ends it.
        assert_eq!(reporter.turn_started(), [ReplyEnd::Unclosed]);
        assert_eq!(
            closed(reporter.text("⟦say⟧next⟦/say⟧")).body,
            "next",
            "the new turn's text starts outside any reply"
        );
    }

    #[test]
    fn a_cross_channel_reply_never_streams_text_or_abandons_in_the_current_channel() {
        let mut reporter = reporter();
        reporter.turn_started();
        reporter.tool(Some("Read"), Some("README.md"), None);
        let before = frames(&mut reporter);
        let work_id = before.last().and_then(|f| f.work_message_id.clone());
        assert!(work_id.is_some());

        assert!(
            reporter
                .text(
                    r#"⟦say channel:channel:2 launch attach:"/tmp/my shot.png" final⟧secret for channel 2"#
                )
                .is_empty()
        );
        let while_writing = frames(&mut reporter);
        assert!(
            while_writing
                .iter()
                .all(|frame| frame.append.is_none() && frame.reply_message_id.is_none()),
            "cross-channel words never appear in the current channel's live stream"
        );
        assert!(
            reporter.take_committed_work().is_empty(),
            "opening a cross-channel reply does not split the current channel's work span"
        );

        let reply = closed(reporter.text(" only⟦/say⟧"));
        assert_eq!(reply.body, "secret for channel 2 only");
        assert_eq!(reply.channel.as_deref(), Some("channel:2"));
        assert!(!reply.targets_channel(CHANNEL));
        assert!(reply.targets_channel("channel:2"));
        assert!(reply.launch);
        assert!(reply.final_reply);
        assert_eq!(reply.attachments, vec!["/tmp/my shot.png"]);
        assert!(frames(&mut reporter).is_empty());

        // An unclosed cross-channel reply emits no reply_abandoned frame locally.
        reporter.text("⟦say channel:channel:2⟧unfinished secret");
        assert!(
            frames(&mut reporter)
                .iter()
                .all(|frame| frame.append.is_none() && frame.reply_message_id.is_none())
        );
        assert_eq!(reporter.turn_ended(), [ReplyEnd::Unclosed]);
        assert!(
            frames(&mut reporter)
                .iter()
                .all(|frame| frame.reply_abandoned.is_none())
        );

        // Naming the current channel explicitly still streams locally as usual.
        reporter.turn_started();
        frames(&mut reporter);
        reporter.text(&format!("⟦say channel:{CHANNEL} wait⟧local text"));
        let local_frame = reporter.next_frame(true).unwrap();
        assert_eq!(local_frame.append.as_deref(), Some("local text"));
        assert!(local_frame.reply_message_id.is_some());
        let local_reply = closed(reporter.text("⟦/say⟧"));
        assert!(local_reply.targets_channel(CHANNEL));
        assert!(local_reply.wait);

        // An in-place edit streams in place under edit_message_id (never as a new reply bubble or reply_abandoned).
        reporter.turn_started();
        frames(&mut reporter);
        reporter.text("⟦say edit:m-99⟧updated body");
        let edit_frames = frames(&mut reporter);
        assert!(
            edit_frames.iter().all(|frame| frame.reply_message_id.is_none()),
            "in-place edit must never allocate a new reply row: {edit_frames:?}"
        );
        assert!(
            edit_frames.iter().any(|frame| {
                frame.edit_message_id.as_deref() == Some("m-99")
                    && frame.edit_mode.as_deref() == Some("replace")
                    && frame.append.as_deref() == Some("updated body")
            }),
            "in-place edit should stream directly into edit_message_id=m-99: {edit_frames:?}"
        );
        let edited = closed(reporter.text("⟦/say⟧"));
        assert_eq!(edited.edit.as_deref(), Some("m-99"));
        assert_eq!(edited.body, "updated body");
        reporter.text("⟦say edit:m-99⟧unclosed edit");
        frames(&mut reporter);
        assert_eq!(reporter.turn_ended(), [ReplyEnd::Unclosed]);
        let abandoned_frames = frames(&mut reporter);
        assert!(
            abandoned_frames
                .iter()
                .all(|frame| frame.reply_message_id.is_none()),
            "abandoned in-place edit must never name a reply row: {abandoned_frames:?}"
        );
        assert!(
            abandoned_frames.iter().any(|frame| {
                frame.reply_abandoned == Some(true)
                    && frame.edit_message_id.as_deref() == Some("m-99")
            }),
            "unclosed in-place edit must emit reply_abandoned with edit_message_id=m-99 so watchers retract its preview: {abandoned_frames:?}"
        );
    }

    #[test]
    fn a_question_opens_only_as_a_closed_card_and_never_streams_as_a_reply() {
        let mut reporter = reporter();
        reporter.turn_started();
        assert!(reporter.text("⟦say cho").is_empty());
        assert!(
            reporter
                .text("ose @Daniel option:Approve option:Decline by:2h otherwise:Decline⟧Proceed")
                .is_empty()
        );
        assert!(
            frames(&mut reporter)
                .iter()
                .all(|frame| frame.append.is_none() && frame.reply_message_id.is_none())
        );
        let card = closed(reporter.text("?⟦/say⟧"));
        let Some(MarkedControl::Question(question)) = card.control.as_deref() else {
            panic!("expected question control");
        };
        assert_eq!(question.verb, xmatrix_cli_channel::QuestionVerb::Choose);
        assert_eq!(question.who, "@Daniel");
        assert_eq!(question.options, ["Approve", "Decline"]);
        assert_eq!(question.by.as_deref(), Some("2h"));
        assert_eq!(question.otherwise.as_deref(), Some("Decline"));
        assert_eq!(card.body, "Proceed?");

        // Bodyless control actions close cleanly without being rejected as empty replies.
        let deleted = closed(reporter.text("⟦say delete:m-1⟧⟦/say⟧"));
        assert!(deleted.body.is_empty());
        assert_eq!(
            deleted.control.as_deref(),
            Some(&MarkedControl::DeleteMessage {
                message_id: "m-1".into(),
                channel: None,
                permanent: false,
            })
        );

        assert!(
            reporter
                .text("⟦say confirm @Daniel launch⟧Wrong action⟦/say⟧")
                .is_empty()
        );
        reporter.text("⟦say ask @Daniel⟧What changed?");
        assert_eq!(reporter.turn_ended(), [ReplyEnd::Unclosed]);
    }

    #[test]
    fn a_marker_talked_about_in_code_is_not_a_reply() {
        let mut reporter = reporter();
        reporter.turn_started();
        assert!(reporter.text("Use `⟦say⟧ … ⟦/say⟧` to reply.").is_empty());
        assert!(
            frames(&mut reporter)
                .iter()
                .all(|frame| frame.append.is_none())
        );
    }

    #[tokio::test]
    async fn traces_of_any_backend_report_the_turn_without_its_tool_input() {
        const TURN: &str = "c-live-observe-trace";
        let mut client = AgentInstanceConnectionClient::new(
            "ws://127.0.0.1:1/ws/agent-instances".into(),
            "token".into(),
            "builder".into(),
            "codex".into(),
            None,
        );
        let mut heard = client.event_rx.take().unwrap();
        let relay = Arc::new(client);
        let agent: SerializedAgent = serde_json::from_value(serde_json::json!({
            "id": "agent:1", "userId": "user:1", "name": "builder", "type": "codex",
            "email": "", "metadata": {}, "connectedAt": "", "lastSeenAt": "", "status": "online",
        }))
        .unwrap();
        let observe = |phase: &str, source: &str, payload: Value| {
            observe_trace(&relay, &agent, TURN, phase, source, &payload)
        };
        let state = || {
            let all = locked(&LIVE);
            let reporter = &all.get(TURN).unwrap().reporter;
            (
                reporter.state,
                reporter.tool_name.clone(),
                reporter.draft.as_ref().map(|draft| draft.text.clone()),
            )
        };
        assert!(!observe(
            "turn_started",
            "codex_app_server",
            serde_json::json!({})
        ));
        assert_eq!(state(), (LiveOutputState::Thinking, None, None));
        observe(
            "assistant_delta",
            "acp",
            serde_json::json!({ "delta": "⟦say⟧Half" }),
        );
        // Claude's text is reported from its stream, not from this trace of it.
        observe(
            "assistant_delta",
            CLAUDE_SOURCE,
            serde_json::json!({ "delta": " twice" }),
        );
        assert_eq!(
            state(),
            (LiveOutputState::Writing, None, Some("Half".into()))
        );
        observe(
            "tool_call",
            "acp",
            serde_json::json!({ "update": { "kind": "execute", "title": "rm -rf ./secret" } }),
        );
        assert_eq!(state().1.as_deref(), Some("execute"));
        observe(
            "tool_call_started",
            CLAUDE_SOURCE,
            serde_json::json!({ "item": { "name": "Bash", "input": { "command": "cat .env" } } }),
        );
        assert_eq!(state().1.as_deref(), Some("Bash"));
        observe("tool_result", CLAUDE_SOURCE, serde_json::json!({}));
        assert_eq!(state().0, LiveOutputState::Thinking);
        observe(
            "runtime_event",
            "codex_app_server",
            serde_json::json!({ "category": "tool", "status": "started", "summary": "ls -la" }),
        );
        assert_eq!((state().0, state().1), (LiveOutputState::Tool, None));

        // A turn a person stopped leaves its open reply unsent and unmentioned.
        assert!(observe(
            "turn_interrupted",
            "codex_app_server",
            serde_json::json!({})
        ));
        assert_eq!(state(), (LiveOutputState::Idle, None, None));
        assert!(heard.try_recv().is_err());
    }

    #[test]
    fn only_a_tool_name_of_bounded_size_is_reported() {
        let mut reporter = reporter();
        reporter.tool(
            Some(&format!("mcp__server__{}\n", "x".repeat(200))),
            None,
            None,
        );
        let frame = reporter.next_frame(true).unwrap();
        let name = frame.tool_name.unwrap();
        assert_eq!(name.chars().count(), TOOL_NAME_MAX_CHARS);
        assert!(!name.contains('\n'));
        reporter.tool(Some(""), None, None);
        assert_eq!(reporter.next_frame(true).unwrap().tool_name, None);
    }

    #[test]
    fn tool_detail_is_single_line_bounded_and_redacts_secrets() {
        assert_eq!(
            sanitize_tool_detail("curl -H 'Authorization: Bearer secret123' https://user:pass@example.com/api?token=abc&q=1\nsecond line").as_deref(),
            Some("curl -H 'Authorization: Bearer [redacted]' https://[redacted]@example.com/api?token=[redacted]&q=1")
        );
        assert_eq!(
            sanitize_tool_detail("OPENAI_API_KEY=sk-1234567890abcdef --password supersecret")
                .as_deref(),
            Some("OPENAI_API_KEY=[redacted] --password [redacted]")
        );
        let long = sanitize_tool_detail(&"a".repeat(250)).unwrap();
        assert_eq!(long.chars().count(), LIVE_OUTPUT_TOOL_DETAIL_MAX_CHARS);
        assert!(long.ends_with('…'));
        assert_eq!(sanitize_tool_detail("   \n\t  "), None);
    }

    #[test]
    fn work_span_commits_before_reply_and_rotates_work_message_id_while_skipping_empty_turns() {
        let mut reporter = reporter();
        // Silent-skip turn (no tool steps, no reply): commits nothing.
        reporter.turn_started();
        let first_id = reporter.next_frame(true).unwrap().work_message_id.unwrap();
        reporter.turn_ended();
        assert!(reporter.take_committed_work().is_empty());

        // Turn with Claude-style 2-phase tool enrichment + reply + follow-up tool:
        reporter.turn_started();
        let span1 = reporter.next_frame(true).unwrap().work_message_id.unwrap();
        assert_ne!(span1, first_id);

        reporter.tool(Some("Read"), None, None);
        let _ = reporter.next_frame(true);
        // Enriching the active tool adds detail without double-counting the step.
        reporter.tool(Some("Read"), Some("packages/hub/src/index.ts"), None);
        let enriched = reporter.next_frame(true).unwrap();
        assert_eq!(enriched.work_message_id.as_deref(), Some(span1.as_str()));
        assert_eq!(
            enriched.tool_detail.as_deref(),
            Some("packages/hub/src/index.ts")
        );

        // Opening a marked reply commits span1 ahead of the reply.
        assert!(reporter.text("⟦say final⟧Done.⟦/say⟧").len() == 1);
        let reply_frames = frames(&mut reporter);
        assert_eq!(reply_frames.len(), 1);
        assert_eq!(reply_frames[0].append.as_deref(), Some("Done."));
        assert_eq!(reply_frames[0].work_message_id, None);
        let committed = reporter.take_committed_work();
        assert_eq!(committed.len(), 1);
        assert_eq!(committed[0].message_id, span1);
        match &committed[0].activity {
            ChannelActivity::Work { steps, .. } => {
                assert_eq!(steps.len(), 1);
                assert_eq!(steps[0].tool, "Read");
                assert_eq!(
                    steps[0].detail.as_deref(),
                    Some("packages/hub/src/index.ts")
                );
            }
            other => panic!("expected work activity, got {other:?}"),
        }

        // Subsequent work starts under a brand new work_message_id.
        reporter.tool(Some("Bash"), Some("cargo test"), None);
        let span2_frame = reporter.next_frame(true).unwrap();
        let span2 = span2_frame.work_message_id.unwrap();
        assert_ne!(span2, span1);
        assert_eq!(span2_frame.tool_detail.as_deref(), Some("cargo test"));

        reporter.turn_ended();
        let committed_after = reporter.take_committed_work();
        assert_eq!(committed_after.len(), 1);
        assert_eq!(committed_after[0].message_id, span2);
    }

    #[test]
    fn multi_turn_edit_reuses_evaluation_id_and_binds_subject_block_while_noop_stays_unanchored() {
        let extract_work_ids = |committed: &[CommittedWork]| {
            assert_eq!(committed.len(), 1);
            match &committed[0].activity {
                ChannelActivity::Work {
                    evaluation_id,
                    turn_id,
                    subject_block_id,
                    ..
                } => (
                    evaluation_id.clone(),
                    turn_id.clone(),
                    subject_block_id.clone(),
                ),
                other => panic!("expected work activity, got {other:?}"),
            }
        };

        let mut reporter = reporter();

        // Turn 1: edits block-13 in place.
        reporter.turn_started();
        reporter.tool(Some("Read"), Some("a.ts"), None);
        let _ = reporter.text("⟦doc edit:block-13⟧Progress v1⟦/doc⟧");
        reporter.turn_ended();
        let (eval_id_1, turn_id_1, subject_1) = extract_work_ids(&reporter.take_committed_work());
        assert_eq!(subject_1.as_deref(), Some("block-13"));
        assert!(eval_id_1.is_some());

        // Turn 2: edits the same block-13 again -> reuses the SAME evaluation_id with a distinct turn_id.
        reporter.turn_started();
        reporter.tool(Some("Bash"), Some("pnpm test"), None);
        let _ = reporter.text("⟦doc edit:block-13 final⟧Progress v2⟦/doc⟧");
        reporter.turn_ended();
        let (eval_id_2, turn_id_2, subject_2) = extract_work_ids(&reporter.take_committed_work());
        assert_eq!(subject_2.as_deref(), Some("block-13"));
        assert_eq!(eval_id_2, eval_id_1, "multi-turn edits on one block fold under one evaluationId");
        assert_ne!(turn_id_2, turn_id_1, "each turn keeps its own idempotent turnId");

        // Turn 3: read-only identity check with no doc edit -> subject_block_id stays None.
        reporter.turn_started();
        reporter.tool(Some("Bash"), Some("gh pr checks"), None);
        reporter.turn_ended();
        let (_eval_id_3, _turn_id_3, subject_3) = extract_work_ids(&reporter.take_committed_work());
        assert_eq!(subject_3.as_deref(), None);
    }

    #[test]
    fn tool_diff_streams_enriches_on_completion_and_respects_span_budget() {
        let mut reporter = reporter();
        reporter.turn_started();
        let _ = reporter.next_frame(true);

        // Claude 2-phase Edit: start with name only, then enrich with path + diff.
        reporter.tool(Some("Edit"), None, None);
        let _ = reporter.next_frame(true);
        reporter.tool(
            Some("Edit"),
            Some("apps/web/src/a.tsx"),
            Some("-const old = 1;\n+const next = 2;"),
        );
        let live_edit = reporter.next_frame(true).unwrap();
        assert_eq!(live_edit.tool_detail.as_deref(), Some("apps/web/src/a.tsx"));
        assert_eq!(
            live_edit.tool_diff.as_deref(),
            Some("-const old = 1;\n+const next = 2;")
        );

        // Codex/ACP completion-time enrichment queues the enriched tool frame before Thinking.
        reporter.thinking();
        let _ = reporter.next_frame(true);
        reporter.tool(Some("fileChange"), None, None);
        let _ = reporter.next_frame(true);
        reporter.enrich_tool(
            Some("fileChange"),
            Some("apps/web/src/b.tsx"),
            Some("@@ -1 +1 @@\n-a\n+b"),
            true,
        );
        let queued = frames(&mut reporter);
        assert_eq!(queued.len(), 2);
        assert_eq!(queued[0].state, LiveOutputState::Tool);
        assert_eq!(queued[0].tool_detail.as_deref(), Some("apps/web/src/b.tsx"));
        assert_eq!(queued[0].tool_diff.as_deref(), Some("@@ -1 +1 @@\n-a\n+b"));
        assert_eq!(queued[1].state, LiveOutputState::Thinking);
        assert_eq!(queued[1].tool_diff, None);

        reporter.turn_ended();
        let committed = reporter.take_committed_work();
        assert_eq!(committed.len(), 1);
        match &committed[0].activity {
            ChannelActivity::Work { steps, .. } => {
                assert_eq!(steps.len(), 2);
                assert_eq!(
                    steps[0].diff.as_deref(),
                    Some("-const old = 1;\n+const next = 2;")
                );
                assert_eq!(steps[1].diff.as_deref(), Some("@@ -1 +1 @@\n-a\n+b"));
            }
            other => panic!("expected work activity, got {other:?}"),
        }

        // Span total diff budget caps cumulative diffs across many edits.
        reporter.turn_started();
        let big = "+".repeat(LIVE_OUTPUT_TOOL_DIFF_MAX_CHARS);
        for idx in 0..8 {
            reporter.tool(Some("Write"), Some(&format!("f{idx}.ts")), Some(&big));
            reporter.thinking();
        }
        reporter.turn_ended();
        let capped = reporter.take_committed_work();
        let total = committed_work_diff_chars(&capped[0]);
        assert!(total <= WORK_ACTIVITY_MAX_TOTAL_DIFF_CHARS);
        assert!(total > 0);
    }

    fn committed_work_diff_chars(committed: &CommittedWork) -> usize {
        match &committed.activity {
            ChannelActivity::Work { steps, .. } => steps
                .iter()
                .filter_map(|s| s.diff.as_ref())
                .map(|d| d.chars().count())
                .sum(),
            other => panic!("expected work activity, got {other:?}"),
        }
    }

    #[test]
    fn repeated_unfitted_enrich_tool_diffs_never_drift_past_span_diff_budget() {
        let mut reporter = reporter();
        reporter.turn_started();
        // Fill 23,850 chars across 6 steps, then add a 50-char diff step (total 23,900).
        let full = "+".repeat(LIVE_OUTPUT_TOOL_DIFF_MAX_CHARS);
        for idx in 0..5 {
            reporter.tool(Some("Edit"), Some(&format!("a{idx}.rs")), Some(&full));
            reporter.thinking();
        }
        let near = "+".repeat(3_850);
        reporter.tool(Some("Edit"), Some("near.rs"), Some(&near));
        reporter.thinking();
        let tiny = "+".repeat(50);
        reporter.tool(Some("Edit"), Some("tiny.rs"), Some(&tiny));

        // Repeated streaming enrich_tool calls with a 500-char diff cannot fit into the
        // remaining 150-char budget (< 200 truncation floor), so the 50-char diff stays on
        // the step and must NOT subtract 50 from the budget on each rejected attempt.
        let bigger = "+".repeat(500);
        for _ in 0..8 {
            reporter.enrich_tool(Some("Edit"), Some("tiny.rs"), Some(&bigger), false);
        }
        reporter.thinking();
        reporter.tool(Some("Edit"), Some("overflow.rs"), Some(&bigger));
        reporter.turn_ended();

        let committed = reporter.take_committed_work();
        assert_eq!(committed.len(), 1);
        let total = committed_work_diff_chars(&committed[0]);
        assert!(
            total <= WORK_ACTIVITY_MAX_TOTAL_DIFF_CHARS,
            "total diff chars {total} exceeded budget {WORK_ACTIVITY_MAX_TOTAL_DIFF_CHARS}"
        );
    }

    #[test]
    fn bom_is_stripped_from_tool_name_and_detail_to_match_hub_trim() {
        let mut reporter = reporter();
        reporter.turn_started();
        reporter.tool(Some("\u{FEFF}Edit\u{FEFF}"), Some("\u{FEFF}src/lib.rs\u{FEFF}"), None);
        reporter.turn_ended();
        let committed = reporter.take_committed_work();
        match &committed[0].activity {
            ChannelActivity::Work { steps, .. } => {
                assert_eq!(steps[0].tool, "Edit");
                assert_eq!(steps[0].detail.as_deref(), Some("src/lib.rs"));
            }
            other => panic!("expected work activity, got {other:?}"),
        }
    }

    #[test]
    fn in_place_edit_draft_sets_anchor_message_id_on_live_frames() {
        let mut reporter = reporter();
        reporter.turn_started();
        assert!(
            reporter
                .text("⟦say edit:block-42⟧Rewriting block")
                .is_empty()
        );
        let queued = frames(&mut reporter);
        assert!(
            queued
                .iter()
                .any(|frame| frame.anchor_message_id.as_deref() == Some("block-42")),
            "expected live frame to carry anchor_message_id=block-42: {queued:?}"
        );
        let editing_presence = queued
            .iter()
            .find_map(|frame| frame.working_presence.as_ref())
            .expect("expected working_presence on editing frame");
        assert_eq!(editing_presence.verb, "editing");
        assert_eq!(editing_presence.block_id.as_deref(), Some("block-42"));
        assert!(editing_presence.since.is_some());

        let _ = reporter.text("⟦/say⟧");
        reporter.turn_ended();
        let ended = frames(&mut reporter);
        assert!(ended.iter().all(|frame| frame.anchor_message_id.is_none()));
        let idle_presence = ended
            .last()
            .and_then(|frame| frame.working_presence.as_ref())
            .expect("expected idle working_presence on turn_ended");
        assert_eq!(idle_presence.verb, "idle");
        assert_eq!(idle_presence.block_id, None);
    }

    #[test]
    fn non_final_write_and_edit_keep_subsequent_thinking_and_tool_anchored_to_block() {
        let mut reporter = reporter();
        reporter.set_trigger_message_id(Some("trigger-1".into()));
        reporter.turn_started();
        let _ = frames(&mut reporter);

        // Agent edits block-2 non-finally, then runs a tool.
        let closed = reporter.text("⟦doc edit:block-2⟧Progress update⟦/doc⟧");
        assert_eq!(closed.len(), 1);
        let after_edit = frames(&mut reporter);
        let think_frame = after_edit.last().expect("thinking frame after non-final edit");
        assert_eq!(think_frame.anchor_message_id.as_deref(), Some("block-2"));
        assert_eq!(
            think_frame
                .working_presence
                .as_ref()
                .and_then(|wp| wp.block_id.as_deref()),
            Some("block-2")
        );

        reporter.tool(Some("Bash"), Some("playwright"), None);
        let tool_frames = frames(&mut reporter);
        let tool_frame = tool_frames.last().expect("tool frame");
        assert_eq!(tool_frame.anchor_message_id.as_deref(), Some("block-2"));
        assert_eq!(
            tool_frame
                .working_presence
                .as_ref()
                .and_then(|wp| wp.block_id.as_deref()),
            Some("block-2")
        );
    }

    #[test]
    fn working_presence_tracks_block_priority_sanitized_object_and_phase_since() {
        let mut reporter = reporter();
        reporter.set_trigger_message_id(Some("trigger-1".into()));
        reporter.turn_started();
        let thinking = frames(&mut reporter);
        let think_frame = thinking.last().expect("thinking frame");
        let think_wp = think_frame
            .working_presence
            .as_ref()
            .expect("thinking working_presence");
        assert_eq!(think_wp.verb, "thinking");
        // WorkSpan is active during turn_started, so work_message_id takes priority over trigger_message_id.
        assert_eq!(
            think_wp.block_id.as_deref(),
            think_frame.work_message_id.as_deref()
        );
        let think_since = think_wp.since.expect("phase since");
        assert_eq!(think_frame.phase_since, Some(think_since));

        reporter.tool(Some("Bash"), Some("pnpm test"), None);
        let tool_frames = frames(&mut reporter);
        let tool_frame = tool_frames.last().expect("tool frame");
        let tool_wp = tool_frame
            .working_presence
            .as_ref()
            .expect("tool working_presence");
        assert_eq!(tool_wp.verb, "tool");
        assert_eq!(tool_wp.object.as_deref(), Some("Bash · pnpm test"));
        let tool_since = tool_wp.since.expect("tool phase since");
        assert!(tool_since >= think_since);
        assert_eq!(tool_frame.phase_since, Some(tool_since));

        // Streaming a new reply switches blockId to reply_message_id and verb to writing.
        assert!(reporter.text("⟦say⟧Hello world").is_empty());
        let reply_frames = frames(&mut reporter);
        let reply_frame = reply_frames.last().expect("reply frame");
        let reply_wp = reply_frame
            .working_presence
            .as_ref()
            .expect("reply working_presence");
        assert_eq!(reply_wp.verb, "writing");
        assert_eq!(reply_wp.block_id, reply_frame.reply_message_id);
        let reply_since = reply_wp.since.expect("writing phase since");
        assert!(reply_since >= tool_since);
        assert_eq!(reply_frame.phase_since, Some(reply_since));
    }

    #[test]
    fn parallel_tools_keep_running_tool_active_until_all_finish() {
        let mut reporter = reporter();
        reporter.turn_started();
        frames(&mut reporter);

        // Start a long-running Bash tool and a fast concurrent Read tool.
        reporter.tool_with_id(Some("call-bash"), Some("Bash"), Some("cargo test"), None, false);
        let bash_started = frames(&mut reporter).last().unwrap().phase_since.unwrap();

        reporter.tool_with_id(Some("call-read"), Some("Read"), Some("src/lib.rs"), None, false);
        let read_frame = frames(&mut reporter).pop().unwrap();
        assert_eq!(read_frame.state, LiveOutputState::Tool);
        assert_eq!(read_frame.tool_name.as_deref(), Some("Read"));

        // When the fast Read finishes while Bash is still running, stay in Tool(Bash) — NEVER flip to Thinking!
        reporter.enrich_tool_with_id(Some("call-read"), Some("Read"), None, None, true);
        let after_read = frames(&mut reporter).pop().unwrap();
        assert_eq!(after_read.state, LiveOutputState::Tool);
        assert_eq!(after_read.tool_name.as_deref(), Some("Bash"));
        assert_eq!(after_read.tool_detail.as_deref(), Some("cargo test"));
        assert_eq!(after_read.phase_since, Some(bash_started));

        // Only when the last active tool finishes do we transition to Thinking.
        reporter.enrich_tool_with_id(Some("call-bash"), Some("Bash"), None, None, true);
        let after_bash = frames(&mut reporter).pop().unwrap();
        assert_eq!(after_bash.state, LiveOutputState::Thinking);
        assert!(after_bash.phase_since.unwrap() >= bash_started);
    }

    #[test]
    fn streaming_and_closed_reply_share_one_placement_decision_for_after_under_default_and_tail() {
        let mut reporter = reporter();
        reporter.turn_started();
        frames(&mut reporter);

        // 1. Explicit `after:b-1` matches across live frames and ClosedReply.
        assert!(reporter.text("⟦say after:b-1⟧Inserted after b-1").is_empty());
        let after_frames = frames(&mut reporter);
        assert!(after_frames.iter().any(|f| {
            f.reply_message_id.is_some()
                && f.reply_after_message_id.as_deref() == Some("b-1")
                && f.reply_under_message_id.is_none()
        }));
        let after_closed = closed(reporter.text("⟦/say⟧"));
        assert_eq!(after_closed.after.as_deref(), Some("b-1"));
        assert_eq!(after_closed.under, None);
        assert!(after_closed.explicit_placement);

        // 2. Explicit `under:b-2` matches across live frames and ClosedReply.
        assert!(reporter.text("⟦say under:b-2⟧Child under b-2").is_empty());
        let under_frames = frames(&mut reporter);
        assert!(under_frames.iter().any(|f| {
            f.reply_message_id.is_some()
                && f.reply_under_message_id.as_deref() == Some("b-2")
                && f.reply_after_message_id.is_none()
        }));
        let under_closed = closed(reporter.text("⟦/say⟧"));
        assert_eq!(under_closed.under.as_deref(), Some("b-2"));
        assert_eq!(under_closed.after, None);
        assert!(under_closed.explicit_placement);

        // 3. A normal turn without an anchor streams and commits at the tail.
        assert!(reporter.text("⟦say final⟧Tail conclusion").is_empty());
        let tail_frames = frames(&mut reporter);
        assert!(tail_frames.iter().any(|f| {
            f.reply_message_id.is_some()
                && f.reply_after_message_id.is_none()
                && f.reply_under_message_id.is_none()
        }));
        let tail_closed = closed(reporter.text("⟦/say⟧"));
        assert_eq!(tail_closed.after, None);
        assert_eq!(tail_closed.under, None);
        assert!(!tail_closed.explicit_placement);

        // 4. A top-level edit streams and commits under its anchor.
        reporter.set_default_reply_placement(Some(DraftPlacement::Under("m-mid".into())));
        assert!(reporter.text("⟦say final⟧In-place answer").is_empty());
        let mid_frames = frames(&mut reporter);
        assert!(mid_frames.iter().any(|f| {
            f.reply_message_id.is_some()
                && f.reply_under_message_id.as_deref() == Some("m-mid")
                && f.reply_after_message_id.is_none()
        }));
        let mid_closed = closed(reporter.text("⟦/say⟧"));
        assert_eq!(mid_closed.under.as_deref(), Some("m-mid"));
        assert_eq!(mid_closed.after, None);
        assert!(!mid_closed.explicit_placement);

        // 5. A child edit streams and commits immediately after that child.
        reporter.set_default_reply_placement(Some(DraftPlacement::After("m-child".into())));
        assert!(reporter.text("⟦say final⟧Answer at the child").is_empty());
        assert!(frames(&mut reporter).iter().any(|frame| {
            frame.reply_message_id.is_some()
                && frame.reply_after_message_id.as_deref() == Some("m-child")
                && frame.reply_under_message_id.is_none()
        }));
        let child_closed = closed(reporter.text("⟦/say⟧"));
        assert_eq!(child_closed.after.as_deref(), Some("m-child"));
        assert_eq!(child_closed.under, None);
        assert!(!child_closed.explicit_placement);
    }

    #[tokio::test]
    async fn marked_replies_still_parse_when_hub_advertises_page_assistant_output() {
        use futures_util::{SinkExt as _, StreamExt as _};
        use xmatrix_cli_core::page_assistant_output::CAPABILITY as PAGE_OUTPUT_CAPABILITY;
        use xmatrix_cli_core::protocol::AgentInstanceServerMessage;

        const CHANNEL: &str = "c-live-page-output-cap-does-not-swallow-say";
        let _ = rustls::crypto::ring::default_provider().install_default();
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let agent: SerializedAgent = serde_json::from_value(serde_json::json!({
            "id": "agent:1", "userId": "user:1", "name": "antigravity", "type": "antigravity",
            "email": "", "metadata": {}, "connectedAt": "", "lastSeenAt": "", "status": "online",
        }))
        .unwrap();
        let connected_agent = agent.clone();
        let (ws_frame_tx, mut ws_frame_rx) = tokio::sync::mpsc::unbounded_channel::<Value>();
        let server = tokio::spawn(async move {
            let (ws_stream, _) = listener.accept().await.unwrap();
            let mut ws = tokio_tungstenite::accept_async(ws_stream).await.unwrap();
            let _connect = ws.next().await;
            let connected = serde_json::to_string(&AgentInstanceServerMessage::AgentInstanceConnected {
                agent: connected_agent,
                peers: Vec::new(),
                hub_version: None,
                hub_release_channel: None,
                hub_capabilities: Some(vec![PAGE_OUTPUT_CAPABILITY.into()]),
            })
            .unwrap();
            ws.send(tokio_tungstenite::tungstenite::Message::Text(connected.into()))
                .await
                .unwrap();
            let wanted = serde_json::to_string(&AgentInstanceServerMessage::LiveOutputWanted {
                channel_id: CHANNEL.into(),
                for_ms: 60_000,
            })
            .unwrap();
            ws.send(tokio_tungstenite::tungstenite::Message::Text(wanted.into()))
                .await
                .unwrap();
            while let Some(Ok(message)) = ws.next().await {
                if let Ok(text) = message.into_text()
                    && let Ok(value) = serde_json::from_str::<Value>(&text)
                {
                    let _ = ws_frame_tx.send(value);
                }
            }
        });

        let mut client = AgentInstanceConnectionClient::new(
            format!("ws://{address}/ws/agent-instances"),
            "token".into(),
            "antigravity".into(),
            "antigravity".into(),
            None,
        );
        let mut heard = client.event_rx.take().unwrap();
        let relay = Arc::new(client);
        relay.register().await.unwrap();
        assert!(relay.hub_accepts(PAGE_OUTPUT_CAPABILITY));
        // Wait for the watcher signal to land on the relay connection.
        tokio::time::timeout(Duration::from_secs(2), async {
            while !relay.live_output_wanted(CHANNEL) {
                tokio::time::sleep(Duration::from_millis(10)).await;
            }
        })
        .await
        .expect("live_output_wanted received");

        // Drive the real trace pipeline: turn_started enables runtime_page_output for this Channel.
        crate::runtime_presence_updates::send_llm_trace_with_source(
            &relay,
            CHANNEL,
            "turn_started",
            "acp",
            &agent,
            None,
            None,
            serde_json::json!({}),
        )
        .await;
        assert!(
            crate::runtime_page_output::enabled(CHANNEL),
            "precondition: Hub page_assistant_output_v1 enables runtime_page_output on ordinary Channels"
        );
        assert!(
            !writes_a_page(CHANNEL),
            "an ordinary Channel turn is not a Page co-write turn"
        );

        // ACP/Codex trace path: marked reply must enter SayParser and stream as live reply text.
        crate::runtime_presence_updates::send_llm_trace_with_source(
            &relay,
            CHANNEL,
            "assistant_delta",
            "acp",
            &agent,
            None,
            None,
            serde_json::json!({ "delta": "⟦say⟧Hello from ACP" }),
        )
        .await;
        let streamed_frame = tokio::time::timeout(Duration::from_secs(2), async {
            while let Some(frame) = ws_frame_rx.recv().await {
                if frame["type"] == "live_output"
                    && frame["append"].as_str() == Some("Hello from ACP")
                    && frame["replyMessageId"].is_string()
                {
                    return frame;
                }
            }
            panic!("websocket closed before marked reply streamed");
        })
        .await
        .expect("marked reply must stream when page_assistant_output_v1 is enabled");
        assert_eq!(streamed_frame["state"], "writing");

        // Closing the turn with an unclosed ⟦say⟧ proves ends reach runtime_marked_reply::ended.
        crate::runtime_presence_updates::send_llm_trace_with_source(
            &relay,
            CHANNEL,
            "turn_completed",
            "acp",
            &agent,
            None,
            None,
            serde_json::json!({}),
        )
        .await;
        let unclosed_notice = tokio::time::timeout(Duration::from_secs(2), async {
            while let Some(event) = heard.recv().await {
                if let xmatrix_cli_core::agent_instance_connection::AgentInstanceConnectionEvent::PageCoWrite(
                    xmatrix_cli_core::page_co_write::PageCoWriteEvent::Outcome { prompt, .. },
                ) = event
                    && prompt.contains("never closed with ⟦/doc⟧")
                {
                    return prompt;
                }
            }
            panic!("event channel closed before unclosed reply notice");
        })
        .await
        .expect("runtime_marked_reply must receive ReplyEnd from ordinary Channel turns");
        assert!(unclosed_notice.contains("[Reply]"));

        // Claude direct streaming path must also parse ⟦say⟧ while page_assistant_output_v1 is enabled.
        text_with_message_id(&relay, &agent, CHANNEL, None, "⟦say⟧Streaming from Claude");
        {
            let all = locked(&LIVE);
            let draft = all
                .get(CHANNEL)
                .and_then(|live| live.reporter.draft.as_ref())
                .map(|draft| draft.text.as_str());
            assert_eq!(draft, Some("Streaming from Claude"));
        }
        observe_trace(&relay, &agent, CHANNEL, "turn_interrupted", "acp", &serde_json::json!({}));

        // Negative boundary: while a Page co-write turn IS answering, ⟦say⟧ stays page text.
        crate::runtime_page_co_write::follow(
            &relay,
            CHANNEL,
            &xmatrix_cli_core::protocol::ChannelPageCoWrite {
                version: 1,
                space_id: "space-1".into(),
                page_id: "page-1".into(),
                active: true,
            },
            false,
        );
        crate::runtime_page_co_write::turn_queued(CHANNEL, 1);
        crate::runtime_presence_updates::send_llm_trace_with_source(
            &relay,
            CHANNEL,
            "turn_started",
            "acp",
            &agent,
            None,
            None,
            serde_json::json!({}),
        )
        .await;
        assert!(writes_a_page(CHANNEL));
        crate::runtime_presence_updates::send_llm_trace_with_source(
            &relay,
            CHANNEL,
            "assistant_delta",
            "acp",
            &agent,
            None,
            None,
            serde_json::json!({ "delta": "⟦say⟧Not a channel reply" }),
        )
        .await;
        {
            let all = locked(&LIVE);
            assert!(
                all.get(CHANNEL)
                    .and_then(|live| live.reporter.draft.as_ref())
                    .is_none(),
                "Page co-write turns must not open a marked reply draft"
            );
        }
        crate::runtime_presence_updates::send_llm_trace_with_source(
            &relay,
            CHANNEL,
            "turn_completed",
            "acp",
            &agent,
            None,
            None,
            serde_json::json!({}),
        )
        .await;
        assert!(!writes_a_page(CHANNEL));

        server.abort();
    }

    #[test]
    fn work_span_checkpoints_coalesce_in_progress_steps_and_diffs_then_finalize() {
        let mut reporter = reporter();
        reporter.turn_started();
        let start_frame = reporter.next_frame(true).unwrap();
        let work_id = start_frame.work_message_id.unwrap();
        let t0 = std::time::Instant::now();
        assert!(
            reporter
                .take_due_work_checkpoint(t0 + Duration::from_secs(10))
                .is_none(),
            "zero-step spans never emit noisy checkpoints"
        );

        reporter.tool(Some("Read"), Some("src/app.tsx"), None);
        assert!(
            reporter.take_due_work_checkpoint(t0).is_none(),
            "first checkpoint coalesces briefly so fast detail/diff updates fold in"
        );
        reporter.enrich_tool(Some("Edit"), Some("src/app.tsx"), Some("-a\n+b"), false);

        let first = reporter
            .take_due_work_checkpoint(t0 + WORK_CHECKPOINT_FIRST_DELAY + Duration::from_millis(50))
            .expect("first checkpoint flushes after coalesce delay");
        assert_eq!(first.message_id, work_id);
        match &first.activity {
            ChannelActivity::Work {
                steps, in_progress, ..
            } => {
                assert_eq!(*in_progress, Some(true));
                assert_eq!(steps.len(), 1);
                assert_eq!(steps[0].diff.as_deref(), Some("-a\n+b"));
            }
            other => panic!("expected work activity, got {other:?}"),
        }
        assert!(
            reporter
                .take_due_work_checkpoint(t0 + Duration::from_secs(10))
                .is_none(),
            "clean span emits no redundant checkpoints"
        );

        let t1 = t0 + WORK_CHECKPOINT_FIRST_DELAY + Duration::from_millis(50);
        reporter.tool(Some("Bash"), Some("cargo test"), None);
        assert!(
            reporter
                .take_due_work_checkpoint(t1 + Duration::from_secs(5))
                .is_none(),
            "subsequent checkpoints respect WORK_CHECKPOINT_EVERY (10s)"
        );
        let second = reporter
            .take_due_work_checkpoint(t1 + WORK_CHECKPOINT_EVERY + Duration::from_millis(50))
            .expect("second checkpoint flushes with both steps");
        assert_eq!(second.message_id, work_id);
        match &second.activity {
            ChannelActivity::Work {
                steps, in_progress, ..
            } => {
                assert_eq!(*in_progress, Some(true));
                assert_eq!(steps.len(), 2);
                assert_eq!(steps[1].tool, "Bash");
            }
            other => panic!("expected work activity, got {other:?}"),
        }

        reporter.turn_ended();
        let finalized = reporter.take_committed_work();
        assert_eq!(finalized.len(), 1);
        assert_eq!(finalized[0].message_id, work_id);
        match &finalized[0].activity {
            ChannelActivity::Work {
                steps, in_progress, ..
            } => {
                assert_eq!(*in_progress, None);
                assert_eq!(steps.len(), 2);
                assert_eq!(steps[0].diff.as_deref(), Some("-a\n+b"));
            }
            other => panic!("expected work activity, got {other:?}"),
        }
    }

    #[test]
    fn interrupted_turn_keeps_closed_say_discards_unclosed_and_retracts_preview() {
        let mut reporter = reporter();
        reporter.turn_started();
        let closed_ends = reporter.text("⟦say⟧done block⟦/say⟧⟦say⟧partial streaming");
        let closed_reply = closed(closed_ends);
        assert_eq!(closed_reply.body, "done block");
        let _streaming_frames = frames(&mut reporter);

        // Interrupt ends the turn: unclosed block is dropped (ReplyEnd::Unclosed),
        // its streaming preview is abandoned (`reply_abandoned: Some(true)`), and
        // the live state transitions to Idle.
        let ended = reporter.turn_ended();
        assert_eq!(ended, [ReplyEnd::Unclosed]);
        let end_frames = frames(&mut reporter);
        assert!(
            end_frames.iter().any(|frame| frame.reply_abandoned == Some(true)),
            "interrupted turn must retract the unclosed streaming preview"
        );
        assert_eq!(
            end_frames.last().map(|frame| frame.state),
            Some(LiveOutputState::Idle),
            "interrupted turn must emit Idle frame"
        );
    }

    #[test]
    fn status_marker_updates_the_cursor_and_does_not_post_a_block() {
        let mut reporter = reporter();
        reporter.turn_started();
        let status_ends = reporter.text("⟦status⟧Running Wave 2 tests⟦/status⟧");
        assert!(
            status_ends.is_empty(),
            "a status line stays on the cursor"
        );
        let status_frames = frames(&mut reporter);
        assert!(status_frames.iter().any(|frame| {
            frame.state == LiveOutputState::Tool
                && frame.tool_name.as_deref() == Some("status")
                && frame.tool_detail.as_deref() == Some("Running Wave 2 tests")
                && frame.reply_message_id.is_none()
        }));

        let invalid_ends = reporter.text("⟦doc⟧missing target⟦/doc⟧");
        assert_eq!(invalid_ends.len(), 1);
        assert!(matches!(
            &invalid_ends[0],
            ReplyEnd::Invalid { header, reason }
                if header == "⟦doc⟧" && reason.contains("Missing required target")
        ));
    }

    #[test]
    fn unmarked_text_and_provider_quota_errors_never_enter_channel_body() {
        let adversarial_inputs = [
            "⚠ Individual quota reached. Please upgrade your subscription to increase your limits. Resets in 82h38m6s.",
            "截图显示状态和补丁标记进了正文。我会核对 Channel 回读，再把原验收块改成实际结果。",
            "Checked the two latest channels. Both runs wrote progress only as local text, so nobody saw it.\n\nSecond bare paragraph with more than forty non-whitespace characters.",
            "Use `⟦doc edit:self⟧quoted inside inline code⟦/doc⟧` to reply.\n\n```md\n⟦doc append⟧quoted inside fenced code⟦/doc⟧\n```",
            "⟦status⟧Cursor status with `tick` and more than forty non-whitespace characters here",
            "⟦doc⟧missing target with more than forty non-whitespace characters inside invalid block⟦/doc⟧",
            "⟦doc edit:self⟧Unclosed block with more than forty non-whitespace characters that never closes",
            "<<<\nraw patch hunk outside any doc marker with plenty of text\n===\nreplacement\n>>>",
        ];

        for input in adversarial_inputs {
            let mut reporter = reporter();
            reporter.turn_started();
            // Stream chunk-by-chunk (2 chars per chunk) across a paragraph break, tool call,
            // thinking boundary, and turn end: NO Closed reply and NO streamed preview append
            // may ever be emitted from any unmarked or unclosed/invalid input.
            let mut all_ends = Vec::new();
            let chars: Vec<char> = input.chars().collect();
            for chunk in chars.chunks(2) {
                let s: String = chunk.iter().collect();
                all_ends.extend(reporter.text(&s));
                let emitted_frames = frames(&mut reporter);
                if !input.starts_with("⟦doc edit:self⟧") {
                    assert!(
                        emitted_frames.iter().all(|f| f.append.is_none()),
                        "non-doc input must never stream preview text: {input:?} -> {emitted_frames:?}"
                    );
                }
            }
            all_ends.extend(reporter.tool(Some("Bash"), Some("git status"), None));
            all_ends.extend(reporter.thinking());
            let (turn_ends, _) = reporter.turn_ended_with_summary();
            all_ends.extend(turn_ends);
            assert!(
                !all_ends.iter().any(|e| matches!(e, ReplyEnd::Closed(_))),
                "unmarked/invalid/unclosed input leaked a Closed Channel reply: {input:?} -> {all_ends:?}"
            );
        }
    }

    #[test]
    fn beta_286_unclosed_backtick_or_doc_before_tool_never_leaks_status_or_patch_markup() {
        let leaking_prefixes = [
            "`xmatrix --version",
            "```sh\nxmatrix --version",
            "⟦doc edit:self⟧`xmatrix --version",
            "⟦doc⟧missing target `xmatrix --version",
            "⟦status⟧old status `xmatrix --version",
        ];

        for prefix in leaking_prefixes {
            let mut reporter = reporter();
            reporter.set_default_reply_placement(Some(DraftPlacement::Under("trigger-1".into())));
            reporter.turn_started();

            // First, establish a real living block via `edit:self`.
            let init = closed(reporter.text("⟦doc edit:self⟧步骤 3：已原地更新裸段落进度块⟦/doc⟧"));
            assert_eq!(init.edit.as_deref(), Some("self"));
            assert_eq!(init.body, "步骤 3：已原地更新裸段落进度块");

            // Now emit a broken/unclosed prefix right before a tool call (exact `#beta.286`
            // `#3` failure family).
            let pre_ends = reporter.text(prefix);
            assert!(
                !pre_ends.iter().any(|e| matches!(e, ReplyEnd::Closed(_))),
                "prefix {prefix:?} must not close a reply"
            );
            let tool_ends = reporter.tool(Some("Bash"), Some("xmatrix --version"), None);
            assert!(
                !tool_ends.iter().any(|e| matches!(e, ReplyEnd::Closed(_))),
                "tool boundary after {prefix:?} must never commit a reply"
            );

            // Immediately emit an unclosed status with backticks followed by `patch:self final`.
            let tail = "⟦status⟧验证含反引号 `tick` 的未闭合状态\n⟦doc patch:self final⟧\n<<<\n步骤 3：已原地更新裸段落进度块\n===\n`xmatrix --version` 输出 `xmatrix 4.16.1-beta.286`。\n>>>\n⟦/doc⟧";
            let patch_ends = reporter.text(tail);
            let patch_reply = closed(patch_ends);
            assert_eq!(
                patch_reply.patch.as_deref(),
                Some("self"),
                "prefix {prefix:?}: patch:self final must parse cleanly after tool boundary"
            );
            assert!(patch_reply.final_reply);
            assert!(
                !patch_reply.body.contains("⟦status⟧")
                    && !patch_reply.body.contains("⟦doc patch:self final⟧"),
                "prefix {prefix:?}: raw marker syntax leaked into patch body: {:?}",
                patch_reply.body
            );
            // Live frames for `patch:` must NEVER stream raw `<<<`/`===`/`>>>` syntax.
            let patch_frames = frames(&mut reporter);
            assert!(
                patch_frames.iter().all(|f| f.append.is_none()),
                "prefix {prefix:?}: patch: block must never stream raw hunk text in live preview"
            );
            assert!(
                reporter.turn_ended().is_empty(),
                "prefix {prefix:?}: turn_ended must emit nothing extra"
            );
        }
    }

    #[test]
    fn unclosed_status_before_tool_never_swallows_next_doc_and_does_not_silence_watchdog() {
        let mut reporter = reporter();
        reporter.set_default_reply_placement(Some(DraftPlacement::Under("trigger-1".into())));
        reporter.turn_started();

        // Emit unclosed `⟦status⟧` right before tools (exact `493a18b7` / `cf5d8e99` failure mode).
        assert!(reporter.text("⟦status⟧PR #2673 opened; checking CI").is_empty());
        for i in 0..8 {
            reporter.tool(Some("Bash"), Some(&format!("step {i}")), None);
        }
        // `⟦status⟧` alone must NOT satisfy `LiveSyncWatchdog` — after 8 tools and 181s,
        // the watchdog must still nudge to post a real document block.
        let nudge = reporter.live_sync.take_nudge(
            std::time::Instant::now() + std::time::Duration::from_secs(181),
            false,
            true,
        );
        assert!(
            nudge.as_deref().is_some_and(|text| text.contains("⟦doc edit:self⟧")),
            "status-only turn must still trigger live-sync nudge, got {nudge:?}"
        );

        // Next assistant chunk emits `⟦doc under:#1⟧` — must NOT be swallowed!
        let doc_ends = reporter.text("⟦doc under:#1⟧PR summary posted.⟦/doc⟧");
        let reply = closed(doc_ends);
        assert_eq!(reply.body, "PR summary posted.");
        assert_eq!(reply.under.as_deref(), Some("#1"));
    }

    #[test]
    fn edit_self_creates_living_block_under_trigger_then_updates_same_block_in_place() {
        let mut reporter = reporter();
        reporter.set_default_reply_placement(Some(DraftPlacement::Under("trigger-1".into())));
        reporter.turn_started();

        // First `edit:self` in a fresh turn streams as a child under `trigger-1`.
        let first_ends = reporter.text("⟦doc edit:self⟧Initial progress.⟦/doc⟧");
        let first = closed(first_ends);
        assert_eq!(first.edit.as_deref(), Some("self"));
        assert_eq!(first.under.as_deref(), Some("trigger-1"));
        assert!(first.streamed);

        // Second `edit:self` in the same turn streams as an in-place edit of the first block.
        let _ = reporter.text("⟦doc edit:self⟧Updated progress.");
        let live_frames = frames(&mut reporter);
        assert!(
            live_frames.iter().any(|frame| {
                frame.edit_message_id.as_deref() == Some(first.reply.message_id.as_str())
                    && frame.edit_mode.as_deref() == Some("replace")
            }),
            "second edit:self must stream as in-place edit of the first living block"
        );
        let second = closed(reporter.text("⟦/doc⟧"));
        assert_eq!(second.edit.as_deref(), Some("self"));
        assert!(second.under.is_none());
    }

    #[test]
    fn steer_interrupted_doc_draft_is_abandoned_at_tool_and_thinking_boundaries() {
        let mut reporter = reporter();
        reporter.turn_started();

        // Reproduce `fdec7be8`: an assistant message emits a question card, an unclosed
        // `⟦status⟧` with backticks, then starts streaming `⟦doc patch:self final⟧` and
        // is aborted mid-backtick by a mid-turn steer before calling tools.
        let before_interrupt = reporter.text_for_message(
            Some("msg-aborted"),
            "⟦doc confirm @codex after:#1⟧Check card?⟦/doc⟧\n\
             ⟦status⟧验证含反引号 `tick` 的未闭合状态\n\
             ⟦doc patch:self final⟧\n\
             <<<\n步骤 3\n===\n`xmatrix --version",
        );
        assert_eq!(before_interrupt.len(), 1);
        assert!(matches!(
            before_interrupt[0],
            ReplyEnd::Closed(ref r) if r.control.is_some()
        ));

        // Steer aborts `msg-aborted` and transitions to reasoning + tool execution.
        assert!(reporter.finish_message_boundary().is_empty());
        reporter.thinking();
        reporter.tool(Some("Bash"), Some("xmatrix channel history"), None);

        // Next assistant message emits the full unclosed status + patch cleanly:
        // it must NOT be concatenated onto the aborted `msg-aborted` patch draft.
        let clean = reporter.text_for_message(
            Some("msg-clean"),
            "⟦status⟧验证含反引号 `tick` 的未闭合状态\n\
             ⟦doc patch:self final⟧\n\
             <<<\n步骤 3\n===\n`xmatrix --version` 输出 4.16.1-beta.287\n>>>\n\
             ⟦/doc⟧",
        );
        let reply = closed(clean);
        assert_eq!(reply.patch.as_deref(), Some("self"));
        assert!(reply.final_reply);
        assert_eq!(
            reply.body,
            "<<<\n步骤 3\n===\n`xmatrix --version` 输出 4.16.1-beta.287\n>>>"
        );
    }

    #[test]
    fn switching_message_id_abandons_streamed_draft_without_unclosed_refusal() {
        let mut reporter = reporter();
        reporter.turn_started();

        assert!(
            reporter
                .text_for_message(Some("msg-1"), "⟦doc under:#1⟧Half-written draft")
                .is_empty()
        );
        let shown = reporter.next_frame(true).expect("streamed draft frame");
        let abandoned_id = shown.reply_message_id.clone().expect("reply id");

        // A new message id arrives directly (no intervening tool call): the interrupted
        // streamed draft is abandoned for watchers, no `ReplyEnd::Unclosed` is returned,
        // and the new message parses cleanly.
        let ends = reporter.text_for_message(
            Some("msg-2"),
            "⟦doc under:#1 final⟧Clean replacement.⟦/doc⟧",
        );
        let reply = closed(ends);
        assert_eq!(reply.body, "Clean replacement.");
        assert!(reply.final_reply);
        let after = frames(&mut reporter);
        assert!(
            after.iter().any(|frame| {
                frame.reply_abandoned == Some(true)
                    && frame.reply_message_id.as_deref() == Some(abandoned_id.as_str())
            }),
            "interrupted streamed draft must emit reply_abandoned when message id switches"
        );
    }

    #[test]
    fn unclosed_streamed_edit_emits_edit_abandoned_with_matching_segment() {
        let mut reporter = reporter();
        reporter.turn_started();
        assert!(
            reporter
                .text("⟦doc edit:block-42⟧Half-written replacement")
                .is_empty()
        );
        let shown = reporter.next_frame(true).expect("streamed edit frame");
        assert_eq!(shown.edit_message_id.as_deref(), Some("block-42"));
        let edit_segment = shown.segment_id.clone();

        // Turn ends before `⟦/doc⟧`: must emit `reply_abandoned` targeting `block-42` + `edit_segment`
        // so Web retracts its settling preview immediately.
        let ends = reporter.turn_ended();
        assert_eq!(ends, vec![ReplyEnd::Unclosed]);
        let after = frames(&mut reporter);
        assert!(
            after.iter().any(|frame| {
                frame.reply_abandoned == Some(true)
                    && frame.edit_message_id.as_deref() == Some("block-42")
                    && frame.segment_id == edit_segment
            }),
            "unclosed streamed edit must emit reply_abandoned with edit_message_id and segment_id"
        );
    }

    #[test]
    fn closed_streamed_edit_records_target_block_id_for_refusal_abandonment() {
        let mut reporter = reporter();
        reporter.turn_started();
        let ends = reporter.text("⟦doc edit:block-77 final⟧Updated text⟦/doc⟧");
        let reply = closed(ends);
        assert_eq!(reply.streamed_edit.as_deref(), Some("block-77"));
        assert!(!reply.streamed);
        assert!(reply.block_stream.is_none());
    }

    #[test]
    fn block_stream_v1_streams_new_block_over_single_channel_and_keeps_live_output_cursor_only() {
        let mut reporter = reporter();
        reporter.set_use_block_stream(true);
        reporter.turn_started();
        assert!(reporter.text("⟦doc under:m-10⟧Hello").is_empty());

        let first = reporter.take_block_stream_frames();
        assert_eq!(first.len(), 1);
        let opened_block_id = match &first[0] {
            AgentInstanceClientMessage::BlockStreamOpen {
                block_id,
                mode,
                placement,
                initial_text,
                ..
            } => {
                assert_eq!(*mode, BlockStreamMode::Create);
                assert_eq!(
                    placement.as_ref().and_then(|p| p.under_message_id.as_deref()),
                    Some("m-10")
                );
                assert_eq!(initial_text.as_deref(), Some("Hello"));
                block_id.clone()
            }
            other => panic!("expected BlockStreamOpen, got {other:?}"),
        };

        // `live_output` carries only cursor presence (anchored on the block), NEVER reply text.
        let cursor_frame = reporter.next_frame(true).expect("cursor frame");
        assert_eq!(cursor_frame.append, None);
        assert_eq!(cursor_frame.reply_message_id, None);
        assert_eq!(cursor_frame.edit_message_id, None);
        assert_eq!(
            cursor_frame
                .working_presence
                .as_ref()
                .and_then(|p| p.block_id.as_deref()),
            Some(opened_block_id.as_str())
        );
        assert_eq!(
            cursor_frame
                .working_presence
                .as_ref()
                .map(|p| p.verb.as_str()),
            Some("writing")
        );

        assert!(reporter.text(" world").is_empty());
        let second = reporter.take_block_stream_frames();
        assert!(matches!(
            &second[..],
            [AgentInstanceClientMessage::BlockStreamDelta { block_id, seq: 1, append, .. }]
                if block_id == &opened_block_id && append == " world"
        ));

        let ends = reporter.text("!⟦/doc⟧");
        let reply = closed(ends);
        assert_eq!(reply.body, "Hello world!");
        assert!(!reply.streamed);
        assert!(reply.streamed_edit.is_none());
        assert_eq!(
            reply.block_stream,
            Some(ClosedBlockStream {
                block_id: opened_block_id.clone(),
                mode: BlockStreamMode::Create,
            })
        );
        // Unsent tail bytes ("!") must flush as an ordered BlockStreamDelta BEFORE close_block_stream
        // so the DO memory object converges 100% before checkpointing to PostgreSQL.
        let tail_outbox = reporter.drain_block_stream_outbox();
        assert!(matches!(
            &tail_outbox[..],
            [AgentInstanceClientMessage::BlockStreamDelta { block_id, seq: 2, append, .. }]
                if block_id == &opened_block_id && append == "!"
        ));
    }

    #[test]
    fn live_edit_before_create_receipt_keeps_one_block_across_assistant_messages() {
        let mut reporter = Reporter::new("live-edit-before-receipt");
        reporter.set_use_block_stream(true);
        reporter.turn_started();
        let first = closed(reporter.text_for_message(
            Some("answer"),
            "⟦doc under:question⟧Scroll with the page.⟦/doc⟧",
        ));
        let id = first.reply.message_id;
        assert!(matches!(
            reporter.drain_block_stream_outbox().as_slice(),
            [AgentInstanceClientMessage::BlockStreamOpen { mode: BlockStreamMode::Create, .. }]
        ));

        // A steer can start a second assistant message before the first close is acknowledged.
        reporter.text_for_message(Some("revision"), "⟦doc edit:self final⟧Dock at the edge.");
        reporter.set_use_block_stream(true);
        let revision = closed(reporter.text("⟦/doc⟧"));
        assert_eq!(revision.streamed_edit.as_deref(), Some(id.as_str()));
        assert!(revision.block_stream.is_none());
        assert!(reporter.drain_block_stream_outbox().is_empty());

        reporter.turn_ended();
        reporter.turn_started();
        let next = closed(reporter.text("⟦doc edit:self⟧Independent answer.⟦/doc⟧"));
        assert_eq!(next.block_stream.unwrap().mode, BlockStreamMode::Create);
        assert_ne!(next.reply.message_id, id);
    }

    #[test]
    fn block_stream_v1_edit_and_unclosed_abort_emit_ordered_frames() {
        let mut reporter = reporter();
        reporter.set_use_block_stream(true);
        reporter.turn_started();
        assert!(reporter.text("⟦doc edit:block-99⟧Revised").is_empty());

        let opened = reporter.take_block_stream_frames();
        assert!(matches!(
            &opened[..],
            [AgentInstanceClientMessage::BlockStreamOpen {
                block_id,
                mode: BlockStreamMode::Replace,
                initial_text: Some(text),
                ..
            }] if block_id == "block-99" && text == "Revised"
        ));

        let cursor_frame = reporter.next_frame(true).expect("editing cursor frame");
        assert_eq!(cursor_frame.edit_message_id, None);
        assert_eq!(cursor_frame.append, None);
        assert_eq!(
            cursor_frame
                .working_presence
                .as_ref()
                .map(|p| p.verb.as_str()),
            Some("editing")
        );

        let ends = reporter.turn_ended();
        assert_eq!(ends, vec![ReplyEnd::Unclosed]);
        let aborted = reporter.drain_block_stream_outbox();
        assert!(matches!(
            &aborted[..],
            [AgentInstanceClientMessage::BlockStreamAbort {
                block_id,
                reason: Some(reason),
                ..
            }] if block_id == "block-99" && reason == "unclosed"
        ));
    }

    #[test]
    fn block_stream_v1_short_reply_opens_immediately_on_close() {
        let mut reporter = reporter();
        reporter.set_use_block_stream(true);
        reporter.turn_started();
        let ends = reporter.text("⟦doc append final⟧Done.⟦/doc⟧");
        let reply = closed(ends);
        let bs = reply.block_stream.expect("block_stream metadata");
        let outbox = reporter.drain_block_stream_outbox();
        assert!(matches!(
            &outbox[..],
            [AgentInstanceClientMessage::BlockStreamOpen {
                block_id,
                mode: BlockStreamMode::Create,
                initial_text: Some(text),
                ..
            }] if block_id == &bs.block_id && text == "Done."
        ));
    }

    #[test]
    fn block_stream_v1_large_single_chunk_close_flushes_open_plus_tail_deltas() {
        let mut reporter = reporter();
        reporter.set_use_block_stream(true);
        reporter.turn_started();
        let long_body = "a".repeat(BLOCK_STREAM_DELTA_MAX_CHARS + 42);
        let ends = reporter.text(&format!("⟦doc append final⟧{long_body}⟦/doc⟧"));
        let reply = closed(ends);
        let bs = reply.block_stream.expect("block_stream metadata");
        let outbox = reporter.drain_block_stream_outbox();
        assert_eq!(outbox.len(), 2);
        assert!(matches!(
            &outbox[0],
            AgentInstanceClientMessage::BlockStreamOpen {
                block_id,
                initial_text: Some(text),
                ..
            } if block_id == &bs.block_id && text.len() == BLOCK_STREAM_DELTA_MAX_CHARS
        ));
        assert!(matches!(
            &outbox[1],
            AgentInstanceClientMessage::BlockStreamDelta {
                block_id,
                seq: 1,
                append,
                ..
            } if block_id == &bs.block_id && append.len() == 42
        ));
    }

    #[test]
    fn block_stream_v1_marker_only_chunk_waits_for_first_visible_text_then_opens_immediately() {
        let mut reporter = reporter();
        reporter.set_use_block_stream(true);
        reporter.turn_started();

        // Opening marker alone and whitespace-only text must not emit an empty BlockStreamOpen.
        assert!(reporter.text("⟦doc append⟧").is_empty());
        assert!(reporter.drain_block_stream_outbox().is_empty());
        assert!(reporter.text("   \n\t").is_empty());
        assert!(reporter.drain_block_stream_outbox().is_empty());

        // First non-empty visible text enqueues BlockStreamOpen immediately in outbox (0ms).
        assert!(reporter.text("第一行").is_empty());
        let opened = reporter.drain_block_stream_outbox();
        let opened_block_id = match &opened[..] {
            [
                AgentInstanceClientMessage::BlockStreamOpen {
                    block_id,
                    mode: BlockStreamMode::Create,
                    initial_text: Some(text),
                    ..
                },
            ] => {
                assert_eq!(text, "第一行");
                block_id.clone()
            }
            other => panic!("expected immediate BlockStreamOpen in outbox, got {other:?}"),
        };

        // Subsequent text does not re-open; paced deltas follow in strict sequence.
        assert!(reporter.text("续写").is_empty());
        assert!(reporter.drain_block_stream_outbox().is_empty());
        let deltas = reporter.take_block_stream_frames();
        assert!(matches!(
            &deltas[..],
            [AgentInstanceClientMessage::BlockStreamDelta {
                block_id,
                seq: 1,
                append,
                ..
            }] if block_id == &opened_block_id && append == "续写"
        ));
    }

    #[test]
    fn block_stream_v1_upgrades_pre_connect_unshown_draft_when_capability_arrives() {
        let mut reporter = reporter();
        // Parallel launch: turn starts and emits first line before relay_registered advertises block_stream_v1.
        reporter.set_use_block_stream(false);
        reporter.turn_started();
        assert!(reporter.text("⟦doc append⟧先吐出的第一行").is_empty());
        assert!(reporter.drain_block_stream_outbox().is_empty());

        // Once relay finishes connecting and advertises block_stream_v1, the unshown draft upgrades immediately.
        reporter.set_use_block_stream(true);
        let opened = reporter.drain_block_stream_outbox();
        assert!(matches!(
            &opened[..],
            [AgentInstanceClientMessage::BlockStreamOpen {
                mode: BlockStreamMode::Create,
                initial_text: Some(text),
                ..
            }] if text == "先吐出的第一行"
        ));
    }

    #[tokio::test]
    async fn observe_trace_skips_live_streamed_codex_deltas() {
        const CH: &str = "chan-codex-live-dedup";
        let relay = Arc::new(AgentInstanceConnectionClient::new(
            "ws://127.0.0.1:1".into(),
            "token".into(),
            "codex".into(),
            "codex".into(),
            None,
        ));
        let agent: SerializedAgent = serde_json::from_value(serde_json::json!({
            "id": "agent-codex",
            "userId": "user:1",
            "name": "codex",
            "type": "codex",
            "email": "",
            "metadata": {},
            "connectedAt": "",
            "lastSeenAt": "",
            "status": "busy",
        }))
        .unwrap();
        observe_trace(&relay, &agent, CH, "turn_started", "codex_app_server", &serde_json::json!({}));
        text_with_message_id(&relay, &agent, CH, Some("item-1"), "⟦doc append⟧实时首行");
        // Coalesced trace marked liveStreamed must not duplicate the text already fed directly.
        observe_trace(
            &relay,
            &agent,
            CH,
            "assistant_delta",
            "codex_app_server",
            &serde_json::json!({ "delta": "⟦doc append⟧实时首行", "messageId": "item-1", "liveStreamed": true }),
        );
        let text = {
            let all = locked(&LIVE);
            all.get(CH)
                .and_then(|live| live.reporter.draft.as_ref())
                .map(|draft| draft.text.clone())
        };
        assert_eq!(text.as_deref(), Some("实时首行"));
        observe_trace(&relay, &agent, CH, "turn_interrupted", "codex_app_server", &serde_json::json!({}));
    }

    fn assert_single_reopen_frame(
        frames: &[AgentInstanceClientMessage],
        expected_block_id: &str,
        expected_text: &str,
    ) {
        assert!(matches!(
            frames,
            [AgentInstanceClientMessage::BlockStreamOpen {
                block_id,
                initial_text: Some(text),
                ..
            }] if block_id == expected_block_id && text == expected_text
        ));
    }

    #[test]
    fn block_stream_v1_reopens_with_full_draft_after_ws_reconnect_generation_change() {
        let mut reporter = reporter();
        reporter.set_use_block_stream(true);
        reporter.turn_started();

        let first = "a".repeat(BLOCK_STREAM_DELTA_MAX_CHARS);
        let second = "b".repeat(500);
        assert!(reporter.text(&format!("⟦doc append⟧{first}")).is_empty());
        let opened = reporter.drain_block_stream_outbox();
        let opened_block_id = match &opened[..] {
            [AgentInstanceClientMessage::BlockStreamOpen { block_id, initial_text: Some(text), .. }] => {
                assert_eq!(text.len(), BLOCK_STREAM_DELTA_MAX_CHARS);
                block_id.clone()
            }
            other => panic!("expected initial BlockStreamOpen, got {other:?}"),
        };
        reporter.note_block_stream_opened_generation(&opened_block_id, 1);

        assert!(reporter.text(&second).is_empty());
        let deltas = reporter.take_block_stream_frames();
        assert!(matches!(
            &deltas[..],
            [AgentInstanceClientMessage::BlockStreamDelta { seq: 1, append, .. }] if append == &second
        ));

        // Same generation does not reset.
        reporter.reset_block_stream_if_reconnected(1);
        assert!(!reporter.has_pending_block_stream());

        // WS reconnects under generation 2: stream resets and reopens with FULL accumulated draft (> DELTA_MAX_CHARS) without truncation!
        reporter.reset_block_stream_if_reconnected(2);
        assert!(reporter.has_pending_block_stream());
        let reopened = reporter.take_block_stream_frames();
        assert_single_reopen_frame(&reopened, &opened_block_id, &format!("{first}{second}"));
        reporter.note_block_stream_opened_generation(&opened_block_id, 2);

        // Next delta resumes cleanly from seq 1 with only the newly appended suffix.
        assert!(reporter.text("尾段").is_empty());
        let next = reporter.take_block_stream_frames();
        assert!(matches!(
            &next[..],
            [AgentInstanceClientMessage::BlockStreamDelta {
                block_id,
                seq: 1,
                append,
                ..
            }] if block_id == &opened_block_id && append == "尾段"
        ));
    }

    #[test]
    fn block_stream_v1_delta_drop_rolls_back_and_reopens_with_full_text() {
        let mut reporter = reporter();
        reporter.set_use_block_stream(true);
        reporter.turn_started();

        assert!(reporter.text("⟦doc append⟧前半段").is_empty());
        let opened = reporter.drain_block_stream_outbox();
        let opened_block_id = match &opened[..] {
            [AgentInstanceClientMessage::BlockStreamOpen { block_id, .. }] => block_id.clone(),
            other => panic!("expected BlockStreamOpen, got {other:?}"),
        };

        assert!(reporter.text("后半段").is_empty());
        let deltas = reporter.take_block_stream_frames();
        assert!(matches!(
            &deltas[..],
            [AgentInstanceClientMessage::BlockStreamDelta { seq: 1, append, .. }] if append == "后半段"
        ));

        // Simulate WS send failure on BlockStreamDelta -> rollback & reopen with full accumulated body.
        reporter.block_stream_open_dropped(&opened_block_id);
        assert!(reporter.has_pending_block_stream());
        let reopened = reporter.take_block_stream_frames();
        assert_single_reopen_frame(&reopened, &opened_block_id, "前半段后半段");
    }

    #[test]
    fn block_stream_v1_surrogate_pair_emoji_slices_by_utf16_code_units() {
        let mut reporter = reporter();
        reporter.set_use_block_stream(true);
        reporter.turn_started();
        // Each 🚀 is 1 Rust char but 2 UTF-16 code units: 5,000 emojis = 10,000 UTF-16 units (> 8,000 Hub cap).
        let emoji_body = "🚀".repeat(5_000);
        let ends = reporter.text(&format!("⟦doc append final⟧{emoji_body}⟦/doc⟧"));
        let _ = closed(ends);
        let outbox = reporter.drain_block_stream_outbox();
        assert_eq!(outbox.len(), 2, "5,000 surrogate-pair emojis must split across 2 UTF-16 bounded frames");
        match &outbox[0] {
            AgentInstanceClientMessage::BlockStreamOpen {
                initial_text: Some(text),
                ..
            } => {
                assert_eq!(text.encode_utf16().count(), BLOCK_STREAM_DELTA_MAX_CHARS);
            }
            other => panic!("expected BlockStreamOpen, got {other:?}"),
        }
        match &outbox[1] {
            AgentInstanceClientMessage::BlockStreamDelta { seq: 1, append, .. } => {
                assert_eq!(append.encode_utf16().count(), 10_000 - BLOCK_STREAM_DELTA_MAX_CHARS);
            }
            other => panic!("expected BlockStreamDelta, got {other:?}"),
        }
    }
}
