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

use xmatrix_cli_channel::{MarkedQuestion, QuestionVerb};

const OPEN: &str = "⟦say";
const CLOSE: &str = "⟦/say⟧";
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
    /// `edit:<messageId>`: edit an existing message in place instead of appending.
    pub(crate) edit: Option<String>,
    /// A request card is opened once the entire question has been written.
    pub(crate) question: Option<Box<MarkedQuestion>>,
}

impl SayAttrs {
    pub(crate) fn streams_in(&self, channel_id: &str) -> bool {
        self.question.is_none()
            && self.edit.is_none()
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
    /// The text ended inside a reply: it was never closed.
    ReplyUnclosed,
    /// Text outside any reply, markers that are not replies included.
    LocalText(String),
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
    replying: bool,
    code: Code,
    /// Something other than indentation came on this line.
    past_line_start: bool,
    /// Spaces since the line began, while nothing else has.
    indent: usize,
    /// The end of the text so far that the next chunk decides.
    held: String,
}

enum Scan {
    /// The rest may still become a marker or a longer fence.
    Hold,
    Text(usize),
    Open(SayAttrs, usize),
    Close(usize),
}

enum OpenMarker {
    Whole(SayAttrs, usize),
    Partial,
    No,
}

impl SayParser {
    /// Take the next piece of text.
    pub(crate) fn push(self, chunk: &str) -> (Self, Vec<SayEvent>) {
        self.advance(chunk, false)
    }

    /// The text ended: what was held is text after all, and an open reply
    /// was never closed. The state returned is ready for the next text.
    pub(crate) fn finish(self) -> (Self, Vec<SayEvent>) {
        let (parser, mut events) = self.advance("", true);
        if parser.replying {
            events.push(SayEvent::ReplyUnclosed);
        }
        (Self::default(), events)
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
                Scan::Text(len) => {
                    push_text(&mut events, self.replying, &rest[..len]);
                    at += len;
                }
                Scan::Open(attrs, len) => {
                    self.replying = true;
                    events.push(SayEvent::ReplyOpened(attrs));
                    at += len;
                }
                Scan::Close(len) => {
                    self.replying = false;
                    events.push(SayEvent::ReplyClosed);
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
            '`' | '~' => {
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
                if self.replying {
                    if rest.starts_with(CLOSE) {
                        return Scan::Close(CLOSE.len());
                    }
                    if !ended && CLOSE.starts_with(rest) {
                        return Scan::Hold;
                    }
                } else {
                    match open_marker(rest) {
                        OpenMarker::Whole(attrs, len) => return Scan::Open(attrs, len),
                        OpenMarker::Partial if !ended => return Scan::Hold,
                        OpenMarker::Partial | OpenMarker::No => {}
                    }
                }
                self.past_line_start = true;
                Scan::Text(MARK_START.len_utf8())
            }
            ' ' if !self.past_line_start => {
                self.indent += 1;
                self.past_line_start = self.indent > MAX_FENCE_INDENT;
                Scan::Text(1)
            }
            _ => {
                self.past_line_start = true;
                let plain = rest[first.len_utf8()..]
                    .find(['\n', '`', '~', MARK_START])
                    .unwrap_or(rest.len() - first.len_utf8());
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

fn push_text(events: &mut Vec<SayEvent>, replying: bool, text: &str) {
    match (events.last_mut(), replying) {
        (Some(SayEvent::ReplyText(last)), true) | (Some(SayEvent::LocalText(last)), false) => {
            last.push_str(text)
        }
        (_, true) => events.push(SayEvent::ReplyText(text.to_string())),
        (_, false) => events.push(SayEvent::LocalText(text.to_string())),
    }
}

/// Whether `rest`, which begins with `⟦`, begins with an opening marker.
fn open_marker(rest: &str) -> OpenMarker {
    if rest.len() < OPEN.len() {
        return if OPEN.starts_with(rest) {
            OpenMarker::Partial
        } else {
            OpenMarker::No
        };
    }
    let Some(after) = rest.strip_prefix(OPEN) else {
        return OpenMarker::No;
    };
    match after.find(MARK_END) {
        Some(end) if end <= MAX_OPEN_REST => match say_attrs(&after[..end]) {
            Some(attrs) => OpenMarker::Whole(attrs, OPEN.len() + end + MARK_END.len_utf8()),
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

/// The attributes between `⟦say` and `⟧`, or `None` when that is not what
/// an opening marker holds: the text is then no marker at all.
fn say_attrs(inner: &str) -> Option<SayAttrs> {
    if !(inner.is_empty() || inner.starts_with([' ', '\t'])) || inner.contains('\n') {
        return None;
    }
    let mut words = inner.split_ascii_whitespace();
    let verb = match words.next() {
        Some("ask") => Some(QuestionVerb::Ask),
        Some("confirm") => Some(QuestionVerb::Confirm),
        Some("choose") => Some(QuestionVerb::Choose),
        _ => None,
    };
    if let Some(verb) = verb {
        return Some(SayAttrs {
            question: Some(Box::new(question_attrs(verb, words)?)),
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
            if attrs.reply_to.is_some() || !is_identifier(id, MAX_MESSAGE_ID) {
                return None;
            }
            attrs.reply_to = Some(id.to_string());
        } else if let Some(id) = word.strip_prefix("edit:") {
            if attrs.edit.is_some() || !is_identifier(id, MAX_MESSAGE_ID) {
                return None;
            }
            attrs.edit = Some(id.to_string());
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
    if attrs.edit.is_some()
        && (attrs.reply_to.is_some()
            || attrs.final_reply
            || attrs.launch
            || attrs.wait
            || !attrs.attachments.is_empty())
    {
        return None;
    }
    Some(attrs)
}

fn question_attrs<'a>(
    verb: QuestionVerb,
    mut words: impl Iterator<Item = &'a str>,
) -> Option<MarkedQuestion> {
    let who = words.next()?;
    if !who.starts_with('@') || who.len() == 1 {
        return None;
    }
    let mut attrs = MarkedQuestion {
        verb,
        who: who.to_string(),
        options: Vec::new(),
        by: None,
        otherwise: None,
    };
    for word in words {
        let (name, value) = word.split_once(':')?;
        if value.is_empty() {
            return None;
        }
        match name {
            "option" if verb == QuestionVerb::Choose => attrs.options.push(value.to_string()),
            "by" if attrs.by.is_none() => attrs.by = Some(value.to_string()),
            "otherwise" if verb != QuestionVerb::Ask && attrs.otherwise.is_none() => {
                attrs.otherwise = Some(value.to_string());
            }
            _ => return None,
        }
    }
    Some(attrs)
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

    /// The events of `chunks` and the text's end, adjacent text joined: how
    /// the text was cut never shows in them.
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
                (Some(ReplyText(text)), ReplyText(more))
                | (Some(LocalText(text)), LocalText(more)) => text.push_str(&more),
                (_, event) => joined.push(event),
            }
            joined
        })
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

    /// `text` parses to `expected` whole, a character at a time, and cut in
    /// two at every byte a chunk can end on.
    fn assert_however_cut(text: &str, expected: &[SayEvent]) {
        assert_eq!(parse(&[text]), expected, "in one piece");
        let characters: Vec<String> = text.chars().map(String::from).collect();
        let pieces: Vec<&str> = characters.iter().map(String::as_str).collect();
        assert_eq!(parse(&pieces), expected, "a character at a time");
        for at in (0..text.len()).filter(|&at| text.is_char_boundary(at)) {
            assert_eq!(
                parse(&[&text[..at], &text[at..]]),
                expected,
                "cut at byte {at}"
            );
        }
    }

    #[test]
    fn only_what_is_inside_the_marker_is_the_reply_however_the_text_is_cut() {
        assert_however_cut(
            "Looking at the logs.\n⟦say⟧The deploy failed on step 3.⟦/say⟧\nNow fixing it.",
            &[
                local("Looking at the logs.\n"),
                plain(),
                reply("The deploy failed on step 3."),
                ReplyClosed,
                local("\nNow fixing it."),
            ],
        );
        assert_eq!(
            parse(&["no markers", " at all"]),
            [local("no markers at all")]
        );
        assert!(parse(&[]).is_empty());
    }

    #[test]
    fn the_opening_marker_names_the_message_answered_and_the_final_reply() {
        let attrs = |reply_to: Option<&str>, final_reply| {
            ReplyOpened(SayAttrs {
                reply_to: reply_to.map(str::to_string),
                final_reply,
                ..SayAttrs::default()
            })
        };
        let id = "0b6f6d0e-2f0c-4e57-9d0a-5b8f3c1d2e4f";
        assert_however_cut(
            &format!("⟦say reply:{id}⟧yes⟦/say⟧"),
            &[attrs(Some(id), false), reply("yes"), ReplyClosed],
        );
        assert_however_cut(
            "⟦say final⟧done⟦/say⟧",
            &[attrs(None, true), reply("done"), ReplyClosed],
        );
        for both in [
            format!("⟦say reply:{id} final⟧ok⟦/say⟧"),
            format!("⟦say  final\treply:{id} ⟧ok⟦/say⟧"),
        ] {
            assert_however_cut(&both, &[attrs(Some(id), true), reply("ok"), ReplyClosed]);
        }
    }

    #[test]
    fn the_opening_marker_parses_launch_wait_channel_edit_and_attachments() {
        let channel = "d2efd7ec-f81b-21e8-0d96-169886005dad";
        let expected = ReplyOpened(SayAttrs {
            reply_to: Some("m-1".into()),
            final_reply: true,
            launch: true,
            wait: true,
            channel: Some(channel.into()),
            attachments: vec![
                "/tmp/report.png".into(),
                "/tmp/my dir/screen \"1\".png".into(),
                r"C:\Users\alice\shot.png".into(),
            ],
            ..SayAttrs::default()
        });
        assert_however_cut(
            &format!(
                r#"⟦say launch wait channel:{channel} attach:/tmp/report.png reply:m-1 attach:"/tmp/my dir/screen \"1\".png" final attach:"C:\Users\alice\shot.png"⟧@codex:1 look⟦/say⟧"#
            ),
            &[expected, reply("@codex:1 look"), ReplyClosed],
        );
        assert_however_cut(
            r#"⟦say attach:"/tmp/a\\b.txt"⟧hi⟦/say⟧"#,
            &[
                ReplyOpened(SayAttrs {
                    attachments: vec![r"/tmp/a\b.txt".into()],
                    ..SayAttrs::default()
                }),
                reply("hi"),
                ReplyClosed,
            ],
        );
        assert_however_cut(
            &format!("⟦say edit:m-42 channel:{channel}⟧updated status⟦/say⟧"),
            &[
                ReplyOpened(SayAttrs {
                    edit: Some("m-42".into()),
                    channel: Some(channel.into()),
                    ..SayAttrs::default()
                }),
                reply("updated status"),
                ReplyClosed,
            ],
        );
    }

    #[test]
    fn question_markers_parse_ask_confirm_and_choose_headers() {
        assert_however_cut(
            "⟦say ask @Daniel by:4h⟧Which account?⟦/say⟧",
            &[
                ReplyOpened(SayAttrs {
                    question: Some(Box::new(MarkedQuestion {
                        verb: QuestionVerb::Ask,
                        who: "@Daniel".into(),
                        options: Vec::new(),
                        by: Some("4h".into()),
                        otherwise: None,
                    })),
                    ..SayAttrs::default()
                }),
                reply("Which account?"),
                ReplyClosed,
            ],
        );
        assert_however_cut(
            "⟦say confirm @Daniel by:2026-11-20T09:00Z otherwise:No⟧Deploy now?⟦/say⟧",
            &[
                ReplyOpened(SayAttrs {
                    question: Some(Box::new(MarkedQuestion {
                        verb: QuestionVerb::Confirm,
                        who: "@Daniel".into(),
                        options: Vec::new(),
                        by: Some("2026-11-20T09:00Z".into()),
                        otherwise: Some("No".into()),
                    })),
                    ..SayAttrs::default()
                }),
                reply("Deploy now?"),
                ReplyClosed,
            ],
        );
        assert_however_cut(
            "⟦say choose @Daniel option:Approve option:Decline by:2h otherwise:Decline⟧Ship?⟦/say⟧",
            &[
                ReplyOpened(SayAttrs {
                    question: Some(Box::new(MarkedQuestion {
                        verb: QuestionVerb::Choose,
                        who: "@Daniel".into(),
                        options: vec!["Approve".into(), "Decline".into()],
                        by: Some("2h".into()),
                        otherwise: Some("Decline".into()),
                    })),
                    ..SayAttrs::default()
                }),
                reply("Ship?"),
                ReplyClosed,
            ],
        );
    }

    #[test]
    fn several_replies_follow_one_another() {
        assert_however_cut(
            "⟦say⟧one⟦/say⟧ then ⟦say final⟧two⟦/say⟧",
            &[
                plain(),
                reply("one"),
                ReplyClosed,
                local(" then "),
                ReplyOpened(SayAttrs {
                    final_reply: true,
                    ..SayAttrs::default()
                }),
                reply("two"),
                ReplyClosed,
            ],
        );
    }

    #[test]
    fn a_reply_the_text_ends_inside_was_never_closed() {
        assert_however_cut(
            "⟦say⟧half a sentence ⟦/sa",
            &[plain(), reply("half a sentence ⟦/sa"), ReplyUnclosed],
        );
        assert_however_cut("⟦say⟧", &[plain(), ReplyUnclosed]);
        // An opening marker that never became whole is text.
        assert_however_cut("so ⟦say reply:m-1", &[local("so ⟦say reply:m-1")]);
    }

    #[test]
    fn a_new_text_starts_outside_any_reply() {
        let (parser, _) = SayParser::default().push("⟦say⟧unfinished `code");
        assert!(parser.replying);
        let (parser, events) = parser.finish();
        assert_eq!(events, [ReplyUnclosed]);
        assert!(!parser.replying);
        let (_, events) = parser.push("⟦say⟧next⟦/say⟧");
        assert_eq!(events, [plain(), reply("next"), ReplyClosed]);
    }

    #[test]
    fn other_markers_and_malformed_ones_are_text() {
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
            "⟦say edit:m-1 final⟧ hello",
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
            "⟦say ⟦say⟧",
            "a closing ⟦/say⟧ with nothing open",
            "⟦ say⟧ and ⟦Say⟧",
        ] {
            let events = parse(&[text]);
            if text == "⟦say ⟦say⟧" {
                // The first is no marker; the second is one, left open.
                assert_eq!(events, [local("⟦say "), plain(), ReplyUnclosed]);
            } else {
                assert_however_cut(text, &[local(text)]);
            }
        }
        let too_many_attachments = format!(
            "⟦say {}⟧ hello",
            (0..=MAX_ATTACHMENTS)
                .map(|i| format!("attach:/tmp/{i}.png"))
                .collect::<Vec<_>>()
                .join(" ")
        );
        for over_limit in [
            format!("⟦say reply:{}⟧ hello", "a".repeat(MAX_MESSAGE_ID + 1)),
            format!("⟦say channel:{}⟧ hello", "c".repeat(MAX_CHANNEL_ID + 1)),
            format!("⟦say attach:/{}⟧ hello", "p".repeat(MAX_ATTACHMENT_PATH)),
            too_many_attachments,
            format!("⟦say {}⟧ hello", " ".repeat(MAX_OPEN_REST + 1)),
        ] {
            assert_however_cut(&over_limit, &[local(&over_limit)]);
        }
        let endless = format!("⟦say {}", "final ".repeat(400));
        assert_eq!(
            parse(&[&endless, "more"]),
            [local(&format!("{endless}more"))]
        );
    }

    #[test]
    fn markers_inside_a_reply_other_than_its_close_are_part_of_it() {
        assert_however_cut(
            "⟦say⟧see ⟦say⟧ and ⟦write page:x⟧ ⟦/write⟧⟦/say⟧",
            &[
                plain(),
                reply("see ⟦say⟧ and ⟦write page:x⟧ ⟦/write⟧"),
                ReplyClosed,
            ],
        );
    }

    #[test]
    fn a_marker_in_inline_code_does_not_reply() {
        let text = "Write `⟦say⟧ text ⟦/say⟧` or ``⟦say final⟧ ` ⟦/say⟧`` to reply.";
        assert_however_cut(text, &[local(text)]);
        // Inline code ends with its line, so a stray backtick hides no later reply.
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
            "`code` ⟦say⟧after code⟦/say⟧",
            &[local("`code` "), plain(), reply("after code"), ReplyClosed],
        );
    }

    #[test]
    fn a_marker_in_a_fenced_code_block_does_not_reply() {
        for fence in ["```", "~~~", "````", "   ```"] {
            let block = format!("Example:\n{fence}text\n⟦say⟧ hello ⟦/say⟧\n`` ` ~~\n{fence}\n");
            assert_however_cut(
                &format!("{block}⟦say⟧real⟦/say⟧"),
                &[local(&block), plain(), reply("real"), ReplyClosed],
            );
        }
        // A shorter run, or one of the other mark, does not close the block.
        let open = "````\n```\n~~~~\n⟦say⟧ still code ⟦/say⟧";
        assert_however_cut(open, &[local(open)]);
        // Four spaces in, or after other words, it is no fence.
        assert_however_cut(
            "    ```\n⟦say⟧a⟦/say⟧",
            &[local("    ```\n"), plain(), reply("a"), ReplyClosed],
        );
        assert_however_cut(
            "x ~~~\n⟦say⟧b⟦/say⟧",
            &[local("x ~~~\n"), plain(), reply("b"), ReplyClosed],
        );
    }

    #[test]
    fn code_inside_a_reply_does_not_close_it() {
        assert_however_cut(
            "⟦say⟧Close with `⟦/say⟧`:\n```\n⟦/say⟧\n```\nlike so.⟦/say⟧ bye",
            &[
                plain(),
                reply("Close with `⟦/say⟧`:\n```\n⟦/say⟧\n```\nlike so."),
                ReplyClosed,
                local(" bye"),
            ],
        );
    }

    #[test]
    fn text_that_cannot_be_a_marker_is_not_held_back() {
        let (parser, events) = SayParser::default().push("thinking ⟦sa");
        assert_eq!(events, [local("thinking ")]);
        let (parser, events) = parser.push("y⟧ hel");
        assert_eq!(events, [plain(), reply(" hel")]);
        let (parser, events) = parser.push("lo ⟦/");
        assert_eq!(events, [reply("lo ")]);
        let (parser, events) = parser.push("say⟧ and ⟦x");
        assert_eq!(events, [ReplyClosed, local(" and ⟦x")]);
        let (_, events) = parser.push("``");
        assert!(events.is_empty(), "a run of backticks waits for its end");
    }
}
