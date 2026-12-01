//! Sends the replies an Agent marks in its text (`⟦say⟧ … ⟦/say⟧`) as
//! Channel messages, once each closes, watched or not.
//!
//! The message is the one `xmatrix send` would send from inside the Run
//! (`xmatrix_cli_channel::send_marked_reply`): mentions start no one unless
//! the marker carries `launch`, `channel:<id>` routes to another Channel, and
//! `attach:<path>` uploads local files. Replies go one at a time, in the order
//! they closed, and a turn's end waits for them ([`settle`]), as it would for
//! a send the Agent ran. What did not go through is never dropped silently:
//! watchers are told a local reply was given up, and the Agent hears why as
//! its conversation's next turn, the way it hears what did not reach a page.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, LazyLock, Mutex};
use std::time::Duration;

use tokio::sync::{mpsc, oneshot};
use xmatrix_cli_channel::{
    MarkedControl, MarkedReply, ReplyAuthor, edit_marked_reply, execute_marked_control,
    send_marked_question, send_marked_reply,
};
use xmatrix_cli_core::agent_instance_connection::AgentInstanceConnectionClient;
use xmatrix_cli_core::page_co_write::{PageWritePart, page_write_parts};
use xmatrix_cli_core::protocol::SerializedAgent;

use crate::runtime_live_output::{ClosedReply, ReplyEnd};
use crate::runtime_page_stream_write::{locked, tell};

/// Longer than a send waits for the Run's first presentation and its append.
const SETTLE_WITHIN: Duration = Duration::from_secs(45);
/// Bounded wait for the daemon auth refresh loop to rotate an expired Run token.
const AUTH_REFRESH_WAIT: Duration = Duration::from_secs(5);
const AUTH_REFRESH_POLL: Duration = Duration::from_millis(50);

struct Outgoing {
    relay: Arc<AgentInstanceConnectionClient>,
    agent: SerializedAgent,
    channel_id: String,
    reply: ClosedReply,
    /// The execution the reply ends, as it stood when the reply closed.
    final_for: Option<String>,
}

enum Job {
    Send(Box<Outgoing>),
    /// Answered once every reply queued before it was sent or refused.
    Settled(oneshot::Sender<()>),
}

static QUEUE: LazyLock<Mutex<Option<mpsc::UnboundedSender<Job>>>> = LazyLock::new(Default::default);
/// The Channel whose turn is running, and the execution a final reply in it
/// ends: what the turn's prompt names as its execution reference.
static FINAL_REFERENCE: LazyLock<Mutex<Option<(String, String)>>> = LazyLock::new(Default::default);

/// The Run's execution changed. `reference`: the Channel it answers, and its id.
pub(crate) fn set_final_reference(reference: Option<(String, String)>) {
    *locked(&FINAL_REFERENCE) = reference;
}

fn final_reference(channel_id: &str) -> Option<String> {
    locked(&FINAL_REFERENCE)
        .as_ref()
        .filter(|(channel, _)| channel == channel_id)
        .map(|(_, execution)| execution.clone())
}

#[derive(Default)]
struct Sent {
    replies: Vec<String>,
    questions: Vec<String>,
    controls: Vec<String>,
}

/// Actions that reached each Channel since its Agent was last given input.
static SENT: LazyLock<Mutex<HashMap<String, Sent>>> = LazyLock::new(Default::default);
/// A receipt names this many replies; an Agent that wrote more is told how many.
const RECEIPTS_SHOWN: usize = 10;
const RECEIPT_WORDS: usize = 60;

/// A reply was published as `message_id`: its Agent hears so with its next input.
fn excerpt(body: &str) -> String {
    let line = body.split_whitespace().collect::<Vec<_>>().join(" ");
    let words: String = line.chars().take(RECEIPT_WORDS).collect();
    let more = if line.chars().count() > RECEIPT_WORDS {
        "…"
    } else {
        ""
    };
    format!("{words}{more}")
}

fn sent(channel_id: &str, message_id: &str, body: &str) {
    locked(&SENT)
        .entry(channel_id.to_string())
        .or_default()
        .replies
        .push(format!("- {message_id}: {}", excerpt(body)));
}

fn asked(channel_id: &str, who: &str, body: &str) {
    locked(&SENT)
        .entry(channel_id.to_string())
        .or_default()
        .questions
        .push(format!("- {who}: {}", excerpt(body)));
}

fn controlled(channel_id: &str, summary: &str) {
    locked(&SENT)
        .entry(channel_id.to_string())
        .or_default()
        .controls
        .push(format!("- {}", excerpt(summary)));
}

/// What the Agent's next input in `channel_id` says of the replies it marked
/// since the last one: each that was published, by the id it has as a message.
/// An Agent's output is confirmed by its input, so a reply it wrote and does
/// not find here was not sent, however that came about.
pub(crate) fn take_receipts(channel_id: &str) -> Option<String> {
    let Sent {
        replies,
        questions,
        controls,
    } = locked(&SENT).remove(channel_id)?;
    let mut receipt = Vec::new();
    if !replies.is_empty() {
        let (earlier, shown) = receipt_lines(&replies);
        receipt.push(format!(
            "[Reply] Sent from your ⟦say⟧ blocks since your last input{earlier}, by message id:\n{shown}\nA reply you marked that is not listed was not sent: write it again."
        ));
    }
    if !questions.is_empty() {
        let (earlier, shown) = receipt_lines(&questions);
        receipt.push(format!(
            "[Question] Opened request cards from your marked questions since your last input{earlier}:\n{shown}\nThe answers come back in this Channel."
        ));
    }
    if !controls.is_empty() {
        let (earlier, shown) = receipt_lines(&controls);
        receipt.push(format!(
            "[Control] Executed marked control actions since your last input{earlier}:\n{shown}"
        ));
    }
    if receipt.is_empty() {
        return None;
    }
    Some(receipt.join("\n\n"))
}

fn receipt_lines(lines: &[String]) -> (String, String) {
    let earlier = lines.len().saturating_sub(RECEIPTS_SHOWN);
    let shown = lines[earlier..].join("\n");
    let earlier = if earlier > 0 {
        format!(" ({earlier} earlier ones too)")
    } else {
        String::new()
    };
    (earlier, shown)
}

fn enqueue(job: Job) {
    let mut queue = locked(&QUEUE);
    let job = match queue.as_ref() {
        Some(jobs) => match jobs.send(job) {
            Ok(()) => return,
            // The task that took the jobs is gone with its runtime.
            Err(unsent) => unsent.0,
        },
        None => job,
    };
    let (jobs, mut waiting) = mpsc::unbounded_channel();
    let _ = jobs.send(job);
    *queue = Some(jobs);
    tokio::spawn(async move {
        while let Some(job) = waiting.recv().await {
            match job {
                Job::Send(send) => deliver(*send).await,
                Job::Settled(done) => {
                    let _ = done.send(());
                }
            }
        }
    });
}

/// Marked replies in `channel_id` stopped being written. `tell_unclosed`:
/// whether the Agent hears of one its turn left open.
pub(crate) fn ended(
    relay: &Arc<AgentInstanceConnectionClient>,
    agent: &SerializedAgent,
    channel_id: &str,
    ends: Vec<ReplyEnd>,
    tell_unclosed: bool,
) {
    for end in ends {
        match end {
            ReplyEnd::Closed(reply) => {
                // A final reply ends the execution the turn's prompt named,
                // only when appending to the current Channel. A turn that was
                // given none has nothing to end: its reply is sent as an
                // ordinary one.
                let final_for = (reply.final_reply
                    && reply.edit.is_none()
                    && reply.targets_channel(channel_id))
                .then(|| final_reference(channel_id))
                .flatten();
                enqueue(Job::Send(Box::new(Outgoing {
                    relay: relay.clone(),
                    agent: agent.clone(),
                    channel_id: channel_id.to_string(),
                    reply,
                    final_for,
                })));
            }
            ReplyEnd::Empty => notify(
                relay,
                channel_id,
                "[Reply] Your ⟦say⟧ block was empty, so nothing was sent.".into(),
            ),
            ReplyEnd::Unclosed if tell_unclosed => notify(
                relay,
                channel_id,
                "[Reply] Your turn ended inside a ⟦say⟧ block that was never closed with ⟦/say⟧, so that reply was not sent. Write it again and close it.".into(),
            ),
            ReplyEnd::Unclosed => {}
        }
    }
}

/// Wait until the replies marked so far were sent or refused, so that what
/// follows a turn's end finds them in the Channel. Bounded: a send that
/// hangs does not hold the Run.
pub(crate) async fn settle() {
    if locked(&QUEUE).as_ref().is_none_or(|jobs| jobs.is_closed()) {
        return;
    }
    let (done, settled) = oneshot::channel();
    enqueue(Job::Settled(done));
    let _ = tokio::time::timeout(SETTLE_WITHIN, settled).await;
}

fn notify(relay: &AgentInstanceConnectionClient, channel_id: &str, prompt: String) {
    tell(&relay.local_event_sender(), channel_id, prompt);
}

fn is_auth_token_refusal(reason: &str) -> bool {
    let lower = reason.to_ascii_lowercase();
    lower.contains("invalid or expired auth token")
        || lower.contains("expired auth token")
        || lower.contains("401 unauthorized")
        || lower.contains("http 401")
}

async fn wait_for_refreshed_token(
    relay: &AgentInstanceConnectionClient,
    previous_token: &str,
    within: Duration,
) -> Option<(String, String)> {
    relay.request_auth_refresh();
    let deadline = tokio::time::Instant::now() + within;
    loop {
        if let Some((hub_url, token)) = relay.hub_http_credential()
            && token != previous_token
        {
            return Some((hub_url, token));
        }
        if tokio::time::Instant::now() >= deadline {
            return None;
        }
        tokio::time::sleep(AUTH_REFRESH_POLL).await;
    }
}

async fn with_auth_refresh_retry<T, F, Fut>(
    relay: &AgentInstanceConnectionClient,
    within: Duration,
    mut action: F,
) -> Result<T, String>
where
    F: FnMut(String, String) -> Fut,
    Fut: std::future::Future<Output = Result<T, String>>,
{
    let Some((hub_url, token)) = relay.hub_http_credential() else {
        return Err("this Run's credential is unavailable".into());
    };
    match action(hub_url, token.clone()).await {
        Err(reason) if is_auth_token_refusal(&reason) => {
            if let Some((fresh_hub_url, fresh_token)) =
                wait_for_refreshed_token(relay, &token, within).await
            {
                action(fresh_hub_url, fresh_token).await
            } else {
                Err(reason)
            }
        }
        other => other,
    }
}

async fn deliver(send: Outgoing) {
    let Outgoing {
        relay,
        agent,
        channel_id,
        reply,
        final_for,
    } = send;
    if let Some(control) = reply.control.as_deref() {
        match control {
            MarkedControl::Question(question) => {
                let result = with_auth_refresh_retry(&relay, AUTH_REFRESH_WAIT, |hub_url, token| {
                    let body = reply.body.clone();
                    async move { send_marked_question(&hub_url, &token, question, &body).await }
                })
                .await;
                match result {
                    Ok(()) => asked(&channel_id, &question.who, &reply.body),
                    Err(reason) => notify(
                        &relay,
                        &channel_id,
                        format!(
                            "[Question] Your card for {} was not confirmed: {reason}. Check `xmatrix requests` for an open request before asking again.",
                            question.who
                        ),
                    ),
                }
            }
            MarkedControl::GoalSet => {
                match crate::runtime_goal_inbox::enqueue_marked_goal_set(&reply.body) {
                    Ok(summary) => controlled(&channel_id, &summary),
                    Err(reason) => notify(
                        &relay,
                        &channel_id,
                        format!("[Control] Your goal set failed: {reason}."),
                    ),
                }
            }
            MarkedControl::GoalClear => {
                match crate::runtime_goal_inbox::enqueue_marked_goal_clear() {
                    Ok(summary) => controlled(&channel_id, &summary),
                    Err(reason) => notify(
                        &relay,
                        &channel_id,
                        format!("[Control] Your goal clear failed: {reason}."),
                    ),
                }
            }
            other => {
                let result = with_auth_refresh_retry(&relay, AUTH_REFRESH_WAIT, |hub_url, token| {
                    let author = ReplyAuthor {
                        agent_name: &agent.name,
                        agent_id: &agent.id,
                        instance_id: agent.instance_id.as_deref(),
                    };
                    let channel_id = &channel_id;
                    let body = &reply.body;
                    async move {
                        execute_marked_control(&hub_url, &token, channel_id, author, other, body)
                            .await
                    }
                })
                .await;
                match result {
                    Ok(summary) => controlled(&channel_id, &summary),
                    Err(reason) => notify(
                        &relay,
                        &channel_id,
                        format!("[Control] Your {} action failed: {reason}.", other.label()),
                    ),
                }
            }
        }
        return;
    }
    let local_streamed = reply.edit.is_none() && reply.targets_channel(&channel_id);
    let target_channel = reply.channel.as_deref().unwrap_or(&channel_id);
    let rendered_body = message_body(&reply.body);
    let delivered_id = reply.edit.as_deref().unwrap_or(&reply.reply.message_id);
    let attachment_paths: Vec<PathBuf> = reply.attachments.iter().map(PathBuf::from).collect();
    let sent = with_auth_refresh_retry(&relay, AUTH_REFRESH_WAIT, |hub_url, token| {
        let edit_id = reply.edit.as_deref();
        let rendered_body = &rendered_body;
        let attachment_paths = &attachment_paths;
        let reply = &reply;
        let agent = &agent;
        let final_for = final_for.as_deref();
        async move {
            if let Some(edit_id) = edit_id {
                edit_marked_reply(&hub_url, &token, target_channel, edit_id, rendered_body)
                    .await
                    .map(|()| None)
            } else {
                send_marked_reply(
                    &hub_url,
                    &token,
                    target_channel,
                    ReplyAuthor {
                        agent_name: &agent.name,
                        agent_id: &agent.id,
                        instance_id: agent.instance_id.as_deref(),
                    },
                    MarkedReply {
                        message_id: &reply.reply.message_id,
                        body: rendered_body,
                        reply_to: reply.reply.reply_to.as_deref(),
                        after: reply.after.as_deref(),
                        under: reply.under.as_deref(),
                        final_for,
                        launch: reply.launch,
                        wait: reply.wait,
                        attachments: attachment_paths,
                    },
                )
                .await
            }
        }
    })
    .await;
    match sent {
        Ok(notice) => {
            self::sent(&channel_id, delivered_id, &reply.body);
            if let Some(notice) = notice {
                notify(&relay, &channel_id, format!("[Reply] {notice}"));
            }
        }
        Err(reason) => {
            if local_streamed {
                crate::runtime_live_output::reply_abandoned(&relay, &channel_id, &reply.reply);
            }
            notify(&relay, &channel_id, refusal_prompt(delivered_id, &reason));
        }
    }
}

fn refusal_prompt(message_id: &str, reason: &str) -> String {
    format!(
        "[Reply] Your ⟦say⟧ reply (message {message_id}) did not go through: {reason}. It is not shown as sent. If it still applies, write the ⟦say⟧ block again."
    )
}

/// The reply as the message says it. What it wrote into a page went there as
/// it was written (`runtime_page_stream_write`), so the message notes where
/// instead of repeating the words, as a sent message does.
fn message_body(reply: &str) -> String {
    page_write_parts(reply)
        .into_iter()
        .map(|part| match part {
            PageWritePart::Text(text) => text,
            PageWritePart::Write { page, .. } => format!("(written into page:{page})"),
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_reply_notes_what_it_wrote_into_a_page_instead_of_repeating_it() {
        let page = "3f2a9c1e-5b7d-4e8f-9a0b-1c2d3e4f5a6b";
        assert_eq!(
            message_body(&format!(
                "Added the risks. ⟦write page:{page}⟧⟦after \"## Risks\"⟧\n- one vendor⟦/write⟧ Done."
            )),
            format!("Added the risks. (written into page:{page}) Done.")
        );
        assert_eq!(
            message_body("plain ⟦after \"x\"⟧ text"),
            "plain ⟦after \"x\"⟧ text"
        );
    }

    #[test]
    fn the_next_input_names_each_reply_that_was_sent_once() {
        let channel = "receipts-channel";
        assert_eq!(take_receipts(channel), None, "nothing was sent");
        sent(channel, "m-1", "On it:\n  reading the dock.");
        sent(channel, "m-2", &"长".repeat(80));
        let receipts = take_receipts(channel).expect("two replies were sent");
        assert!(
            receipts.contains("- m-1: On it: reading the dock.\n"),
            "{receipts}"
        );
        assert!(
            receipts.contains(&format!("- m-2: {}…", "长".repeat(60))),
            "{receipts}"
        );
        assert!(receipts.ends_with("was not sent: write it again."));
        assert_eq!(take_receipts(channel), None, "a receipt is given once");
        for index in 0..12 {
            sent(channel, &format!("m-{index}"), "x");
        }
        let receipts = take_receipts(channel).unwrap();
        assert!(
            receipts.contains("(2 earlier ones too)") && !receipts.contains("- m-1: x\n"),
            "{receipts}"
        );
        assert!(
            receipts.contains("- m-2: x") && receipts.contains("- m-11: x"),
            "{receipts}"
        );
    }

    #[test]
    fn the_next_input_acknowledges_opened_question_cards_alongside_replies() {
        let channel = "question-receipts-channel";
        assert_eq!(take_receipts(channel), None);
        asked(channel, "@Daniel", "Proceed with the cutover?");
        let receipts = take_receipts(channel).expect("question card was opened");
        assert!(
            receipts.starts_with("[Question] Opened request cards"),
            "{receipts}"
        );
        assert!(
            receipts.contains("- @Daniel: Proceed with the cutover?"),
            "{receipts}"
        );
        assert!(!receipts.contains("[Reply]"), "{receipts}");
        assert_eq!(take_receipts(channel), None);

        sent(channel, "m-9", "Queued the card.");
        asked(channel, "@Daniel", "Ship beta?");
        controlled(channel, "deleted message m-1");
        let receipts = take_receipts(channel).expect("reply, question, and control");
        assert!(receipts.contains("[Reply]") && receipts.contains("- m-9: Queued the card."));
        assert!(receipts.contains("[Question]") && receipts.contains("- @Daniel: Ship beta?"));
        assert!(receipts.contains("[Control]") && receipts.contains("- deleted message m-1"));
    }

    #[tokio::test]
    async fn a_turn_end_waits_for_replies_queued_before_it_and_not_forever() {
        // Nothing was ever queued: there is nothing to wait for.
        tokio::time::timeout(Duration::from_secs(1), settle())
            .await
            .expect("settles at once");
        let (done, first) = oneshot::channel();
        enqueue(Job::Settled(done));
        first.await.expect("the queue answers in order");
        tokio::time::timeout(Duration::from_secs(5), settle())
            .await
            .expect("settles once the queue is through");
    }

    #[tokio::test]
    async fn auth_refusal_triggers_refresh_and_retries_once_with_rotated_token() {
        let relay = Arc::new(AgentInstanceConnectionClient::new(
            "ws://127.0.0.1:1/ws/agent-instances".into(),
            "expired-token".into(),
            "antigravity".into(),
            "acp".into(),
            None,
        ));
        let refresher_relay = relay.clone();
        let refresher = tokio::spawn(async move {
            refresher_relay.auth_refresh_requested().await;
            refresher_relay
                .update_auth_token("fresh-token".into())
                .unwrap();
        });

        let seen = Arc::new(Mutex::new(Vec::new()));
        let seen_attempts = seen.clone();
        let outcome = with_auth_refresh_retry(&relay, Duration::from_secs(2), move |_, token| {
            let seen_attempts = seen_attempts.clone();
            async move {
                seen_attempts.lock().unwrap().push(token.clone());
                if token == "expired-token" {
                    Err("Invalid or expired auth token".into())
                } else {
                    Ok("delivered")
                }
            }
        })
        .await;
        refresher.await.unwrap();
        assert_eq!(outcome.as_deref(), Ok("delivered"));
        assert_eq!(
            *seen.lock().unwrap(),
            vec!["expired-token".to_string(), "fresh-token".to_string()]
        );
    }
}
