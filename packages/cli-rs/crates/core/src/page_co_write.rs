//! Wire framing and paced outbox for live page co-writing (`lib0` varint + JSON).

use std::collections::{HashMap, HashSet, VecDeque};
use std::sync::{Arc, RwLock};
use std::time::{Duration, Instant};

use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use tokio_tungstenite::tungstenite::Message;
use tokio_tungstenite::tungstenite::http::HeaderValue;

use crate::error::{CliError, Result};
use crate::http;
use crate::hub_client::{HubClient, channel_path, enc, space_path};
use crate::websocket::{self, ClientWebSocket, domain_connection_url, http_base_url};

pub(crate) const PAGE_MESSAGE_CO_WRITE: u64 = 3;
pub const PAGE_SESSION_HEARTBEAT_PING: &str = "ping";
pub const INITIAL_INPUT_CAPABILITY: &str = "page_cowrite_input_v1";
const PAGE_DOCUMENT_FRAGMENT: &str = "prosemirror";
pub const PAGE_WRITE_OPEN: &str = "⟦write page:";
pub const PAGE_WRITE_CLOSE: &str = "⟦/write⟧";
const WRITE_OUTCOME_WAIT: Duration = Duration::from_secs(15);

pub fn page_write_target(raw: &str) -> Option<String> {
    let id = raw.trim().trim_matches(['"', '\'', '`']).trim();
    let groups: Vec<&str> = id.split('-').collect();
    let shaped = groups.len() == 5
        && groups
            .iter()
            .zip([8usize, 4, 4, 4, 12])
            .all(|(g, len)| g.len() == len && g.chars().all(|c| c.is_ascii_hexdigit()));
    shaped.then(|| id.to_ascii_lowercase())
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PageWritePart {
    Text(String),
    Write { page: String, body: String },
}

pub fn page_write_parts(text: &str) -> Vec<PageWritePart> {
    let (mut parts, mut plain, mut rest) = (Vec::new(), String::new(), text);
    while let Some(at) = rest.find(PAGE_WRITE_OPEN) {
        let after = &rest[at + PAGE_WRITE_OPEN.len()..];
        let Some((page, body)) = after.find('⟧').and_then(|end| {
            page_write_target(&after[..end]).map(|p| (p, &after[end + '⟧'.len_utf8()..]))
        }) else {
            plain.push_str(&rest[..at + PAGE_WRITE_OPEN.len()]);
            rest = after;
            continue;
        };
        plain.push_str(&rest[..at]);
        if !plain.is_empty() {
            parts.push(PageWritePart::Text(std::mem::take(&mut plain)));
        }
        let (inner, next) = body.find(PAGE_WRITE_CLOSE).map_or((body, ""), |c| {
            (&body[..c], &body[c + PAGE_WRITE_CLOSE.len()..])
        });
        parts.push(PageWritePart::Write {
            page,
            body: inner.to_string(),
        });
        rest = next;
    }
    plain.push_str(rest);
    if !plain.is_empty() {
        parts.push(PageWritePart::Text(plain));
    }
    parts
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PageCoWriteEvent {
    Turn {
        channel_id: String,
        turn: u64,
        prompt: String,
    },
    Interrupt {
        channel_id: String,
        turn: u64,
    },
    Outcome {
        channel_id: String,
        prompt: String,
    },
}

impl PageCoWriteEvent {
    pub fn channel_id(&self) -> &str {
        match self {
            Self::Turn { channel_id, .. }
            | Self::Interrupt { channel_id, .. }
            | Self::Outcome { channel_id, .. } => channel_id,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum PageCoWriteRequest {
    Turn {
        turn: u64,
        text: String,
        #[serde(default, rename = "outputSession")]
        output_session: Option<String>,
        #[serde(default)]
        initial: bool,
    },
    Interrupt {
        turn: u64,
    },
    Outcome {
        turn: u64,
        problems: Vec<String>,
    },
    Limited {
        turn: u64,
        at: usize,
        #[serde(rename = "retryAfterMs")]
        retry_after_ms: u64,
    },
}

pub fn decode_request(frame: &[u8]) -> Option<PageCoWriteRequest> {
    let (PAGE_MESSAGE_CO_WRITE, rest) = read_var_uint(frame)? else {
        return None;
    };
    let (length, rest) = read_var_uint(rest)?;
    serde_json::from_slice(rest.get(..usize::try_from(length).ok()?)?).ok()
}

pub fn write_frame(turn: u64, at_once: bool) -> Vec<u8> {
    frame(&if at_once {
        serde_json::json!({ "type": "write", "turn": turn, "atOnce": true })
    } else {
        serde_json::json!({ "type": "write", "turn": turn })
    })
}

pub fn started_frame(turn: u64) -> Vec<u8> {
    frame(&serde_json::json!({ "type": "started", "turn": turn }))
}

pub fn delta_frame(turn: u64, text: &str) -> Vec<u8> {
    frame(&serde_json::json!({ "type": "delta", "turn": turn, "text": text }))
}

pub fn done_frame(turn: u64, failed: bool) -> Vec<u8> {
    frame(&serde_json::json!({ "type": if failed { "failed" } else { "done" }, "turn": turn }))
}

pub const PAGE_WRITE_CHUNK_CHARS: usize = 10;
pub const PAGE_WRITE_CHARS_PER_SECOND: f64 = 20.0;
const PAGE_WRITE_KEPT_TURNS: usize = 8;

#[derive(Default)]
pub struct PageWriteOutbox {
    queue: VecDeque<Outgoing>,
    sent: HashMap<u64, Vec<char>>,
    order: VecDeque<u64>,
    ended: HashMap<u64, bool>,
    stopped: HashSet<u64>,
    next_at: Option<Instant>,
}

enum Outgoing {
    Frame(Vec<u8>),
    Text { turn: u64, text: Vec<char> },
    Done { turn: u64, failed: bool },
}

#[derive(Debug, PartialEq, Eq)]
pub enum PageWriteNext {
    Send(Vec<u8>),
    Wait(Instant),
    Idle,
}

impl PageWriteOutbox {
    pub fn frame(&mut self, frame: Vec<u8>) {
        self.queue.push_back(Outgoing::Frame(frame));
    }

    pub fn text(&mut self, turn: u64, text: &str) {
        if text.is_empty() || self.stopped.contains(&turn) {
            return;
        }
        if let Some(Outgoing::Text {
            turn: last,
            text: queued,
        }) = self.queue.back_mut()
            && *last == turn
        {
            queued.extend(text.chars());
            return;
        }
        self.keep(turn);
        self.queue.push_back(Outgoing::Text {
            turn,
            text: text.chars().collect(),
        });
    }

    pub fn done(&mut self, turn: u64, failed: bool) {
        self.keep(turn);
        self.queue.push_back(Outgoing::Done { turn, failed });
    }

    pub fn stop(&mut self, turn: u64) {
        self.stopped.insert(turn);
        self.queue
            .retain(|item| !matches!(item, Outgoing::Text { turn: of, .. } if *of == turn));
    }

    pub fn limited(&mut self, turn: u64, at: usize, retry_after: Duration, now: Instant) {
        if self.stopped.contains(&turn) {
            return;
        }
        let Some(sent) = self.sent.get_mut(&turn) else {
            return;
        };
        let again = if at < sent.len() {
            sent.split_off(at)
        } else {
            Vec::new()
        };
        let mut rest = VecDeque::new();
        let mut kept = VecDeque::with_capacity(self.queue.len());
        for item in self.queue.drain(..) {
            match item {
                Outgoing::Text { turn: of, .. } | Outgoing::Done { turn: of, .. } if of == turn => {
                    rest.push_back(item);
                }
                other => kept.push_back(other),
            }
        }
        self.queue = kept;
        if let Some(failed) = self.ended.remove(&turn) {
            rest.push_back(Outgoing::Done { turn, failed });
        }
        if !again.is_empty() {
            match rest.front_mut() {
                Some(Outgoing::Text { text, .. }) => {
                    let mut joined = again;
                    joined.append(text);
                    *text = joined;
                }
                _ => rest.push_front(Outgoing::Text { turn, text: again }),
            }
        }
        for item in rest.into_iter().rev() {
            self.queue.push_front(item);
        }
        let until = now + retry_after;
        self.next_at = Some(self.next_at.map_or(until, |t| t.max(until)));
    }

    pub fn is_empty(&self) -> bool {
        self.queue.is_empty()
    }

    pub fn next(&mut self, now: Instant) -> PageWriteNext {
        match self.queue.front_mut() {
            None => PageWriteNext::Idle,
            Some(Outgoing::Frame(_)) => match self.queue.pop_front() {
                Some(Outgoing::Frame(f)) => PageWriteNext::Send(f),
                _ => unreachable!(),
            },
            Some(Outgoing::Done { .. }) => match self.queue.pop_front() {
                Some(Outgoing::Done { turn, failed }) => {
                    self.ended.insert(turn, failed);
                    let at = self.sent.get(&turn).map_or(0, Vec::len);
                    PageWriteNext::Send(frame(&serde_json::json!({
                        "type": if failed { "failed" } else { "done" }, "turn": turn, "paced": { "at": at },
                    })))
                }
                _ => unreachable!(),
            },
            Some(Outgoing::Text { turn, text }) => {
                if let Some(at) = self.next_at
                    && now < at
                {
                    return PageWriteNext::Wait(at);
                }
                let turn = *turn;
                let size = chunk_len(text);
                let chunk: Vec<char> = text.drain(..size).collect();
                if text.is_empty() {
                    self.queue.pop_front();
                }
                let sent = self.sent.entry(turn).or_default();
                let at = sent.len();
                sent.extend(&chunk);
                let chunk: String = chunk.into_iter().collect();
                let cost = size.min(PAGE_WRITE_CHUNK_CHARS * 2) as f64;
                self.next_at =
                    Some(now + Duration::from_secs_f64(cost / PAGE_WRITE_CHARS_PER_SECOND));
                PageWriteNext::Send(frame(&serde_json::json!({
                    "type": "delta", "turn": turn, "text": chunk, "paced": { "at": at },
                })))
            }
        }
    }

    fn keep(&mut self, turn: u64) {
        if self.order.contains(&turn) {
            return;
        }
        self.order.push_back(turn);
        while self.order.len() > PAGE_WRITE_KEPT_TURNS {
            if let Some(old) = self.order.pop_front() {
                self.sent.remove(&old);
                self.ended.remove(&old);
                self.stopped.remove(&old);
            }
        }
    }
}

pub async fn send_due<S>(
    outbox: &mut PageWriteOutbox,
    sink: &mut S,
) -> std::result::Result<Option<Instant>, S::Error>
where
    S: futures_util::Sink<Message> + Unpin,
{
    loop {
        match outbox.next(Instant::now()) {
            PageWriteNext::Send(frame) => sink.send(Message::Binary(frame.into())).await?,
            PageWriteNext::Wait(at) => return Ok(Some(at)),
            PageWriteNext::Idle => return Ok(None),
        }
    }
}

fn chunk_len(text: &[char]) -> usize {
    if text.starts_with(&['!', '[']) {
        let (mut depth, mut in_target) = (0usize, false);
        for (index, &ch) in text.iter().enumerate().skip(2) {
            match (in_target, ch) {
                (false, ']') if text.get(index + 1) == Some(&'(') => in_target = true,
                (true, '(') => depth += 1,
                (true, ')') if depth <= 1 => return index + 1,
                (true, ')') => depth -= 1,
                _ => {}
            }
        }
    }
    let limit = text.len().min(PAGE_WRITE_CHUNK_CHARS);
    (1..limit)
        .find(|&i| text[i] == '!' && text.get(i + 1) == Some(&'['))
        .unwrap_or(limit)
}

fn frame(reply: &serde_json::Value) -> Vec<u8> {
    let body = reply.to_string();
    let mut out = Vec::with_capacity(body.len() + 6);
    write_var_uint(&mut out, PAGE_MESSAGE_CO_WRITE);
    write_var_uint(&mut out, body.len() as u64);
    out.extend_from_slice(body.as_bytes());
    out
}

fn read_var_uint(bytes: &[u8]) -> Option<(u64, &[u8])> {
    let mut value = 0u64;
    for (index, byte) in bytes.iter().enumerate().take(10) {
        value |= u64::from(byte & 0x7f) << (7 * index);
        if byte & 0x80 == 0 {
            return Some((value, &bytes[index + 1..]));
        }
    }
    None
}

fn write_var_uint(out: &mut Vec<u8>, mut value: u64) {
    while value >= 0x80 {
        out.push((value as u8 & 0x7f) | 0x80);
        value >>= 7;
    }
    out.push(value as u8);
}

#[derive(Clone)]
pub struct PageCoWriteConnector {
    relay_url: String,
    token: Arc<RwLock<String>>,
}

wire_struct! {
    struct LiveTicket {
        protocol: String,
        socket_path: String,
    }
    struct PageSpace {
        space_id: String,
    }
}

impl PageCoWriteConnector {
    pub fn new(relay_url: String, token: Arc<RwLock<String>>) -> Self {
        Self { relay_url, token }
    }

    fn token(&self) -> Result<String> {
        self.token
            .read()
            .map(|t| t.clone())
            .map_err(|_| CliError::Relay("Auth token state poisoned".into()))
    }

    pub fn current_token(&self) -> Option<String> {
        self.token.read().ok().map(|g| g.clone())
    }

    pub async fn assistant_output(
        &self,
        channel_id: &str,
        output: &crate::page_assistant_output::AssistantOutput,
    ) -> Result<crate::page_assistant_output::AssistantOutputAck> {
        let (base, token) = (http_base_url(&self.relay_url), self.token()?);
        HubClient::new(&base, &token)
            .post(
                &channel_path(channel_id, "/page-output"),
                Some(serde_json::to_value(output)?),
            )
            .await
    }

    pub async fn page_space(&self, channel_id: &str) -> Result<String> {
        let (base, token) = (http_base_url(&self.relay_url), self.token()?);
        let space: PageSpace = HubClient::new(&base, &token)
            .get(&channel_path(channel_id, "/page-space"))
            .await?;
        Ok(space.space_id)
    }

    pub async fn connect(
        &self,
        space_id: &str,
        page_id: &str,
        streams: bool,
    ) -> Result<ClientWebSocket> {
        self.connect_inner(space_id, page_id, streams, false, None)
            .await
    }

    pub async fn connect_acknowledged(
        &self,
        space_id: &str,
        page_id: &str,
        initial_input: Option<&str>,
    ) -> Result<ClientWebSocket> {
        self.connect_inner(space_id, page_id, false, true, initial_input)
            .await
    }

    async fn connect_inner(
        &self,
        space_id: &str,
        page_id: &str,
        streams: bool,
        acknowledged: bool,
        initial_input: Option<&str>,
    ) -> Result<ClientWebSocket> {
        let (base, token) = (http_base_url(&self.relay_url), self.token()?);
        let mut body = serde_json::json!({ "document": PAGE_DOCUMENT_FRAGMENT, "coWrite": true });
        body[if streams { "stream" } else { "reportsStart" }] = true.into();
        if acknowledged {
            body["acknowledged"] = true.into();
        }
        if let Some(input) = initial_input {
            body["initialInput"] = input.into();
        }
        let route = space_path(space_id, &format!("/pages/{}/live", enc(page_id)));
        let ticket: LiveTicket = HubClient::new(&base, &token)
            .post(&route, Some(body))
            .await?;
        if !ticket.socket_path.starts_with("/ws/pages/") {
            return Err(CliError::Relay(
                "The page session named an unexpected socket".into(),
            ));
        }
        let socket = domain_connection_url(&self.relay_url, &ticket.socket_path);
        let mut request =
            http::websocket_request(&socket, http::process_client_component()).await?;
        request.headers_mut().insert(
            "sec-websocket-protocol",
            HeaderValue::from_str(&ticket.protocol)
                .map_err(|_| CliError::Relay("The page session ticket is not a header".into()))?,
        );
        websocket::connect(request).await
    }

    pub async fn write_once(
        &self,
        channel_id: &str,
        page: &str,
        body: &str,
    ) -> Result<Vec<String>> {
        let (body, refused) = crate::page_media::to_page(body, Default::default());
        let space = self.page_space(channel_id).await?;
        let (mut sink, mut stream) = self.connect(&space, page, true).await?.split();
        for f in [
            write_frame(1, true),
            delta_frame(1, &body),
            done_frame(1, false),
        ] {
            sink.send(Message::Binary(f.into()))
                .await
                .map_err(|e| CliError::Relay(format!("The page session closed: {e}")))?;
        }
        let outcome = tokio::time::timeout(WRITE_OUTCOME_WAIT, async {
            while let Some(frame) = stream.next().await {
                if let Ok(Message::Binary(data)) = frame
                    && let Some(PageCoWriteRequest::Outcome {
                        turn: 1,
                        mut problems,
                    }) = decode_request(&data)
                {
                    if !refused.is_empty() {
                        problems.push(format!(
                            "Not written: {}.",
                            crate::page_media::refused_images_note(&refused)
                        ));
                    }
                    return Ok(problems);
                }
            }
            Err(CliError::Relay(
                "The page session closed before saying what was written".into(),
            ))
        })
        .await;
        let _ = sink.close().await;
        outcome
            .map_err(|_| CliError::Relay("The page session did not say what was written".into()))?
    }
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};

    use super::*;
    use crate::test_support::SplitMix64;

    fn session_frame(json: &str) -> Vec<u8> {
        let mut out = Vec::new();
        write_var_uint(&mut out, PAGE_MESSAGE_CO_WRITE);
        write_var_uint(&mut out, json.len() as u64);
        out.extend_from_slice(json.as_bytes());
        out
    }

    fn body(frame: &[u8]) -> Value {
        let (kind, rest) = read_var_uint(frame).unwrap();
        assert_eq!(kind, PAGE_MESSAGE_CO_WRITE);
        let (len, rest) = read_var_uint(rest).unwrap();
        assert_eq!(len as usize, rest.len());
        serde_json::from_slice(rest).unwrap()
    }

    fn drain_all(outbox: &mut PageWriteOutbox, mut now: Instant) -> (Vec<Value>, Instant) {
        let mut sent = Vec::new();
        loop {
            match outbox.next(now) {
                PageWriteNext::Send(frame) => sent.push(body(&frame)),
                PageWriteNext::Wait(at) => now = at,
                PageWriteNext::Idle => return (sent, now),
            }
        }
    }

    #[test]
    fn request_decoding_frame_encoding_and_write_part_splitting() {
        let long = format!(
            r#"{{"type":"turn","turn":2,"text":"{}"}}"#,
            "页".repeat(100)
        );
        let mut cut = session_frame(r#"{"type":"interrupt","turn":2}"#);
        cut.truncate(cut.len() - 3);
        for (raw, expected) in [
            (
                session_frame(&long),
                Some(PageCoWriteRequest::Turn {
                    turn: 2,
                    text: "页".repeat(100),
                    output_session: None,
                    initial: false,
                }),
            ),
            (
                session_frame(r#"{"type":"interrupt","turn":2}"#),
                Some(PageCoWriteRequest::Interrupt { turn: 2 }),
            ),
            (
                session_frame(r#"{"type":"outcome","turn":3,"problems":["bad \"x\""]}"#),
                Some(PageCoWriteRequest::Outcome {
                    turn: 3,
                    problems: vec!["bad \"x\"".into()],
                }),
            ),
            (
                session_frame(r#"{"type":"limited","turn":4,"at":25,"retryAfterMs":250}"#),
                Some(PageCoWriteRequest::Limited {
                    turn: 4,
                    at: 25,
                    retry_after_ms: 250,
                }),
            ),
            (vec![0, 1, 2], None),
            (session_frame(r#"{"type":"other"}"#), None),
            (cut, None),
        ] {
            assert_eq!(decode_request(&raw), expected);
        }

        for (frame, expected) in [
            (
                delta_frame(7, "⟦after \"x\"⟧\nhi"),
                json!({"type":"delta","turn":7,"text":"⟦after \"x\"⟧\nhi"}),
            ),
            (started_frame(7), json!({"type":"started","turn":7})),
            (done_frame(7, true), json!({"type":"failed","turn":7})),
            (write_frame(8, false), json!({"type":"write","turn":8})),
            (
                write_frame(9, true),
                json!({"type":"write","turn":9,"atOnce":true}),
            ),
        ] {
            assert_eq!(body(&frame), expected);
        }

        let page = "3f2a9c1e-5b7d-4e8f-9a0b-1c2d3e4f5a6b";
        assert_eq!(
            page_write_parts(&format!(
                "Done.\n⟦write page:\"{page}\"⟧\n⟦after \"x\"⟧\nhi\n⟦/write⟧\nThanks"
            )),
            vec![
                PageWritePart::Text("Done.\n".into()),
                PageWritePart::Write {
                    page: page.into(),
                    body: "\n⟦after \"x\"⟧\nhi\n".into()
                },
                PageWritePart::Text("\nThanks".into()),
            ]
        );
        assert_eq!(
            page_write_parts(&format!("⟦write page:{page}⟧ to the end")),
            vec![PageWritePart::Write {
                page: page.into(),
                body: " to the end".into()
            }]
        );
        assert_eq!(
            page_write_parts("Use ⟦write page:<id>⟧ … ⟦/write⟧ in a reply."),
            vec![PageWritePart::Text(
                "Use ⟦write page:<id>⟧ … ⟦/write⟧ in a reply.".into()
            )]
        );
        assert_eq!(
            page_write_target(" 3F2A9C1E-5B7D-4E8F-9A0B-1C2D3E4F5A6B "),
            Some(page.into())
        );
        assert_eq!(page_write_target("page-1"), None);
    }

    #[test]
    fn outbox_pacing_rate_limit_retry_stop_and_images() {
        let start = Instant::now();
        let mut outbox = PageWriteOutbox::default();
        outbox.frame(write_frame(1, false));
        outbox.text(1, "⟦after \"x\"⟧\n");
        outbox.text(1, "会议马上开始，请大家准备好材料。");
        outbox.done(1, false);
        let PageWriteNext::Send(f1) = outbox.next(start) else {
            panic!()
        };
        let PageWriteNext::Send(f2) = outbox.next(start) else {
            panic!()
        };
        assert_eq!(body(&f1), json!({"type":"write","turn":1}));
        assert_eq!(
            body(&f2),
            json!({"type":"delta","turn":1,"text":"⟦after \"x\"","paced":{"at":0}})
        );
        assert_eq!(
            outbox.next(start),
            PageWriteNext::Wait(start + Duration::from_millis(500))
        );
        let (rest, end) = drain_all(&mut outbox, start);
        let words: String = rest
            .iter()
            .filter(|f| f["type"] == "delta")
            .map(|f| f["text"].as_str().unwrap())
            .collect();
        assert_eq!(words, "⟧\n会议马上开始，请大家准备好材料。");
        assert_eq!(
            rest.last().unwrap(),
            &json!({"type":"done","turn":1,"paced":{"at":28}})
        );
        assert_eq!(end, start + Duration::from_millis(1_000));

        let mut outbox = PageWriteOutbox::default();
        outbox.text(3, "One two three four five six");
        outbox.done(3, false);
        let (sent, now) = drain_all(&mut outbox, start);
        assert_eq!(sent.last().unwrap()["type"], "done");
        assert!(outbox.is_empty());
        outbox.limited(3, 10, Duration::from_millis(800), now);
        assert_eq!(
            outbox.next(now),
            PageWriteNext::Wait(now + Duration::from_millis(800))
        );
        let (again, _) = drain_all(&mut outbox, now + Duration::from_millis(800));
        assert_eq!(
            again,
            [
                json!({"type":"delta","turn":3,"text":"ree four f","paced":{"at":10}}),
                json!({"type":"delta","turn":3,"text":"ive six","paced":{"at":20}}),
                json!({"type":"done","turn":3,"paced":{"at":27}}),
            ]
        );

        let mut outbox = PageWriteOutbox::default();
        outbox.text(1, "Words the session stopped.");
        let _ = outbox.next(start);
        outbox.stop(1);
        outbox.text(1, " More.");
        assert!(outbox.is_empty());
        outbox.text(2, "See ![a chart](https://example.com/chart(1).png) here");
        let (sent, _) = drain_all(&mut outbox, start);
        let chunks: Vec<_> = sent.iter().map(|f| f["text"].as_str().unwrap()).collect();
        assert_eq!(
            chunks,
            [
                "See ",
                "![a chart](https://example.com/chart(1).png)",
                " here"
            ]
        );

        let mut rng = SplitMix64::new(0xC0_417E_0001);
        let alphabet = ['a', ' ', '页', '中', '\n', 'x', '!'];
        for turn in 1..=10 {
            let text: String = (0..1 + rng.range(45))
                .map(|_| alphabet[rng.range(alphabet.len())])
                .collect();
            let mut ob = PageWriteOutbox::default();
            ob.text(turn, &text);
            ob.done(turn, false);
            let (frames, _) = drain_all(&mut ob, start);
            let mut rebuilt = String::new();
            for f in &frames {
                if f["type"] == "delta" {
                    let s = f["text"].as_str().unwrap();
                    assert!(s.chars().count() <= PAGE_WRITE_CHUNK_CHARS);
                    rebuilt.push_str(s);
                }
            }
            assert_eq!(rebuilt, text);
            assert_eq!(frames.last().unwrap()["paced"]["at"], text.chars().count());
        }
    }
}
