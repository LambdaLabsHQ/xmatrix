//! Active-turn live-sync watchdog and unmarked-turn recovery detector.
//!
//! Marked-reply runtimes keep plain assistant text local so only `⟦doc …⟧ … ⟦/doc⟧`
//! (and legacy `⟦say …⟧ … ⟦/say⟧`) blocks reach the Channel. In long multi-step
//! turns, models sometimes fall into silent tool loops, emit only ephemeral
//! `⟦status⟧` cursor hints, or narrate status as bare local text outside `⟦doc⟧`.
//! This pure state machine tracks per-turn Channel document sync health so:
//! - runtimes that truly inject mid-turn steers (Antigravity ACP, Codex, Claude)
//!   can send bounded, low-noise `[xMatrix live-sync]` nudges; and
//! - any marked-reply runtime (including queued-prompt vendors such as Grok and
//!   Cursor) can emit a single bounded recovery reminder if a multi-step turn
//!   completes with zero Channel document blocks.

use std::time::{Duration, Instant};

/// Poll cadence for checking whether an active turn needs a live-sync nudge.
pub(crate) const LIVE_SYNC_CHECK_INTERVAL: Duration = Duration::from_secs(5);

/// Builds a delayed periodic timer for active-turn live-sync checks (skips the
/// immediate tick at t=0 and delays rather than bursting missed ticks).
pub(crate) fn live_sync_interval(every: Duration) -> tokio::time::Interval {
    let mut interval = tokio::time::interval_at(tokio::time::Instant::now() + every, every);
    interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
    interval
}
/// Elapsed silence + tool threshold before nudging a turn that has not posted a
/// visible Channel document block yet. Solid live cursors (`Trace = Attention`)
/// carry routine tool steps, so mid-turn nudging only fires on prolonged silence.
const INITIAL_SILENCE_DELAY: Duration = Duration::from_secs(180);
const INITIAL_SILENCE_MIN_TOOLS: usize = 8;
/// Elapsed silence + tool threshold before nudging after an earlier Channel block.
const EXTENDED_SILENCE_DELAY: Duration = Duration::from_secs(420);
const EXTENDED_SILENCE_MIN_TOOLS: usize = 18;
/// Minimum non-whitespace unmarked characters before a tool call that signals
/// dropped mid-turn progress narration.
const BARE_NARRATION_MIN_CHARS: usize = 40;
/// Grace period after an earlier Channel block before nudging on dropped bare narration.
const BARE_NARRATION_AFTER_SAY_DELAY: Duration = Duration::from_secs(30);
/// Minimum interval between automatic nudges in the same turn.
const NUDGE_COOLDOWN: Duration = Duration::from_secs(300);
/// Slightly shorter cooldown when catching dropped bare narration before any Channel block.
const FIRST_BARE_NUDGE_COOLDOWN: Duration = Duration::from_secs(60);
/// Hard cap on automatic nudges per turn (bounded per guardrail P2#9).
const MAX_NUDGES_PER_TURN: usize = 3;
/// Thresholds for turn-end unmarked-reply recovery (avoids 0-2 tool silent skips
/// on non-human/background notifications while catching direct human answers
/// that forgot `⟦doc …⟧`).
const UNMARKED_RECOVERY_MIN_TOOLS_WITH_BARE_BEFORE_TOOL: usize = 3;
const UNMARKED_RECOVERY_MIN_TOOLS_MULTI_STEP: usize = 5;
const UNMARKED_RECOVERY_MIN_BARE_CHARS: usize = 120;
const UNMARKED_RECOVERY_HUMAN_MIN_BARE_CHARS: usize = 8;

/// Summary returned when a turn finishes, used to detect turns that completed
/// multi-step work with unmarked local narration or cursor-only `⟦status⟧`
/// updates and zero Channel document blocks, as well as turns that ended right
/// after posting a non-final prose `⟦doc …⟧` block without yielding or
/// finalizing.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub(crate) struct UnmarkedTurnSummary {
    pub(crate) channel_say_count: usize,
    pub(crate) had_prior_doc_in_execution: bool,
    pub(crate) last_channel_say_at: Option<Instant>,
    pub(crate) prose_doc_count: usize,
    pub(crate) final_reply_sent: bool,
    pub(crate) yielded_in_turn: bool,
    pub(crate) total_tools: usize,
    pub(crate) total_bare_chars: usize,
    pub(crate) had_bare_narration_before_tool: bool,
    pub(crate) status_updates: usize,
}

impl UnmarkedTurnSummary {
    /// True when the turn unmistakably did multi-step work with unmarked
    /// narration or cursor-only `⟦status⟧` hints and zero Channel document
    /// blocks, while excluding fast 0-2 tool silent skips (e.g., already-handled
    /// notifications or peer-wake stand-downs).
    #[cfg(test)]
    pub(crate) fn needs_recovery(&self) -> bool {
        self.needs_recovery_for_turn(false)
    }

    /// Extends [`Self::needs_recovery`] for direct human turns: if a person
    /// sent a message and the model replied with unmarked plain text or only
    /// `⟦status⟧` and zero Channel document blocks (even with 0-2 tools), fire
    /// a single bounded recovery reminder. Completely empty turns (0 bare chars,
    /// 0 status updates) remain silent so auto-saved typing lead-ins stay quiet.
    pub(crate) fn needs_recovery_for_turn(&self, human_turn: bool) -> bool {
        if self.channel_say_count > 0 || self.had_prior_doc_in_execution {
            return false;
        }
        if human_turn
            && (self.total_bare_chars >= UNMARKED_RECOVERY_HUMAN_MIN_BARE_CHARS
                || self.status_updates > 0)
        {
            return true;
        }
        ((self.had_bare_narration_before_tool || self.status_updates > 0)
            && self.total_tools >= UNMARKED_RECOVERY_MIN_TOOLS_WITH_BARE_BEFORE_TOOL)
            || (self.total_tools >= UNMARKED_RECOVERY_MIN_TOOLS_MULTI_STEP
                && self.total_bare_chars >= UNMARKED_RECOVERY_MIN_BARE_CHARS)
    }

    /// True when the turn wrote at least one non-control `⟦doc …⟧` prose block
    /// to this Channel without marking any block `final` and without yielding
    /// via `wait`, `launch`, or a yielding control (question/human card,
    /// subscription, collaborator reconcile, etc.). Tool-loop harnesses end a
    /// turn whenever a model step emits text without tool calls, so a mid-turn
    /// progress block without a paired tool call would otherwise drop the Run
    /// into `idle` mid-task.
    pub(crate) fn needs_non_final_continuation(&self) -> bool {
        self.prose_doc_count > 0 && !self.final_reply_sent && !self.yielded_in_turn
    }
}

/// Per-Channel active-turn sync tracker embedded inside `runtime_live_output::Reporter`.
#[derive(Debug, Default)]
pub(crate) struct LiveSyncWatchdog {
    active: bool,
    turn_started_at: Option<Instant>,
    last_channel_say_at: Option<Instant>,
    channel_say_count: usize,
    had_prior_doc_in_execution: bool,
    prose_doc_count: usize,
    final_reply_sent: bool,
    yielded_in_turn: bool,
    tools_since_say: usize,
    total_tools_in_turn: usize,
    bare_chars_since_say: usize,
    total_bare_chars_in_turn: usize,
    bare_narration_before_tool: bool,
    had_bare_narration_before_tool: bool,
    status_updates_in_turn: usize,
    last_nudge_at: Option<Instant>,
    nudges_sent: usize,
}

impl LiveSyncWatchdog {
    pub(crate) fn on_turn_started(&mut self, now: Instant) {
        *self = Self {
            active: true,
            turn_started_at: Some(now),
            ..Self::default()
        };
    }

    /// Start an in-turn non-final continuation sub-turn while preserving the
    /// fact that this logical execution already wrote a Channel document block,
    /// so extended silence thresholds apply instead of false "nothing written
    /// yet" nudges.
    pub(crate) fn on_continuation_turn_started(
        &mut self,
        now: Instant,
        last_channel_say_at: Option<Instant>,
    ) {
        *self = Self {
            active: true,
            turn_started_at: Some(now),
            last_channel_say_at: last_channel_say_at.or(Some(now)),
            had_prior_doc_in_execution: true,
            ..Self::default()
        };
    }

    fn has_channel_doc(&self) -> bool {
        self.channel_say_count > 0 || self.had_prior_doc_in_execution
    }

    pub(crate) fn on_local_text(&mut self, text: &str) {
        if !self.active {
            return;
        }
        let non_ws = text.chars().filter(|ch| !ch.is_whitespace()).count();
        self.bare_chars_since_say = self.bare_chars_since_say.saturating_add(non_ws);
        self.total_bare_chars_in_turn = self.total_bare_chars_in_turn.saturating_add(non_ws);
    }

    pub(crate) fn on_tool(&mut self) {
        if !self.active {
            return;
        }
        if self.bare_chars_since_say >= BARE_NARRATION_MIN_CHARS {
            self.bare_narration_before_tool = true;
            self.had_bare_narration_before_tool = true;
        }
        self.tools_since_say = self.tools_since_say.saturating_add(1);
        self.total_tools_in_turn = self.total_tools_in_turn.saturating_add(1);
    }

    /// Record an ephemeral `⟦status⟧` cursor update. Cursor status does NOT
    /// persist in the Channel document, so it never resets silence timers or
    /// document sync counts.
    pub(crate) fn on_cursor_status(&mut self) {
        if !self.active {
            return;
        }
        self.status_updates_in_turn = self.status_updates_in_turn.saturating_add(1);
    }

    pub(crate) fn on_channel_say(
        &mut self,
        now: Instant,
        is_final: bool,
        is_prose_doc: bool,
        yields_turn: bool,
    ) {
        if !self.active {
            return;
        }
        self.last_channel_say_at = Some(now);
        self.channel_say_count = self.channel_say_count.saturating_add(1);
        if is_prose_doc {
            self.prose_doc_count = self.prose_doc_count.saturating_add(1);
        }
        self.tools_since_say = 0;
        self.bare_chars_since_say = 0;
        self.bare_narration_before_tool = false;
        if is_final {
            self.final_reply_sent = true;
        }
        if yields_turn {
            self.yielded_in_turn = true;
        }
    }

    /// Record that an external human steer just entered the active turn, so the
    /// watchdog backs off instead of piling an automatic reminder on top of it.
    pub(crate) fn on_external_steer(&mut self, now: Instant) {
        if !self.active {
            return;
        }
        self.last_nudge_at = Some(now);
    }

    pub(crate) fn on_turn_ended(&mut self) -> UnmarkedTurnSummary {
        let summary = UnmarkedTurnSummary {
            channel_say_count: self.channel_say_count,
            had_prior_doc_in_execution: self.had_prior_doc_in_execution,
            last_channel_say_at: self.last_channel_say_at,
            prose_doc_count: self.prose_doc_count,
            final_reply_sent: self.final_reply_sent,
            yielded_in_turn: self.yielded_in_turn,
            total_tools: self.total_tools_in_turn,
            total_bare_chars: self.total_bare_chars_in_turn,
            had_bare_narration_before_tool: self.had_bare_narration_before_tool,
            status_updates: self.status_updates_in_turn,
        };
        *self = Self::default();
        summary
    }

    /// Returns a concise mid-turn steer reminder if the active turn has gone
    /// silent during multi-step work or dropped bare narration before a tool.
    pub(crate) fn take_nudge(
        &mut self,
        now: Instant,
        draft_open: bool,
        marked_replies_enabled: bool,
    ) -> Option<String> {
        if !self.active
            || self.final_reply_sent
            || draft_open
            || !marked_replies_enabled
            || self.nudges_sent >= MAX_NUDGES_PER_TURN
        {
            return None;
        }
        let has_doc = self.has_channel_doc();
        let bare_narration_due = self.bare_narration_before_tool
            && (!has_doc
                || self.last_channel_say_at.is_some_and(|last| {
                    now.saturating_duration_since(last) >= BARE_NARRATION_AFTER_SAY_DELAY
                }));
        let cooldown = if bare_narration_due && !has_doc {
            FIRST_BARE_NUDGE_COOLDOWN
        } else {
            NUDGE_COOLDOWN
        };
        if self
            .last_nudge_at
            .is_some_and(|last| now.saturating_duration_since(last) < cooldown)
        {
            return None;
        }
        if bare_narration_due {
            self.record_nudge(now);
            return Some(
                "[xMatrix live-sync] Your previous text was outside `⟦doc …⟧`, so people in the Channel could not see it. If it belongs in the Channel document, write or update your active frontier block with `⟦doc edit:self⟧` / `⟦doc patch:self⟧` (or `⟦doc under:#seq⟧` / `⟦doc append⟧` if newer turns follow) paired with your next tool call in the same response, then continue. (If your final reply is already sent, ignore this reminder and stop.)"
                    .to_string(),
            );
        }
        if !has_doc
            && self.tools_since_say >= INITIAL_SILENCE_MIN_TOOLS
            && let Some(started) = self.turn_started_at
            && now.saturating_duration_since(started) >= INITIAL_SILENCE_DELAY
        {
            let elapsed = now.saturating_duration_since(started).as_secs();
            let tools = self.tools_since_say;
            self.record_nudge(now);
            return Some(format!(
                "[xMatrix live-sync] You have been working for ~{elapsed}s ({tools} tool steps) with nothing written to the Channel document yet. If you have substance worth sharing with the reader, write it via `⟦doc edit:self⟧ … ⟦/doc⟧` or `⟦doc under:#seq⟧ … ⟦/doc⟧` (`⟦status⟧` is cursor-only) paired with your next tool call in the same response, then continue. (If your final reply is already sent, ignore this reminder and stop.)"
            ));
        }
        if has_doc
            && self.tools_since_say >= EXTENDED_SILENCE_MIN_TOOLS
            && let Some(last_say) = self.last_channel_say_at
            && now.saturating_duration_since(last_say) >= EXTENDED_SILENCE_DELAY
        {
            let elapsed = now.saturating_duration_since(last_say).as_secs();
            let tools = self.tools_since_say;
            self.record_nudge(now);
            return Some(format!(
                "[xMatrix live-sync] It has been ~{elapsed}s ({tools} tool steps) since your last Channel document update. If the current state has moved on in a way that matters to the reader, update your active frontier block in place via `⟦doc patch:self⟧` / `⟦doc edit:self⟧` (or write forward at the latest frontier if newer turns follow — do not back-patch above them) paired with your next tool call in the same response, then continue. (If your final reply is already sent, ignore this reminder and stop.)"
            ));
        }
        None
    }

    fn record_nudge(&mut self, now: Instant) {
        self.bare_narration_before_tool = false;
        self.bare_chars_since_say = 0;
        self.tools_since_say = 0;
        self.last_nudge_at = Some(now);
        self.nudges_sent = self.nudges_sent.saturating_add(1);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn initial_silence_nudges_after_delay_and_multi_tool_activity() {
        let mut watchdog = LiveSyncWatchdog::default();
        let t0 = Instant::now();
        watchdog.on_turn_started(t0);
        for _ in 0..7 {
            watchdog.on_tool();
        }
        // Fewer than 8 tools must not trigger even after 240s (live cursor covers routine steps).
        assert!(
            watchdog
                .take_nudge(t0 + Duration::from_secs(240), false, true)
                .is_none()
        );

        // Ephemeral `⟦status⟧` cursor hints must NEVER reset initial silence detection.
        watchdog.on_cursor_status();
        watchdog.on_tool();
        // Still below 180s threshold.
        assert!(
            watchdog
                .take_nudge(t0 + Duration::from_secs(179), false, true)
                .is_none()
        );
        // Marked replies disabled -> never nudge.
        assert!(
            watchdog
                .take_nudge(t0 + Duration::from_secs(181), false, false)
                .is_none()
        );
        // Draft already open -> never nudge.
        assert!(
            watchdog
                .take_nudge(t0 + Duration::from_secs(181), true, true)
                .is_none()
        );

        let nudge = watchdog
            .take_nudge(t0 + Duration::from_secs(181), false, true)
            .expect("initial silence nudge");
        assert!(nudge.contains("[xMatrix live-sync]"));
        assert!(nudge.contains("8 tool steps"));
        assert!(nudge.contains("⟦doc edit:self⟧"));
    }

    #[test]
    fn dropped_bare_narration_before_tool_nudges_immediately() {
        let mut watchdog = LiveSyncWatchdog::default();
        let t0 = Instant::now();
        watchdog.on_turn_started(t0);
        watchdog.on_local_text(
            "The recording shows five agent instances on worker-host; I will inspect the channel and fix duplicate summons.",
        );
        // Bare text alone (e.g. a silent skip at turn end) does not trigger mid-turn.
        assert!(
            watchdog
                .take_nudge(t0 + Duration::from_secs(5), false, true)
                .is_none()
        );

        // Calling a tool after substantial bare narration confirms dropped mid-turn status.
        watchdog.on_tool();
        let nudge = watchdog
            .take_nudge(t0 + Duration::from_secs(6), false, true)
            .expect("bare narration nudge");
        assert!(nudge.contains("outside `⟦doc …⟧`"));
    }

    #[test]
    fn extended_silence_after_earlier_say_nudges_and_respects_final_and_caps() {
        let mut watchdog = LiveSyncWatchdog::default();
        let t0 = Instant::now();
        watchdog.on_turn_started(t0);
        watchdog.on_channel_say(t0 + Duration::from_secs(10), false, true, false);
        for _ in 0..17 {
            watchdog.on_tool();
        }
        // Only 17 tools since last doc block -> no nudge yet.
        assert!(
            watchdog
                .take_nudge(t0 + Duration::from_secs(600), false, true)
                .is_none()
        );

        // Ephemeral cursor status must not reset extended silence either.
        watchdog.on_cursor_status();
        watchdog.on_tool();
        let nudge = watchdog
            .take_nudge(t0 + Duration::from_secs(431), false, true)
            .expect("extended silence nudge");
        assert!(nudge.contains("18 tool steps"));
        assert!(nudge.contains("⟦doc patch:self⟧"));
        assert!(nudge.contains("⟦doc edit:self⟧"));
        assert!(nudge.contains("matters to the reader"));
        assert!(!nudge.contains("problem diagnosis"));

        // Cooldown prevents immediate repeat.
        for _ in 0..18 {
            watchdog.on_tool();
        }
        assert!(
            watchdog
                .take_nudge(t0 + Duration::from_secs(600), false, true)
                .is_none()
        );

        // Sending `final` permanently disables further nudges in this turn.
        watchdog.on_channel_say(t0 + Duration::from_secs(650), true, true, false);
        for _ in 0..25 {
            watchdog.on_tool();
        }
        assert!(
            watchdog
                .take_nudge(t0 + Duration::from_secs(1500), false, true)
                .is_none()
        );
    }

    #[test]
    fn nudge_count_is_bounded_and_external_steer_resets_cooldown() {
        let mut watchdog = LiveSyncWatchdog::default();
        let mut now = Instant::now();
        watchdog.on_turn_started(now);
        watchdog.on_channel_say(now, false, true, false);
        for _ in 0..MAX_NUDGES_PER_TURN {
            for _ in 0..18 {
                watchdog.on_tool();
            }
            now += Duration::from_secs(430);
            assert!(watchdog.take_nudge(now, false, true).is_some());
        }
        for _ in 0..18 {
            watchdog.on_tool();
        }
        now += Duration::from_secs(900);
        assert!(
            watchdog.take_nudge(now, false, true).is_none(),
            "nudges must stop at MAX_NUDGES_PER_TURN"
        );

        let mut fresh = LiveSyncWatchdog::default();
        let t0 = Instant::now();
        fresh.on_turn_started(t0);
        for _ in 0..10 {
            fresh.on_tool();
        }
        fresh.on_external_steer(t0 + Duration::from_secs(175));
        assert!(
            fresh
                .take_nudge(t0 + Duration::from_secs(240), false, true)
                .is_none(),
            "external steer should suppress immediate automatic nudge"
        );
    }

    #[test]
    fn unmarked_turn_recovery_catches_multi_step_bare_and_status_only_work() {
        // 0-tool silent skip with long local note (e.g. already-handled GitHub notification).
        let mut skip = LiveSyncWatchdog::default();
        skip.on_turn_started(Instant::now());
        skip.on_local_text(
            "Skipped already-handled GitHub subscription notifications; final reply is already posted in the channel.",
        );
        assert!(!skip.on_turn_ended().needs_recovery());

        // 2-tool peer stand-down with local note at the end.
        let mut peer = LiveSyncWatchdog::default();
        peer.on_turn_started(Instant::now());
        peer.on_tool();
        peer.on_tool();
        peer.on_local_text("Another agent is already fixing this issue; standing down silently.");
        assert!(!peer.on_turn_ended().needs_recovery());

        // Grok-style silent run: bare narration before tools + >= 3 tools, 0 doc blocks.
        let mut grok = LiveSyncWatchdog::default();
        grok.on_turn_started(Instant::now());
        grok.on_local_text(
            "Daniel attached a screen recording and mentioned me. I will inspect the video and fix duplicate summons.",
        );
        for _ in 0..3 {
            grok.on_tool();
        }
        assert!(grok.on_turn_ended().needs_recovery());

        // Status-only multi-step run (`cf5d8e99` failure mode): `⟦status⟧` + >= 3 tools, 0 doc blocks.
        let mut status_only = LiveSyncWatchdog::default();
        status_only.on_turn_started(Instant::now());
        status_only.on_cursor_status();
        for _ in 0..3 {
            status_only.on_tool();
        }
        assert!(status_only.on_turn_ended().needs_recovery());

        // Once any real Channel doc block was sent, recovery is never triggered.
        let mut spoke = LiveSyncWatchdog::default();
        let t0 = Instant::now();
        spoke.on_turn_started(t0);
        spoke.on_local_text(
            "Daniel attached a screen recording and mentioned me. I will inspect the video and fix duplicate summons.",
        );
        for _ in 0..5 {
            spoke.on_tool();
        }
        spoke.on_channel_say(t0 + Duration::from_secs(30), false, true, false);
        let spoke_summary = spoke.on_turn_ended();
        assert!(!spoke_summary.needs_recovery());
        assert!(spoke_summary.needs_non_final_continuation());
    }

    #[test]
    fn non_final_continuation_detects_premature_progress_stop_and_respects_final_and_yields() {
        let t0 = Instant::now();

        // Non-final prose `⟦doc …⟧` followed by `end_turn` -> must continue.
        let mut progress_only = LiveSyncWatchdog::default();
        progress_only.on_turn_started(t0);
        progress_only.on_tool();
        progress_only.on_channel_say(t0 + Duration::from_secs(5), false, true, false);
        assert!(progress_only.on_turn_ended().needs_non_final_continuation());

        // Finalized prose `⟦doc … final⟧` -> never continue.
        let mut finalized = LiveSyncWatchdog::default();
        finalized.on_turn_started(t0);
        finalized.on_channel_say(t0 + Duration::from_secs(5), false, true, false);
        finalized.on_channel_say(t0 + Duration::from_secs(10), true, true, false);
        assert!(!finalized.on_turn_ended().needs_non_final_continuation());

        // Non-final prose + yielding control (e.g. question card / channel subscribe / wait / launch) -> never continue.
        let mut asked_question = LiveSyncWatchdog::default();
        asked_question.on_turn_started(t0);
        asked_question.on_channel_say(t0 + Duration::from_secs(5), false, true, false);
        asked_question.on_channel_say(t0 + Duration::from_secs(6), false, false, true);
        assert!(!asked_question.on_turn_ended().needs_non_final_continuation());

        // Non-final prose with `wait` or `launch` -> never continue.
        let mut waited = LiveSyncWatchdog::default();
        waited.on_turn_started(t0);
        waited.on_channel_say(t0 + Duration::from_secs(5), false, true, true);
        assert!(!waited.on_turn_ended().needs_non_final_continuation());

        // Housekeeping control alone (e.g. `react` with zero prose blocks) -> never continue.
        let mut react_only = LiveSyncWatchdog::default();
        react_only.on_turn_started(t0);
        react_only.on_channel_say(t0 + Duration::from_secs(5), false, false, false);
        assert!(!react_only.on_turn_ended().needs_non_final_continuation());

        // Housekeeping control + non-final prose block -> still continues.
        let mut react_and_progress = LiveSyncWatchdog::default();
        react_and_progress.on_turn_started(t0);
        react_and_progress.on_channel_say(t0 + Duration::from_secs(4), false, false, false);
        react_and_progress.on_channel_say(t0 + Duration::from_secs(5), false, true, false);
        assert!(
            react_and_progress
                .on_turn_ended()
                .needs_non_final_continuation()
        );
    }

    #[test]
    fn continuation_turn_preserves_prior_doc_and_uses_extended_silence_threshold() {
        let t0 = Instant::now();
        let mut watchdog = LiveSyncWatchdog::default();
        watchdog.on_turn_started(t0);
        watchdog.on_channel_say(t0 + Duration::from_secs(10), false, true, false);
        let first_summary = watchdog.on_turn_ended();
        assert!(first_summary.needs_non_final_continuation());
        assert_eq!(
            first_summary.last_channel_say_at,
            Some(t0 + Duration::from_secs(10))
        );

        // Resuming via non-final continuation must NOT drop back to the 180s / 8-tool
        // "nothing written yet" initial silence threshold.
        watchdog.on_continuation_turn_started(
            t0 + Duration::from_secs(12),
            first_summary.last_channel_say_at,
        );
        for _ in 0..13 {
            watchdog.on_tool();
        }
        assert!(
            watchdog
                .take_nudge(t0 + Duration::from_secs(250), false, true)
                .is_none(),
            "continued turn with prior doc must not fire 180s initial silence nudge"
        );

        // Even after 480s, < 18 tools still waits for the extended threshold.
        assert!(
            watchdog
                .take_nudge(t0 + Duration::from_secs(500), false, true)
                .is_none()
        );
        for _ in 0..5 {
            watchdog.on_tool();
        }
        let nudge = watchdog
            .take_nudge(t0 + Duration::from_secs(500), false, true)
            .expect("extended silence nudge once 18 tools and 420s elapse");
        assert!(nudge.contains("since your last Channel document update"));
        assert!(nudge.contains("paired with your next tool call"));
        assert!(!nudge.contains("nothing written to the Channel document yet"));

        // Ending without another doc write must not falsely trigger unmarked-turn recovery.
        let continued_summary = watchdog.on_turn_ended();
        assert!(!continued_summary.needs_recovery());
        assert!(!continued_summary.needs_recovery_for_turn(true));
    }

    #[test]
    fn unmarked_turn_recovery_catches_direct_human_plain_text_answers_while_respecting_silence() {
        // 0-tool direct human answer written as plain text outside `⟦doc …⟧`.
        let mut bare_human = LiveSyncWatchdog::default();
        bare_human.on_turn_started(Instant::now());
        bare_human.on_local_text("你好！有什么我可以帮你的？");
        let summary = bare_human.on_turn_ended();
        assert!(summary.needs_recovery_for_turn(true));
        assert!(!summary.needs_recovery_for_turn(false));

        // 0-tool clean silence (e.g. incomplete live-typing lead-in) must NOT trigger recovery.
        let mut clean_silence = LiveSyncWatchdog::default();
        clean_silence.on_turn_started(Instant::now());
        assert!(!clean_silence.on_turn_ended().needs_recovery_for_turn(true));

        // Cursor-only status hint on a human turn with zero `⟦doc …⟧` triggers recovery.
        let mut status_only = LiveSyncWatchdog::default();
        status_only.on_turn_started(Instant::now());
        status_only.on_cursor_status();
        assert!(status_only.on_turn_ended().needs_recovery_for_turn(true));

        // Once a Channel doc block was written, human turn never triggers recovery.
        let mut replied = LiveSyncWatchdog::default();
        let t0 = Instant::now();
        replied.on_turn_started(t0);
        replied.on_local_text("Thinking locally before replying.");
        replied.on_channel_say(t0 + Duration::from_secs(1), true, true, false);
        assert!(!replied.on_turn_ended().needs_recovery_for_turn(true));
    }
}
