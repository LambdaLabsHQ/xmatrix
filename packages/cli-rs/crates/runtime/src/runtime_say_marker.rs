//! Finds the replies an Agent marks in its ordinary text: `⟦say⟧ … ⟦/say⟧`,
//! `⟦doc <target> …⟧ … ⟦/doc⟧`, `⟦status⟧ … ⟦/status⟧`, and `⟦move …⟧`.
//! Everything outside a block stays local to the Run.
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
const MAX_OPEN_REST: usize = 2_048;
const MAX_MESSAGE_ID: usize = 160;
const MAX_CHANNEL_ID: usize = 200;
const MAX_ATTACHMENTS: usize = 16;
const MAX_ATTACHMENT_PATH: usize = 1_024;
const MAX_FENCE_INDENT: usize = 3;

/// What an opening marker says about its reply.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub(crate) struct SayAttrs {
    pub(crate) reply_to: Option<String>,
    pub(crate) after: Option<String>,
    pub(crate) under: Option<String>,
    pub(crate) final_reply: bool,
    pub(crate) launch: bool,
    pub(crate) wait: bool,
    pub(crate) channel: Option<String>,
    pub(crate) attachments: Vec<String>,
    pub(crate) edit: Option<String>,
    pub(crate) patch: Option<String>,
    pub(crate) explicit_append: bool,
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
    Status(String),
    InvalidMarker { header: String, reason: String },
    Control(Box<MarkedControl>),
    ReplyUnclosed,
    LocalText(String),
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum ActiveMarker {
    Say,
    Doc { is_patch: bool },
    Status(String),
    InvalidDoc { header: String, reason: String },
}

impl ActiveMarker {
    fn close_tag(&self) -> &'static str {
        match self {
            ActiveMarker::Say => CLOSE,
            ActiveMarker::Doc { .. } | ActiveMarker::InvalidDoc { .. } => DOC_CLOSE,
            ActiveMarker::Status(_) => STATUS_CLOSE,
        }
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
enum Code {
    #[default]
    None,
    Inline(usize),
    Fence {
        mark: char,
        len: usize,
    },
}

#[derive(Debug, Clone, Default)]
pub(crate) struct SayParser {
    active: Option<ActiveMarker>,
    code: Code,
    past_line_start: bool,
    indent: usize,
    held: String,
}

enum Scan {
    Hold,
    Skip(usize),
    Text(usize),
    Open(ActiveMarker, Option<SayAttrs>, usize),
    Control(Box<MarkedControl>, usize),
    RejectNested {
        invalid: ActiveMarker,
        consume: usize,
        immediate: bool,
    },
    Close(usize),
}

enum OpenMarker {
    Whole(ActiveMarker, Option<SayAttrs>, usize),
    Action(Box<MarkedControl>, usize),
    Partial,
    No,
}

impl SayParser {
    pub(crate) fn push(self, chunk: &str) -> (Self, Vec<SayEvent>) {
        self.advance(chunk, false)
    }

    pub(crate) fn finish(mut self) -> (Self, Vec<SayEvent>) {
        if matches!(self.active, Some(ActiveMarker::Status(_))) && self.held.starts_with(MARK_START)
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
                Scan::Skip(len) => at += len,
                Scan::Text(len) => {
                    let slice = &rest[..len];
                    match self.active.as_mut() {
                        Some(ActiveMarker::Say | ActiveMarker::Doc { .. }) => {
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
                Scan::RejectNested {
                    invalid,
                    consume,
                    immediate,
                } => {
                    finish_active_marker(self.active.take(), false, &mut events);
                    self.code = Code::None;
                    self.past_line_start = true;
                    if immediate {
                        finish_active_marker(Some(invalid), true, &mut events);
                    } else {
                        self.active = Some(invalid);
                    }
                    at += consume;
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

    fn scan(&mut self, rest: &str, ended: bool) -> Scan {
        let first = rest.chars().next().unwrap_or('\n');
        match first {
            '\n' => {
                self.past_line_start = false;
                self.indent = 0;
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
                    } else if matches!(
                        active,
                        ActiveMarker::Say | ActiveMarker::Doc { is_patch: false }
                    ) {
                        match open_marker(rest) {
                            OpenMarker::Whole(ActiveMarker::Doc { .. }, Some(_), len) => {
                                return Scan::RejectNested {
                                    invalid: ActiveMarker::InvalidDoc {
                                        header: rest[..len].to_string(),
                                        reason: "Nested ⟦doc⟧ block inside an unclosed ⟦doc⟧ block is not allowed; nothing was sent. Close the outer block with ⟦/doc⟧ before opening another ⟦doc …⟧ block, or wrap literal markers in backticks.".to_string(),
                                    },
                                    consume: len,
                                    immediate: false,
                                };
                            }
                            OpenMarker::Action(_, len) => {
                                return Scan::RejectNested {
                                    invalid: ActiveMarker::InvalidDoc {
                                        header: rest[..len].to_string(),
                                        reason: "Nested ⟦move⟧ directive inside an unclosed ⟦doc⟧ block is not allowed; nothing was sent. Close the outer block with ⟦/doc⟧ before emitting a control, or wrap literal markers in backticks.".to_string(),
                                    },
                                    consume: len,
                                    immediate: true,
                                };
                            }
                            OpenMarker::Partial if !ended => return Scan::Hold,
                            OpenMarker::Partial | OpenMarker::No | OpenMarker::Whole(..) => {}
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
            '<' if matches!(
                self.active,
                Some(ActiveMarker::Say | ActiveMarker::Doc { .. })
            ) && self.code == Code::None =>
            {
                if let Some(sentinel) = GOAL_SENTINELS.iter().find(|s| rest.starts_with(**s)) {
                    return Scan::Skip(sentinel.len());
                }
                if !ended && GOAL_SENTINELS.iter().any(|s| s.starts_with(rest)) {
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
                let plain = if matches!(
                    self.active,
                    Some(ActiveMarker::Say | ActiveMarker::Doc { .. })
                ) && self.code == Code::None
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

fn finish_active_marker(active: Option<ActiveMarker>, closed: bool, events: &mut Vec<SayEvent>) {
    match active {
        Some(ActiveMarker::Say | ActiveMarker::Doc { .. }) => {
            events.push(if closed {
                SayEvent::ReplyClosed
            } else {
                SayEvent::ReplyUnclosed
            });
        }
        Some(ActiveMarker::Status(buf)) => {
            let collapsed = buf.split_whitespace().collect::<Vec<_>>().join(" ");
            if !collapsed.is_empty() {
                events.push(SayEvent::Status(collapsed));
            }
        }
        Some(ActiveMarker::InvalidDoc { header, reason }) => {
            events.push(SayEvent::InvalidMarker { header, reason });
        }
        None => {}
    }
}

fn push_text(events: &mut Vec<SayEvent>, replying: bool, text: &str) {
    match (events.last_mut(), replying) {
        (Some(SayEvent::ReplyText(last)), true) | (Some(SayEvent::LocalText(last)), false) => {
            last.push_str(text);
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

fn open_marker(rest: &str) -> OpenMarker {
    if let Some(after) = rest.strip_prefix(DOC_OPEN) {
        return parse_marker_header(after, DOC_OPEN.len(), doc_header, |(marker, attrs), len| {
            OpenMarker::Whole(marker, attrs, len)
        });
    }
    if let Some(after) = rest.strip_prefix(STATUS_OPEN) {
        return parse_marker_header(after, STATUS_OPEN.len(), status_header, |(), len| {
            OpenMarker::Whole(ActiveMarker::Status(String::new()), None, len)
        });
    }
    if let Some(after) = rest.strip_prefix(OPEN) {
        return parse_marker_header(after, OPEN.len(), say_attrs, |attrs, len| {
            OpenMarker::Whole(ActiveMarker::Say, Some(attrs), len)
        });
    }
    if let Some(after) = rest.strip_prefix(MOVE_OPEN) {
        return parse_marker_header(after, MOVE_OPEN.len(), move_directive, |control, len| {
            OpenMarker::Action(Box::new(control), len)
        });
    }
    if [DOC_OPEN, STATUS_OPEN, OPEN, MOVE_OPEN]
        .iter()
        .any(|prefix| prefix.starts_with(rest))
    {
        OpenMarker::Partial
    } else {
        OpenMarker::No
    }
}

fn status_header(inner: &str) -> Option<()> {
    (inner.is_empty() || (inner.starts_with([' ', '\t']) && inner.trim().is_empty())).then_some(())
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
    let is_patch = attrs.patch.is_some()
        || matches!(attrs.control.as_deref(), Some(MarkedControl::DocumentPatch { .. }));
    Some((ActiveMarker::Doc { is_patch }, Some(attrs)))
}

/// Unified header attribute scanner for quoted and whitespace-delimited tokens.
struct AttrCursor<'a> {
    rest: &'a str,
}

impl<'a> AttrCursor<'a> {
    fn new(rest: &'a str) -> Self {
        Self { rest }
    }

    fn skip_ws(&mut self) -> &'a str {
        self.rest = self.rest.trim_start_matches([' ', '\t']);
        self.rest
    }

    fn is_empty(&mut self) -> bool {
        self.skip_ws().is_empty()
    }

    fn next_word(&mut self) -> Option<&'a str> {
        let s = self.skip_ws();
        if s.is_empty() {
            return None;
        }
        let end = s.find([' ', '\t']).unwrap_or(s.len());
        self.rest = &s[end..];
        Some(&s[..end])
    }

    /// Attempts to consume `prefix<quoted-or-word-value>` into `slot`.
    /// Returns `Ok(true)` if matched and valid, `Ok(false)` if prefix didn't match,
    /// `Err(())` if prefix matched but was duplicate/malformed/failed `valid`.
    fn opt_quoted(
        &mut self,
        prefix: &str,
        slot: &mut Option<String>,
        valid: impl FnOnce(&str) -> bool,
    ) -> Result<bool, ()> {
        let Some(after) = self.skip_ws().strip_prefix(prefix) else {
            return Ok(false);
        };
        if slot.is_some() {
            return Err(());
        }
        let (val, next) = parse_attach_value(after).ok_or(())?;
        if !valid(&val) {
            return Err(());
        }
        *slot = Some(val);
        self.rest = next;
        Ok(true)
    }

    /// Consumes a repeatable `prefix<quoted-or-word-value>` into `list`.
    fn push_quoted(
        &mut self,
        prefix: &str,
        valid: impl FnOnce(&str) -> bool,
    ) -> Result<Option<String>, ()> {
        let Some(after) = self.skip_ws().strip_prefix(prefix) else {
            return Ok(None);
        };
        let (val, next) = parse_attach_value(after).ok_or(())?;
        if !valid(&val) {
            return Err(());
        }
        self.rest = next;
        Ok(Some(val))
    }

    fn parse_all(&mut self, mut step: impl FnMut(&mut Self) -> Option<()>) -> Option<()> {
        while !self.is_empty() {
            step(self)?;
        }
        Some(())
    }
}

fn set_once(slot: &mut Option<String>, val: &str, valid: impl FnOnce(&str) -> bool) -> Option<()> {
    if slot.is_some() || !valid(val) {
        return None;
    }
    *slot = Some(val.to_string());
    Some(())
}

fn set_flag(slot: &mut bool) -> Option<()> {
    if *slot {
        return None;
    }
    *slot = true;
    Some(())
}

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
        (is_message_ref(anchor) && anchor != message_id)
            .then(|| MoveTarget::After(anchor.to_string()))?
    } else if let Some(anchor) = target_word.strip_prefix("under:") {
        (is_message_ref(anchor) && anchor != message_id)
            .then(|| MoveTarget::Under(anchor.to_string()))?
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
    let mut cur = AttrCursor::new(inner);
    cur.parse_all(|c| {
        if let Some(path) = c
            .push_quoted("attach:", |p| {
                attrs.attachments.len() < MAX_ATTACHMENTS && is_attachment_path(p)
            })
            .ok()?
        {
            attrs.attachments.push(path);
            return Some(());
        }
        let word = c.next_word()?;
        if let Some(id) = word.strip_prefix("reply:") {
            set_once(&mut attrs.reply_to, id, is_message_ref)
        } else if let Some(id) = word.strip_prefix("after:") {
            set_once(&mut attrs.after, id, is_message_ref)
        } else if let Some(id) = word.strip_prefix("under:") {
            set_once(&mut attrs.under, id, is_message_ref)
        } else if let Some(id) = word.strip_prefix("edit:") {
            set_once(&mut attrs.edit, id, is_message_ref)
        } else if allow_doc_extensions && let Some(id) = word.strip_prefix("patch:") {
            set_once(&mut attrs.patch, id, is_message_ref)
        } else if allow_doc_extensions && word == "append" {
            set_flag(&mut attrs.explicit_append)
        } else if let Some(id) = word.strip_prefix("channel:") {
            set_once(&mut attrs.channel, id, |v| is_identifier(v, MAX_CHANNEL_ID))
        } else if word == "final" {
            set_flag(&mut attrs.final_reply)
        } else if word == "launch" {
            set_flag(&mut attrs.launch)
        } else if word == "wait" {
            set_flag(&mut attrs.wait)
        } else {
            None
        }
    })?;

    let placement_count = usize::from(attrs.after.is_some())
        + usize::from(attrs.under.is_some())
        + usize::from(attrs.explicit_append);
    if placement_count > 1 {
        return None;
    }
    if (attrs.edit.is_some() || attrs.patch.is_some())
        && (attrs.edit.is_some() && attrs.patch.is_some()
            || attrs.reply_to.is_some()
            || placement_count > 0
            || attrs.launch
            || attrs.wait
            || !attrs.attachments.is_empty())
    {
        return None;
    }
    Some(attrs)
}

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

fn try_control_attrs(trimmed: &str) -> Option<Option<(MarkedControl, ControlPlacement)>> {
    let mut cur = AttrCursor::new(trimmed);
    let Some(first) = cur.next_word() else {
        return Some(None);
    };
    let rest = cur.rest;
    let paired = match first {
        "patch" => parse_document_edit_control(rest, false)?,
        "insert-after" => parse_document_edit_control(rest, true)?,
        "ask" => question_attrs(QuestionVerb::Ask, false, rest)?,
        "confirm" => question_attrs(QuestionVerb::Confirm, false, rest)?,
        "choose" => question_attrs(QuestionVerb::Choose, false, rest)?,
        "choose-many" => question_attrs(QuestionVerb::Choose, true, rest)?,
        "comment" => parse_comment_control(None, rest)?,
        _ if first.starts_with("comment:") => {
            parse_comment_control(Some(first.strip_prefix("comment:")?), rest)?
        }
        "page" => parse_page_control(rest)?,
        "request" => (parse_request_control(rest)?, ControlPlacement::default()),
        "card" => (parse_card_control(rest)?, ControlPlacement::default()),
        "channel" => (parse_channel_control(rest)?, ControlPlacement::default()),
        "goal" => (parse_goal_control(rest)?, ControlPlacement::default()),
        "collaborators" => (
            MarkedControl::CollaboratorsReconcile {
                channel: parse_optional_channel(rest.split_ascii_whitespace())?,
            },
            ControlPlacement::default(),
        ),
        _ if first.starts_with("delete:") => (
            parse_delete_control(first.strip_prefix("delete:")?, rest)?,
            ControlPlacement::default(),
        ),
        _ if first.starts_with("move:") => (
            move_directive(&format!(" {} {rest}", first.strip_prefix("move:")?))?,
            ControlPlacement::default(),
        ),
        _ if first.starts_with("react:") => (
            parse_react_control(first.strip_prefix("react:")?, rest)?,
            ControlPlacement::default(),
        ),
        _ => return Some(None),
    };
    Some(Some(paired))
}

fn parse_optional_channel<'a>(words: impl Iterator<Item = &'a str>) -> Option<Option<String>> {
    let mut channel = None;
    for word in words {
        set_once(&mut channel, word.strip_prefix("channel:")?, |v| {
            is_identifier(v, MAX_CHANNEL_ID)
        })?;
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
            set_once(&mut value, val, &valid)?;
        } else {
            set_once(&mut channel, word.strip_prefix("channel:")?, |v| {
                is_identifier(v, MAX_CHANNEL_ID)
            })?;
        }
    }
    Some((value, channel))
}

fn parse_delete_control(message_id: &str, rest: &str) -> Option<MarkedControl> {
    if !is_message_ref(message_id) {
        return None;
    }
    let mut channel = None;
    let mut permanent = false;
    for word in rest.split_ascii_whitespace() {
        if let Some(id) = word.strip_prefix("channel:") {
            set_once(&mut channel, id, |v| is_identifier(v, MAX_CHANNEL_ID))?;
        } else if word == "permanent" {
            set_flag(&mut permanent)?;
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

fn parse_react_control(message_id: &str, rest: &str) -> Option<MarkedControl> {
    if !is_message_ref(message_id) {
        return None;
    }
    let (emoji, channel) = parse_key_and_channel(rest.split_ascii_whitespace(), "emoji:", |v| {
        !v.is_empty() && v.len() <= 64
    })?;
    Some(MarkedControl::ReactMessage {
        message_id: message_id.to_string(),
        emoji: emoji?,
        channel,
    })
}

fn parse_request_control(rest: &str) -> Option<MarkedControl> {
    let mut words = rest.split_ascii_whitespace();
    let action = words.next()?;
    for (prefix, outcome) in [
        ("reply:", RequestOutcome::Answered),
        ("refuse:", RequestOutcome::Refused),
        ("broke:", RequestOutcome::Broke),
    ] {
        if let Some(r) = action.strip_prefix(prefix) {
            return (is_identifier(r, 64) && words.next().is_none()).then(|| {
                MarkedControl::RequestAnswer {
                    request_ref: r.to_string(),
                    outcome,
                }
            });
        }
    }
    if let Some(r) = action.strip_prefix("cancel:") {
        return (is_identifier(r, 64) && words.next().is_none()).then(|| {
            MarkedControl::RequestCancel {
                request_ref: r.to_string(),
            }
        });
    }
    if let Some(r) = action.strip_prefix("delegate:") {
        let who = words.next()?;
        return (is_identifier(r, 64)
            && who.starts_with('@')
            && who.len() > 1
            && words.next().is_none())
        .then(|| MarkedControl::RequestDelegate {
            request_ref: r.to_string(),
            to: who.to_string(),
        });
    }
    None
}

fn parse_card_control(rest: &str) -> Option<MarkedControl> {
    let mut cur = AttrCursor::new(rest);
    let action = cur.next_word()?;
    if let Some(secret_ref) = action.strip_prefix("secret-add:") {
        if secret_ref.is_empty() || secret_ref.len() > 120 {
            return None;
        }
        let (mut env_name, mut description) = (None, None);
        cur.parse_all(|c| {
            if c.opt_quoted("description:", &mut description, |v| !v.is_empty())
                .ok()?
                || c.opt_quoted("env:", &mut env_name, |v| !v.is_empty())
                    .ok()?
            {
                Some(())
            } else {
                None
            }
        })?;
        return Some(MarkedControl::CardSecretAdd {
            secret_ref: secret_ref.to_string(),
            env_name,
            description,
        });
    }
    if action == "secret-access" {
        let secret_refs: Option<Vec<String>> = cur
            .rest
            .split_ascii_whitespace()
            .map(|w| {
                let val = w.strip_prefix("ref:")?;
                (!val.is_empty() && val.len() <= 120).then(|| val.to_string())
            })
            .collect();
        let secret_refs = secret_refs?;
        return (!secret_refs.is_empty())
            .then_some(MarkedControl::CardSecretAccess { secret_refs });
    }
    if let Some(harness) = action.strip_prefix("sign-in:") {
        if harness.is_empty() || harness.len() > 64 {
            return None;
        }
        let mut machine = None;
        cur.parse_all(|c| {
            c.opt_quoted("machine:", &mut machine, |v| !v.is_empty())
                .ok()?
                .then_some(())
        })?;
        return Some(MarkedControl::CardSignIn {
            harness: harness.to_string(),
            machine,
        });
    }
    if action == "settings" {
        let (mut settings, mut proposals) = (Vec::new(), Vec::new());
        cur.parse_all(|c| {
            if let Some(val) = c.push_quoted("setting:", |v| !v.is_empty()).ok()? {
                settings.push(val);
                return Some(());
            }
            let val = c.push_quoted("propose:", |_| true).ok()??;
            let (addr, proposed) = val.split_once('=')?;
            let (addr, proposed) = (addr.trim(), proposed.trim());
            (!addr.is_empty() && !proposed.is_empty()).then(|| {
                proposals.push((addr.to_string(), proposed.to_string()));
            })
        })?;
        return (!settings.is_empty()).then_some(MarkedControl::CardSettings {
            settings,
            proposals,
        });
    }
    None
}

fn parse_channel_control(rest: &str) -> Option<MarkedControl> {
    let mut cur = AttrCursor::new(rest);
    let action = cur.next_word()?;
    match action {
        "subscribe" => {
            let (mut url, mut channel, mut under, mut after) = (None, None, None, None);
            for token in cur.rest.split_ascii_whitespace() {
                if let Some(val) = token.strip_prefix("url:") {
                    set_once(&mut url, val, |v| {
                        v.starts_with("https://")
                            || v.eq_ignore_ascii_case("space:flows")
                            || v.eq_ignore_ascii_case("space:pages")
                    })?;
                } else if let Some(val) = token.strip_prefix("channel:") {
                    set_once(&mut channel, val, |v| is_identifier(v, MAX_CHANNEL_ID))?;
                } else if let Some(val) = token.strip_prefix("under:") {
                    if after.is_some() {
                        return None;
                    }
                    set_once(&mut under, val, is_message_ref)?;
                } else {
                    if under.is_some() {
                        return None;
                    }
                    set_once(&mut after, token.strip_prefix("after:")?, is_message_ref)?;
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
            let (mut target, mut is_relation_id, mut channel) = (None, false, None);
            for token in cur.rest.split_ascii_whitespace() {
                if let Some(val) = token
                    .strip_prefix("url:")
                    .or_else(|| token.strip_prefix("source:"))
                {
                    set_once(&mut target, val, |v| !v.is_empty() && v.len() <= 500)?;
                } else if let Some(val) = token.strip_prefix("id:") {
                    set_once(&mut target, val, |v| !v.is_empty() && v.len() <= 300)?;
                    is_relation_id = true;
                } else {
                    set_once(&mut channel, token.strip_prefix("channel:")?, |v| {
                        is_identifier(v, MAX_CHANNEL_ID)
                    })?;
                }
            }
            Some(MarkedControl::ChannelUnsubscribe {
                target: target?,
                is_relation_id,
                channel,
            })
        }
        "rename" => Some(MarkedControl::ChannelRename {
            channel: parse_optional_channel(cur.rest.split_ascii_whitespace())?,
        }),
        "leave" => Some(MarkedControl::ChannelLeave {
            channel: parse_optional_channel(cur.rest.split_ascii_whitespace())?,
        }),
        "join" => {
            let (mut channel, mut member_name) = (None, None);
            cur.parse_all(|c| {
                if c.opt_quoted("channel:", &mut channel, |v| {
                    is_identifier(v, MAX_CHANNEL_ID)
                })
                .ok()?
                    || c.opt_quoted("name:", &mut member_name, |v| !v.is_empty())
                        .ok()?
                {
                    Some(())
                } else {
                    None
                }
            })?;
            Some(MarkedControl::ChannelJoin {
                channel: channel?,
                member_name,
            })
        }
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

    fn parse_word(
        &mut self,
        word: &str,
        allow_launch_wait: bool,
        allow_reopen: bool,
        allow_to: bool,
    ) -> Option<()> {
        if let Some(id) = word.strip_prefix("channel:") {
            set_once(&mut self.channel, id, |v| is_identifier(v, MAX_CHANNEL_ID))
        } else if allow_to && let Some(target) = word.strip_prefix("to:") {
            set_once(&mut self.to, target, is_crystallize_target)
        } else if allow_launch_wait && word == "launch" {
            set_flag(&mut self.launch)
        } else if allow_launch_wait && word == "wait" {
            set_flag(&mut self.wait)
        } else if allow_reopen && word == "reopen" {
            set_flag(&mut self.reopen)
        } else if word == "final" {
            set_flag(&mut self.final_reply)
        } else {
            None
        }
    }
}

#[derive(Default)]
struct QuoteContextAttrs {
    quote: Option<String>,
    before: Option<String>,
    after: Option<String>,
    block_id: Option<String>,
}

impl QuoteContextAttrs {
    fn try_consume(&mut self, cur: &mut AttrCursor<'_>, allow_block: bool) -> Result<bool, ()> {
        if cur.opt_quoted("quote:", &mut self.quote, |v| !v.trim().is_empty())?
            || cur.opt_quoted("before:", &mut self.before, |v| !v.is_empty())?
            || cur.opt_quoted("after:", &mut self.after, |v| !v.is_empty())?
        {
            return Ok(true);
        }
        if allow_block {
            return cur.opt_quoted("block:", &mut self.block_id, |v| !v.is_empty());
        }
        Ok(false)
    }
}

fn parse_page_control(rest: &str) -> Option<(MarkedControl, ControlPlacement)> {
    let mut cur = AttrCursor::new(rest);
    let action = cur.next_word()?;
    let (verb, target_id) = action.split_once(':')?;
    if !is_identifier(target_id, MAX_CHANNEL_ID) {
        return None;
    }
    let words = || cur.rest.split_ascii_whitespace();
    let none = ControlPlacement::default();
    match verb {
        "link" => {
            let (block_id, channel) = parse_key_and_channel(words(), "block:", |v| !v.is_empty())?;
            Some((
                MarkedControl::PageLink {
                    page_id: target_id.into(),
                    block_id,
                    channel,
                },
                none,
            ))
        }
        "unlink" => Some((
            MarkedControl::PageUnlink {
                page_id: target_id.into(),
                channel: parse_optional_channel(words())?,
            },
            none,
        )),
        "resolve" => {
            let mut reopen = false;
            for w in words() {
                if w == "reopen" {
                    set_flag(&mut reopen)?;
                } else {
                    return None;
                }
            }
            Some((
                MarkedControl::PageResolve {
                    link_id: target_id.into(),
                    reopen,
                },
                none,
            ))
        }
        "crystallize" => {
            let mut flags = CommentHeaderFlags::default();
            for w in words() {
                if w.starts_with("channel:") {
                    return None;
                }
                flags.parse_word(w, true, false, true)?;
                if flags.to.as_deref().is_some_and(|t| {
                    t.strip_prefix('@')
                        .unwrap_or(t)
                        .eq_ignore_ascii_case("self")
                }) {
                    return None;
                }
            }
            let placement = flags.to_placement();
            Some((
                MarkedControl::PageCrystallize {
                    link_id: target_id.into(),
                    to: flags.to,
                    launch: flags.launch,
                    wait: flags.wait,
                },
                placement,
            ))
        }
        "rename" if words().next().is_none() => Some((
            MarkedControl::PageRename {
                page_id: target_id.into(),
            },
            none,
        )),
        "delete" if words().next().is_none() => Some((
            MarkedControl::PageDelete {
                page_id: target_id.into(),
            },
            none,
        )),
        "comment" => {
            let mut qc = QuoteContextAttrs::default();
            cur.parse_all(|c| qc.try_consume(c, true).ok()?.then_some(()))?;
            Some((
                MarkedControl::PageCommentCreate {
                    page_id: target_id.into(),
                    quote: qc.quote?,
                    block_id: qc.block_id,
                    before: qc.before,
                    after: qc.after,
                },
                none,
            ))
        }
        "comment-reply" | "comment-resolve" | "comment-crystallize" => {
            let mut comment_id = None;
            let mut flags = CommentHeaderFlags::default();
            for w in words() {
                if let Some(id) = w.strip_prefix("id:") {
                    set_once(&mut comment_id, id, |v| is_identifier(v, MAX_CHANNEL_ID))?;
                } else if verb == "comment-crystallize" {
                    flags.parse_word(w, true, false, true)?;
                } else if verb == "comment-resolve" && w == "reopen" {
                    set_flag(&mut flags.reopen)?;
                } else {
                    return None;
                }
            }
            let comment_id = comment_id?;
            match verb {
                "comment-reply" => Some((
                    MarkedControl::PageCommentReply {
                        page_id: target_id.into(),
                        comment_id,
                    },
                    none,
                )),
                "comment-resolve" => Some((
                    MarkedControl::PageCommentResolve {
                        page_id: target_id.into(),
                        comment_id,
                        reopen: flags.reopen,
                    },
                    none,
                )),
                _ => {
                    let placement = flags.to_placement();
                    Some((
                        MarkedControl::PageCommentCrystallize {
                            page_id: target_id.into(),
                            comment_id,
                            to: flags.to,
                            channel: flags.channel,
                            launch: flags.launch,
                            wait: flags.wait,
                        },
                        placement,
                    ))
                }
            }
        }
        _ => None,
    }
}

fn parse_comment_control(
    target_ref: Option<&str>,
    rest: &str,
) -> Option<(MarkedControl, ControlPlacement)> {
    let mut cur = AttrCursor::new(rest);
    if target_ref.is_none() {
        let mut peek = AttrCursor::new(rest);
        if let Some(word) = peek.next_word()
            && let Some((sub, comment_id)) = word.split_once(':')
            && matches!(sub, "reply" | "resolve" | "crystallize")
        {
            if !is_message_ref(comment_id) {
                return None;
            }
            let mut flags = CommentHeaderFlags::default();
            for tok in peek.rest.split_ascii_whitespace() {
                flags.parse_word(
                    tok,
                    sub != "resolve",
                    sub == "resolve",
                    sub == "crystallize",
                )?;
            }
            let placement = flags.to_placement();
            let ctrl = match sub {
                "reply" => MarkedControl::CommentReply {
                    comment_id: comment_id.into(),
                    channel: flags.channel,
                    launch: flags.launch,
                    wait: flags.wait,
                },
                "resolve" => MarkedControl::CommentResolve {
                    comment_id: comment_id.into(),
                    reopen: flags.reopen,
                    channel: flags.channel,
                },
                _ => MarkedControl::CommentCrystallize {
                    comment_id: comment_id.into(),
                    to: flags.to,
                    channel: flags.channel,
                    launch: flags.launch,
                    wait: flags.wait,
                },
            };
            return Some((ctrl, placement));
        }
    }

    let target_message_id = match target_ref {
        Some(target) => is_message_ref(target)
            .then(|| target.to_string())
            .map(Some)?,
        None => None,
    };
    let mut qc = QuoteContextAttrs::default();
    let mut flags = CommentHeaderFlags::default();
    cur.parse_all(|c| {
        if qc.try_consume(c, false).ok()? {
            return Some(());
        }
        let word = c.next_word()?;
        flags.parse_word(word, true, false, false)
    })?;
    let placement = flags.to_placement();
    Some((
        MarkedControl::CommentCreate {
            target_message_id,
            quote: qc.quote?,
            before: qc.before,
            after: qc.after,
            channel: flags.channel,
            launch: flags.launch,
            wait: flags.wait,
        },
        placement,
    ))
}

fn parse_document_edit_control(
    rest: &str,
    require_quote: bool,
) -> Option<(MarkedControl, ControlPlacement)> {
    let mut cur = AttrCursor::new(rest);
    let mut qc = QuoteContextAttrs::default();
    let mut window = None;
    let mut channel = None;
    let mut final_reply = false;
    cur.parse_all(|c| {
        let matched_quote = if require_quote {
            qc.try_consume(c, false).ok()?
        } else {
            c.opt_quoted("before:", &mut qc.before, |v| !v.is_empty()).ok()?
                || c.opt_quoted("after:", &mut qc.after, |v| !v.is_empty()).ok()?
        };
        if matched_quote || c.opt_quoted("window:", &mut window, |v| !v.is_empty()).ok()? {
            return Some(());
        }
        let word = c.next_word()?;
        if let Some(id) = word.strip_prefix("channel:") {
            set_once(&mut channel, id, |v| is_identifier(v, MAX_CHANNEL_ID))
        } else if word == "final" {
            set_flag(&mut final_reply)
        } else {
            None
        }
    })?;
    let control = if require_quote {
        MarkedControl::DocumentInsertAfter {
            quote: qc.quote?,
            before: qc.before,
            after: qc.after,
            window,
            channel: channel.clone(),
        }
    } else {
        MarkedControl::DocumentPatch {
            before: qc.before,
            after: qc.after,
            window,
            channel: channel.clone(),
        }
    };
    Some((
        control,
        ControlPlacement {
            channel,
            final_reply,
            ..ControlPlacement::default()
        },
    ))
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

fn question_attrs(
    verb: QuestionVerb,
    default_multiple: bool,
    rest: &str,
) -> Option<(MarkedControl, ControlPlacement)> {
    let mut cur = AttrCursor::new(rest);
    let who = cur.next_word()?;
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
    cur.parse_all(|c| {
        if let Some(v) = c
            .push_quoted("option:", |v| verb == QuestionVerb::Choose && !v.is_empty())
            .ok()?
        {
            attrs.options.push(v);
            return Some(());
        }
        if let Some(v) = c
            .push_quoted("suggest:", |v| verb == QuestionVerb::Ask && !v.is_empty())
            .ok()?
        {
            attrs.suggestions.push(v);
            return Some(());
        }
        let occupied = placement.occupied();
        if c.opt_quoted("header:", &mut attrs.header, |v| !v.is_empty())
            .ok()?
            || c.opt_quoted("by:", &mut attrs.by, |v| !v.is_empty()).ok()?
            || c.opt_quoted("otherwise:", &mut attrs.otherwise, |v| {
                verb != QuestionVerb::Ask && !v.is_empty()
            })
            .ok()?
            || c.opt_quoted("after:", &mut placement.after, |v| {
                !occupied && is_message_ref(v)
            })
            .ok()?
            || c.opt_quoted("under:", &mut placement.under, |v| {
                !occupied && is_message_ref(v)
            })
            .ok()?
        {
            return Some(());
        }
        match c.next_word()? {
            "append" if !placement.occupied() => set_flag(&mut placement.explicit_append),
            "multiple" if verb == QuestionVerb::Choose => set_flag(&mut attrs.multiple),
            "other" | "allow-other" if verb == QuestionVerb::Choose => {
                set_flag(&mut attrs.allow_other)
            }
            _ => None,
        }
    })?;
    Some((MarkedControl::Question(attrs), placement))
}

fn parse_attach_value(rest: &str) -> Option<(String, &str)> {
    if let Some(quoted) = rest.strip_prefix('"') {
        let mut path = String::new();
        let mut chars = quoted.char_indices().peekable();
        while let Some((idx, ch)) = chars.next() {
            match ch {
                '"' => {
                    let after = &quoted[idx + 1..];
                    return (after.is_empty() || after.starts_with([' ', '\t']))
                        .then_some((path, after));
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
        (!value.contains('"')).then(|| (value.to_string(), &rest[end..]))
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
    use xmatrix_test_support::splitmix64;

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

    fn random_utf8_chunks<'a>(text: &'a str, rng: &mut u64) -> Vec<&'a str> {
        let bounds: Vec<usize> = text
            .char_indices()
            .map(|(i, _)| i)
            .chain([text.len()])
            .collect();
        let (mut out, mut idx) = (Vec::new(), 0);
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
                stream.push_str(fragments[splitmix64(&mut rng) as usize % fragments.len()]);
            }
            let whole = parse(&[&stream]);
            let chunks = random_utf8_chunks(&stream, &mut rng);
            assert_eq!(parse(&chunks), whole, "case {case}");

            let bs: Vec<usize> = stream.char_indices().map(|(i, _)| i).collect();
            let prefix_cut = bs[splitmix64(&mut rng) as usize % bs.len()];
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
                        ..Default::default()
                    }),
                    reply("ok"),
                    ReplyClosed,
                ],
                "case {case}"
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

        for (text, attrs, body) in [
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
        ] {
            assert_however_cut(&text, &[opened(attrs), reply(body), ReplyClosed]);
        }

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
                 options: &[&str],
                 header: Option<&str>,
                 multiple,
                 allow_other,
                 suggestions: &[&str],
                 by: Option<&str>,
                 otherwise: Option<&str>| {
            MarkedControl::Question(MarkedQuestion {
                verb,
                who: "@Daniel".into(),
                options: options.iter().map(|s| (*s).into()).collect(),
                header: header.map(str::to_string),
                multiple,
                allow_other,
                suggestions: suggestions.iter().map(|s| (*s).into()).collect(),
                by: by.map(str::to_string),
                otherwise: otherwise.map(str::to_string),
            })
        };

        for (src, control, body) in [
            (
                "⟦say ask @Daniel by:4h⟧Which?⟦/say⟧",
                q(
                    QuestionVerb::Ask,
                    &[],
                    None,
                    false,
                    false,
                    &[],
                    Some("4h"),
                    None,
                ),
                Some("Which?"),
            ),
            (
                "⟦say confirm @Daniel by:2026-11-20T09:00Z otherwise:No⟧Deploy?⟦/say⟧",
                q(
                    QuestionVerb::Confirm,
                    &[],
                    None,
                    false,
                    false,
                    &[],
                    Some("2026-11-20T09:00Z"),
                    Some("No"),
                ),
                Some("Deploy?"),
            ),
            (
                "⟦say choose @Daniel option:Approve option:Decline by:2h otherwise:Decline⟧Ship?⟦/say⟧",
                q(
                    QuestionVerb::Choose,
                    &["Approve", "Decline"],
                    None,
                    false,
                    false,
                    &[],
                    Some("2h"),
                    Some("Decline"),
                ),
                Some("Ship?"),
            ),
            (
                "⟦say choose-many @Daniel header:\"范围\" option:\"方案 A :: 保留对比\" option:\"方案 B :: 折叠\" other⟧选？⟦/say⟧",
                q(
                    QuestionVerb::Choose,
                    &["方案 A :: 保留对比", "方案 B :: 折叠"],
                    Some("范围"),
                    true,
                    true,
                    &[],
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

        let (_, evs) =
            parse_finish("⟦doc ask @Daniel after:#1 suggest:\"写明对象\"⟧要提高哪一项？⟦/doc⟧");
        assert_eq!(
            evs,
            [
                opened(SayAttrs {
                    after: Some("#1".into()),
                    control: Some(Box::new(q(
                        QuestionVerb::Ask,
                        &[],
                        None,
                        false,
                        false,
                        &["写明对象"],
                        None,
                        None
                    ))),
                    ..Default::default()
                }),
                reply("要提高哪一项？"),
                ReplyClosed,
            ]
        );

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
            "⟦doc patch before:\"pre \" after:\" post\" final⟧\n<<<\nold\n===\nnew\n>>>\n⟦/doc⟧",
            |a| {
                a.final_reply
                    && matches!(a.control.as_deref(), Some(MarkedControl::DocumentPatch { before: Some(b), after: Some(af), window: None, channel: None }) if b == "pre " && af == " post")
            },
        );
        check_ctrl(
            "⟦doc insert-after quote:\"mid question?\" final⟧Answer right here.⟦/doc⟧",
            |a| {
                a.final_reply
                    && matches!(a.control.as_deref(), Some(MarkedControl::DocumentInsertAfter { quote, before: None, after: None, window: None, channel: None }) if quote == "mid question?")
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
                    ReplyClosed,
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

    #[test]
    fn nested_valid_doc_block_fails_fast_without_breaking_code_or_patch() {
        let outer_after = SayAttrs {
            after: Some("#61".into()),
            final_reply: true,
            ..Default::default()
        };
        let nested_header = "⟦doc ask @Daniel header:\"这笔 $8 是哪张卡付的\"⟧";

        // Nested with two closing tags (inner + outer): fail fast — abort the outer block
        // (ReplyUnclosed), discard the nested block body, report InvalidMarker on close,
        // and leave any extra trailing `⟦/doc⟧` as local text.
        for input in [
            format!(
                "⟦doc after:#61 final⟧表单已打开。\n\n{nested_header}请回复后 4 位。⟦/doc⟧\n⟦/doc⟧"
            ),
            format!("⟦doc after:#61 final⟧表单已打开。\n\n{nested_header}请回复后 4 位。⟦/doc⟧"),
            format!("⟦doc after:#61 final⟧表单已打开。\n\n{nested_header}未闭合"),
        ] {
            for evs in [
                parse(&[&input]),
                parse(
                    &input
                        .chars()
                        .map(|c| c.to_string())
                        .collect::<Vec<_>>()
                        .iter()
                        .map(String::as_str)
                        .collect::<Vec<_>>(),
                ),
            ] {
                assert!(
                    !evs.iter().any(|e| matches!(e, ReplyClosed)),
                    "nested block must never commit: {input:?} -> {evs:?}"
                );
                assert_eq!(evs[0], opened(outer_after.clone()));
                assert_eq!(evs[1], reply("表单已打开。\n\n"));
                assert_eq!(evs[2], ReplyUnclosed);
                assert!(
                    matches!(
                        &evs[3],
                        SayEvent::InvalidMarker { header, reason }
                            if header == nested_header && reason.contains("Nested ⟦doc⟧ block")
                    ),
                    "expected fail-fast InvalidMarker: {input:?} -> {evs:?}"
                );
            }
        }

        // Subsequent top-level sibling block after the rejected nested pair still parses cleanly.
        let recovered = parse(&[
            "⟦doc under:#1⟧Part 1\n⟦doc under:#2⟧Part 2⟦/doc⟧\n⟦doc under:#3 final⟧Part 3⟦/doc⟧",
        ]);
        assert_eq!(recovered[2], ReplyUnclosed);
        assert!(matches!(
            &recovered[3],
            SayEvent::InvalidMarker { header, .. } if header == "⟦doc under:#2⟧"
        ));
        assert_eq!(
            &recovered[4..],
            &[
                local("\n"),
                opened(SayAttrs {
                    under: Some("#3".into()),
                    final_reply: true,
                    ..Default::default()
                }),
                reply("Part 3"),
                ReplyClosed,
            ]
        );

        // Nested standalone `⟦move …⟧` inside an open doc block also fails fast immediately.
        let nested_move = parse(&["⟦doc under:#1⟧Body\n⟦move msg-1 after:msg-2⟧"]);
        assert_eq!(nested_move[2], ReplyUnclosed);
        assert!(matches!(
            &nested_move[3],
            SayEvent::InvalidMarker { header, reason }
                if header == "⟦move msg-1 after:msg-2⟧" && reason.contains("Nested ⟦move⟧")
        ));

        // Quoted markers in inline code or fenced blocks remain literal text inside the outer block.
        assert_however_cut(
            "⟦doc after:#61 final⟧Use `⟦doc ask @Daniel⟧q⟦/doc⟧` or:\n```md\n⟦doc ask @Daniel⟧q⟦/doc⟧\n```\nDone.⟦/doc⟧",
            &[
                opened(outer_after.clone()),
                reply(
                    "Use `⟦doc ask @Daniel⟧q⟦/doc⟧` or:\n```md\n⟦doc ask @Daniel⟧q⟦/doc⟧\n```\nDone.",
                ),
                ReplyClosed,
            ],
        );

        // Unquoted invalid/placeholder `⟦doc⟧` or `⟦doc <target> …⟧` stays literal prose.
        assert_however_cut(
            "⟦doc after:#61 final⟧Never emit bare ⟦doc⟧ or ⟦doc <target> …⟧.⟦/doc⟧",
            &[
                opened(outer_after),
                reply("Never emit bare ⟦doc⟧ or ⟦doc <target> …⟧."),
                ReplyClosed,
            ],
        );

        // `patch:` hunks may literally match/replace leaked `⟦doc …⟧` text without failing fast.
        let patch_body = "<<<\n⟦doc ask @Daniel header:\"x\"⟧old\n===\nfixed\n>>>";
        assert_however_cut(
            &format!("⟦doc patch:#63 final⟧{patch_body}⟦/doc⟧"),
            &[
                opened(SayAttrs {
                    patch: Some("#63".into()),
                    final_reply: true,
                    ..Default::default()
                }),
                reply(patch_body),
                ReplyClosed,
            ],
        );
    }
}
