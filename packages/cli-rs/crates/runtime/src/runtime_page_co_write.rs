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
            let _ = events.send(AgentInstanceConnectionEvent::PageCoWrite(
                PageCoWriteEvent::Outcome {
                    channel_id: self.channel_id.clone(),
                    prompt: format!(
                        "[Page write] Not all you wrote into page:{} reached it: {}.",
                        self.page.1,
                        refused_images_note(written.refused())
                    ),
                },
            ));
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
                                                let _ = events.send(AgentInstanceConnectionEvent::PageCoWrite(PageCoWriteEvent::Outcome {
                                                    channel_id: channel_id.clone(), prompt: "The Page did not provide an acknowledged output binding; this co-writing request was not submitted.".into(),
                                                }));
                                                break;
                                            }
                                            if let Some(bridge) = bridges().get_mut(&channel_id) {
                                                if bridge.hub_initial && initial != bridge.initial_input.is_some() {
                                                    let _ = events.send(AgentInstanceConnectionEvent::PageCoWrite(PageCoWriteEvent::Outcome {
                                                        channel_id: channel_id.clone(), prompt: "The Page did not confirm the complete initial input; this request was not submitted.".into(),
                                                    }));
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

    fn bridge_for_test(channel_id: &str, with_initial: bool) -> mpsc::UnboundedReceiver<Out> {
        let (outgoing, frames) = mpsc::unbounded_channel();
        let (stop, _) = watch::channel(false);
        let (initial_tx, initial_rx) = if with_initial {
            let (tx, rx) = oneshot::channel();
            (Some(tx), Some(rx))
        } else {
            (None, None)
        };
        bridges().insert(
            channel_id.to_string(),
            Bridge {
                channel_id: channel_id.to_string(),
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
        frames
    }

    fn body(out: Out) -> serde_json::Value {
        match out {
            Out::Started { turn } => json!({ "type": "started", "turn": turn }),
            Out::Text { turn, text } => json!({ "type": "delta", "turn": turn, "text": text }),
            Out::Done { turn, failed } => {
                json!({ "type": if failed { "failed" } else { "done" }, "turn": turn })
            }
        }
    }

    fn drain_sent(frames: &mut mpsc::UnboundedReceiver<Out>) -> Vec<serde_json::Value> {
        std::iter::from_fn(|| frames.try_recv().ok())
            .map(body)
            .collect()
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
        let ch = "acknowledged-page-answer";
        let mut legacy = bridge_for_test(ch, false);
        {
            let mut all = bridges();
            let b = all.get_mut(ch).unwrap();
            b.hub_output = true;
            b.output_session = Some("socket-one".into());
        }
        turn_queued(ch, 42);
        observe_trace(ch, "turn_started", &json!({}));
        assert_eq!(
            output_target(ch),
            Some(OutputTarget {
                page: "page".into(),
                session: "socket-one".into(),
                turn: 42
            })
        );
        observe_trace(ch, "assistant_delta", &json!({ "delta": "⟦pass⟧" }));
        observe_trace(ch, "turn_completed", &json!({}));
        assert_eq!(
            drain_sent(&mut legacy),
            [json!({ "type": "started", "turn": 42 })]
        );
        assert!(output_target(ch).is_none());
        turn_queued(ch, 43);
        set_outgoing(ch, None);
        observe_trace(ch, "turn_started", &json!({}));
        assert!(output_target(ch).is_none());
        bridges().remove(ch);

        // 2. Queued turn streams deltas across continuations; text outside turn is dropped.
        let ch = "c-co-write-stream";
        let mut frames = bridge_for_test(ch, false);
        observe_trace(ch, "assistant_delta", &json!({ "delta": "earlier" }));
        turn_queued(ch, 3);
        observe_trace(ch, "turn_started", &json!({ "input": "…" }));
        observe_trace(ch, "assistant_delta", &json!({ "delta": "⟦after \"x\"⟧" }));
        observe_trace(ch, "turn_started", &json!({ "continued": true }));
        observe_trace(ch, "assistant_delta", &json!({ "delta": "more" }));
        observe_trace(ch, "turn_completed", &json!({}));
        observe_trace(ch, "assistant_delta", &json!({ "delta": "after" }));
        assert_eq!(
            drain_sent(&mut frames),
            [
                json!({ "type": "started", "turn": 3 }),
                json!({ "type": "delta", "turn": 3, "text": "⟦after \"x\"⟧" }),
                json!({ "type": "delta", "turn": 3, "text": "more" }),
                json!({ "type": "done", "turn": 3 }),
            ]
        );
        bridges().remove(ch);

        // 3. Unended turn closes when next unrelated turn starts; interrupted/cancelled end immediately.
        let ch = "c-co-write-unended";
        let mut frames = bridge_for_test(ch, false);
        turn_queued(ch, 4);
        observe_trace(ch, "turn_started", &json!({}));
        observe_trace(ch, "turn_started", &json!({}));
        observe_trace(ch, "assistant_delta", &json!({ "delta": "chat reply" }));
        observe_trace(ch, "turn_failed", &json!({}));
        assert_eq!(
            drain_sent(&mut frames),
            [
                json!({ "type": "started", "turn": 4 }),
                json!({ "type": "done", "turn": 4 })
            ]
        );
        bridges().remove(ch);

        for (turn, phase) in [(5, "turn_interrupted"), (6, "turn_cancelled")] {
            let ch = format!("c-co-write-{phase}");
            let mut frames = bridge_for_test(&ch, false);
            turn_queued(&ch, turn);
            observe_trace(&ch, "turn_started", &json!({}));
            observe_trace(&ch, phase, &json!({}));
            assert_eq!(
                drain_sent(&mut frames),
                [
                    json!({ "type": "started", "turn": turn }),
                    json!({ "type": "done", "turn": turn })
                ]
            );
            bridges().remove(&ch);
        }

        // 4. Page events interrupt only turns answering the page.
        let ch = "c-co-write-other-work";
        let mut frames = bridge_for_test(ch, false);
        let asks = AgentInstanceConnectionEvent::PageCoWrite(PageCoWriteEvent::Turn {
            channel_id: ch.into(),
            turn: 7,
            prompt: "changed".into(),
        });
        let edited = AgentInstanceConnectionEvent::PageCoWrite(PageCoWriteEvent::Interrupt {
            channel_id: ch.into(),
            turn: 7,
        });
        observe_trace(ch, "turn_started", &json!({}));
        assert!(!crate::event_requests_active_turn_interrupt(
            &asks,
            Some(ch),
            None
        ));
        assert!(!crate::event_requests_active_turn_interrupt(
            &edited,
            Some(ch),
            None
        ));
        assert!(frames.try_recv().is_err());
        observe_trace(ch, "turn_completed", &json!({}));
        turn_queued(ch, 7);
        observe_trace(ch, "turn_started", &json!({}));
        assert_eq!(
            frames.try_recv().ok().map(body),
            Some(json!({ "type": "started", "turn": 7 }))
        );
        assert!(crate::event_requests_active_turn_interrupt(
            &asks,
            Some(ch),
            None
        ));
        assert!(crate::event_requests_active_turn_interrupt(
            &edited,
            Some(ch),
            None
        ));
        bridges().remove(ch);
    }

    #[test]
    fn initial_page_turn_composition_and_hub_complete_envelope() {
        let ch = "c-co-write-initial";
        let mut frames = bridge_for_test(ch, true);
        let (events, mut pending) = mpsc::unbounded_channel();
        assert!(deliver_event(
            &events,
            PageCoWriteEvent::Turn {
                channel_id: ch.into(),
                turn: 1,
                prompt: "[Live] Plan".into()
            }
        ));
        assert_eq!(
            initial_turn_for_test(ch).as_deref(),
            Some("@claude launch:force page:page\n\n[Live] Plan")
        );
        assert!(pending.try_recv().is_err());
        observe_trace(ch, "turn_started", &json!({}));
        observe_trace(ch, "assistant_delta", &json!({ "delta": "Next." }));
        observe_trace(ch, "turn_completed", &json!({}));
        assert_eq!(
            drain_sent(&mut frames),
            [
                json!({ "type": "started", "turn": 1 }),
                json!({ "type": "delta", "turn": 1, "text": "Next." }),
                json!({ "type": "done", "turn": 1 })
            ]
        );
        assert!(deliver_event(
            &events,
            PageCoWriteEvent::Turn {
                channel_id: ch.into(),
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
        bridges().remove(ch);

        let ch2 = "c-hub-complete-input";
        let _frames = bridge_for_test(ch2, true);
        {
            let mut all = bridges();
            let b = all.get_mut(ch2).unwrap();
            b.hub_initial = true;
            b.initial_composed = true;
        }
        let (events, mut pending) = mpsc::unbounded_channel();
        deliver_event(
            &events,
            PageCoWriteEvent::Turn {
                channel_id: ch2.into(),
                turn: 8,
                prompt: "Hub envelope\n\nRequest".into(),
            },
        );
        assert_eq!(
            initial_turn_for_test(ch2).as_deref(),
            Some("Hub envelope\n\nRequest")
        );
        assert!(pending.try_recv().is_err());
        assert_eq!(bridges().get(ch2).unwrap().queued, Some(8));
        bridges().remove(ch2);
    }

    #[tokio::test(start_paused = true)]
    async fn slow_hub_and_late_initial_page_inputs() {
        let ch = "c-hub-slow-input";
        let _frames = bridge_for_test(ch, true);
        bridges().get_mut(ch).unwrap().hub_initial = true;
        let first = tokio::spawn(initial_prompt(ch));
        tokio::task::yield_now().await;
        tokio::time::advance(INITIAL_TURN_WAIT + Duration::from_secs(1)).await;
        assert!(!first.is_finished());
        bridges().get_mut(ch).unwrap().initial_composed = true;
        let (events, mut pending) = mpsc::unbounded_channel();
        deliver_event(
            &events,
            PageCoWriteEvent::Turn {
                channel_id: ch.into(),
                turn: 9,
                prompt: "Whole late input".into(),
            },
        );
        assert_eq!(
            first.await.unwrap().unwrap(),
            Some(InitialPageInput::Complete("Whole late input".into()))
        );
        assert!(pending.try_recv().is_err());
        bridges().remove(ch);

        let _frames = bridge_for_test(ch, true);
        bridges().get_mut(ch).unwrap().hub_initial = true;
        assert!(initial_prompt(ch).await.is_err());
        bridges().remove(ch);

        let ch2 = "c-co-write-late-initial";
        let _frames = bridge_for_test(ch2, true);
        assert!(initial_prompt(ch2).await.unwrap().is_none());
        assert!(deliver_event(
            &events,
            PageCoWriteEvent::Turn {
                channel_id: ch2.into(),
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
        bridges().remove(ch2);
    }
}
