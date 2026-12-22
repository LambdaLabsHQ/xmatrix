//! An Agent co-writing a page live, whatever its harness
//! (docs/design/pages-live-document.md §4.2).
//!
//! The Hub's `xmatrixPageCoWrite` instruction in a conversation starts a
//! bridge: this runtime joins the page's live session as its co-writer. Each
//! turn the session sends reaches the run loop as the harness's next input, a
//! resume of that conversation, so every backend runs it as it runs any turn.
//! The harness's text, which every backend already reports as `assistant_delta`
//! traces, streams back to the session with the turn's end. A new turn from the
//! session, or its interrupt, stops a turn still answering the page; any other
//! work it waits behind (see `event_requests_active_turn_interrupt_with_replay`).

use crate::MutexExt;
use crate::runtime_page_stream_write::tell;
use std::collections::HashMap;
use std::sync::{LazyLock, Mutex};
use std::time::Duration;

use colored::Colorize;
use futures_util::{SinkExt, StreamExt};
use tokio::sync::{mpsc, oneshot, watch};
use tokio_tungstenite::tungstenite::Message;
use xmatrix_cli_core::agent_instance_connection::{
    AgentInstanceConnectionClient, AgentInstanceConnectionEvent,
};
use xmatrix_cli_core::page_assistant_output::{COWRITE_CAPABILITY, OutputTarget};
use xmatrix_cli_core::page_co_write::{
    INITIAL_INPUT_CAPABILITY, PAGE_SESSION_HEARTBEAT_PING, PageCoWriteConnector, PageCoWriteEvent,
    PageCoWriteRequest, PageWriteOutbox, decode_request, send_due, started_frame,
};
use xmatrix_cli_core::page_media::{ToPage, refused_images_note};
use xmatrix_cli_core::protocol::ChannelPageCoWrite;

/// Kept below the idle limits between here and the session.
const HEARTBEAT: Duration = Duration::from_secs(25);
/// A broken page connection must not hold the launch message indefinitely.
const INITIAL_TURN_WAIT: Duration = Duration::from_secs(10);
/// Transport startup budget. Expiry must fail before any model submission.
const COMPLETE_INPUT_WAIT: Duration = Duration::from_secs(120);
/// Waits before joining again after the socket closed or could not open.
const REJOIN_DELAYS: [Duration; 5] = [
    Duration::from_secs(1),
    Duration::from_secs(2),
    Duration::from_secs(5),
    Duration::from_secs(10),
    Duration::from_secs(30),
];

/// What the bridge sends the session: that the harness started a turn, its
/// words for that turn, and its end. Words go at the rate the session takes an
/// Agent's words (`PageWriteOutbox`); `Started` goes immediately.
#[derive(Debug, PartialEq, Eq)]
enum Out {
    Started { turn: u64 },
    Text { turn: u64, text: String },
    Done { turn: u64, failed: bool },
}

/// One conversation co-writing one page.
struct Bridge {
    channel_id: String,
    page: (String, String),
    /// What goes to the session, while a socket is open.
    outgoing: Option<mpsc::UnboundedSender<Out>>,
    /// The session's turn the run loop took as its next input; the harness's
    /// next turn in this conversation answers it.
    queued: Option<u64>,
    /// The session's turn the harness is answering now.
    answering: Option<u64>,
    hub_output: bool,
    output_session: Option<String>,
    hub_initial: bool,
    initial_input: Option<String>,
    initial_composed: bool,
    /// The answer's images, each held until it is whole (`page_media`).
    images: ToPage,
    /// Where the Agent hears what of its answer did not reach the page.
    events: Option<mpsc::UnboundedSender<AgentInstanceConnectionEvent>>,
    /// A fresh co-writing launch answers the page in its first model turn,
    /// rather than running an ordinary invitation turn ahead of it.
    initial_tx: Option<oneshot::Sender<PageCoWriteEvent>>,
    initial_rx: Option<oneshot::Receiver<PageCoWriteEvent>>,
    stop: watch::Sender<bool>,
}

impl Bridge {
    fn send(&self, out: Out) {
        if let Some(outgoing) = &self.outgoing {
            let _ = outgoing.send(out);
        }
    }

    /// Ends the session's `turn` with the rest of the answer, and tells the
    /// Agent of any image of a local file left out of it.
    fn end(&mut self, turn: u64, failed: bool) {
        if self.hub_output {
            return;
        }
        let rest = self.images.finish();
        if !rest.is_empty() {
            self.send(Out::Text { turn, text: rest });
        }
        self.send(Out::Done { turn, failed });
        let written = std::mem::take(&mut self.images);
        if let Some(events) = &self.events
            && !written.refused().is_empty()
        {
            tell(
                events,
                &self.channel_id,
                format!(
                    "[Page write] Not all you wrote into page:{} reached it: {}.",
                    self.page.1,
                    refused_images_note(written.refused())
                ),
            );
        }
    }
}

static BRIDGES: LazyLock<Mutex<HashMap<String, Bridge>>> = LazyLock::new(Default::default);

fn bridges() -> std::sync::MutexGuard<'static, HashMap<String, Bridge>> {
    BRIDGES.lock_unpoisoned()
}

/// Starts or ends co-writing as the Hub's instruction in `channel_id` says.
pub(crate) fn follow(
    relay: &AgentInstanceConnectionClient,
    channel_id: &str,
    instruction: &ChannelPageCoWrite,
    initial: bool,
) {
    let page = (instruction.space_id.clone(), instruction.page_id.clone());
    let mut all = bridges();
    if let Some(bridge) = all.get(channel_id) {
        if instruction.active && bridge.page == page {
            return;
        }
        let _ = bridge.stop.send(true);
        all.remove(channel_id);
    }
    if !instruction.active {
        return;
    }
    let (stop, stopped) = watch::channel(false);
    let hub_output = relay.hub_accepts(COWRITE_CAPABILITY);
    let hub_initial = hub_output && relay.hub_accepts(INITIAL_INPUT_CAPABILITY);
    let initial_input = if initial && hub_initial {
        crate::runtime_resume_input::initial_runtime_message()
    } else {
        None
    };
    let (initial_tx, initial_rx) = if initial {
        let (tx, rx) = oneshot::channel();
        (Some(tx), Some(rx))
    } else {
        (None, None)
    };
    all.insert(
        channel_id.to_string(),
        Bridge {
            channel_id: channel_id.to_string(),
            page: page.clone(),
            outgoing: None,
            queued: None,
            answering: None,
            hub_output,
            output_session: None,
            hub_initial,
            initial_input,
            initial_composed: false,
            images: ToPage::default(),
            events: Some(relay.local_event_sender()),
            initial_tx,
            initial_rx,
            stop,
        },
    );
    tokio::spawn(run_bridge(
        relay.page_co_write_connector(),
        relay.local_event_sender(),
        channel_id.to_string(),
        page,
        hub_output,
        stopped,
    ));
}

#[derive(Debug, PartialEq, Eq)]
pub(crate) enum InitialPageInput {
    Legacy(String),
    Complete(String),
}

/// A bounded startup wait is not permission to submit an ordinary invitation
/// ahead of the Page. The negotiated Hub input is delivered once, even late.
pub(crate) async fn initial_prompt(
    channel_id: &str,
) -> crate::error::Result<Option<InitialPageInput>> {
    let (initial, hub_initial) = {
        let mut all = bridges();
        let Some(bridge) = all.get_mut(channel_id) else {
            return Ok(None);
        };
        let Some(initial) = bridge.initial_rx.take() else {
            return Ok(None);
        };
        (initial, bridge.hub_initial)
    };
    let wait = if hub_initial {
        COMPLETE_INPUT_WAIT
    } else {
        INITIAL_TURN_WAIT
    };
    let Ok(Ok(PageCoWriteEvent::Turn {
        channel_id,
        turn,
        prompt,
    })) = tokio::time::timeout(wait, initial).await
    else {
        return if hub_initial {
            Err(crate::error::CliError::Launch("The complete Page input did not arrive before the connection closed or startup deadline; no model turn was submitted".into()))
        } else {
            Ok(None)
        };
    };
    if hub_initial
        && !bridges()
            .get(&channel_id)
            .is_some_and(|bridge| bridge.initial_composed)
    {
        return Err(crate::error::CliError::Launch(
            "The Page did not confirm its complete initial input; no model turn was submitted"
                .into(),
        ));
    }
    turn_queued(&channel_id, turn);
    Ok(Some(if hub_initial {
        InitialPageInput::Complete(prompt)
    } else {
        InitialPageInput::Legacy(prompt)
    }))
}

/// The reserved first page request goes to startup once; later requests and
/// a first request arriving after startup timed out use the ordinary run loop.
fn deliver_event(
    events: &mpsc::UnboundedSender<AgentInstanceConnectionEvent>,
    event: PageCoWriteEvent,
) -> bool {
    let initial = if matches!(event, PageCoWriteEvent::Turn { .. }) {
        bridges()
            .get_mut(event.channel_id())
            .and_then(|bridge| bridge.initial_tx.take())
    } else {
        None
    };
    let event = if let Some(initial) = initial {
        match initial.send(event) {
            Ok(()) => return true,
            Err(event) => event,
        }
    } else {
        event
    };
    events
        .send(AgentInstanceConnectionEvent::PageCoWrite(event))
        .is_ok()
}

/// Whether the harness in `channel_id` is answering the page's turn now: all
/// its text goes to that page.
pub(crate) fn answering(channel_id: &str) -> bool {
    bridges()
        .get(channel_id)
        .is_some_and(|bridge| bridge.answering.is_some())
}

pub(crate) fn output_target(channel_id: &str) -> Option<OutputTarget> {
    let all = bridges();
    let bridge = all.get(channel_id)?;
    if !bridge.hub_output {
        return None;
    }
    Some(OutputTarget {
        page: bridge.page.1.clone(),
        session: bridge.output_session.clone()?,
        turn: bridge.answering?,
    })
}

/// The run loop took the session's `turn` as its next input in `channel_id`.
pub(crate) fn turn_queued(channel_id: &str, turn: u64) {
    if let Some(bridge) = bridges().get_mut(channel_id) {
        bridge.queued = Some(turn);
    }
}

/// A trace this runtime publishes for a turn in `channel_id`: while the
/// conversation co-writes a page, the harness's text and the turn's end go to
/// the page's session as well.
pub(crate) fn observe_trace(channel_id: &str, phase: &str, payload: &serde_json::Value) {
    let mut all = bridges();
    let Some(bridge) = all.get_mut(channel_id) else {
        return;
    };
    match phase {
        // A harness that carries on with the same turn says so; that is not a new one.
        "turn_started"
            if payload.get("continued").and_then(|value| value.as_bool()) != Some(true) =>
        {
            if let Some(turn) = bridge.answering.take() {
                bridge.end(turn, false);
            }
            bridge.answering = bridge.queued.take();
            if let Some(turn) = bridge.answering {
                bridge.send(Out::Started { turn });
            }
        }
        "assistant_delta" if !bridge.hub_output => {
            if let (Some(turn), Some(text)) = (
                bridge.answering,
                payload.get("delta").and_then(|value| value.as_str()),
            ) && !text.is_empty()
            {
                let text = bridge.images.push(text);
                if !text.is_empty() {
                    bridge.send(Out::Text { turn, text });
                }
            }
        }
        // A turn stopped from the conversation (a chat message, a model switch) is cancelled; it ends the
        // page's turn there and then, or the page would wait on it and never ask the Agent again.
        "turn_completed" | "turn_failed" | "turn_interrupted" | "turn_cancelled" => {
            if let Some(turn) = bridge.answering.take() {
                bridge.end(turn, phase == "turn_failed");
            }
        }
        _ => {}
    }
}

async fn run_bridge(
    connector: PageCoWriteConnector,
    events: mpsc::UnboundedSender<AgentInstanceConnectionEvent>,
    channel_id: String,
    (space_id, page_id): (String, String),
    hub_output: bool,
    mut stopped: watch::Receiver<bool>,
) {
    let mut attempt = 0usize;
    while !*stopped.borrow() {
        let initial_input = bridges()
            .get(&channel_id)
            .and_then(|bridge| bridge.initial_input.clone());
        let connected = if hub_output {
            connector
                .connect_acknowledged(&space_id, &page_id, initial_input.as_deref())
                .await
        } else {
            connector.connect(&space_id, &page_id, false).await
        };
        match connected {
            Ok(socket) => {
                attempt = 0;
                let (mut sink, mut stream) = socket.split();
                let (outgoing, mut frames) = mpsc::unbounded_channel::<Out>();
                set_outgoing(&channel_id, Some(outgoing));
                let mut heartbeat = tokio::time::interval(HEARTBEAT);
                heartbeat.tick().await;
                let mut outbox = PageWriteOutbox::default();
                loop {
                    // Everything the rate lets go now goes, and the loop wakes when more may.
                    let Ok(due) = send_due(&mut outbox, &mut sink).await else {
                        break;
                    };
                    let due = due.map(tokio::time::Instant::from_std);
                    tokio::select! {
                        _ = stopped.changed() => {
                            let _ = sink.close().await;
                            break;
                        }
                        () = tokio::time::sleep_until(due.unwrap_or_else(tokio::time::Instant::now)), if due.is_some() => {}
                        Some(out) = frames.recv() => match out {
                            Out::Started { turn } => {
                                if sink.send(Message::Binary(started_frame(turn).into())).await.is_err() {
                                    break;
                                }
                            }
                            Out::Text { turn, text } => outbox.text(turn, &text),
                            Out::Done { turn, failed } => outbox.done(turn, failed),
                        },
                        _ = heartbeat.tick() => {
                            if sink.send(Message::Text(PAGE_SESSION_HEARTBEAT_PING.into())).await.is_err() {
                                break;
                            }
                        }
                        frame = stream.next() => match frame {
                            Some(Ok(Message::Binary(data))) => {
                                if let Some(request) = decode_request(&data) {
                                    let event = match request {
                                        PageCoWriteRequest::Turn { turn, text, output_session, initial } => {
                                            if hub_output && output_session.is_none() {
                                                tell(
                                                    &events,
                                                    &channel_id,
                                                    "The Page did not provide an acknowledged output binding; this co-writing request was not submitted.".into(),
                                                );
                                                break;
                                            }
                                            if let Some(bridge) = bridges().get_mut(&channel_id) {
                                                if bridge.hub_initial && initial != bridge.initial_input.is_some() {
                                                    tell(
                                                        &events,
                                                        &channel_id,
                                                        "The Page did not confirm the complete initial input; this request was not submitted.".into(),
                                                    );
                                                    break;
                                                }
                                                bridge.output_session = output_session;
                                                if initial {
                                                    bridge.initial_composed = true;
                                                    bridge.initial_input = None;
                                                }
                                            }
                                            PageCoWriteEvent::Turn { channel_id: channel_id.clone(), turn, prompt: text }
                                        },
                                        PageCoWriteRequest::Interrupt { turn } => {
                                            outbox.stop(turn);
                                            PageCoWriteEvent::Interrupt { channel_id: channel_id.clone(), turn }
                                        }
                                        PageCoWriteRequest::Limited { turn, at, retry_after_ms } => {
                                            outbox.limited(turn, at, Duration::from_millis(retry_after_ms), std::time::Instant::now());
                                            continue;
                                        }
                                        // Only a turn this side opened has an outcome, and the bridge opens none.
                                        PageCoWriteRequest::Outcome { .. } => continue,
                                    };
                                    if !deliver_event(&events, event) {
                                        return;
                                    }
                                }
                            }
                            // The page is gone, or this Run may no longer read it: co-writing ends.
                            Some(Ok(Message::Close(Some(close))))
                                if matches!(u16::from(close.code), 4003 | 4004) =>
                            {
                                set_outgoing(&channel_id, None);
                                bridges().remove(&channel_id);
                                return;
                            }
                            Some(Ok(Message::Close(_))) | Some(Err(_)) | None => break,
                            Some(Ok(_)) => {}
                        },
                    }
                }
                // What it was answering is lost with the socket; a new one starts afresh.
                set_outgoing(&channel_id, None);
            }
            Err(error) => {
                eprintln!(
                    "{} could not join page {page_id} to co-write it: {error}",
                    "⚠".yellow().bold()
                );
            }
        }
        if *stopped.borrow() {
            break;
        }
        let delay = REJOIN_DELAYS[attempt.min(REJOIN_DELAYS.len() - 1)];
        attempt += 1;
        tokio::select! {
            _ = stopped.changed() => {}
            _ = tokio::time::sleep(delay) => {}
        }
    }
}

fn set_outgoing(channel_id: &str, outgoing: Option<mpsc::UnboundedSender<Out>>) {
    if let Some(bridge) = bridges().get_mut(channel_id) {
        if outgoing.is_none() {
            bridge.queued = None;
            bridge.answering = None;
            bridge.output_session = None;
        }
        bridge.outgoing = outgoing;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    struct TestBridge {
        ch: String,
        frames: mpsc::UnboundedReceiver<Out>,
    }

    impl TestBridge {
        fn new(ch: &str, with_initial: bool) -> Self {
            let (outgoing, frames) = mpsc::unbounded_channel();
            let (stop, _) = watch::channel(false);
            let (initial_tx, initial_rx) = with_initial
                .then(oneshot::channel)
                .map_or((None, None), |(tx, rx)| (Some(tx), Some(rx)));
            bridges().insert(
                ch.to_string(),
                Bridge {
                    channel_id: ch.to_string(),
                    page: ("space".into(), "page".into()),
                    outgoing: Some(outgoing),
                    queued: None,
                    answering: None,
                    hub_output: false,
                    output_session: None,
                    hub_initial: false,
                    initial_input: None,
                    initial_composed: false,
                    images: ToPage::default(),
                    events: None,
                    initial_tx,
                    initial_rx,
                    stop,
                },
            );
            Self {
                ch: ch.to_string(),
                frames,
            }
        }

        fn config(&self, f: impl FnOnce(&mut Bridge)) {
            f(bridges().get_mut(&self.ch).unwrap());
        }

        fn observe(&self, phase: &str, payload: serde_json::Value) {
            observe_trace(&self.ch, phase, &payload);
        }

        fn drain(&mut self) -> Vec<Out> {
            std::iter::from_fn(|| self.frames.try_recv().ok()).collect()
        }
    }

    impl Drop for TestBridge {
        fn drop(&mut self) {
            bridges().remove(&self.ch);
        }
    }

    fn initial_turn_for_test(channel: &str) -> Option<String> {
        let _guard = xmatrix_test_support::EnvGuard::new()
            .set("XMATRIX_AUTO_JOIN_CHANNEL_ID", channel)
            .set("XMATRIX_INITIAL_MESSAGE", "@claude launch:force page:page")
            .remove("XMATRIX_RESUME_REQUESTED");
        tokio::runtime::Builder::new_current_thread()
            .enable_time()
            .build()
            .unwrap()
            .block_on(crate::runtime_resume_input::initial_runtime_turn())
            .unwrap()
    }

    #[test]
    fn acknowledged_output_streaming_unended_interrupted_and_interrupt_scoping() {
        // 1. Acknowledged hub output sends only `started` on legacy socket and clears on reconnect.
        let mut tb = TestBridge::new("acknowledged-page-answer", false);
        tb.config(|b| {
            b.hub_output = true;
            b.output_session = Some("socket-one".into());
        });
        turn_queued(&tb.ch, 42);
        tb.observe("turn_started", json!({}));
        assert_eq!(
            output_target(&tb.ch),
            Some(OutputTarget {
                page: "page".into(),
                session: "socket-one".into(),
                turn: 42
            })
        );
        tb.observe("assistant_delta", json!({ "delta": "⟦pass⟧" }));
        tb.observe("turn_completed", json!({}));
        assert_eq!(tb.drain(), [Out::Started { turn: 42 }]);
        assert!(output_target(&tb.ch).is_none());
        turn_queued(&tb.ch, 43);
        set_outgoing(&tb.ch, None);
        tb.observe("turn_started", json!({}));
        assert!(output_target(&tb.ch).is_none());

        // 2. Queued turn streams deltas across continuations; text outside turn is dropped.
        let mut tb = TestBridge::new("c-co-write-stream", false);
        tb.observe("assistant_delta", json!({ "delta": "earlier" }));
        turn_queued(&tb.ch, 3);
        tb.observe("turn_started", json!({ "input": "…" }));
        tb.observe("assistant_delta", json!({ "delta": "⟦after \"x\"⟧" }));
        tb.observe("turn_started", json!({ "continued": true }));
        tb.observe("assistant_delta", json!({ "delta": "more" }));
        tb.observe("turn_completed", json!({}));
        tb.observe("assistant_delta", json!({ "delta": "after" }));
        assert_eq!(
            tb.drain(),
            [
                Out::Started { turn: 3 },
                Out::Text {
                    turn: 3,
                    text: "⟦after \"x\"⟧".into()
                },
                Out::Text {
                    turn: 3,
                    text: "more".into()
                },
                Out::Done {
                    turn: 3,
                    failed: false
                },
            ]
        );

        // 3. Unended turn closes when next unrelated turn starts; interrupted/cancelled end immediately.
        let mut tb = TestBridge::new("c-co-write-unended", false);
        turn_queued(&tb.ch, 4);
        tb.observe("turn_started", json!({}));
        tb.observe("turn_started", json!({}));
        tb.observe("assistant_delta", json!({ "delta": "chat reply" }));
        tb.observe("turn_failed", json!({}));
        assert_eq!(
            tb.drain(),
            [
                Out::Started { turn: 4 },
                Out::Done {
                    turn: 4,
                    failed: false
                }
            ]
        );

        for (turn, phase) in [(5, "turn_interrupted"), (6, "turn_cancelled")] {
            let mut tb = TestBridge::new(&format!("c-co-write-{phase}"), false);
            turn_queued(&tb.ch, turn);
            tb.observe("turn_started", json!({}));
            tb.observe(phase, json!({}));
            assert_eq!(
                tb.drain(),
                [
                    Out::Started { turn },
                    Out::Done {
                        turn,
                        failed: false
                    }
                ]
            );
        }

        // 4. Page events interrupt only turns answering the page.
        let mut tb = TestBridge::new("c-co-write-other-work", false);
        let asks = AgentInstanceConnectionEvent::PageCoWrite(PageCoWriteEvent::Turn {
            channel_id: tb.ch.clone(),
            turn: 7,
            prompt: "changed".into(),
        });
        let edited = AgentInstanceConnectionEvent::PageCoWrite(PageCoWriteEvent::Interrupt {
            channel_id: tb.ch.clone(),
            turn: 7,
        });
        tb.observe("turn_started", json!({}));
        assert!(!crate::event_requests_active_turn_interrupt(
            &asks,
            Some(&tb.ch),
            None
        ));
        assert!(!crate::event_requests_active_turn_interrupt(
            &edited,
            Some(&tb.ch),
            None
        ));
        assert!(tb.drain().is_empty());
        tb.observe("turn_completed", json!({}));
        turn_queued(&tb.ch, 7);
        tb.observe("turn_started", json!({}));
        assert_eq!(tb.drain(), [Out::Started { turn: 7 }]);
        assert!(crate::event_requests_active_turn_interrupt(
            &asks,
            Some(&tb.ch),
            None
        ));
        assert!(crate::event_requests_active_turn_interrupt(
            &edited,
            Some(&tb.ch),
            None
        ));
    }

    #[test]
    fn initial_page_turn_composition_and_hub_complete_envelope() {
        let mut tb = TestBridge::new("c-co-write-initial", true);
        let (events, mut pending) = mpsc::unbounded_channel();
        assert!(deliver_event(
            &events,
            PageCoWriteEvent::Turn {
                channel_id: tb.ch.clone(),
                turn: 1,
                prompt: "[Live] Plan".into()
            }
        ));
        assert_eq!(
            initial_turn_for_test(&tb.ch).as_deref(),
            Some("@claude launch:force page:page\n\n[Live] Plan")
        );
        assert!(pending.try_recv().is_err());
        tb.observe("turn_started", json!({}));
        tb.observe("assistant_delta", json!({ "delta": "Next." }));
        tb.observe("turn_completed", json!({}));
        assert_eq!(
            tb.drain(),
            [
                Out::Started { turn: 1 },
                Out::Text {
                    turn: 1,
                    text: "Next.".into()
                },
                Out::Done {
                    turn: 1,
                    failed: false
                }
            ]
        );
        assert!(deliver_event(
            &events,
            PageCoWriteEvent::Turn {
                channel_id: tb.ch.clone(),
                turn: 2,
                prompt: "Paused.".into()
            }
        ));
        assert!(matches!(
            pending.try_recv(),
            Ok(AgentInstanceConnectionEvent::PageCoWrite(
                PageCoWriteEvent::Turn { turn: 2, .. }
            ))
        ));

        let tb2 = TestBridge::new("c-hub-complete-input", true);
        tb2.config(|b| {
            b.hub_initial = true;
            b.initial_composed = true;
        });
        let (events, mut pending) = mpsc::unbounded_channel();
        deliver_event(
            &events,
            PageCoWriteEvent::Turn {
                channel_id: tb2.ch.clone(),
                turn: 8,
                prompt: "Hub envelope\n\nRequest".into(),
            },
        );
        assert_eq!(
            initial_turn_for_test(&tb2.ch).as_deref(),
            Some("Hub envelope\n\nRequest")
        );
        assert!(pending.try_recv().is_err());
        assert_eq!(bridges().get(&tb2.ch).unwrap().queued, Some(8));
    }

    #[tokio::test(start_paused = true)]
    async fn slow_hub_and_late_initial_page_inputs() {
        {
            let tb = TestBridge::new("c-hub-slow-input", true);
            tb.config(|b| b.hub_initial = true);
            let first = tokio::spawn(initial_prompt("c-hub-slow-input"));
            tokio::task::yield_now().await;
            tokio::time::advance(INITIAL_TURN_WAIT + Duration::from_secs(1)).await;
            assert!(!first.is_finished());
            tb.config(|b| b.initial_composed = true);
            let (events, mut pending) = mpsc::unbounded_channel();
            deliver_event(
                &events,
                PageCoWriteEvent::Turn {
                    channel_id: tb.ch.clone(),
                    turn: 9,
                    prompt: "Whole late input".into(),
                },
            );
            assert_eq!(
                first.await.unwrap().unwrap(),
                Some(InitialPageInput::Complete("Whole late input".into()))
            );
            assert!(pending.try_recv().is_err());
        }

        let tb = TestBridge::new("c-hub-slow-input", true);
        tb.config(|b| b.hub_initial = true);
        assert!(initial_prompt(&tb.ch).await.is_err());
        drop(tb);

        let tb2 = TestBridge::new("c-co-write-late-initial", true);
        assert!(initial_prompt(&tb2.ch).await.unwrap().is_none());
        let (events, mut pending) = mpsc::unbounded_channel();
        assert!(deliver_event(
            &events,
            PageCoWriteEvent::Turn {
                channel_id: tb2.ch.clone(),
                turn: 3,
                prompt: "Later.".into()
            }
        ));
        assert!(matches!(
            pending.try_recv(),
            Ok(AgentInstanceConnectionEvent::PageCoWrite(
                PageCoWriteEvent::Turn { turn: 3, .. }
            ))
        ));
        assert!(initial_prompt("ordinary-chat").await.unwrap().is_none());
    }
}
