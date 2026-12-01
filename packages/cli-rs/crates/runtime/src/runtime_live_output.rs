//! What an Instance is doing and writing right now, for the people watching
//! its Channel. Nothing here is stored or traced: frames go out only while
//! the Hub says someone watches (`live_output_wanted`), at most one every
//! [`FRAME_EVERY`], and a frame that cannot be written is dropped.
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

use std::collections::{HashMap, VecDeque};
use std::sync::{Arc, LazyLock, Mutex};
use std::time::Duration;

use serde_json::Value;
use xmatrix_cli_core::agent_instance_connection::AgentInstanceConnectionClient;
use xmatrix_cli_core::protocol::{
    LIVE_OUTPUT_APPEND_MAX_CHARS, LiveOutputFrame, LiveOutputState, SerializedAgent,
};

use crate::runtime_page_stream_write::locked;
use crate::runtime_say_marker::{SayAttrs, SayEvent, SayParser};

/// Frames of one Instance are at least this far apart.
const FRAME_EVERY: Duration = Duration::from_millis(80);
/// How often a working Instance nobody watches checks whether someone does.
const UNWATCHED_POLL: Duration = Duration::from_millis(250);
const TOOL_NAME_MAX_CHARS: usize = 80;
/// Claude's text and tool starts are reported from its stream as they come
/// (`runtime_claude_stream_io`), ahead of the traces that gather them.
const CLAUDE_SOURCE: &str = "claude_code";

/// A reply as watchers know it: what a later frame about it must name.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct ReplyRef {
    pub(crate) message_id: String,
    pub(crate) reply_to: Option<String>,
    segment_id: String,
}

/// A marked reply whose closing marker came: the message to send.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct ClosedReply {
    pub(crate) reply: ReplyRef,
    pub(crate) final_reply: bool,
    pub(crate) body: String,
}

/// How a marked reply stopped being written.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum ReplyEnd {
    Closed(ClosedReply),
    /// Closed with nothing in it: there is nothing to send.
    Empty,
    /// The turn ended before its closing marker.
    Unclosed,
}

struct Draft {
    message_id: String,
    attrs: SayAttrs,
    /// The reply so far, without the whitespace it began with.
    text: String,
}

/// One Channel's live output: what the harness reported, and how much of it
/// the watchers have. Pure state; [`drive`] moves frames out of it.
pub(crate) struct Reporter {
    channel_id: String,
    parser: SayParser,
    state: LiveOutputState,
    tool_name: Option<String>,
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
}

impl Reporter {
    pub(crate) fn new(channel_id: &str) -> Self {
        Self {
            channel_id: channel_id.to_string(),
            parser: SayParser::default(),
            state: LiveOutputState::Idle,
            tool_name: None,
            draft: None,
            segment_id: new_id(),
            sent: 0,
            synced: false,
            shown: false,
            dirty: false,
            outbox: VecDeque::new(),
        }
    }

    /// The harness wrote `delta`. The replies it closed are returned.
    pub(crate) fn text(&mut self, delta: &str) -> Vec<ReplyEnd> {
        let (parser, events) = std::mem::take(&mut self.parser).push(delta);
        self.parser = parser;
        self.apply(events)
    }

    /// The harness wrote text that is never a reply (it goes to a page).
    pub(crate) fn local_text(&mut self) {
        self.set_state(LiveOutputState::Writing, None);
    }

    pub(crate) fn thinking(&mut self) {
        self.set_state(LiveOutputState::Thinking, None);
    }

    pub(crate) fn tool(&mut self, name: Option<&str>) {
        let name = name
            .map(|name| {
                name.chars()
                    .filter(|c| !c.is_control())
                    .take(TOOL_NAME_MAX_CHARS)
                    .collect::<String>()
            })
            .filter(|name| !name.is_empty());
        self.set_state(LiveOutputState::Tool, name);
    }

    /// A turn begins: whatever the last one left open is over.
    pub(crate) fn turn_started(&mut self) -> Vec<ReplyEnd> {
        let ends = self.finish_text();
        self.thinking();
        ends
    }

    /// The turn is over, however it ended.
    pub(crate) fn turn_ended(&mut self) -> Vec<ReplyEnd> {
        let ends = self.finish_text();
        self.set_state(LiveOutputState::Idle, None);
        ends
    }

    /// A reply already closed will not become a message after all.
    pub(crate) fn abandon(&mut self, reply: &ReplyRef) {
        let frame = self.abandoned_frame(reply);
        self.outbox.push_back(frame);
    }

    /// Whether a frame is or may become due without anything new reported.
    pub(crate) fn active(&self) -> bool {
        self.state != LiveOutputState::Idle || self.dirty || !self.outbox.is_empty()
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
        let append = self
            .draft
            .as_ref()
            .map(|draft| piece(&draft.text[self.sent..]).to_string())
            .filter(|text| !text.is_empty());
        if append.is_none() && !self.dirty {
            return None;
        }
        self.sent += append.as_ref().map_or(0, String::len);
        self.dirty = self
            .draft
            .as_ref()
            .is_some_and(|draft| draft.text.len() > self.sent);
        self.shown = true;
        let reply = self.draft.as_ref().map(|draft| self.reply_ref(draft));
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

    fn set_state(&mut self, state: LiveOutputState, tool_name: Option<String>) {
        if self.state != state || self.tool_name != tool_name {
            self.state = state;
            self.tool_name = tool_name;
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
                    if !text.trim().is_empty() {
                        self.set_state(LiveOutputState::Writing, None);
                    }
                }
                SayEvent::ReplyOpened(attrs) => {
                    self.draft = Some(Draft {
                        message_id: new_id(),
                        attrs,
                        text: String::new(),
                    });
                    self.open_segment();
                    self.set_state(LiveOutputState::Writing, None);
                    self.dirty = true;
                }
                SayEvent::ReplyText(text) => {
                    if let Some(draft) = self.draft.as_mut() {
                        draft.text.push_str(if draft.text.is_empty() {
                            text.trim_start()
                        } else {
                            &text
                        });
                        self.dirty = true;
                    }
                }
                SayEvent::ReplyClosed => {
                    if let Some(draft) = self.draft.take() {
                        ends.push(self.close(draft));
                    }
                }
                SayEvent::ReplyUnclosed => {
                    if let Some(draft) = self.draft.take() {
                        let reply = self.reply_ref(&draft);
                        if self.synced && self.shown {
                            self.abandon(&reply);
                        }
                        self.end_reply_segment();
                        ends.push(ReplyEnd::Unclosed);
                    }
                }
            }
        }
        ends
    }

    fn close(&mut self, draft: Draft) -> ReplyEnd {
        let reply = self.reply_ref(&draft);
        let body = draft.text.trim_end();
        if self.synced {
            // Watchers get the rest of the reply before anything newer; the
            // message replaces it when it lands.
            let mut rest = &body[self.sent.min(body.len())..];
            while !rest.is_empty() {
                let next = piece(rest);
                let frame = self.frame(Some(&reply), Some(next.to_string()));
                self.outbox.push_back(frame);
                rest = &rest[next.len()..];
            }
            if body.is_empty() && self.shown {
                self.abandon(&reply);
            }
        }
        self.end_reply_segment();
        if body.is_empty() {
            return ReplyEnd::Empty;
        }
        ReplyEnd::Closed(ClosedReply {
            reply,
            final_reply: draft.attrs.final_reply,
            body: body.to_string(),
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
        LiveOutputFrame {
            channel_id: self.channel_id.clone(),
            segment_id: reply.map_or_else(|| self.segment_id.clone(), |r| r.segment_id.clone()),
            state: self.state,
            append,
            tool_name: self.tool_name.clone(),
            reply_message_id: reply.map(|reply| reply.message_id.clone()),
            reply_to_message_id: reply.and_then(|reply| reply.reply_to.clone()),
            reply_abandoned: None,
        }
    }

    fn abandoned_frame(&self, reply: &ReplyRef) -> LiveOutputFrame {
        LiveOutputFrame {
            reply_abandoned: Some(true),
            ..self.frame(Some(reply), None)
        }
    }
}

fn new_id() -> String {
    uuid::Uuid::new_v4().to_string()
}

/// The start of `text` one frame carries.
fn piece(text: &str) -> &str {
    text.char_indices()
        .nth(LIVE_OUTPUT_APPEND_MAX_CHARS)
        .map_or(text, |(end, _)| &text[..end])
}

struct Live {
    reporter: Reporter,
    /// A [`drive`] task is running for this Channel.
    driving: bool,
    last_frame: Option<tokio::time::Instant>,
}

static LIVE: LazyLock<Mutex<HashMap<String, Live>>> = LazyLock::new(Default::default);

/// Change what `channel_id` reports, and see that its frames go out.
fn report<T>(
    relay: &Arc<AgentInstanceConnectionClient>,
    channel_id: &str,
    change: impl FnOnce(&mut Reporter) -> T,
) -> T {
    let mut all = locked(&LIVE);
    let live = all.entry(channel_id.to_string()).or_insert_with(|| Live {
        reporter: Reporter::new(channel_id),
        driving: false,
        last_frame: None,
    });
    let changed = change(&mut live.reporter);
    if live.reporter.active() && !live.driving {
        live.driving = true;
        tokio::spawn(drive(
            relay.clone(),
            channel_id.to_string(),
            live.last_frame,
        ));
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
    loop {
        let wanted = relay.live_output_wanted(&channel_id);
        {
            let mut all = locked(&LIVE);
            let Some(live) = all.get_mut(&channel_id) else {
                return;
            };
            if let Some(frame) = live.reporter.next_frame(wanted) {
                live.last_frame = Some(tokio::time::Instant::now());
                if !relay.send_live_output(frame) {
                    live.reporter.frame_dropped();
                }
            }
            if !live.reporter.active() {
                live.driving = false;
                return;
            }
        }
        tokio::time::sleep(if wanted { FRAME_EVERY } else { UNWATCHED_POLL }).await;
    }
}

/// Whether the harness's text in `channel_id` goes to a page: a marker in it
/// is then the page's business, and no reply.
fn writes_a_page(channel_id: &str) -> bool {
    crate::runtime_page_co_write::answering(channel_id)
        || crate::runtime_page_output::enabled(channel_id)
}

/// The harness wrote `delta` in its turn for `channel_id`.
pub(crate) fn text(
    relay: &Arc<AgentInstanceConnectionClient>,
    agent: &SerializedAgent,
    channel_id: &str,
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
            reporter.text(delta)
        }
    });
    crate::runtime_marked_reply::ended(relay, agent, channel_id, ends, true);
}

pub(crate) fn thinking(relay: &Arc<AgentInstanceConnectionClient>, channel_id: &str) {
    report(relay, channel_id, Reporter::thinking);
}

/// The harness started a tool. Only its name is ever reported.
pub(crate) fn tool(
    relay: &Arc<AgentInstanceConnectionClient>,
    channel_id: &str,
    name: Option<&str>,
) {
    report(relay, channel_id, |reporter| reporter.tool(name));
}

/// The reply `reply` was refused: watchers showing it drop it.
pub(crate) fn reply_abandoned(
    relay: &Arc<AgentInstanceConnectionClient>,
    channel_id: &str,
    reply: &ReplyRef,
) {
    report(relay, channel_id, |reporter| reporter.abandon(reply));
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
        "assistant_delta" if source != CLAUDE_SOURCE => {
            if let Some(delta) = field("/delta") {
                text(relay, agent, channel_id, delta);
            }
        }
        "tool_call_started" => tool(relay, channel_id, field("/item/name")),
        // An ACP tool call names its kind (read, edit, execute); its title
        // can quote its input, so that is not reported.
        "tool_call" => tool(relay, channel_id, field("/update/kind")),
        "tool_result" => thinking(relay, channel_id),
        "runtime_event" => match (field("/category"), field("/status")) {
            (Some("reasoning"), _) => thinking(relay, channel_id),
            (Some("tool"), Some("started")) => tool(relay, channel_id, None),
            (Some("tool"), Some("completed")) => thinking(relay, channel_id),
            _ => {}
        },
        "turn_started" if payload.get("continued").and_then(Value::as_bool) != Some(true) => {
            let ends = report(relay, channel_id, Reporter::turn_started);
            crate::runtime_marked_reply::ended(relay, agent, channel_id, ends, false);
        }
        "turn_completed" | "turn_interrupted" | "turn_cancelled" | "turn_failed" => {
            let ends = report(relay, channel_id, Reporter::turn_ended);
            // Only a turn that ran to its end hears of the reply it left
            // open: one a person stopped is not started again to be told.
            let completed = phase == "turn_completed";
            crate::runtime_marked_reply::ended(relay, agent, channel_id, ends, completed);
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

        reporter.tool(Some("Bash"));
        let tool = reporter.next_frame(true).unwrap();
        assert_eq!(
            (tool.state, tool.tool_name.as_deref()),
            (LiveOutputState::Tool, Some("Bash"))
        );
        reporter.thinking();
        let thinking = reporter.next_frame(true).unwrap();
        assert_eq!(
            (thinking.state, thinking.tool_name),
            (LiveOutputState::Thinking, None)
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
        reporter.tool(Some("Read"));
        let after = reporter.next_frame(true).unwrap();
        assert_ne!(after.segment_id, opened.segment_id);
        assert_eq!(after.reply_message_id, None);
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
        reporter.tool(Some("Bash"));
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
        // Closed with text still unsent: the rest follows, in order.
        let reply = closed(reporter.text("⟦/say⟧"));
        let rest = frames(&mut reporter);
        let sizes: Vec<usize> = rest
            .iter()
            .map(|frame| frame.append.as_ref().unwrap().chars().count())
            .collect();
        assert_eq!(sizes, [LIVE_OUTPUT_APPEND_MAX_CHARS, 10]);
        let shown: String = std::iter::once(&first)
            .chain(&rest)
            .filter_map(|frame| frame.append.clone())
            .collect();
        assert_eq!(shown, reply.body);
        assert!(
            rest.iter()
                .all(|frame| frame.segment_id == first.segment_id)
        );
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
        reporter.tool(Some(&format!("mcp__server__{}\n", "x".repeat(200))));
        let frame = reporter.next_frame(true).unwrap();
        let name = frame.tool_name.unwrap();
        assert_eq!(name.chars().count(), TOOL_NAME_MAX_CHARS);
        assert!(!name.contains('\n'));
        reporter.tool(Some(""));
        assert_eq!(reporter.next_frame(true).unwrap().tool_name, None);
    }
}
