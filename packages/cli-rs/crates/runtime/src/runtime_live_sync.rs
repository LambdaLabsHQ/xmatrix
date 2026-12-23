//! Active-turn live-sync watchdog and unmarked-turn recovery detector.
//!
//! Marked-reply runtimes keep plain assistant text local so only `⟦doc …⟧ … ⟦/doc⟧`
//! (and legacy `⟦say …⟧ … ⟦/say⟧`) blocks reach the Channel. In long multi-step
//! turns, models sometimes fall into silent tool loops, emit only ephemeral
//! `⟦status⟧` cursor hints, or narrate status as bare local text outside `⟦doc⟧`.
//! This pure state machine tracks per-turn Channel document sync health so:
//! - runtimes that truly inject mid-turn steers (negotiated ACP, Antigravity, Codex, Claude)
//!   can send bounded, low-noise `[xMatrix live-sync]` nudges; and
//! - any marked-reply runtime (including fallback transports for Grok and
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
    human_first_reply: bool,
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

    pub(crate) fn expect_first_reply(&mut self) {
        self.human_first_reply = true;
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
        // A native pre-tool check may be unavailable or untrusted. For a
        // human request use the first eligible live-sync tick after a tool.
        if self.human_first_reply
            && self.prose_doc_count == 0
            && !self.had_prior_doc_in_execution
            && !self.yielded_in_turn
            && self.nudges_sent == 0
            && self.tools_since_say > 0
            && self.turn_started_at.is_some_and(|start| {
                now.saturating_duration_since(start) >= LIVE_SYNC_CHECK_INTERVAL
            })
        {
            self.record_nudge(now);
            return Some(
                "[xMatrix live-sync] The reader has no public reply yet. For a complete request, close a targeted `⟦doc …⟧…⟦/doc⟧` now with an answer or the specific check you are making. Keep inline replies in their comment. Skip drafts, duplicates and background events."
                    .to_owned(),
            );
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
    fn first_human_tool_gets_one_early_reminder_unless_prose_is_in_flight() {
        let now = Instant::now();
        let tick = now + LIVE_SYNC_CHECK_INTERVAL;
        let mut w = LiveSyncWatchdog::default();
        w.on_turn_started(now);
        w.expect_first_reply();
        assert!(w.take_nudge(tick, false, true).is_none());
        w.on_tool();
        assert!(w.take_nudge(now, false, true).is_none());
        assert!(w.take_nudge(tick, true, true).is_none());
        assert!(w.take_nudge(tick, false, false).is_none());
        assert!(
            w.take_nudge(tick, false, true)
                .unwrap()
                .contains("public reply")
        );
        w.on_tool();
        assert!(
            w.take_nudge(tick + LIVE_SYNC_CHECK_INTERVAL, false, true)
                .is_none()
        );
        w.on_turn_started(now);
        w.on_tool();
        assert!(w.take_nudge(tick, false, true).is_none());
        w.expect_first_reply();
        w.on_channel_say(now, false, true, false);
        w.on_tool();
        assert!(w.take_nudge(tick, false, true).is_none());
    }

    #[test]
    fn nudge_thresholds_bare_narration_cooldown_caps_and_external_steer() {
        let t0 = Instant::now();

        // 1. Initial silence: requires >=8 tools and >=180s; cursor status doesn't reset; disabled/draft-open suppress.
        let mut w = LiveSyncWatchdog::default();
        w.on_turn_started(t0);
        for _ in 0..7 {
            w.on_tool();
        }
        assert!(
            w.take_nudge(t0 + Duration::from_secs(240), false, true)
                .is_none()
        );
        w.on_cursor_status();
        w.on_tool();
        assert!(
            w.take_nudge(t0 + Duration::from_secs(179), false, true)
                .is_none()
        );
        assert!(
            w.take_nudge(t0 + Duration::from_secs(181), false, false)
                .is_none()
        );
        assert!(
            w.take_nudge(t0 + Duration::from_secs(181), true, true)
                .is_none()
        );
        let n = w
            .take_nudge(t0 + Duration::from_secs(181), false, true)
            .unwrap();
        assert!(
            n.contains("[xMatrix live-sync]")
                && n.contains("8 tool steps")
                && n.contains("⟦doc edit:self⟧")
        );

        // 2. Dropped bare narration before tool nudges immediately.
        let mut bare = LiveSyncWatchdog::default();
        bare.on_turn_started(t0);
        bare.on_local_text("The recording shows five agent instances; I will inspect the channel and fix duplicate summons.");
        assert!(
            bare.take_nudge(t0 + Duration::from_secs(5), false, true)
                .is_none()
        );
        bare.on_tool();
        assert!(
            bare.take_nudge(t0 + Duration::from_secs(6), false, true)
                .unwrap()
                .contains("outside `⟦doc …⟧`")
        );

        // 3. Extended silence after earlier say: >=18 tools & >=420s, cooldown, final disables forever.
        let mut ext = LiveSyncWatchdog::default();
        ext.on_turn_started(t0);
        ext.on_channel_say(t0 + Duration::from_secs(10), false, true, false);
        for _ in 0..17 {
            ext.on_tool();
        }
        assert!(
            ext.take_nudge(t0 + Duration::from_secs(600), false, true)
                .is_none()
        );
        ext.on_cursor_status();
        ext.on_tool();
        let en = ext
            .take_nudge(t0 + Duration::from_secs(431), false, true)
            .unwrap();
        assert!(
            en.contains("18 tool steps")
                && en.contains("⟦doc patch:self⟧")
                && en.contains("⟦doc edit:self⟧")
                && en.contains("matters to the reader")
                && !en.contains("problem diagnosis")
        );
        for _ in 0..18 {
            ext.on_tool();
        }
        assert!(
            ext.take_nudge(t0 + Duration::from_secs(600), false, true)
                .is_none()
        );
        ext.on_channel_say(t0 + Duration::from_secs(650), true, true, false);
        for _ in 0..25 {
            ext.on_tool();
        }
        assert!(
            ext.take_nudge(t0 + Duration::from_secs(1500), false, true)
                .is_none()
        );

        // 4. Nudge cap at MAX_NUDGES_PER_TURN & external steer resets cooldown.
        let mut cap = LiveSyncWatchdog::default();
        let mut now = t0;
        cap.on_turn_started(now);
        cap.on_channel_say(now, false, true, false);
        for _ in 0..MAX_NUDGES_PER_TURN {
            for _ in 0..18 {
                cap.on_tool();
            }
            now += Duration::from_secs(430);
            assert!(cap.take_nudge(now, false, true).is_some());
        }
        for _ in 0..18 {
            cap.on_tool();
        }
        assert!(
            cap.take_nudge(now + Duration::from_secs(900), false, true)
                .is_none()
        );

        let mut steered = LiveSyncWatchdog::default();
        steered.on_turn_started(t0);
        for _ in 0..10 {
            steered.on_tool();
        }
        steered.on_external_steer(t0 + Duration::from_secs(175));
        assert!(
            steered
                .take_nudge(t0 + Duration::from_secs(240), false, true)
                .is_none()
        );
    }

    #[test]
    fn recovery_non_final_continuation_and_continuation_turn_thresholds() {
        let t0 = Instant::now();
        let run =
            |text: Option<&str>, tools: usize, cursor: bool, says: &[(u64, bool, bool, bool)]| {
                let mut w = LiveSyncWatchdog::default();
                w.on_turn_started(t0);
                if let Some(t) = text {
                    w.on_local_text(t);
                }
                if cursor {
                    w.on_cursor_status();
                }
                for _ in 0..tools {
                    w.on_tool();
                }
                for &(dt, fin, prose, yields) in says {
                    w.on_channel_say(t0 + Duration::from_secs(dt), fin, prose, yields);
                }
                w.on_turn_ended()
            };

        // Unmarked recovery matrix: (recovery_non_human, recovery_human, non_final_cont).
        let long = "Daniel attached a recording and mentioned me. I will inspect and fix duplicate summons.";
        for (summary, exp_rec, exp_human, exp_cont) in [
            (
                run(Some("Skipped already-handled notification."), 0, false, &[]),
                false,
                true,
                false,
            ),
            (run(None, 0, false, &[]), false, false, false),
            (run(None, 0, true, &[]), false, true, false),
            (
                run(Some("Another agent is fixing."), 2, false, &[]),
                false,
                true,
                false,
            ),
            (run(Some(long), 3, false, &[]), true, true, false),
            (run(None, 3, true, &[]), true, true, false),
            (
                run(Some(long), 5, false, &[(30, false, true, false)]),
                false,
                false,
                true,
            ),
            (
                run(None, 1, false, &[(5, false, true, false)]),
                false,
                false,
                true,
            ),
            (
                run(
                    None,
                    0,
                    false,
                    &[(5, false, true, false), (10, true, true, false)],
                ),
                false,
                false,
                false,
            ),
            (
                run(
                    None,
                    0,
                    false,
                    &[(5, false, true, false), (6, false, false, true)],
                ),
                false,
                false,
                false,
            ),
            (
                run(None, 0, false, &[(5, false, true, true)]),
                false,
                false,
                false,
            ),
            (
                run(None, 0, false, &[(5, false, false, false)]),
                false,
                false,
                false,
            ),
            (
                run(
                    None,
                    0,
                    false,
                    &[(4, false, false, false), (5, false, true, false)],
                ),
                false,
                false,
                true,
            ),
        ] {
            assert_eq!(
                (
                    summary.needs_recovery(),
                    summary.needs_recovery_for_turn(true),
                    summary.needs_non_final_continuation()
                ),
                (exp_rec, exp_human, exp_cont)
            );
        }

        // Continuation turn preserves prior doc & uses extended silence threshold without false recovery.
        let mut w = LiveSyncWatchdog::default();
        w.on_turn_started(t0);
        w.on_channel_say(t0 + Duration::from_secs(10), false, true, false);
        let s1 = w.on_turn_ended();
        assert_eq!(s1.last_channel_say_at, Some(t0 + Duration::from_secs(10)));
        w.on_continuation_turn_started(t0 + Duration::from_secs(12), s1.last_channel_say_at);
        for _ in 0..13 {
            w.on_tool();
        }
        assert!(
            w.take_nudge(t0 + Duration::from_secs(250), false, true)
                .is_none()
        );
        assert!(
            w.take_nudge(t0 + Duration::from_secs(500), false, true)
                .is_none()
        );
        for _ in 0..5 {
            w.on_tool();
        }
        let n = w
            .take_nudge(t0 + Duration::from_secs(500), false, true)
            .unwrap();
        assert!(
            n.contains("since your last Channel document update")
                && n.contains("paired with your next tool call")
                && !n.contains("nothing written to the Channel document yet")
        );
        let s2 = w.on_turn_ended();
        assert!(!s2.needs_recovery() && !s2.needs_recovery_for_turn(true));
    }
}
