//! Finds the replies an Agent marks in its ordinary text: `⟦say⟧ … ⟦/say⟧`,
//! optionally `⟦say reply:<messageId>⟧` and `⟦say final⟧`. Only what is
//! inside is a Channel reply; everything else stays local to the Run.
//!
//! A pure state machine, `(state, chunk) -> (state, events)`, with no I/O:
//! the text arrives in pieces cut anywhere, so the end of a piece that may
//! still become a marker or a code fence is held until the next one decides.
//! A marker inside inline code or a fenced code block is text, so an Agent can
//! write about the syntax without replying.

const OPEN: &str = "⟦say";
const CLOSE: &str = "⟦/say⟧";
const MARK_START: char = '⟦';
const MARK_END: char = '⟧';
/// Longer than ` reply:<the longest message id> final` between `⟦say` and `⟧`.
const MAX_OPEN_REST: usize = 200;
/// A message id is this long at most (`validated_message_id` in the channel crate).
const MAX_MESSAGE_ID: usize = 160;
/// A code fence is indented by at most this many spaces.
const MAX_FENCE_INDENT: usize = 3;

/// What an opening marker says about its reply.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub(crate) struct SayAttrs {
    /// `reply:<messageId>`: the message this reply answers.
    pub(crate) reply_to: Option<String>,
    /// `final`: this reply ends the execution.
    pub(crate) final_reply: bool,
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
        Some(end) => match say_attrs(&after[..end]) {
            Some(attrs) => OpenMarker::Whole(attrs, OPEN.len() + end + MARK_END.len_utf8()),
            None => OpenMarker::No,
        },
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
    let mut attrs = SayAttrs::default();
    for word in inner.split_whitespace() {
        match word.strip_prefix("reply:") {
            Some(id) if attrs.reply_to.is_none() && is_message_id(id) => {
                attrs.reply_to = Some(id.to_string());
            }
            None if word == "final" && !attrs.final_reply => attrs.final_reply = true,
            _ => return None,
        }
    }
    Some(attrs)
}

fn is_message_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= MAX_MESSAGE_ID
        && id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || b"._:-".contains(&byte))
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
    fn several_replies_follow_one_another() {
        assert_however_cut(
            "⟦say⟧one⟦/say⟧ then ⟦say final⟧two⟦/say⟧",
            &[
                plain(),
                reply("one"),
                ReplyClosed,
                local(" then "),
                ReplyOpened(SayAttrs {
                    reply_to: None,
                    final_reply: true,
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
        let long = format!("⟦say reply:{}⟧ hello", "a".repeat(MAX_MESSAGE_ID + 1));
        assert_however_cut(&long, &[local(&long)]);
        let endless = format!("⟦say {}", "final ".repeat(60));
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
