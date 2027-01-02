//! Channel-scoped live output registry, WebSocket frame pacing, and trace dispatch.

use super::*;
use crate::JsonExt;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct PendingNonFinalContinuation {
    pub(crate) made_tool_progress: bool,
    pub(crate) last_channel_say_at: Option<std::time::Instant>,
}

pub(super) struct Live {
    pub(super) reporter: Reporter,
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

pub(super) static LIVE: LazyLock<Mutex<HashMap<String, Live>>> = LazyLock::new(Default::default);
static TRIGGER_MESSAGES: LazyLock<Mutex<HashMap<String, String>>> = LazyLock::new(Default::default);
static DEFAULT_REPLY_PLACEMENTS: LazyLock<Mutex<HashMap<String, DraftPlacement>>> =
    LazyLock::new(Default::default);
static HUMAN_TURNS: LazyLock<Mutex<HashMap<String, bool>>> = LazyLock::new(Default::default);
static CRYSTALLIZE_COMMENTS: LazyLock<Mutex<HashMap<String, Vec<String>>>> =
    LazyLock::new(Default::default);

pub(super) fn trigger_message_for_channel(channel_id: &str) -> Option<String> {
    locked(&TRIGGER_MESSAGES).get(channel_id).cloned()
}

pub(super) fn default_reply_placement_for_channel(channel_id: &str) -> Option<DraftPlacement> {
    locked(&DEFAULT_REPLY_PLACEMENTS).get(channel_id).cloned()
}

pub(crate) fn set_human_turn(channel_id: Option<&str>, is_human: bool) {
    let Some(channel_id) = channel_id.and_then(crate::non_empty_trimmed) else {
        return;
    };
    let mut turns = locked(&HUMAN_TURNS);
    if is_human {
        turns.insert(channel_id.to_string(), true);
    } else {
        turns.remove(channel_id);
    }
}

pub(super) fn is_human_turn(channel_id: &str) -> bool {
    locked(&HUMAN_TURNS)
        .get(channel_id)
        .copied()
        .unwrap_or(false)
}

pub(super) fn take_human_turn(channel_id: &str) -> bool {
    locked(&HUMAN_TURNS).remove(channel_id).unwrap_or(false)
}

pub(crate) fn set_crystallize_comments(channel_id: Option<&str>, comment_ids: Vec<String>) {
    let Some(channel_id) = channel_id.and_then(crate::non_empty_trimmed) else {
        return;
    };
    let mut table = locked(&CRYSTALLIZE_COMMENTS);
    if comment_ids.is_empty() {
        table.remove(channel_id);
    } else {
        table.insert(channel_id.to_string(), comment_ids);
    }
}

pub(crate) fn mark_crystallize_comment_handled(channel_id: &str, comment_id: &str) {
    let mut table = locked(&CRYSTALLIZE_COMMENTS);
    if let Some(ids) = table.get_mut(channel_id) {
        ids.retain(|id| id != comment_id);
        if ids.is_empty() {
            table.remove(channel_id);
        }
    }
}

pub(super) fn take_crystallize_comments(channel_id: &str) -> Vec<String> {
    locked(&CRYSTALLIZE_COMMENTS)
        .remove(channel_id)
        .unwrap_or_default()
}

fn update_channel_slot<T: Clone + 'static>(
    table: &'static Mutex<HashMap<String, T>>,
    channel_id: Option<&str>,
    next: Option<T>,
    apply_live: impl FnOnce(&mut Reporter, Option<T>),
) {
    let Some(channel_id) = channel_id.and_then(crate::non_empty_trimmed) else {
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
        .and_then(crate::non_empty_trimmed)
        .map(str::to_owned);
    update_channel_slot(
        &TRIGGER_MESSAGES,
        channel_id,
        message_id,
        Reporter::set_trigger_message_id,
    );
}

/// Keep stream progress and the non-blocking writer enqueue under the same LIVE
/// lock. Iterates `block_stream_outbox` via `pop_front` so a transient send failure
/// on one frame never silently drops sibling frames (such as an Abort for another
/// block or the Open of the next draft). No network I/O is awaited.
pub(super) fn enqueue_block_stream_frames(
    reporter: &mut Reporter,
    relay: &AgentInstanceConnectionClient,
) -> bool {
    if let Some(active_block_id) = reporter
        .draft
        .as_ref()
        .and_then(|draft| draft.block_stream.as_ref())
        .map(|bs| bs.block_id.clone())
        && relay
            .take_block_stream_open_rejection(&reporter.channel_id, &active_block_id)
            .is_some()
    {
        reporter.handle_block_stream_open_rejected(&active_block_id);
    }
    let mut sent_any = false;
    let generation = relay.connection_generation();
    while let Some(frame) = reporter.block_stream_outbox.pop_front() {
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
                // Re-queue failed Abort at front of outbox; remaining sibling frames stay intact.
                reporter.block_stream_outbox.push_front(frame_retry);
                break;
            }
        } else if relay.send_block_stream_frame(frame) {
            sent_any = true;
            if is_open && let Some(block_id) = stream_block_id {
                reporter.note_block_stream_opened_generation(&block_id, generation);
                reporter.closed_block_stream_drops.remove(&block_id);
            }
        } else {
            if let Some(block_id) = stream_block_id {
                reporter.block_stream_open_dropped(&block_id);
                // Drop only orphan Deltas for this exact block_id; keep sibling Aborts/Opens intact.
                reporter.block_stream_outbox.retain(|queued| {
                    !matches!(
                        queued,
                        AgentInstanceClientMessage::BlockStreamDelta { block_id: id, .. }
                            if id == &block_id
                    )
                });
            }
            break;
        }
    }
    sent_any
}

/// Change what `channel_id` reports, see that its frames go out, and publish
/// any finished work spans to the Channel activity timeline.
pub(super) fn report<T>(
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
        enqueue_block_stream_frames(&mut live.reporter, relay);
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
            live.reporter.queue_next_block_stream_frame();
            let sent_bs = enqueue_block_stream_frames(&mut live.reporter, &relay);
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

pub(super) fn report_non_final(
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

pub(super) struct ToolEvent<'a> {
    call_id: Option<&'a str>,
    name: Option<&'a str>,
    detail: Option<&'a str>,
    diff: Option<&'a str>,
    finished: bool,
}

pub(super) fn tool_with_id(
    relay: &Arc<AgentInstanceConnectionClient>,
    agent: &SerializedAgent,
    channel_id: &str,
    event: ToolEvent<'_>,
) {
    report_non_final(relay, agent, channel_id, |r| {
        r.tool_with_id(
            event.call_id,
            event.name,
            event.detail,
            event.diff,
            event.finished,
        )
    });
}

pub(super) fn tool_finished(
    relay: &Arc<AgentInstanceConnectionClient>,
    agent: &SerializedAgent,
    channel_id: &str,
    call_id: Option<&str>,
) {
    report_non_final(relay, agent, channel_id, |r| r.tool_finished(call_id));
}

pub(super) fn enrich_tool(
    relay: &Arc<AgentInstanceConnectionClient>,
    agent: &SerializedAgent,
    channel_id: &str,
    event: ToolEvent<'_>,
) {
    report_non_final(relay, agent, channel_id, |r| {
        r.enrich_tool_with_id(
            event.call_id,
            event.name,
            event.detail,
            event.diff,
            event.finished,
        )
    });
}

/// Returns a mid-turn live-sync nudge when `channel_id`'s active turn has gone
/// silent during multi-step tool work or dropped bare narration outside `⟦say⟧`.
pub(crate) fn take_live_sync_nudge(channel_id: &str) -> Option<String> {
    if writes_a_page(channel_id) {
        return None;
    }
    locked(&LIVE).get_mut(channel_id).and_then(|live| {
        live.reporter
            .take_live_sync_nudge(std::time::Instant::now())
    })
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

pub(super) fn set_pending_non_final_continuation(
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

pub(super) fn take_continuation_prior_doc_at(channel_id: &str) -> Option<std::time::Instant> {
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
    let field = |pointer: &str| payload.str_at(pointer);
    match phase {
        "assistant_delta"
            if source != CLAUDE_SOURCE && payload.bool_field("liveStreamed") != Some(true) =>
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
            tool_with_id(
                relay,
                agent,
                channel_id,
                ToolEvent {
                    call_id,
                    name: tool_name,
                    detail: detail.as_deref(),
                    diff: diff.as_deref(),
                    finished: false,
                },
            );
        }
        // An ACP tool call names its kind (read, edit, execute); its title can
        // quote raw input, so detail and diff are taken only from allowlisted
        // locations, diff content blocks, and rawInput fields.
        "tool_call" | "tool_call_update" => {
            let update = payload.get("update");
            let detail = extract_acp_tool_detail(update);
            let diff = extract_acp_tool_diff(update);
            let finished = matches!(
                field("/update/status"),
                Some("completed" | "failed" | "cancelled" | "canceled" | "error")
            );
            let event = ToolEvent {
                call_id: field("/update/toolCallId"),
                name: field("/update/kind"),
                detail: detail.as_deref(),
                diff: diff.as_deref(),
                finished,
            };
            if phase == "tool_call" {
                tool_with_id(relay, agent, channel_id, event);
            } else if detail.is_some() || diff.is_some() || finished {
                enrich_tool(relay, agent, channel_id, event);
            }
        }
        "tool_result" => {
            let call_id = field("/item/tool_use_id").or_else(|| field("/item/id"));
            tool_finished(relay, agent, channel_id, call_id);
        }
        "runtime_event" => match (field("/category"), field("/status")) {
            (Some("reasoning"), _) => thinking(relay, agent, channel_id),
            (Some("tool"), Some(status @ ("started" | "delta" | "completed"))) => {
                let call_id = field("/itemId")
                    .or_else(|| field("/details/itemId"))
                    .or_else(|| field("/details/callId"));
                let detail = extract_codex_tool_detail(payload);
                let diff = extract_codex_tool_diff(payload);
                let event = ToolEvent {
                    call_id,
                    name: field("/toolName").or_else(|| field("/itemType")),
                    detail: detail.as_deref(),
                    diff: diff.as_deref(),
                    finished: status == "completed",
                };
                if status == "started" {
                    tool_with_id(relay, agent, channel_id, event);
                } else if detail.is_some() || diff.is_some() {
                    enrich_tool(relay, agent, channel_id, event);
                } else if event.finished {
                    tool_finished(relay, agent, channel_id, call_id);
                }
            }
            _ => {}
        },
        "turn_started" if payload.bool_field("continued") != Some(true) => {
            set_pending_non_final_continuation(channel_id, None);
            let prior_doc_at = take_continuation_prior_doc_at(channel_id);
            let needs_first_reply = prior_doc_at.is_none()
                && is_human_turn(channel_id)
                && !writes_a_page(channel_id)
                && xmatrix_cli_core::bootstrap::marked_replies_enabled();
            if needs_first_reply {
                crate::runtime_first_doc_gate::arm_turn(channel_id);
            } else {
                crate::runtime_first_doc_gate::disarm_turn(channel_id);
            }
            report_non_final(relay, agent, channel_id, |r| {
                let ends = r.turn_started_with_prior_doc(prior_doc_at);
                if needs_first_reply {
                    r.live_sync.expect_first_reply();
                }
                ends
            });
        }
        "turn_completed" | "turn_interrupted" | "turn_cancelled" | "turn_failed" => {
            crate::runtime_first_doc_gate::disarm_turn(channel_id);
            crate::runtime_wake_metrics::flush_bare_local_chars();
            let (ends, summary) = report(relay, channel_id, Reporter::turn_ended_with_summary);
            set_default_reply_anchor(Some(channel_id), None);
            let human_turn = take_human_turn(channel_id);
            let pending_crystallize = take_crystallize_comments(channel_id);
            // Only a turn that ran to its end hears of the reply it left
            // open: one a person stopped is not started again to be told.
            let completed = phase == "turn_completed";
            crate::runtime_marked_reply::ended(relay, agent, channel_id, ends, completed);
            let background_work = payload.bool_field("backgroundWork").unwrap_or(false);
            let defer_non_final = payload
                .bool_field("deferNonFinalContinuation")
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
            } else if can_recover_base && !pending_crystallize.is_empty() {
                crate::runtime_marked_reply::maybe_notify_unresolved_crystallize_turn(
                    relay,
                    channel_id,
                    &pending_crystallize,
                );
            }
            return true;
        }
        _ => {}
    }
    false
}
