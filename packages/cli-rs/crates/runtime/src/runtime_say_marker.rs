//! Finds the replies an Agent marks in its ordinary text: `⟦say⟧ … ⟦/say⟧`,
//! with optional attributes `reply:<messageId>`, `final`, `launch`, `wait`,
//! `channel:<channelId>`, `attach:<path>` (repeatable; quote paths with
//! spaces), or `edit:<messageId>` (in-place edit, optionally with
//! `channel:<channelId>`). A header starting with `ask`, `confirm`, or
//! `choose` opens a question card instead. Everything outside a block stays
//! local to the Run.
//!
//! A pure state machine, `(state, chunk) -> (state, events)`, with no I/O:
//! the text arrives in pieces cut anywhere, so the end of a piece that may
//! still become a marker or a code fence is held until the next one decides.
//! A marker inside inline code or a fenced code block is text, so an Agent can
//! write about the syntax without replying.

use xmatrix_cli_channel::{
    MarkedControl, MarkedQuestion, MoveTarget, QuestionVerb, RequestOutcome,
};

use crate::runtime_agent_goal_status::GOAL_SENTINELS;

const OPEN: &str = "⟦say";
const DOC_OPEN: &str = "⟦doc";
const STATUS_OPEN: &str = "⟦status";
const MOVE_OPEN: &str = "⟦move";
const CLOSE: &str = "⟦/say⟧";
const DOC_CLOSE: &str = "⟦/doc⟧";
const STATUS_CLOSE: &str = "⟦/status⟧";
const MARK_START: char = '⟦';
const MARK_END: char = '⟧';
/// Bounded header between `⟦say` and `⟧` (ids, flags, and attachment paths).
const MAX_OPEN_REST: usize = 2_048;
/// A message id is this long at most (`validated_message_id` in the channel crate).
const MAX_MESSAGE_ID: usize = 160;
/// A channel id is this long at most (`message_channel` in the daemon journal).
const MAX_CHANNEL_ID: usize = 200;
/// Maximum number of `attach:<path>` attributes on one opening marker.
const MAX_ATTACHMENTS: usize = 16;
/// Maximum byte length of a single `attach:<path>` value.
const MAX_ATTACHMENT_PATH: usize = 1_024;
/// A code fence is indented by at most this many spaces.
const MAX_FENCE_INDENT: usize = 3;

/// What an opening marker says about its reply.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub(crate) struct SayAttrs {
    /// `reply:<messageId>`: the message this reply answers.
    pub(crate) reply_to: Option<String>,
    /// `after:<messageId>`: insert this new block immediately after that block.
    pub(crate) after: Option<String>,
    /// `under:<messageId>`: attach this new block under that block (one nesting level).
    pub(crate) under: Option<String>,
    /// `final`: this reply ends the execution.
    pub(crate) final_reply: bool,
    /// `launch`: start mentioned Agents instead of only mentioning them.
    pub(crate) launch: bool,
    /// `wait`: mark that the sender is waiting on whoever the message mentions.
    pub(crate) wait: bool,
    /// `channel:<channelId>`: send or edit in another Channel.
    pub(crate) channel: Option<String>,
    /// `attach:<path>`: local files to upload and attach to this reply.
    pub(crate) attachments: Vec<String>,
    /// `edit:<messageId|#seq>`: edit an existing message in place instead of appending.
    pub(crate) edit: Option<String>,
    /// `patch:<messageId|#seq>`: apply a targeted `<<< / === / >>>` patch in place.
    pub(crate) patch: Option<String>,
    /// `append`: explicit tail append on `⟦doc append …⟧`.
    pub(crate) explicit_append: bool,
    /// A control action (question card, delete, react, request, card, channel, page, goal)
    /// executed once the block closes instead of appending a reply.
    pub(crate) control: Option<Box<MarkedControl>>,
}

impl SayAttrs {
    pub(crate) fn targets_channel(&self, channel_id: &str) -> bool {
        self.control.is_none()
            && self
                .channel
                .as_deref()
                .is_none_or(|target| target == channel_id)
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum SayEvent {
    ReplyOpened(SayAttrs),
    ReplyText(String),
    ReplyClosed,
    /// Cursor status (`⟦status⟧ … ⟦/status⟧`). It updates the cursor only.
    Status(String),
    /// A `⟦doc …⟧` marker rejected for missing a required target/position parameter.
    InvalidMarker { header: String, reason: String },
    /// Self-closing control directive outside a reply (e.g. `⟦move <id> after:<id>⟧`).
    Control(Box<MarkedControl>),
    /// The text ended inside a reply: it was never closed.
    ReplyUnclosed,
    /// Text outside any reply, markers that are not replies included.
    LocalText(String),
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum ActiveMarker {
    Say,
    Doc,
    Status(String),
    InvalidDoc { header: String, reason: String },
}

impl ActiveMarker {
    fn close_tag(&self) -> &'static str {
        match self {
            ActiveMarker::Say => CLOSE,
            ActiveMarker::Doc | ActiveMarker::InvalidDoc { .. } => DOC_CLOSE,
            ActiveMarker::Status(_) => STATUS_CLOSE,
        }
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
enum Code {
    #[default]
    None,
    /// Inside inline code opened by this many backticks.
    Inline(usize),
    /// Inside a fenced block opened by this many of `mark`.
    Fence { mark: char, len: usize },
}

#[derive(Debug, Clone, Default)]
pub(crate) struct SayParser {
    active: Option<ActiveMarker>,
    code: Code,
    /// Something other than indentation came on this line.
    past_line_start: bool,
    /// Spaces since the line began, while nothing else has.
    indent: usize,
    /// The end of the text so far that the next chunk decides.
    held: String,
}

enum Scan {
    /// The rest may still become a marker, sentinel, or a longer fence.
    Hold,
    /// Unquoted runtime sentinel inside a reply (stripped from Channel output).
    Skip(usize),
    Text(usize),
    Open(ActiveMarker, Option<SayAttrs>, usize),
    Control(Box<MarkedControl>, usize),
    Close(usize),
}

enum OpenMarker {
    Whole(ActiveMarker, Option<SayAttrs>, usize),
    Action(Box<MarkedControl>, usize),
    Partial,
    No,
}

impl SayParser {
    /// Take the next piece of text.
    pub(crate) fn push(self, chunk: &str) -> (Self, Vec<SayEvent>) {
        self.advance(chunk, false)
    }

    /// Reset parser state at a message, tool, thinking, or turn boundary so
    /// neither an unclosed marker (`⟦status⟧`, `⟦doc …⟧`, `⟦say …⟧`, malformed
    /// `⟦doc …⟧`) nor an unclosed inline/fenced code span can leak across and
    /// swallow subsequent `⟦doc …⟧` blocks. Fails closed: never commits a
    /// Channel body (matches Z3-proved `marked_parser_boundary_outcome` and
    /// `marked_parser_boundary_next_code`).
    pub(crate) fn finish(mut self) -> (Self, Vec<SayEvent>) {
        if matches!(self.active, Some(ActiveMarker::Status(_)))
            && self.held.starts_with(MARK_START)
        {
            self.held.clear();
        }
        let (parser, mut events) = self.advance("", true);
        finish_active_marker(parser.active, false, &mut events);
        (Self::default(), events)
    }

    #[cfg(test)]
    pub(crate) fn on_non_text_boundary(self) -> (Self, Vec<SayEvent>) {
        self.finish()
    }

    fn advance(mut self, chunk: &str, ended: bool) -> (Self, Vec<SayEvent>) {
        let text = std::mem::take(&mut self.held) + chunk;
        let mut events = Vec::new();
        let mut at = 0;
        while at < text.len() {
            let rest = &text[at..];
            match self.scan(rest, ended) {
                Scan::Hold => {
                    self.held = rest.to_string();
                    break;
                }
                Scan::Skip(len) => {
                    at += len;
                }
                Scan::Text(len) => {
                    let slice = &rest[..len];
                    match self.active.as_mut() {
                        Some(ActiveMarker::Say | ActiveMarker::Doc) => {
                            push_text(&mut events, true, slice);
                        }
                        Some(ActiveMarker::Status(buf)) => {
                            if buf.len() < 1_024 {
                                buf.push_str(slice);
                            }
                        }
                        Some(ActiveMarker::InvalidDoc { .. }) => {}
                        None => push_text(&mut events, false, slice),
                    }
                    at += len;
                }
                Scan::Open(marker, attrs, len) => {
                    self.active = Some(marker);
                    self.code = Code::None;
                    self.past_line_start = true;
                    if let Some(attrs) = attrs {
                        events.push(SayEvent::ReplyOpened(attrs));
                    }
                    at += len;
                }
                Scan::Control(control, len) => {
                    self.past_line_start = true;
                    events.push(SayEvent::Control(control));
                    at += len;
                }
                Scan::Close(len) => {
                    finish_active_marker(self.active.take(), true, &mut events);
                    self.code = Code::None;
                    if len > 0 {
                        self.past_line_start = true;
                    }
                    at += len;
                }
            }
        }
        (self, events)
    }

    /// What `rest` begins with. `rest` is never empty.
    fn scan(&mut self, rest: &str, ended: bool) -> Scan {
        let first = rest.chars().next().unwrap_or('\n');
        match first {
            '\n' => {
                self.past_line_start = false;
                self.indent = 0;
                // Inline code does not run past its line here: a stray
                // backtick then hides markers only until the line ends.
                if matches!(self.code, Code::Inline(_)) {
                    self.code = Code::None;
                }
                Scan::Text(1)
            }
            '`' | '~'
                if !matches!(
                    self.active,
                    Some(ActiveMarker::Status(_) | ActiveMarker::InvalidDoc { .. })
                ) =>
            {
                let run = rest.chars().take_while(|&c| c == first).count();
                if run == rest.len() && !ended {
                    return Scan::Hold;
                }
                let at_line_start = !self.past_line_start;
                self.past_line_start = true;
                self.code = self.code.after_run(first, run, at_line_start);
                Scan::Text(run)
            }
            MARK_START if self.code == Code::None => {
                if let Some(active) = self.active.as_ref() {
                    let close = active.close_tag();
                    if rest.starts_with(close) {
                        return Scan::Close(close.len());
                    }
                    if !ended && close.starts_with(rest) {
                        return Scan::Hold;
                    }
                    // An unclosed `⟦status⟧` cursor hint or malformed `⟦doc …⟧`
                    // must never swallow a subsequent `⟦doc …⟧`, `⟦say …⟧`,
                    // `⟦status⟧`, or `⟦move …⟧` block: close at 0-width and
                    // re-scan the opener.
                    if matches!(
                        active,
                        ActiveMarker::Status(_) | ActiveMarker::InvalidDoc { .. }
                    ) {
                        match open_marker(rest) {
                            OpenMarker::Whole(..) | OpenMarker::Action(..) => {
                                return Scan::Close(0);
                            }
                            OpenMarker::Partial if !ended => return Scan::Hold,
                            OpenMarker::Partial | OpenMarker::No => {}
                        }
                    }
                } else {
                    match open_marker(rest) {
                        OpenMarker::Whole(marker, attrs, len) => {
                            return Scan::Open(marker, attrs, len);
                        }
                        OpenMarker::Action(control, len) => return Scan::Control(control, len),
                        OpenMarker::Partial if !ended => return Scan::Hold,
                        OpenMarker::Partial | OpenMarker::No => {}
                    }
                }
                self.past_line_start = true;
                Scan::Text(MARK_START.len_utf8())
            }
            '<' if matches!(self.active, Some(ActiveMarker::Say | ActiveMarker::Doc))
                && self.code == Code::None =>
            {
                if let Some(sentinel) = GOAL_SENTINELS
                    .iter()
                    .find(|sentinel| rest.starts_with(**sentinel))
                {
                    return Scan::Skip(sentinel.len());
                }
                if !ended
                    && GOAL_SENTINELS
                        .iter()
                        .any(|sentinel| sentinel.starts_with(rest))
                {
                    return Scan::Hold;
                }
                self.past_line_start = true;
                Scan::Text(1)
            }
            ' ' if !self.past_line_start => {
                self.indent += 1;
                self.past_line_start = self.indent > MAX_FENCE_INDENT;
                Scan::Text(1)
            }
            _ => {
                self.past_line_start = true;
                let tail = &rest[first.len_utf8()..];
                let plain = if matches!(self.active, Some(ActiveMarker::Say | ActiveMarker::Doc))
                    && self.code == Code::None
                {
                    tail.find(['\n', '`', '~', MARK_START, '<'])
                } else {
                    tail.find(['\n', '`', '~', MARK_START])
                }
                .unwrap_or(tail.len());
                Scan::Text(first.len_utf8() + plain)
            }
        }
    }
}

impl Code {
    /// The code the text is in after a run of `run` backticks or tildes.
    fn after_run(self, mark: char, run: usize, at_line_start: bool) -> Self {
        match self {
            Code::None if at_line_start && run >= 3 => Code::Fence { mark, len: run },
            Code::None if mark == '`' => Code::Inline(run),
            Code::Inline(len) if mark == '`' && run == len => Code::None,
            Code::Fence { mark: opened, len } if at_line_start && mark == opened && run >= len => {
                Code::None
            }
            code => code,
        }
    }
}

fn push_status_event(events: &mut Vec<SayEvent>, buf: &str) {
    let collapsed = buf.split_whitespace().collect::<Vec<_>>().join(" ");
    if !collapsed.is_empty() {
        events.push(SayEvent::Status(collapsed));
    }
}

fn finish_active_marker(active: Option<ActiveMarker>, closed: bool, events: &mut Vec<SayEvent>) {
    match active {
        Some(ActiveMarker::Say | ActiveMarker::Doc) => {
            events.push(if closed {
                SayEvent::ReplyClosed
            } else {
                SayEvent::ReplyUnclosed
            });
        }
        Some(ActiveMarker::Status(buf)) => push_status_event(events, &buf),
        Some(ActiveMarker::InvalidDoc { header, reason }) => {
            events.push(SayEvent::InvalidMarker { header, reason });
        }
        None => {}
    }
}

fn push_text(events: &mut Vec<SayEvent>, replying: bool, text: &str) {
    match (events.last_mut(), replying) {
        (Some(SayEvent::ReplyText(last)), true) | (Some(SayEvent::LocalText(last)), false) => {
            last.push_str(text)
        }
        (_, true) => events.push(SayEvent::ReplyText(text.to_string())),
        (_, false) => events.push(SayEvent::LocalText(text.to_string())),
    }
}

fn parse_marker_header<T>(
    after: &str,
    prefix_len: usize,
    parse: impl FnOnce(&str) -> Option<T>,
    wrap: impl FnOnce(T, usize) -> OpenMarker,
) -> OpenMarker {
    match after.find(MARK_END) {
        Some(end) if end <= MAX_OPEN_REST => match parse(&after[..end]) {
            Some(parsed) => wrap(parsed, prefix_len + end + MARK_END.len_utf8()),
            None => OpenMarker::No,
        },
        Some(_) => OpenMarker::No,
        None if after.len() <= MAX_OPEN_REST
            && (after.is_empty() || after.starts_with([' ', '\t']))
            && !after.contains(['\n', MARK_START]) =>
        {
            OpenMarker::Partial
        }
        None => OpenMarker::No,
    }
}

/// Whether `rest`, which begins with `⟦`, begins with `⟦doc …⟧`, `⟦status⟧`,
/// legacy `⟦say …⟧`, or a self-closing `⟦move …⟧` directive.
fn open_marker(rest: &str) -> OpenMarker {
    if let Some(after) = rest.strip_prefix(DOC_OPEN) {
        return parse_marker_header(after, DOC_OPEN.len(), doc_header, |(marker, attrs), len| {
            OpenMarker::Whole(marker, attrs, len)
        });
    }
    if let Some(after) = rest.strip_prefix(STATUS_OPEN) {
        return parse_marker_header(
            after,
            STATUS_OPEN.len(),
            status_header,
            |(), len| OpenMarker::Whole(ActiveMarker::Status(String::new()), None, len),
        );
    }
    if let Some(after) = rest.strip_prefix(OPEN) {
        return parse_marker_header(after, OPEN.len(), say_attrs, |attrs, len| {
            OpenMarker::Whole(ActiveMarker::Say, Some(attrs), len)
        });
    }
    if let Some(after) = rest.strip_prefix(MOVE_OPEN) {
        return parse_marker_header(
            after,
            MOVE_OPEN.len(),
            move_directive,
            |control, len| OpenMarker::Action(Box::new(control), len),
        );
    }
    if DOC_OPEN.starts_with(rest)
        || STATUS_OPEN.starts_with(rest)
        || OPEN.starts_with(rest)
        || MOVE_OPEN.starts_with(rest)
    {
        OpenMarker::Partial
    } else {
        OpenMarker::No
    }
}

fn status_header(inner: &str) -> Option<()> {
    if inner.is_empty() || (inner.starts_with([' ', '\t']) && inner.trim().is_empty()) {
        Some(())
    } else {
        None
    }
}

fn doc_header(inner: &str) -> Option<(ActiveMarker, Option<SayAttrs>)> {
    if !(inner.is_empty() || inner.starts_with([' ', '\t'])) || inner.contains('\n') {
        return None;
    }
    let Some(attrs) = parse_block_attrs(inner, true) else {
        return Some((
            ActiveMarker::InvalidDoc {
                header: format!("⟦doc{inner}⟧"),
                reason: "Could not parse this ⟦doc⟧ header. Use edit:, patch:, under:, after:, append, reply:, or a control (ask, confirm, choose, request, card, …). after:, under:, and append are allowed on a control.".to_string(),
            },
            None,
        ));
    };
    let has_target = attrs.control.is_some()
        || attrs.edit.is_some()
        || attrs.patch.is_some()
        || attrs.after.is_some()
        || attrs.under.is_some()
        || attrs.reply_to.is_some()
        || attrs.explicit_append;
    if !has_target {
        return Some((
            ActiveMarker::InvalidDoc {
                header: format!("⟦doc{inner}⟧"),
                reason: "Missing required target on ⟦doc⟧: specify edit:<#seq|id|self>, patch:<#seq|id|self>, under:<#seq|id>, after:<#seq|id>, append, reply:<id>, or a control.".to_string(),
            },
            None,
        ));
    }
    Some((ActiveMarker::Doc, Some(attrs)))
}

/// Parses the body between `⟦move` and `⟧`:
/// - `<messageId> after:<targetId>`
/// - `<messageId> under:<targetId>`
/// - `<messageId> revert`
///
/// Same-channel only (rejects `channel:` or extra tokens).
fn move_directive(inner: &str) -> Option<MarkedControl> {
    if !inner.starts_with([' ', '\t']) || inner.contains('\n') {
        return None;
    }
    let mut words = inner.split_ascii_whitespace();
    let message_id = words.next()?;
    let target_word = words.next()?;
    if words.next().is_some() || !is_message_ref(message_id) {
        return None;
    }
    let target = if let Some(anchor) = target_word.strip_prefix("after:") {
        if !is_message_ref(anchor) || anchor == message_id {
            return None;
        }
        MoveTarget::After(anchor.to_string())
    } else if let Some(anchor) = target_word.strip_prefix("under:") {
        if !is_message_ref(anchor) || anchor == message_id {
            return None;
        }
        MoveTarget::Under(anchor.to_string())
    } else if target_word == "revert" {
        MoveTarget::Revert
    } else {
        return None;
    };
    Some(MarkedControl::MoveMessage {
        message_id: message_id.to_string(),
        target,
    })
}

/// The attributes between `⟦say` and `⟧`, or `None` when that is not what
/// an opening marker holds: the text is then no marker at all.
fn say_attrs(inner: &str) -> Option<SayAttrs> {
    parse_block_attrs(inner, false)
}

fn parse_block_attrs(inner: &str, allow_doc_extensions: bool) -> Option<SayAttrs> {
    if !(inner.is_empty() || inner.starts_with([' ', '\t'])) || inner.contains('\n') {
        return None;
    }
    let trimmed = inner.trim_start_matches([' ', '\t']);
    if !trimmed.is_empty()
        && let Some((control, placement)) = try_control_attrs(trimmed)?
    {
        return Some(SayAttrs {
            control: Some(Box::new(control)),
            after: placement.after,
            under: placement.under,
            explicit_append: placement.explicit_append,
            channel: placement.channel,
            final_reply: placement.final_reply,
            launch: placement.launch,
            wait: placement.wait,
            ..SayAttrs::default()
        });
    }
    let mut attrs = SayAttrs::default();
    let mut rest = inner;
    while !rest.is_empty() {
        rest = rest.trim_start_matches([' ', '\t']);
        if rest.is_empty() {
            break;
        }
        if let Some(after_attach) = rest.strip_prefix("attach:") {
            let (path, remaining) = parse_attach_value(after_attach)?;
            if attrs.attachments.len() >= MAX_ATTACHMENTS || !is_attachment_path(&path) {
                return None;
            }
            attrs.attachments.push(path);
            rest = remaining;
            continue;
        }
        let end = rest.find([' ', '\t']).unwrap_or(rest.len());
        let word = &rest[..end];
        rest = &rest[end..];
        if let Some(id) = word.strip_prefix("reply:") {
            if attrs.reply_to.is_some() || !is_message_ref(id) {
                return None;
            }
            attrs.reply_to = Some(id.to_string());
        } else if let Some(id) = word.strip_prefix("after:") {
            if attrs.after.is_some() || !is_message_ref(id) {
                return None;
            }
            attrs.after = Some(id.to_string());
        } else if let Some(id) = word.strip_prefix("under:") {
            if attrs.under.is_some() || !is_message_ref(id) {
                return None;
            }
            attrs.under = Some(id.to_string());
        } else if let Some(id) = word.strip_prefix("edit:") {
            if attrs.edit.is_some() || !is_message_ref(id) {
                return None;
            }
            attrs.edit = Some(id.to_string());
        } else if allow_doc_extensions && let Some(id) = word.strip_prefix("patch:") {
            if attrs.patch.is_some() || !is_message_ref(id) {
                return None;
            }
            attrs.patch = Some(id.to_string());
        } else if allow_doc_extensions && word == "append" && !attrs.explicit_append {
            attrs.explicit_append = true;
        } else if let Some(id) = word.strip_prefix("channel:") {
            if attrs.channel.is_some() || !is_identifier(id, MAX_CHANNEL_ID) {
                return None;
            }
            attrs.channel = Some(id.to_string());
        } else if word == "final" && !attrs.final_reply {
            attrs.final_reply = true;
        } else if word == "launch" && !attrs.launch {
            attrs.launch = true;
        } else if word == "wait" && !attrs.wait {
            attrs.wait = true;
        } else {
            return None;
        }
    }
    let placement_count = usize::from(attrs.after.is_some())
        + usize::from(attrs.under.is_some())
        + usize::from(attrs.explicit_append);
    if placement_count > 1 {
        return None;
    }
    if (attrs.edit.is_some() || attrs.patch.is_some())
        && (attrs.edit.is_some() && attrs.patch.is_some()
            || attrs.reply_to.is_some()
            || attrs.after.is_some()
            || attrs.under.is_some()
            || attrs.explicit_append
            || attrs.launch
            || attrs.wait
            || !attrs.attachments.is_empty())
    {
        return None;
    }
    Some(attrs)
}

fn next_word(rest: &str) -> Option<(&str, &str)> {
    let rest = rest.trim_start_matches([' ', '\t']);
    if rest.is_empty() {
        return None;
    }
    let end = rest.find([' ', '\t']).unwrap_or(rest.len());
    Some((&rest[..end], &rest[end..]))
}

/// Placement and lifecycle flags that may sit on a control header (`after:#1`,
/// `under:#2`, `append`, `channel:<id>`, `final`, `launch`, `wait`) without
/// making the control fail to parse.
#[derive(Debug, Default)]
struct ControlPlacement {
    after: Option<String>,
    under: Option<String>,
    explicit_append: bool,
    channel: Option<String>,
    final_reply: bool,
    launch: bool,
    wait: bool,
}

impl ControlPlacement {
    fn occupied(&self) -> bool {
        self.after.is_some() || self.under.is_some() || self.explicit_append
    }
}

/// Parses a control header if `trimmed` begins with a control verb.
/// Returns `Some(None)` when `trimmed` is a normal reply header,
/// `Some(Some((control, placement)))` on valid control syntax, and `None` on
/// malformed control syntax.
fn try_control_attrs(trimmed: &str) -> Option<Option<(MarkedControl, ControlPlacement)>> {
    let Some((first, rest)) = next_word(trimmed) else {
        return Some(None);
    };
    let control = match first {
        "ask" => {
            let (question, placement) = question_attrs(QuestionVerb::Ask, false, rest)?;
            return Some(Some((MarkedControl::Question(question), placement)));
        }
        "confirm" => {
            let (question, placement) = question_attrs(QuestionVerb::Confirm, false, rest)?;
            return Some(Some((MarkedControl::Question(question), placement)));
        }
        "choose" => {
            let (question, placement) = question_attrs(QuestionVerb::Choose, false, rest)?;
            return Some(Some((MarkedControl::Question(question), placement)));
        }
        "choose-many" => {
            let (question, placement) = question_attrs(QuestionVerb::Choose, true, rest)?;
            return Some(Some((MarkedControl::Question(question), placement)));
        }
        "comment" => {
            let (ctrl, placement) = parse_comment_control(None, rest)?;
            return Some(Some((ctrl, placement)));
        }
        _ if first.starts_with("comment:") => {
            let target = first.strip_prefix("comment:")?;
            let (ctrl, placement) = parse_comment_control(Some(target), rest)?;
            return Some(Some((ctrl, placement)));
        }
        "request" => parse_request_control(rest)?,
        "card" => parse_card_control(rest)?,
        "channel" => parse_channel_control(rest)?,
        "page" => {
            let (ctrl, placement) = parse_page_control(rest)?;
            return Some(Some((ctrl, placement)));
        }
        "goal" => parse_goal_control(rest)?,
        "collaborators" => parse_collaborators_control(rest)?,
        _ if first.starts_with("delete:") => {
            parse_delete_control(first.strip_prefix("delete:")?, rest)?
        }
        _ if first.starts_with("move:") => {
            let id = first.strip_prefix("move:")?;
            move_directive(&format!(" {id} {rest}"))?
        }
        _ if first.starts_with("react:") => {
            parse_react_control(first.strip_prefix("react:")?, rest)?
        }
        _ => return Some(None),
    };
    Some(Some((control, ControlPlacement::default())))
}

fn parse_delete_control(message_id: &str, rest: &str) -> Option<MarkedControl> {
    if !is_message_ref(message_id) {
        return None;
    }
    let mut channel = None;
    let mut permanent = false;
    for word in rest.split_ascii_whitespace() {
        if let Some(id) = word.strip_prefix("channel:") {
            if channel.is_some() || !is_identifier(id, MAX_CHANNEL_ID) {
                return None;
            }
            channel = Some(id.to_string());
        } else if word == "permanent" && !permanent {
            permanent = true;
        } else {
            return None;
        }
    }
    Some(MarkedControl::DeleteMessage {
        message_id: message_id.to_string(),
        channel,
        permanent,
    })
}

fn parse_optional_channel<'a>(words: impl Iterator<Item = &'a str>) -> Option<Option<String>> {
    let mut channel = None;
    for word in words {
        let id = word.strip_prefix("channel:")?;
        if channel.is_some() || !is_identifier(id, MAX_CHANNEL_ID) {
            return None;
        }
        channel = Some(id.to_string());
    }
    Some(channel)
}

fn parse_key_and_channel<'a>(
    words: impl Iterator<Item = &'a str>,
    key_prefix: &str,
    valid: impl Fn(&str) -> bool,
) -> Option<(Option<String>, Option<String>)> {
    let mut value = None;
    let mut channel = None;
    for word in words {
        if let Some(val) = word.strip_prefix(key_prefix) {
            if value.is_some() || !valid(val) {
                return None;
            }
            value = Some(val.to_string());
        } else {
            let id = word.strip_prefix("channel:")?;
            if channel.is_some() || !is_identifier(id, MAX_CHANNEL_ID) {
                return None;
            }
            channel = Some(id.to_string());
        }
    }
    Some((value, channel))
}

fn parse_react_control(message_id: &str, rest: &str) -> Option<MarkedControl> {
    if !is_message_ref(message_id) {
        return None;
    }
    let (emoji, channel) = parse_key_and_channel(
        rest.split_ascii_whitespace(),
        "emoji:",
        |val| !val.is_empty() && val.len() <= 64,
    )?;
    Some(MarkedControl::ReactMessage {
        message_id: message_id.to_string(),
        emoji: emoji?,
        channel,
    })
}

fn parse_request_control(rest: &str) -> Option<MarkedControl> {
    let mut words = rest.split_ascii_whitespace();
    let action = words.next()?;
    if let Some(request_ref) = action.strip_prefix("reply:") {
        if !is_identifier(request_ref, 64) || words.next().is_some() {
            return None;
        }
        return Some(MarkedControl::RequestAnswer {
            request_ref: request_ref.to_string(),
            outcome: RequestOutcome::Answered,
        });
    }
    if let Some(request_ref) = action.strip_prefix("refuse:") {
        if !is_identifier(request_ref, 64) || words.next().is_some() {
            return None;
        }
        return Some(MarkedControl::RequestAnswer {
            request_ref: request_ref.to_string(),
            outcome: RequestOutcome::Refused,
        });
    }
    if let Some(request_ref) = action.strip_prefix("broke:") {
        if !is_identifier(request_ref, 64) || words.next().is_some() {
            return None;
        }
        return Some(MarkedControl::RequestAnswer {
            request_ref: request_ref.to_string(),
            outcome: RequestOutcome::Broke,
        });
    }
    if let Some(request_ref) = action.strip_prefix("cancel:") {
        if !is_identifier(request_ref, 64) || words.next().is_some() {
            return None;
        }
        return Some(MarkedControl::RequestCancel {
            request_ref: request_ref.to_string(),
        });
    }
    if let Some(request_ref) = action.strip_prefix("delegate:") {
        let who = words.next()?;
        if !is_identifier(request_ref, 64)
            || !who.starts_with('@')
            || who.len() == 1
            || words.next().is_some()
        {
            return None;
        }
        return Some(MarkedControl::RequestDelegate {
            request_ref: request_ref.to_string(),
            to: who.to_string(),
        });
    }
    None
}

fn parse_card_control(rest: &str) -> Option<MarkedControl> {
    let (action, mut tail) = next_word(rest)?;
    if let Some(secret_ref) = action.strip_prefix("secret-add:") {
        if secret_ref.is_empty() || secret_ref.len() > 120 {
            return None;
        }
        let mut env_name = None;
        let mut description = None;
        while !tail.trim_start_matches([' ', '\t']).is_empty() {
            tail = tail.trim_start_matches([' ', '\t']);
            if let Some(after) = tail.strip_prefix("description:") {
                let (val, next) = parse_attach_value(after)?;
                if description.is_some() || val.is_empty() {
                    return None;
                }
                description = Some(val);
                tail = next;
            } else {
                let after = tail.strip_prefix("env:")?;
                let (val, next) = parse_attach_value(after)?;
                if env_name.is_some() || val.is_empty() {
                    return None;
                }
                env_name = Some(val);
                tail = next;
            }
        }
        return Some(MarkedControl::CardSecretAdd {
            secret_ref: secret_ref.to_string(),
            env_name,
            description,
        });
    }
    if action == "secret-access" {
        let mut secret_refs = Vec::new();
        for word in tail.split_ascii_whitespace() {
            let val = word.strip_prefix("ref:")?;
            if val.is_empty() || val.len() > 120 {
                return None;
            }
            secret_refs.push(val.to_string());
        }
        if secret_refs.is_empty() {
            return None;
        }
        return Some(MarkedControl::CardSecretAccess { secret_refs });
    }
    if let Some(harness) = action.strip_prefix("sign-in:") {
        if harness.is_empty() || harness.len() > 64 {
            return None;
        }
        let mut machine = None;
        while !tail.trim_start_matches([' ', '\t']).is_empty() {
            tail = tail.trim_start_matches([' ', '\t']);
            let after = tail.strip_prefix("machine:")?;
            let (val, next) = parse_attach_value(after)?;
            if machine.is_some() || val.is_empty() {
                return None;
            }
            machine = Some(val);
            tail = next;
        }
        return Some(MarkedControl::CardSignIn {
            harness: harness.to_string(),
            machine,
        });
    }
    if action == "settings" {
        let mut settings = Vec::new();
        let mut proposals = Vec::new();
        while !tail.trim_start_matches([' ', '\t']).is_empty() {
            tail = tail.trim_start_matches([' ', '\t']);
            if let Some(after) = tail.strip_prefix("setting:") {
                let (val, next) = parse_attach_value(after)?;
                if val.is_empty() {
                    return None;
                }
                settings.push(val);
                tail = next;
            } else {
                let after = tail.strip_prefix("propose:")?;
                let (val, next) = parse_attach_value(after)?;
                let (addr, proposed) = val.split_once('=')?;
                if addr.trim().is_empty() || proposed.trim().is_empty() {
                    return None;
                }
                proposals.push((addr.trim().to_string(), proposed.trim().to_string()));
                tail = next;
            }
        }
        if settings.is_empty() {
            return None;
        }
        return Some(MarkedControl::CardSettings {
            settings,
            proposals,
        });
    }
    None
}

fn parse_channel_control(rest: &str) -> Option<MarkedControl> {
    let (action, mut tail) = next_word(rest)?;
    match action {
        "subscribe" => {
            let mut url = None;
            let mut channel = None;
            let mut under = None;
            let mut after = None;
            for token in tail.split_ascii_whitespace() {
                if let Some(val) = token.strip_prefix("url:") {
                    let is_space_source = val.eq_ignore_ascii_case("space:flows")
                        || val.eq_ignore_ascii_case("space:pages");
                    if url.is_some() || (!val.starts_with("https://") && !is_space_source) {
                        return None;
                    }
                    url = Some(val.to_string());
                } else if let Some(val) = token.strip_prefix("channel:") {
                    if channel.is_some() || !is_identifier(val, MAX_CHANNEL_ID) {
                        return None;
                    }
                    channel = Some(val.to_string());
                } else if let Some(val) = token.strip_prefix("under:") {
                    if under.is_some() || after.is_some() || !is_message_ref(val) {
                        return None;
                    }
                    under = Some(val.to_string());
                } else {
                    let val = token.strip_prefix("after:")?;
                    if after.is_some() || under.is_some() || !is_message_ref(val) {
                        return None;
                    }
                    after = Some(val.to_string());
                }
            }
            Some(MarkedControl::ChannelSubscribe {
                url: url?,
                channel,
                under,
                after,
            })
        }
        "unsubscribe" => {
            let mut target = None;
            let mut is_relation_id = false;
            let mut channel = None;
            for token in tail.split_ascii_whitespace() {
                if let Some(val) = token
                    .strip_prefix("url:")
                    .or_else(|| token.strip_prefix("source:"))
                {
                    if target.is_some() || val.is_empty() || val.len() > 500 {
                        return None;
                    }
                    target = Some(val.to_string());
                } else if let Some(val) = token.strip_prefix("id:") {
                    if target.is_some() || val.is_empty() || val.len() > 300 {
                        return None;
                    }
                    target = Some(val.to_string());
                    is_relation_id = true;
                } else {
                    let val = token.strip_prefix("channel:")?;
                    if channel.is_some() || !is_identifier(val, MAX_CHANNEL_ID) {
                        return None;
                    }
                    channel = Some(val.to_string());
                }
            }
            Some(MarkedControl::ChannelUnsubscribe {
                target: target?,
                is_relation_id,
                channel,
            })
        }
        "rename" => Some(MarkedControl::ChannelRename {
            channel: parse_optional_channel(tail.split_ascii_whitespace())?,
        }),
        "join" => {
            let mut channel = None;
            let mut member_name = None;
            while !tail.trim_start_matches([' ', '\t']).is_empty() {
                tail = tail.trim_start_matches([' ', '\t']);
                if let Some(after) = tail.strip_prefix("channel:") {
                    let (id, next) = parse_attach_value(after)?;
                    if channel.is_some() || !is_identifier(&id, MAX_CHANNEL_ID) {
                        return None;
                    }
                    channel = Some(id);
                    tail = next;
                } else {
                    let after = tail.strip_prefix("name:")?;
                    let (val, next) = parse_attach_value(after)?;
                    if member_name.is_some() || val.is_empty() {
                        return None;
                    }
                    member_name = Some(val);
                    tail = next;
                }
            }
            Some(MarkedControl::ChannelJoin {
                channel: channel?,
                member_name,
            })
        }
        "leave" => Some(MarkedControl::ChannelLeave {
            channel: parse_optional_channel(tail.split_ascii_whitespace())?,
        }),
        _ => None,
    }
}

fn is_crystallize_target(val: &str) -> bool {
    let bare = val.strip_prefix('@').unwrap_or(val);
    !bare.is_empty()
        && bare.len() <= 120
        && bare
            .chars()
            .all(|ch| ch.is_alphanumeric() || matches!(ch, '_' | '-' | '.' | ':'))
}

fn parse_page_control(rest: &str) -> Option<(MarkedControl, ControlPlacement)> {
    let mut words = rest.split_ascii_whitespace();
    let action = words.next()?;
    if let Some(page_id) = action.strip_prefix("link:") {
        if !is_identifier(page_id, MAX_CHANNEL_ID) {
            return None;
        }
        let (block_id, channel) =
            parse_key_and_channel(words, "block:", |val| !val.is_empty())?;
        return Some((
            MarkedControl::PageLink {
                page_id: page_id.to_string(),
                block_id,
                channel,
            },
            ControlPlacement::default(),
        ));
    }
    if let Some(page_id) = action.strip_prefix("unlink:") {
        if !is_identifier(page_id, MAX_CHANNEL_ID) {
            return None;
        }
        return Some((
            MarkedControl::PageUnlink {
                page_id: page_id.to_string(),
                channel: parse_optional_channel(words)?,
            },
            ControlPlacement::default(),
        ));
    }
    if let Some(link_id) = action.strip_prefix("resolve:") {
        if !is_identifier(link_id, MAX_CHANNEL_ID) {
            return None;
        }
        let mut reopen = false;
        for word in words {
            if word == "reopen" && !reopen {
                reopen = true;
            } else {
                return None;
            }
        }
        return Some((
            MarkedControl::PageResolve {
                link_id: link_id.to_string(),
                reopen,
            },
            ControlPlacement::default(),
        ));
    }
    if let Some(link_id) = action.strip_prefix("crystallize:") {
        if !is_identifier(link_id, MAX_CHANNEL_ID) {
            return None;
        }
        let mut to = None;
        let mut launch = false;
        let mut wait = false;
        let mut final_reply = false;
        for word in words {
            if let Some(target) = word.strip_prefix("to:") {
                if to.is_some()
                    || !is_crystallize_target(target)
                    || target
                        .strip_prefix('@')
                        .unwrap_or(target)
                        .eq_ignore_ascii_case("self")
                {
                    return None;
                }
                to = Some(target.to_string());
            } else if word == "launch" && !launch {
                launch = true;
            } else if word == "wait" && !wait {
                wait = true;
            } else if word == "final" && !final_reply {
                final_reply = true;
            } else {
                return None;
            }
        }
        let placement = ControlPlacement {
            final_reply,
            launch,
            wait,
            ..ControlPlacement::default()
        };
        return Some((
            MarkedControl::PageCrystallize {
                link_id: link_id.to_string(),
                to,
                launch,
                wait,
            },
            placement,
        ));
    }
    if let Some(page_id) = action.strip_prefix("rename:") {
        if !is_identifier(page_id, MAX_CHANNEL_ID) || words.next().is_some() {
            return None;
        }
        return Some((
            MarkedControl::PageRename {
                page_id: page_id.to_string(),
            },
            ControlPlacement::default(),
        ));
    }
    if let Some(page_id) = action.strip_prefix("delete:") {
        if !is_identifier(page_id, MAX_CHANNEL_ID) || words.next().is_some() {
            return None;
        }
        return Some((
            MarkedControl::PageDelete {
                page_id: page_id.to_string(),
            },
            ControlPlacement::default(),
        ));
    }
    if let Some(page_id) = action.strip_prefix("comment:") {
        if !is_identifier(page_id, MAX_CHANNEL_ID) {
            return None;
        }
        let tail = rest
            .trim_start_matches([' ', '\t'])
            .strip_prefix(action)?
            .trim_start_matches([' ', '\t']);
        return Some((
            parse_page_comment_create_control(page_id, tail)?,
            ControlPlacement::default(),
        ));
    }
    if let Some(page_id) = action.strip_prefix("comment-reply:") {
        if !is_identifier(page_id, MAX_CHANNEL_ID) {
            return None;
        }
        let mut comment_id = None;
        for word in words {
            let id = word.strip_prefix("id:")?;
            if comment_id.is_some() || !is_identifier(id, MAX_CHANNEL_ID) {
                return None;
            }
            comment_id = Some(id.to_string());
        }
        return Some((
            MarkedControl::PageCommentReply {
                page_id: page_id.to_string(),
                comment_id: comment_id?,
            },
            ControlPlacement::default(),
        ));
    }
    if let Some(page_id) = action.strip_prefix("comment-resolve:") {
        return parse_page_comment_id_control(page_id, words, false);
    }
    if let Some(page_id) = action.strip_prefix("comment-crystallize:") {
        return parse_page_comment_id_control(page_id, words, true);
    }
    None
}

fn parse_page_comment_id_control<'a>(
    page_id: &str,
    words: impl Iterator<Item = &'a str>,
    crystallize: bool,
) -> Option<(MarkedControl, ControlPlacement)> {
    if !is_identifier(page_id, MAX_CHANNEL_ID) {
        return None;
    }
    let mut comment_id = None;
    let mut flags = CommentHeaderFlags::default();
    for word in words {
        if let Some(id) = word.strip_prefix("id:") {
            if comment_id.is_some() || !is_identifier(id, MAX_CHANNEL_ID) {
                return None;
            }
            comment_id = Some(id.to_string());
        } else if crystallize {
            parse_comment_flag_word(word, &mut flags, true, false, true)?;
        } else if word == "reopen" && !flags.reopen {
            flags.reopen = true;
        } else {
            return None;
        }
    }
    let comment_id = comment_id?;
    if !crystallize {
        return Some((
            MarkedControl::PageCommentResolve {
                page_id: page_id.to_string(),
                comment_id,
                reopen: flags.reopen,
            },
            ControlPlacement::default(),
        ));
    }
    let placement = flags.to_placement();
    Some((
        MarkedControl::PageCommentCrystallize {
            page_id: page_id.to_string(),
            comment_id,
            to: flags.to,
            channel: flags.channel,
            launch: flags.launch,
            wait: flags.wait,
        },
        placement,
    ))
}

#[derive(Default)]
struct CommentHeaderFlags {
    channel: Option<String>,
    to: Option<String>,
    launch: bool,
    wait: bool,
    reopen: bool,
    final_reply: bool,
}

impl CommentHeaderFlags {
    fn to_placement(&self) -> ControlPlacement {
        ControlPlacement {
            channel: self.channel.clone(),
            final_reply: self.final_reply,
            launch: self.launch,
            wait: self.wait,
            ..ControlPlacement::default()
        }
    }
}

fn parse_comment_flag_word(
    word: &str,
    flags: &mut CommentHeaderFlags,
    allow_launch_wait: bool,
    allow_reopen: bool,
    allow_to: bool,
) -> Option<()> {
    if let Some(id) = word.strip_prefix("channel:") {
        if flags.channel.is_some() || !is_identifier(id, MAX_CHANNEL_ID) {
            return None;
        }
        flags.channel = Some(id.to_string());
    } else if allow_to && let Some(target) = word.strip_prefix("to:") {
        if flags.to.is_some() || !is_crystallize_target(target) {
            return None;
        }
        flags.to = Some(target.to_string());
    } else if allow_launch_wait && word == "launch" && !flags.launch {
        flags.launch = true;
    } else if allow_launch_wait && word == "wait" && !flags.wait {
        flags.wait = true;
    } else if allow_reopen && word == "reopen" && !flags.reopen {
        flags.reopen = true;
    } else if word == "final" && !flags.final_reply {
        flags.final_reply = true;
    } else {
        return None;
    }
    Some(())
}

#[derive(Default)]
struct QuoteContextAttrs {
    quote: Option<String>,
    before: Option<String>,
    after: Option<String>,
    block_id: Option<String>,
}

fn try_parse_quote_context_attr<'a>(
    remaining: &'a str,
    attrs: &mut QuoteContextAttrs,
    allow_block: bool,
) -> Option<Option<&'a str>> {
    let (slot, tail, trim_check) = if let Some(t) = remaining.strip_prefix("quote:") {
        (&mut attrs.quote, t, true)
    } else if let Some(t) = remaining.strip_prefix("before:") {
        (&mut attrs.before, t, false)
    } else if let Some(t) = remaining.strip_prefix("after:") {
        (&mut attrs.after, t, false)
    } else if allow_block && let Some(t) = remaining.strip_prefix("block:") {
        (&mut attrs.block_id, t, false)
    } else {
        return Some(None);
    };
    if slot.is_some() {
        return None;
    }
    let (val, next) = parse_attach_value(tail)?;
    if (trim_check && val.trim().is_empty()) || (!trim_check && val.is_empty()) {
        return None;
    }
    *slot = Some(val);
    Some(Some(next))
}

fn parse_comment_control(
    target_ref: Option<&str>,
    rest: &str,
) -> Option<(MarkedControl, ControlPlacement)> {
    let mut remaining = rest.trim_start_matches([' ', '\t']);
    if target_ref.is_none()
        && let Some((word, after_word)) = next_word(remaining)
    {
        if let Some(comment_id) = word.strip_prefix("reply:") {
            if !is_message_ref(comment_id) {
                return None;
            }
            let mut flags = CommentHeaderFlags::default();
            for tok in after_word.split_ascii_whitespace() {
                parse_comment_flag_word(tok, &mut flags, true, false, false)?;
            }
            let placement = flags.to_placement();
            return Some((
                MarkedControl::CommentReply {
                    comment_id: comment_id.to_string(),
                    channel: flags.channel,
                    launch: flags.launch,
                    wait: flags.wait,
                },
                placement,
            ));
        }
        if let Some(comment_id) = word.strip_prefix("resolve:") {
            if !is_message_ref(comment_id) {
                return None;
            }
            let mut flags = CommentHeaderFlags::default();
            for tok in after_word.split_ascii_whitespace() {
                parse_comment_flag_word(tok, &mut flags, false, true, false)?;
            }
            let placement = flags.to_placement();
            return Some((
                MarkedControl::CommentResolve {
                    comment_id: comment_id.to_string(),
                    reopen: flags.reopen,
                    channel: flags.channel,
                },
                placement,
            ));
        }
        if let Some(comment_id) = word.strip_prefix("crystallize:") {
            if !is_message_ref(comment_id) {
                return None;
            }
            let mut flags = CommentHeaderFlags::default();
            for tok in after_word.split_ascii_whitespace() {
                parse_comment_flag_word(tok, &mut flags, true, false, true)?;
            }
            let placement = flags.to_placement();
            return Some((
                MarkedControl::CommentCrystallize {
                    comment_id: comment_id.to_string(),
                    to: flags.to,
                    channel: flags.channel,
                    launch: flags.launch,
                    wait: flags.wait,
                },
                placement,
            ));
        }
    }

    let target_message_id = match target_ref {
        Some(target) => {
            if !is_message_ref(target) {
                return None;
            }
            Some(target.to_string())
        }
        None => None,
    };
    let mut qc = QuoteContextAttrs::default();
    let mut flags = CommentHeaderFlags::default();
    loop {
        remaining = remaining.trim_start_matches([' ', '\t']);
        if remaining.is_empty() {
            break;
        }
        if let Some(next) = try_parse_quote_context_attr(remaining, &mut qc, false)? {
            remaining = next;
        } else {
            let (word, next) = next_word(remaining)?;
            parse_comment_flag_word(word, &mut flags, true, false, false)?;
            remaining = next;
        }
    }
    let quote = qc.quote?;
    let placement = ControlPlacement {
        channel: flags.channel.clone(),
        final_reply: flags.final_reply,
        launch: flags.launch,
        wait: flags.wait,
        ..ControlPlacement::default()
    };
    Some((
        MarkedControl::CommentCreate {
            target_message_id,
            quote,
            before: qc.before,
            after: qc.after,
            channel: flags.channel,
            launch: flags.launch,
            wait: flags.wait,
        },
        placement,
    ))
}

fn parse_page_comment_create_control(page_id: &str, mut remaining: &str) -> Option<MarkedControl> {
    let mut qc = QuoteContextAttrs::default();
    loop {
        remaining = remaining.trim_start_matches([' ', '\t']);
        if remaining.is_empty() {
            break;
        }
        remaining = try_parse_quote_context_attr(remaining, &mut qc, true)??;
    }
    Some(MarkedControl::PageCommentCreate {
        page_id: page_id.to_string(),
        quote: qc.quote?,
        block_id: qc.block_id,
        before: qc.before,
        after: qc.after,
    })
}

fn parse_goal_control(rest: &str) -> Option<MarkedControl> {
    let mut words = rest.split_ascii_whitespace();
    let action = words.next()?;
    if words.next().is_some() {
        return None;
    }
    match action {
        "set" => Some(MarkedControl::GoalSet),
        "clear" => Some(MarkedControl::GoalClear),
        _ => None,
    }
}

fn parse_collaborators_control(rest: &str) -> Option<MarkedControl> {
    Some(MarkedControl::CollaboratorsReconcile {
        channel: parse_optional_channel(rest.split_ascii_whitespace())?,
    })
}

fn question_attrs(
    verb: QuestionVerb,
    default_multiple: bool,
    rest: &str,
) -> Option<(MarkedQuestion, ControlPlacement)> {
    let (who, mut remaining) = next_word(rest)?;
    if !who.starts_with('@') || who.len() == 1 {
        return None;
    }
    let mut placement = ControlPlacement::default();
    let mut attrs = MarkedQuestion {
        verb,
        who: who.to_string(),
        options: Vec::new(),
        header: None,
        multiple: default_multiple,
        allow_other: false,
        suggestions: Vec::new(),
        by: None,
        otherwise: None,
    };
    loop {
        remaining = remaining.trim_start_matches([' ', '\t']);
        if remaining.is_empty() {
            break;
        }
        if let Some(after) = remaining.strip_prefix("option:") {
            if verb != QuestionVerb::Choose {
                return None;
            }
            let (value, next) = parse_attach_value(after)?;
            if value.is_empty() {
                return None;
            }
            attrs.options.push(value);
            remaining = next;
        } else if let Some(after) = remaining.strip_prefix("header:") {
            if attrs.header.is_some() {
                return None;
            }
            let (value, next) = parse_attach_value(after)?;
            if value.is_empty() {
                return None;
            }
            attrs.header = Some(value);
            remaining = next;
        } else if let Some(after) = remaining.strip_prefix("suggest:") {
            if verb != QuestionVerb::Ask {
                return None;
            }
            let (value, next) = parse_attach_value(after)?;
            if value.is_empty() {
                return None;
            }
            attrs.suggestions.push(value);
            remaining = next;
        } else if let Some(after) = remaining.strip_prefix("by:") {
            if attrs.by.is_some() {
                return None;
            }
            let (value, next) = parse_attach_value(after)?;
            if value.is_empty() {
                return None;
            }
            attrs.by = Some(value);
            remaining = next;
        } else if let Some(after) = remaining.strip_prefix("otherwise:") {
            if verb == QuestionVerb::Ask || attrs.otherwise.is_some() {
                return None;
            }
            let (value, next) = parse_attach_value(after)?;
            if value.is_empty() {
                return None;
            }
            attrs.otherwise = Some(value);
            remaining = next;
        } else if let Some(after) = remaining.strip_prefix("after:") {
            if placement.occupied() {
                return None;
            }
            let (value, next) = parse_attach_value(after)?;
            if !is_message_ref(&value) {
                return None;
            }
            placement.after = Some(value);
            remaining = next;
        } else if let Some(after) = remaining.strip_prefix("under:") {
            if placement.occupied() {
                return None;
            }
            let (value, next) = parse_attach_value(after)?;
            if !is_message_ref(&value) {
                return None;
            }
            placement.under = Some(value);
            remaining = next;
        } else if remaining.starts_with("append") {
            let (word, next) = next_word(remaining)?;
            if word != "append" || placement.occupied() {
                return None;
            }
            placement.explicit_append = true;
            remaining = next;
        } else {
            let (word, next) = next_word(remaining)?;
            match word {
                "multiple" if verb == QuestionVerb::Choose && !attrs.multiple => {
                    attrs.multiple = true;
                }
                "other" | "allow-other" if verb == QuestionVerb::Choose && !attrs.allow_other => {
                    attrs.allow_other = true;
                }
                _ => return None,
            }
            remaining = next;
        }
    }
    Some((attrs, placement))
}

/// Parses either a double-quoted path (`"path with spaces"`, supporting `\"`
/// and `\\` while keeping Windows backslashes like `\Users` literal) or an
/// unquoted whitespace-delimited path.
fn parse_attach_value(rest: &str) -> Option<(String, &str)> {
    if let Some(quoted) = rest.strip_prefix('"') {
        let mut path = String::new();
        let mut chars = quoted.char_indices().peekable();
        while let Some((idx, ch)) = chars.next() {
            match ch {
                '"' => {
                    let after = &quoted[idx + 1..];
                    if !after.is_empty() && !after.starts_with([' ', '\t']) {
                        return None;
                    }
                    return Some((path, after));
                }
                '\\' => match chars.peek().copied() {
                    Some((_, escaped @ ('"' | '\\'))) => {
                        chars.next();
                        path.push(escaped);
                    }
                    _ => path.push('\\'),
                },
                other => path.push(other),
            }
        }
        None
    } else {
        let end = rest.find([' ', '\t']).unwrap_or(rest.len());
        let value = &rest[..end];
        if value.contains('"') {
            return None;
        }
        Some((value.to_string(), &rest[end..]))
    }
}

fn is_message_ref(id: &str) -> bool {
    if let Some(digits) = id.strip_prefix('#') {
        return !digits.is_empty()
            && digits.len() <= 10
            && !digits.starts_with('0')
            && digits.bytes().all(|byte| byte.is_ascii_digit());
    }
    is_identifier(id, MAX_MESSAGE_ID)
}

fn is_identifier(id: &str, max_len: usize) -> bool {
    !id.is_empty()
        && id.len() <= max_len
        && id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || b"._:-".contains(&byte))
}

fn is_attachment_path(path: &str) -> bool {
    !path.is_empty()
        && path.len() <= MAX_ATTACHMENT_PATH
        && !path
            .chars()
            .any(|c| c.is_control() || matches!(c, MARK_START | MARK_END))
}

#[cfg(test)]
mod tests {
    use super::SayEvent::{LocalText, ReplyClosed, ReplyOpened, ReplyText, ReplyUnclosed};
    use super::*;

    fn parse(chunks: &[&str]) -> Vec<SayEvent> {
        let mut parser = SayParser::default();
        let mut all = Vec::new();
        for chunk in chunks {
            let (next, events) = parser.push(chunk);
            parser = next;
            all.extend(events);
        }
        all.extend(parser.finish().1);
        all.into_iter().fold(Vec::new(), |mut joined, event| {
            match (joined.last_mut(), event) {
                (Some(ReplyText(t)), ReplyText(m)) | (Some(LocalText(t)), LocalText(m)) => {
                    t.push_str(&m);
                }
                (_, event) => joined.push(event),
            }
            joined
        })
    }

    fn parse_finish(input: &str) -> (SayParser, Vec<SayEvent>) {
        let (parser, mut events) = SayParser::default().push(input);
        let (parser, tail) = parser.finish();
        events.extend(tail);
        (parser, events)
    }

    fn plain() -> SayEvent {
        ReplyOpened(SayAttrs::default())
    }

    fn local(text: &str) -> SayEvent {
        LocalText(text.into())
    }

    fn reply(text: &str) -> SayEvent {
        ReplyText(text.into())
    }

    fn opened(attrs: SayAttrs) -> SayEvent {
        ReplyOpened(attrs)
    }

    fn ctrl(control: MarkedControl) -> SayEvent {
        opened(SayAttrs {
            control: Some(Box::new(control)),
            ..SayAttrs::default()
        })
    }

    fn assert_however_cut(text: &str, expected: &[SayEvent]) {
        assert_eq!(parse(&[text]), expected, "whole: {text:?}");
        let chars: Vec<String> = text.chars().map(String::from).collect();
        let pieces: Vec<&str> = chars.iter().map(String::as_str).collect();
        assert_eq!(parse(&pieces), expected, "char-by-char: {text:?}");
        for at in (0..text.len()).filter(|&at| text.is_char_boundary(at)) {
            assert_eq!(parse(&[&text[..at], &text[at..]]), expected, "cut @{at}");
        }
    }

    fn splitmix64(state: &mut u64) -> u64 {
        *state = state.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut z = *state;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        z ^ (z >> 31)
    }

    fn random_utf8_chunks<'a>(text: &'a str, rng: &mut u64) -> Vec<&'a str> {
        let bounds: Vec<usize> = text
            .char_indices()
            .map(|(i, _)| i)
            .chain([text.len()])
            .collect();
        let mut out = Vec::new();
        let mut idx = 0;
        while idx + 1 < bounds.len() {
            let max_step = (bounds.len() - 1 - idx).min(9);
            let step = (splitmix64(rng) as usize % max_step) + 1;
            out.push(&text[bounds[idx]..bounds[idx + step]]);
            idx += step;
        }
        out
    }

    #[test]
    fn property_chunk_split_invariance_and_non_text_boundary_reset() {
        let fragments = [
            "local prose ",
            "中文片段\n",
            "`⟦say⟧inline code⟦/say⟧`",
            "```md\n⟦doc append⟧fenced <!-- GOAL_COMPLETE -->⟦/doc⟧\n```\n",
            "⟦say⟧reply one<!-- GOAL_COMPLETE -->⟦/say⟧",
            "⟦doc edit:self final⟧updated body⟦/doc⟧",
            "⟦doc patch:#12⟧<<<\nold\n===\nnew\n>>>⟦/doc⟧",
            "⟦status⟧Running check `tick`⟦/status⟧",
            "⟦status⟧Unclosed status",
            "⟦move msg-1 after:msg-2⟧",
            "⟦doc⟧bare invalid⟦/doc⟧",
            "⟦say⟧see `⟦/say⟧` and ⟦write page:x⟧⟦/write⟧⟦/say⟧",
        ];
        let mut rng = 0x5a7e_c0de_2026_1221u64;
        for case in 0..96 {
            let mut stream = String::new();
            let count = (splitmix64(&mut rng) as usize % 5) + 1;
            for _ in 0..count {
                let frag = fragments[splitmix64(&mut rng) as usize % fragments.len()];
                stream.push_str(frag);
            }
            let whole = parse(&[&stream]);
            let chunks = random_utf8_chunks(&stream, &mut rng);
            assert_eq!(parse(&chunks), whole, "case {case} chunk invariance failed");

            // Random prefix + non-text boundary must never emit ReplyClosed and always
            // leaves the parser clean for a subsequent patch:self final.
            let prefix_cut = {
                let bs: Vec<usize> = stream.char_indices().map(|(i, _)| i).collect();
                bs[splitmix64(&mut rng) as usize % bs.len()]
            };
            let (p, _) = SayParser::default().push(&stream[..prefix_cut]);
            let (p, b_events) = p.on_non_text_boundary();
            assert!(
                !b_events.iter().any(|e| matches!(e, ReplyClosed)),
                "case {case}"
            );
            let (_, post) = p.push("⟦doc patch:self final⟧ok⟦/doc⟧");
            assert_eq!(
                post,
                [
                    opened(SayAttrs {
                        patch: Some("self".into()),
                        final_reply: true,
                        ..SayAttrs::default()
                    }),
                    reply("ok"),
                    ReplyClosed,
                ],
                "case {case}: parser state leaked across non-text boundary"
            );
        }
    }

    #[test]
    fn opening_headers_parse_reply_flags_placement_attachments_and_doc_targets() {
        let id = "0b6f6d0e-2f0c-4e57-9d0a-5b8f3c1d2e4f";
        let ch = "d2efd7ec-f81b-21e8-0d96-169886005dad";

        assert_however_cut(
            "Looking.\n⟦say⟧Deploy failed.⟦/say⟧\nFixing.",
            &[
                local("Looking.\n"),
                plain(),
                reply("Deploy failed."),
                ReplyClosed,
                local("\nFixing."),
            ],
        );
        assert_eq!(
            parse(&["no markers", " at all"]),
            [local("no markers at all")]
        );
        assert!(parse(&[]).is_empty());

        let cases = [
            (
                format!("⟦say reply:{id}⟧yes⟦/say⟧"),
                SayAttrs {
                    reply_to: Some(id.into()),
                    ..Default::default()
                },
                "yes",
            ),
            (
                "⟦say final⟧done⟦/say⟧".into(),
                SayAttrs {
                    final_reply: true,
                    ..Default::default()
                },
                "done",
            ),
            (
                format!("⟦say  final\treply:{id} ⟧ok⟦/say⟧"),
                SayAttrs {
                    reply_to: Some(id.into()),
                    final_reply: true,
                    ..Default::default()
                },
                "ok",
            ),
            (
                format!(
                    r#"⟦say launch wait channel:{ch} attach:/tmp/report.png reply:m-1 attach:"/tmp/my dir/screen \"1\".png" final attach:"C:\Users\alice\shot.png"⟧@codex:1 look⟦/say⟧"#
                ),
                SayAttrs {
                    reply_to: Some("m-1".into()),
                    final_reply: true,
                    launch: true,
                    wait: true,
                    channel: Some(ch.into()),
                    attachments: vec![
                        "/tmp/report.png".into(),
                        "/tmp/my dir/screen \"1\".png".into(),
                        r"C:\Users\alice\shot.png".into(),
                    ],
                    ..Default::default()
                },
                "@codex:1 look",
            ),
            (
                r#"⟦say attach:"/tmp/a\\b.txt"⟧hi⟦/say⟧"#.into(),
                SayAttrs {
                    attachments: vec![r"/tmp/a\b.txt".into()],
                    ..Default::default()
                },
                "hi",
            ),
            (
                format!("⟦say edit:m-42 channel:{ch}⟧upd⟦/say⟧"),
                SayAttrs {
                    edit: Some("m-42".into()),
                    channel: Some(ch.into()),
                    ..Default::default()
                },
                "upd",
            ),
            (
                "⟦say after:msg-1 final⟧ins⟦/say⟧".into(),
                SayAttrs {
                    after: Some("msg-1".into()),
                    final_reply: true,
                    ..Default::default()
                },
                "ins",
            ),
            (
                "⟦say under:msg-1 channel:chan-2⟧child⟦/say⟧".into(),
                SayAttrs {
                    under: Some("msg-1".into()),
                    channel: Some("chan-2".into()),
                    ..Default::default()
                },
                "child",
            ),
            (
                "⟦doc patch:#109 final⟧<<<\nold\n===\nnew\n>>>⟦/doc⟧".into(),
                SayAttrs {
                    patch: Some("#109".into()),
                    final_reply: true,
                    ..Default::default()
                },
                "<<<\nold\n===\nnew\n>>>",
            ),
            (
                "⟦doc edit:#109 final⟧updated⟦/doc⟧".into(),
                SayAttrs {
                    edit: Some("#109".into()),
                    final_reply: true,
                    ..Default::default()
                },
                "updated",
            ),
            (
                "⟦doc append final⟧new topic⟦/doc⟧".into(),
                SayAttrs {
                    explicit_append: true,
                    final_reply: true,
                    ..Default::default()
                },
                "new topic",
            ),
        ];
        for (text, attrs, body) in cases {
            assert_however_cut(&text, &[opened(attrs), reply(body), ReplyClosed]);
        }

        // Multiple replies + unclosed / partial / EOF reset.
        assert_however_cut(
            "⟦say⟧one⟦/say⟧ then ⟦say final⟧two⟦/say⟧",
            &[
                plain(),
                reply("one"),
                ReplyClosed,
                local(" then "),
                opened(SayAttrs {
                    final_reply: true,
                    ..Default::default()
                }),
                reply("two"),
                ReplyClosed,
            ],
        );
        assert_however_cut(
            "⟦say⟧half ⟦/sa",
            &[plain(), reply("half ⟦/sa"), ReplyUnclosed],
        );
        assert_however_cut("⟦say⟧", &[plain(), ReplyUnclosed]);
        assert_however_cut("so ⟦say reply:m-1", &[local("so ⟦say reply:m-1")]);

        let (p, _) = SayParser::default().push("⟦say⟧unfinished `code");
        assert!(p.active.is_some());
        let (p, ev) = p.finish();
        assert_eq!(ev, [ReplyUnclosed]);
        assert!(p.active.is_none());
        assert_eq!(
            p.push("⟦say⟧next⟦/say⟧").1,
            [plain(), reply("next"), ReplyClosed]
        );

        // Incremental non-holding flush & backtick waiting.
        let (p, ev) = SayParser::default().push("thinking ⟦sa");
        assert_eq!(ev, [local("thinking ")]);
        let (p, ev) = p.push("y⟧ hel");
        assert_eq!(ev, [plain(), reply(" hel")]);
        let (p, ev) = p.push("lo ⟦/");
        assert_eq!(ev, [reply("lo ")]);
        let (p, ev) = p.push("say⟧ and ⟦x");
        assert_eq!(ev, [ReplyClosed, local(" and ⟦x")]);
        assert!(p.push("``").1.is_empty());
    }

    #[test]
    fn question_and_control_markers_cover_every_supported_variant() {
        let q = |verb,
                 options: Vec<&str>,
                 header: Option<&str>,
                 multiple,
                 allow_other,
                 suggestions: Vec<&str>,
                 by: Option<&str>,
                 otherwise: Option<&str>| {
            MarkedControl::Question(MarkedQuestion {
                verb,
                who: "@Daniel".into(),
                options: options.into_iter().map(str::to_string).collect(),
                header: header.map(str::to_string),
                multiple,
                allow_other,
                suggestions: suggestions.into_iter().map(str::to_string).collect(),
                by: by.map(str::to_string),
                otherwise: otherwise.map(str::to_string),
            })
        };

        for (src, control, body) in [
            (
                "⟦say ask @Daniel by:4h⟧Which?⟦/say⟧",
                q(
                    QuestionVerb::Ask,
                    vec![],
                    None,
                    false,
                    false,
                    vec![],
                    Some("4h"),
                    None,
                ),
                Some("Which?"),
            ),
            (
                "⟦say confirm @Daniel by:2026-11-20T09:00Z otherwise:No⟧Deploy?⟦/say⟧",
                q(
                    QuestionVerb::Confirm,
                    vec![],
                    None,
                    false,
                    false,
                    vec![],
                    Some("2026-11-20T09:00Z"),
                    Some("No"),
                ),
                Some("Deploy?"),
            ),
            (
                "⟦say choose @Daniel option:Approve option:Decline by:2h otherwise:Decline⟧Ship?⟦/say⟧",
                q(
                    QuestionVerb::Choose,
                    vec!["Approve", "Decline"],
                    None,
                    false,
                    false,
                    vec![],
                    Some("2h"),
                    Some("Decline"),
                ),
                Some("Ship?"),
            ),
            (
                "⟦say choose-many @Daniel header:\"范围\" option:\"方案 A :: 保留对比\" option:\"方案 B :: 折叠\" other⟧选？⟦/say⟧",
                q(
                    QuestionVerb::Choose,
                    vec!["方案 A :: 保留对比", "方案 B :: 折叠"],
                    Some("范围"),
                    true,
                    true,
                    vec![],
                    None,
                    None,
                ),
                Some("选？"),
            ),
            (
                "⟦say delete:m-1 permanent⟧⟦/say⟧",
                MarkedControl::DeleteMessage {
                    message_id: "m-1".into(),
                    channel: None,
                    permanent: true,
                },
                None,
            ),
            (
                "⟦say react:m-2 emoji:👍 channel:ch-9⟧⟦/say⟧",
                MarkedControl::ReactMessage {
                    message_id: "m-2".into(),
                    emoji: "👍".into(),
                    channel: Some("ch-9".into()),
                },
                None,
            ),
            (
                "⟦say request delegate:r1234567 @codex:1⟧Take this⟦/say⟧",
                MarkedControl::RequestDelegate {
                    request_ref: "r1234567".into(),
                    to: "@codex:1".into(),
                },
                Some("Take this"),
            ),
            (
                r#"⟦say card secret-add:stripe_key env:STRIPE_KEY description:"Billing key"⟧Needed⟦/say⟧"#,
                MarkedControl::CardSecretAdd {
                    secret_ref: "stripe_key".into(),
                    env_name: Some("STRIPE_KEY".into()),
                    description: Some("Billing key".into()),
                },
                Some("Needed"),
            ),
            (
                "⟦say card settings setting:secret:token propose:connector:a/b=123⟧For release⟦/say⟧",
                MarkedControl::CardSettings {
                    settings: vec!["secret:token".into()],
                    proposals: vec![("connector:a/b".into(), "123".into())],
                },
                Some("For release"),
            ),
            (
                "⟦say channel subscribe url:https://github.com/LambdaLabsHQ/xmatrix/pull/1⟧⟦/say⟧",
                MarkedControl::ChannelSubscribe {
                    url: "https://github.com/LambdaLabsHQ/xmatrix/pull/1".into(),
                    channel: None,
                    under: None,
                    after: None,
                },
                None,
            ),
            (
                "⟦doc channel subscribe url:space:flows⟧⟦/doc⟧",
                MarkedControl::ChannelSubscribe {
                    url: "space:flows".into(),
                    channel: None,
                    under: None,
                    after: None,
                },
                None,
            ),
            (
                "⟦doc channel subscribe url:https://github.com/LambdaLabsHQ/xmatrix/pull/9 under:#12⟧⟦/doc⟧",
                MarkedControl::ChannelSubscribe {
                    url: "https://github.com/LambdaLabsHQ/xmatrix/pull/9".into(),
                    channel: None,
                    under: Some("#12".into()),
                    after: None,
                },
                None,
            ),
            (
                "⟦doc channel unsubscribe url:https://github.com/LambdaLabsHQ/xmatrix/pull/9⟧⟦/doc⟧",
                MarkedControl::ChannelUnsubscribe {
                    target: "https://github.com/LambdaLabsHQ/xmatrix/pull/9".into(),
                    is_relation_id: false,
                    channel: None,
                },
                None,
            ),
            (
                "⟦doc channel unsubscribe source:appstoreconnect:sh.xmatrix.app channel:ch-1⟧⟦/doc⟧",
                MarkedControl::ChannelUnsubscribe {
                    target: "appstoreconnect:sh.xmatrix.app".into(),
                    is_relation_id: false,
                    channel: Some("ch-1".into()),
                },
                None,
            ),
            (
                "⟦doc channel unsubscribe id:rel-42⟧⟦/doc⟧",
                MarkedControl::ChannelUnsubscribe {
                    target: "rel-42".into(),
                    is_relation_id: true,
                    channel: None,
                },
                None,
            ),
            (
                "⟦say page resolve:link-1 reopen⟧⟦/say⟧",
                MarkedControl::PageResolve {
                    link_id: "link-1".into(),
                    reopen: true,
                },
                None,
            ),
            (
                "⟦say goal set⟧All checks pass⟦/say⟧",
                MarkedControl::GoalSet,
                Some("All checks pass"),
            ),
            (
                "⟦doc move:#225 after:#109⟧⟦/doc⟧",
                MarkedControl::MoveMessage {
                    message_id: "#225".into(),
                    target: MoveTarget::After("#109".into()),
                },
                None,
            ),
            (
                "⟦doc collaborators channel:ch-9⟧@claude:1 model:opus⟦/doc⟧",
                MarkedControl::CollaboratorsReconcile {
                    channel: Some("ch-9".into()),
                },
                Some("@claude:1 model:opus"),
            ),
        ] {
            let mut expected = vec![ctrl(control)];
            if let Some(b) = body {
                expected.push(reply(b));
            }
            expected.push(ReplyClosed);
            assert_however_cut(src, &expected);
        }

        // Question with `after:` placement + `suggest:`.
        let (_, evs) =
            parse_finish("⟦doc ask @Daniel after:#1 suggest:\"写明对象\"⟧要提高哪一项？⟦/doc⟧");
        assert_eq!(
            evs,
            [
                opened(SayAttrs {
                    after: Some("#1".into()),
                    control: Some(Box::new(q(
                        QuestionVerb::Ask,
                        vec![],
                        None,
                        false,
                        false,
                        vec!["写明对象"],
                        None,
                        None
                    ))),
                    ..Default::default()
                }),
                reply("要提高哪一项？"),
                ReplyClosed,
            ]
        );

        // Standalone ⟦move ...⟧ directives preserve order with ⟦say⟧.
        assert_however_cut(
            "⟦say⟧s1⟦/say⟧\n⟦move m1 after:m2⟧\n⟦move m3 under:m2⟧\n⟦move m1 revert⟧\n⟦say final⟧done⟦/say⟧",
            &[
                plain(),
                reply("s1"),
                ReplyClosed,
                local("\n"),
                SayEvent::Control(Box::new(MarkedControl::MoveMessage {
                    message_id: "m1".into(),
                    target: MoveTarget::After("m2".into()),
                })),
                local("\n"),
                SayEvent::Control(Box::new(MarkedControl::MoveMessage {
                    message_id: "m3".into(),
                    target: MoveTarget::Under("m2".into()),
                })),
                local("\n"),
                SayEvent::Control(Box::new(MarkedControl::MoveMessage {
                    message_id: "m1".into(),
                    target: MoveTarget::Revert,
                })),
                local("\n"),
                opened(SayAttrs {
                    final_reply: true,
                    ..Default::default()
                }),
                reply("done"),
                ReplyClosed,
            ],
        );

        // Inline comment, page comment, and crystallize controls.
        let check_ctrl = |src: &str, pred: fn(&SayAttrs) -> bool| {
            let evs = parse(&[src]);
            assert!(
                matches!(evs.first(), Some(ReplyOpened(a)) if pred(a)),
                "{src} -> {evs:?}"
            );
        };
        check_ctrl(
            "⟦doc comment:#12 quote:\"selected\" before:\"pre \" after:\" post\" launch wait final⟧Tighten.⟦/doc⟧",
            |a| {
                a.final_reply
                    && a.launch
                    && a.wait
                    && matches!(a.control.as_deref(), Some(MarkedControl::CommentCreate { target_message_id: Some(t), quote, before: Some(b), after: Some(af), launch: true, wait: true, .. }) if t == "#12" && quote == "selected" && b == "pre " && af == " post")
            },
        );
        check_ctrl(
            "⟦doc comment quote:\"unique text\" final⟧Check.⟦/doc⟧",
            |a| {
                a.final_reply
                    && matches!(a.control.as_deref(), Some(MarkedControl::CommentCreate { target_message_id: None, quote, .. }) if quote == "unique text")
            },
        );
        check_ctrl("⟦doc comment reply:#15 final⟧Updated.⟦/doc⟧", |a| {
            a.final_reply
                && matches!(a.control.as_deref(), Some(MarkedControl::CommentReply { comment_id, .. }) if comment_id == "#15")
        });
        check_ctrl(
            "⟦doc comment resolve:#15 reopen final⟧⟦/doc⟧",
            |a| {
                a.final_reply
                    && matches!(a.control.as_deref(), Some(MarkedControl::CommentResolve { comment_id, reopen: true, .. }) if comment_id == "#15")
            },
        );
        check_ctrl(
            "⟦doc page comment:page-1 quote:\"live doc\" block:intro⟧Keep.⟦/doc⟧",
            |a| matches!(a.control.as_deref(), Some(MarkedControl::PageCommentCreate { page_id, quote, block_id: Some(b), .. }) if page_id == "page-1" && quote == "live doc" && b == "intro"),
        );
        check_ctrl(
            "⟦doc page comment-reply:page-1 id:cmt-1⟧Done.⟦/doc⟧",
            |a| matches!(a.control.as_deref(), Some(MarkedControl::PageCommentReply { page_id, comment_id }) if page_id == "page-1" && comment_id == "cmt-1"),
        );
        check_ctrl(
            "⟦doc page comment-resolve:page-1 id:cmt-1 reopen⟧⟦/doc⟧",
            |a| matches!(a.control.as_deref(), Some(MarkedControl::PageCommentResolve { page_id, comment_id, reopen: true }) if page_id == "page-1" && comment_id == "cmt-1"),
        );
        check_ctrl(
            "⟦doc comment crystallize:#15 to:@claude:1 wait final⟧Record.⟦/doc⟧",
            |a| {
                a.final_reply
                    && a.wait
                    && matches!(a.control.as_deref(), Some(MarkedControl::CommentCrystallize { comment_id, to: Some(t), wait: true, launch: false, .. }) if comment_id == "#15" && t == "@claude:1")
            },
        );
        check_ctrl("⟦doc comment crystallize:#15 to:self⟧⟦/doc⟧", |a| {
            !a.final_reply
                && matches!(a.control.as_deref(), Some(MarkedControl::CommentCrystallize { comment_id, to: Some(t), .. }) if comment_id == "#15" && t == "self")
        });
        check_ctrl(
            "⟦doc page comment-crystallize:page-1 id:cmt-1 to:@auto channel:ch-2 launch final⟧⟦/doc⟧",
            |a| {
                a.final_reply
                    && a.launch
                    && matches!(a.control.as_deref(), Some(MarkedControl::PageCommentCrystallize { page_id, comment_id, to: Some(t), channel: Some(ch), launch: true, wait: false }) if page_id == "page-1" && comment_id == "cmt-1" && t == "@auto" && ch == "ch-2")
            },
        );
        check_ctrl(
            "⟦doc page crystallize:lnk-1 to:@codex:1 final⟧Wrap.⟦/doc⟧",
            |a| {
                a.final_reply
                    && matches!(a.control.as_deref(), Some(MarkedControl::PageCrystallize { link_id, to: Some(t), .. }) if link_id == "lnk-1" && t == "@codex:1")
            },
        );
    }

    #[test]
    fn malformed_over_limit_code_fenced_and_invalid_doc_markers_fail_closed() {
        for text in [
            "⟦after \"x\"⟧ and ⟦write page:3f2a9c1e⟧ words ⟦/write⟧",
            "⟦saying⟧ hello ⟦/say⟧",
            "⟦say loudly⟧ hello",
            "⟦say reply:⟧ hello",
            "⟦say reply:bad/id⟧ hello",
            "⟦say reply:a reply:b⟧ hello",
            "⟦say final final⟧ hello",
            "⟦say launch launch⟧ hello",
            "⟦say wait wait⟧ hello",
            "⟦say edit:⟧ hello",
            "⟦say edit:bad/id⟧ hello",
            "⟦say edit:a edit:b⟧ hello",
            "⟦say edit:m-1 launch⟧ hello",
            "⟦say edit:m-1 wait⟧ hello",
            "⟦say edit:m-1 reply:m-0⟧ hello",
            "⟦say ask⟧ hello",
            "⟦say ask Daniel⟧ hello",
            "⟦say ask @⟧ hello",
            "⟦say ask @Daniel option:Yes⟧ hello",
            "⟦say ask @Daniel otherwise:Yes⟧ hello",
            "⟦say confirm @Daniel option:Yes⟧ hello",
            "⟦say choose @Daniel option:⟧ hello",
            "⟦say choose @Daniel by:1h by:2h⟧ hello",
            "⟦say choose @Daniel otherwise:Yes otherwise:No⟧ hello",
            "⟦say edit:m-1 attach:/tmp/a.png⟧ hello",
            "⟦say channel:⟧ hello",
            "⟦say channel:bad/id⟧ hello",
            "⟦say channel:a channel:b⟧ hello",
            "⟦say attach:⟧ hello",
            "⟦say attach:\"\"⟧ hello",
            "⟦say attach:\"unterminated⟧ hello",
            "⟦say attach:\"/tmp/a\"extra⟧ hello",
            "⟦say attach:bad\"quote⟧ hello",
            "⟦say\nfinal⟧ hello",
            "a closing ⟦/say⟧ with nothing open",
            "⟦ say⟧ and ⟦Say⟧",
            "⟦say after:m1 under:m2⟧nope⟦/say⟧",
            "⟦say edit:m1 after:m2⟧nope⟦/say⟧",
            "⟦say edit:m1 under:m2⟧nope⟦/say⟧",
            "`⟦move msg-1 after:msg-2⟧`",
            "```\n⟦move msg-1 after:msg-2⟧\n```",
            "⟦move msg-1 after:msg-1⟧",
            "⟦move msg-1 after:msg-2 channel:other⟧",
            "⟦move msg-1⟧",
            "Write `⟦say⟧ text ⟦/say⟧` or ``⟦say final⟧ ` ⟦/say⟧`` to reply.",
            "````\n```\n~~~~\n⟦say⟧ still code ⟦/say⟧",
        ] {
            assert_however_cut(text, &[local(text)]);
        }
        assert_eq!(
            parse(&["⟦say ⟦say⟧"]),
            [local("⟦say "), plain(), ReplyUnclosed]
        );

        // Over-limit headers & endless open header.
        let too_many_att = format!(
            "⟦say {}⟧ hello",
            (0..=MAX_ATTACHMENTS)
                .map(|i| format!("attach:/tmp/{i}.png"))
                .collect::<Vec<_>>()
                .join(" ")
        );
        for over in [
            format!("⟦say reply:{}⟧ hello", "a".repeat(MAX_MESSAGE_ID + 1)),
            format!("⟦say channel:{}⟧ hello", "c".repeat(MAX_CHANNEL_ID + 1)),
            format!("⟦say attach:/{}⟧ hello", "p".repeat(MAX_ATTACHMENT_PATH)),
            too_many_att,
            format!("⟦say {}⟧ hello", " ".repeat(MAX_OPEN_REST + 1)),
        ] {
            assert_however_cut(&over, &[local(&over)]);
        }
        let endless = format!("⟦say {}", "final ".repeat(400));
        assert_eq!(
            parse(&[&endless, "more"]),
            [local(&format!("{endless}more"))]
        );

        // Inline/fenced code boundaries.
        assert_however_cut(
            "a stray ` here ⟦say⟧no⟦/say⟧\n⟦say⟧yes⟦/say⟧",
            &[
                local("a stray ` here ⟦say⟧no⟦/say⟧\n"),
                plain(),
                reply("yes"),
                ReplyClosed,
            ],
        );
        assert_however_cut(
            "`code` ⟦say⟧after⟦/say⟧",
            &[local("`code` "), plain(), reply("after"), ReplyClosed],
        );
        for fence in ["```", "~~~", "````", "   ```"] {
            let block = format!("Example:\n{fence}text\n⟦say⟧ hello ⟦/say⟧\n`` ` ~~\n{fence}\n");
            assert_however_cut(
                &format!("{block}⟦say⟧real⟦/say⟧"),
                &[local(&block), plain(), reply("real"), ReplyClosed],
            );
        }
        assert_however_cut(
            "    ```\n⟦say⟧a⟦/say⟧",
            &[local("    ```\n"), plain(), reply("a"), ReplyClosed],
        );
        assert_however_cut(
            "x ~~~\n⟦say⟧b⟦/say⟧",
            &[local("x ~~~\n"), plain(), reply("b"), ReplyClosed],
        );
        assert_however_cut(
            "⟦say⟧Close with `⟦/say⟧`:\n```\n⟦/say⟧\n```\nlike so.⟦/say⟧ bye",
            &[
                plain(),
                reply("Close with `⟦/say⟧`:\n```\n⟦/say⟧\n```\nlike so."),
                ReplyClosed,
                local(" bye"),
            ],
        );

        // Invalid ⟦doc …⟧ markers fail closed with InvalidMarker.
        for (src, header) in [
            ("⟦doc⟧oops⟦/doc⟧", "⟦doc⟧"),
            ("⟦doc final⟧oops⟦/doc⟧", "⟦doc final⟧"),
            ("⟦doc nope⟧body⟦/doc⟧", "⟦doc nope⟧"),
            (
                "⟦doc agent stop:@codex:2⟧done⟦/doc⟧",
                "⟦doc agent stop:@codex:2⟧",
            ),
            ("⟦doc comment:#1⟧No quote⟦/doc⟧", "⟦doc comment:#1⟧"),
            (
                "⟦doc page crystallize:lnk-1 to:self⟧⟦/doc⟧",
                "⟦doc page crystallize:lnk-1 to:self⟧",
            ),
        ] {
            let evs = parse(&[src]);
            assert!(
                matches!(evs.first(), Some(SayEvent::InvalidMarker { header: h, .. }) if h == header),
                "{src} -> {evs:?}"
            );
        }

        // Unclosed invalid doc with backticks auto-closes before valid doc.
        let (_, evs) =
            parse_finish("⟦doc⟧stray `tick\n```rs\nlet x = 1;⟦doc edit:self⟧Recovered.⟦/doc⟧");
        assert!(matches!(&evs[0], SayEvent::InvalidMarker { header, .. } if header == "⟦doc⟧"));
        assert_eq!(
            &evs[1..],
            &[
                opened(SayAttrs {
                    edit: Some("self".into()),
                    ..Default::default()
                }),
                reply("Recovered."),
                ReplyClosed
            ]
        );
    }

    #[test]
    fn status_auto_close_goal_sentinel_stripping_and_boundary_exhaustive_states() {
        assert_however_cut(
            "local ⟦status⟧Running cargo test\nand clippy⟦/status⟧ more",
            &[
                local("local "),
                SayEvent::Status("Running cargo test and clippy".into()),
                local(" more"),
            ],
        );
        assert_however_cut(
            "⟦status⟧Step 1⟦status⟧Step 2⟦/status⟧",
            &[
                SayEvent::Status("Step 1".into()),
                SayEvent::Status("Step 2".into()),
            ],
        );
        assert_however_cut(
            "⟦status⟧Checking `foo\n```rs\nlet x = 1;⟦doc edit:self⟧Recovered.⟦/doc⟧",
            &[
                SayEvent::Status("Checking `foo ```rs let x = 1;".into()),
                opened(SayAttrs {
                    edit: Some("self".into()),
                    ..Default::default()
                }),
                reply("Recovered."),
                ReplyClosed,
            ],
        );
        assert_eq!(
            parse_finish("⟦status⟧Done").1,
            [SayEvent::Status("Done".into())]
        );
        let (p, ev) = SayParser::default().push("⟦status⟧Running cargo test⟦");
        assert!(ev.is_empty());
        let (p, flushed) = p.finish();
        assert_eq!(flushed, [SayEvent::Status("Running cargo test".into())]);
        assert_eq!(
            p.push("⟦doc edit:self⟧Ok.⟦/doc⟧").1,
            [
                opened(SayAttrs {
                    edit: Some("self".into()),
                    ..Default::default()
                }),
                reply("Ok."),
                ReplyClosed
            ]
        );

        // Goal sentinel stripping preserves code & ordinary HTML comments and flushes partial prefix at EOF.
        assert_however_cut(
            "local <!-- GOAL_COMPLETE --> ⟦say⟧Use `<!-- GOAL_COMPLETE -->`:\n```md\n<!-- GOAL_CANCELLED -->\n```\na < b <!-- keep --> done.<!-- GOAL_COMPLETE -->⟦/say⟧ tail <!-- GOAL_CANCELLED -->",
            &[
                local("local <!-- GOAL_COMPLETE --> "),
                plain(),
                reply(
                    "Use `<!-- GOAL_COMPLETE -->`:\n```md\n<!-- GOAL_CANCELLED -->\n```\na < b <!-- keep --> done.",
                ),
                ReplyClosed,
                local(" tail <!-- GOAL_CANCELLED -->"),
            ],
        );
        let (p, ev) = SayParser::default().push("⟦say⟧a < b <!-- note");
        assert_eq!(ev, [plain(), reply("a < b <!-- note")]);
        let (p, ev) = p.push(" <!-- GOAL_");
        assert_eq!(ev, [reply(" ")]);
        assert_eq!(p.finish().1, [reply("<!-- GOAL_"), ReplyUnclosed]);

        // Exhaustive (active_kind x code_state) non-text boundary laws.
        for &(label, prefix) in &[
            ("local-plain", "Checking status"),
            ("local-inline", "`xmatrix"),
            ("local-fence", "```sh\nxmatrix"),
            ("local-held", "Checking ⟦"),
            ("doc-plain", "⟦doc edit:self⟧Unclosed"),
            ("doc-inline", "⟦doc edit:self⟧`x"),
            ("doc-fence", "⟦doc edit:self⟧\n```sh\nx"),
            ("say-plain", "⟦say⟧Unclosed"),
            ("say-inline", "⟦say⟧`x"),
            ("say-fence", "⟦say⟧\n```txt\nx"),
            ("status-plain", "⟦status⟧Run"),
            ("status-inline", "⟦status⟧`x"),
            ("status-fence", "⟦status⟧\n```rs\nx"),
            ("invalid-plain", "⟦doc⟧Miss"),
            ("invalid-inline", "⟦doc⟧`x"),
            ("invalid-fence", "⟦doc⟧\n```rs\nx"),
        ] {
            let (p, pre) = SayParser::default().push(prefix);
            assert!(!pre.iter().any(|e| matches!(e, ReplyClosed)), "{label}");
            let (p, bev) = p.on_non_text_boundary();
            assert!(!bev.iter().any(|e| matches!(e, ReplyClosed)), "{label}");
            if label.starts_with("doc-") || label.starts_with("say-") {
                assert!(bev.iter().any(|e| matches!(e, ReplyUnclosed)), "{label}");
            } else if label.starts_with("status-") {
                assert!(
                    bev.iter().any(|e| matches!(e, SayEvent::Status(_))),
                    "{label}"
                );
            } else if label.starts_with("invalid-") {
                assert!(
                    bev.iter()
                        .any(|e| matches!(e, SayEvent::InvalidMarker { .. })),
                    "{label}"
                );
            }
            let (_, post) = p.push("⟦status⟧含 `tick`\n⟦doc patch:self final⟧ok⟦/doc⟧");
            assert_eq!(
                post,
                [
                    SayEvent::Status("含 `tick`".into()),
                    opened(SayAttrs {
                        patch: Some("self".into()),
                        final_reply: true,
                        ..Default::default()
                    }),
                    reply("ok"),
                    ReplyClosed
                ],
                "{label}"
            );
        }
    }

    #[test]
    fn marked_doc_verbs_and_prompt_match_channel_control_contract_ssot() {
        #[derive(serde::Deserialize)]
        struct Verbs {
            allowed: Vec<String>,
            forbidden: Vec<String>,
        }
        #[derive(serde::Deserialize)]
        struct Contract {
            #[serde(rename = "markedDocControlVerbs")]
            verbs: Verbs,
        }
        let contract: Contract = serde_json::from_str(include_str!(
            "../../../../protocol/src/channel-control-contract.json"
        ))
        .unwrap();
        let prompt = include_str!("../../core/prompts/channel-contract-marked.md");

        for verb in &contract.verbs.forbidden {
            let evs = parse(&[&format!("⟦doc {verb} stop:@grok:1⟧⟦/doc⟧")]);
            assert!(
                evs.iter()
                    .any(|e| matches!(e, SayEvent::InvalidMarker { .. })),
                "{verb}"
            );
            assert!(!prompt.contains(&format!("⟦doc {verb} ")), "{verb}");
        }
        let samples = [
            ("ask", "⟦doc ask @Daniel⟧q⟦/doc⟧"),
            ("confirm", "⟦doc confirm @Daniel⟧ok?⟦/doc⟧"),
            ("choose", "⟦doc choose @Daniel option:\"A\"⟧pick⟦/doc⟧"),
            (
                "choose-many",
                "⟦doc choose-many @Daniel option:\"A\"⟧pick⟦/doc⟧",
            ),
            (
                "comment",
                "⟦doc comment:#1 quote:\"hello\" final⟧note⟦/doc⟧",
            ),
            ("move", "⟦doc move:#1 after:#2⟧⟦/doc⟧"),
            ("delete", "⟦doc delete:#1⟧⟦/doc⟧"),
            ("react", "⟦doc react:#1 emoji:👍⟧⟦/doc⟧"),
            ("request", "⟦doc request cancel:r1⟧⟦/doc⟧"),
            ("card", "⟦doc card secret-add:KEY⟧⟦/doc⟧"),
            ("channel", "⟦doc channel leave⟧⟦/doc⟧"),
            ("page", "⟦doc page link:p1⟧⟦/doc⟧"),
            ("goal", "⟦doc goal clear⟧⟦/doc⟧"),
            (
                "collaborators",
                "⟦doc collaborators⟧@claude:1 model:opus⟦/doc⟧",
            ),
        ];
        for verb in &contract.verbs.allowed {
            let (_, sample) = samples
                .iter()
                .find(|(v, _)| v == verb)
                .unwrap_or_else(|| panic!("missing vector {verb}"));
            assert!(
                parse(&[sample])
                    .iter()
                    .any(|e| matches!(e, ReplyOpened(a) if a.control.is_some())),
                "{verb}"
            );
            assert!(prompt.contains(verb), "{verb}");
        }
    }
}
