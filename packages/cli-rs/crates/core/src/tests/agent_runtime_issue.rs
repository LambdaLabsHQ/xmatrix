use serde_json::json;

use super::*;

fn trace(phase: &str, payload: Value) -> Value {
    json!({"schemaVersion": 1, "phase": phase, "payload": payload})
}

fn obs(t: &mut RuntimeIssueTracker, ch: &str, phase: &str, payload: Value, at: u64) {
    t.observe_trace(ch, &trace(phase, payload), at);
}

fn waiting_state(since_millis: u64) -> AgentRuntimeState {
    AgentRuntimeState {
        waiting: Some(crate::protocol::AgentRuntimeWaiting {
            count: None,
            kind: "tool".into(),
            label: None,
            details: Vec::new(),
            since_millis,
        }),
        ..Default::default()
    }
}

fn active() -> RuntimeIssueTracker {
    let mut t = RuntimeIssueTracker::default();
    t.observe_presence(None, Some("busy"), None, 1_000);
    obs(
        &mut t,
        "ch-1",
        "turn_started",
        json!({"turnId": "turn-1"}),
        1_000,
    );
    t
}

#[test]
fn retry_recovery_isolation_and_advisories() {
    let mut t = active();
    let retrying = json!({"category": "connection", "status": "retrying"});
    obs(&mut t, "ch-1", "runtime_event", retrying.clone(), 2_000);
    obs(&mut t, "ch-1", "runtime_event", retrying, 3_000);
    assert_eq!(
        t.issue,
        Some(AgentRuntimeIssue {
            kind: AgentRuntimeIssueKind::Retrying,
            since_millis: 2_000
        })
    );

    // Non-progress signals, other channels, old turns, and advisories do not recover or replace retry.
    obs(
        &mut t,
        "ch-1",
        "runtime_event",
        json!({"category": "thread", "status": "info"}),
        4_000,
    );
    t.observe_presence(Some("busy"), Some("busy"), None, 5_000);
    obs(
        &mut t,
        "ch-1",
        "turn_started",
        json!({"turnId": "turn-1"}),
        5_100,
    );
    obs(
        &mut t,
        "ch-1",
        "assistant_delta",
        json!({"delta": ""}),
        5_200,
    );
    t.observe_presence(
        Some("busy"),
        Some("busy"),
        Some(&waiting_state(5_250)),
        5_250,
    );
    obs(
        &mut t,
        "ch-2",
        "assistant_delta",
        json!({"delta": "answer"}),
        5_300,
    );
    obs(
        &mut t,
        "ch-1",
        "assistant_delta",
        json!({"turnId": "old", "delta": "answer"}),
        5_400,
    );
    obs(&mut t, "ch-2", "turn_failed", json!({}), 5_500);
    obs(
        &mut t,
        "ch-1",
        "runtime_event",
        json!({"category": "notice", "status": "error", "summary": "PRIVATE"}),
        5_600,
    );
    assert!(t.active);
    assert_eq!(
        t.issue.as_ref().unwrap().kind,
        AgentRuntimeIssueKind::Retrying
    );
    assert_eq!(t.notice.as_ref().unwrap().severity, "error");

    obs(
        &mut t,
        "ch-1",
        "assistant_delta",
        json!({"delta": "answer"}),
        6_000,
    );
    assert!(t.issue.is_none() && t.notice.is_some());
    obs(
        &mut t,
        "ch-1",
        "runtime_event",
        json!({"category": "notice", "status": "info"}),
        6_100,
    );
    t.tick(66_100);
    assert!(t.notice.is_none());
}

#[test]
fn stall_detection_wait_exclusions_and_correlated_or_uncorrelated_tools() {
    let mut t = active();
    t.tick(1_000 + NO_PROGRESS_MS - 1);
    assert!(t.issue.is_none());
    t.observe_presence(Some("busy"), Some("busy"), None, 1_000 + NO_PROGRESS_MS);
    t.tick(1_000 + NO_PROGRESS_MS);
    assert_eq!(
        t.issue.as_ref().unwrap().kind,
        AgentRuntimeIssueKind::Stalled
    );

    let wait = waiting_state(2_000);
    t.observe_presence(Some("busy"), Some("busy"), Some(&wait), 400_000);
    t.tick(900_000);
    assert!(t.issue.is_none());
    t.observe_presence(Some("busy"), Some("busy"), None, 900_000);
    t.tick(900_001);
    assert!(t.issue.is_none());

    for (start_p, start_v, end_p, end_v) in [
        (
            "tool_call_started",
            json!({"item": {"id": "tool-1"}}),
            "tool_result",
            json!({"item": {"tool_use_id": "tool-1"}}),
        ),
        (
            "tool_call",
            json!({"update": {"toolCallId": "1", "status": "pending"}}),
            "tool_call_update",
            json!({"update": {"toolCallId": "1", "status": "completed"}}),
        ),
        (
            "runtime_event",
            json!({"category": "tool", "status": "started", "itemId": "1"}),
            "runtime_event",
            json!({"category": "tool", "status": "completed", "itemId": "1"}),
        ),
    ] {
        let mut tr = active();
        obs(&mut tr, "ch-1", start_p, start_v, 2_000);
        tr.tick(2_000 + NO_PROGRESS_MS);
        assert!(tr.issue.is_none());
        obs(&mut tr, "ch-1", end_p, end_v, 400_000);
        tr.tick(400_000 + NO_PROGRESS_MS);
        let issue = tr.issue.unwrap();
        assert_eq!(
            (issue.kind, issue.since_millis),
            (AgentRuntimeIssueKind::Stalled, 400_000)
        );
    }

    // Uncorrelated tool suppresses stall guesses until the next turn.
    let mut t = active();
    obs(&mut t, "ch-1", "tool_call_started", json!({}), 2_000);
    t.tick(9_000_000);
    assert!(t.issue.is_none());
    t.observe_presence(Some("busy"), Some("idle"), None, 10_000_000);
    t.observe_presence(Some("idle"), Some("busy"), None, 10_001_000);
    t.tick(10_001_000 + NO_PROGRESS_MS);
    assert_eq!(t.issue.unwrap().kind, AgentRuntimeIssueKind::Stalled);
}

#[test]
fn failure_persistence_cancel_and_ignored_non_failure_traces() {
    let mut t = active();
    t.observe_failure(Some("ch-1"), 2_000);
    t.observe_presence(Some("busy"), Some("idle"), None, 3_000);
    t.tick(4_000_000);
    assert_eq!(
        t.issue.as_ref().unwrap().kind,
        AgentRuntimeIssueKind::Failed
    );
    t.observe_presence(Some("idle"), Some("busy"), None, 4_001_000);
    assert!(t.issue.is_none());
    obs(
        &mut t,
        "ch-1",
        "runtime_event",
        json!({"category": "connection", "status": "retrying"}),
        4_002_000,
    );
    obs(&mut t, "ch-1", "turn_cancelled", json!({}), 4_003_000);
    t.tick(5_000_000);
    assert!(t.issue.is_none());

    let mut t = active();
    for ignored in [
        json!({"phase": "runtime_event", "payload": {"category": "error", "status": "failed"}}),
        trace(
            "assistant_delta",
            json!({"delta": "Connection failed: error sending request"}),
        ),
        trace(
            "runtime_event",
            json!({"category": "tool", "status": "failed", "itemId": "tool-1"}),
        ),
        trace(
            "runtime_event",
            json!({"category": "quota", "status": "warning"}),
        ),
    ] {
        t.observe_trace("ch-1", &ignored, 2_000);
        assert!(t.issue.is_none());
    }
}

fn turn_state(channel: &str, thread: Option<&str>, turn: Option<&str>) -> AgentRuntimeState {
    AgentRuntimeState {
        active_channel_id: Some(channel.into()),
        active_thread_id: thread.map(str::to_owned),
        active_turn_id: turn.map(str::to_owned),
        ..Default::default()
    }
}

#[test]
fn same_execution_multi_turn_recovery_continuations_and_presence_turn_switch() {
    // 1. Busy ACP auto-recovery: Turn 1 fails, Turn 2 starts in same execution
    // (both same turnId after restart and new turnId) -> clears Failed and tracks Turn 2.
    for (next_thread, next_turn) in [("sess-1", "turn-1"), ("sess-2", "turn-2")] {
        let mut t = active();
        obs(
            &mut t,
            "ch-1",
            "turn_failed",
            json!({"threadId": "sess-1", "turnId": "turn-1"}),
            2_000,
        );
        assert_eq!(
            t.issue.as_ref().unwrap().kind,
            AgentRuntimeIssueKind::Failed
        );
        obs(
            &mut t,
            "ch-1",
            "turn_started",
            json!({"threadId": next_thread, "turnId": next_turn}),
            3_000,
        );
        assert!(t.active && t.issue.is_none());
        obs(
            &mut t,
            "ch-1",
            "runtime_event",
            json!({"threadId": next_thread, "turnId": next_turn, "category": "connection", "status": "retrying"}),
            4_000,
        );
        assert_eq!(
            t.issue.as_ref().unwrap().kind,
            AgentRuntimeIssueKind::Retrying
        );
        obs(
            &mut t,
            "ch-1",
            "assistant_delta",
            json!({"threadId": next_thread, "turnId": next_turn, "delta": "ok"}),
            5_000,
        );
        assert!(t.issue.is_none());
    }

    // Idle failed state ignores a stray turn_started until presence becomes busy again.
    let mut idle_failed = active();
    obs(
        &mut idle_failed,
        "ch-1",
        "turn_failed",
        json!({"turnId": "turn-1"}),
        2_000,
    );
    idle_failed.observe_presence(Some("busy"), Some("idle"), None, 2_500);
    obs(
        &mut idle_failed,
        "ch-1",
        "turn_started",
        json!({"turnId": "turn-2"}),
        3_000,
    );
    assert_eq!(
        idle_failed.issue.as_ref().unwrap().kind,
        AgentRuntimeIssueKind::Failed
    );
    assert!(!idle_failed.active);

    // 2. Non-final continuation & reactive wakeup while busy: Turn 1 completes,
    // stale Turn 1 presence does not re-activate it, Turn 2 (bg-1) is fully tracked.
    let mut t = active();
    obs(
        &mut t,
        "ch-1",
        "turn_completed",
        json!({"threadId": "sess-1", "turnId": "turn-1"}),
        2_000,
    );
    assert!(!t.active && t.issue.is_none());
    let stale_t1 = turn_state("ch-1", Some("sess-1"), Some("turn-1"));
    t.observe_presence(Some("busy"), None, Some(&stale_t1), 2_100);
    assert!(!t.active);
    obs(
        &mut t,
        "ch-1",
        "turn_started",
        json!({"threadId": "sess-1", "turnId": "bg-1"}),
        3_000,
    );
    assert!(t.active);
    t.tick(3_000 + NO_PROGRESS_MS);
    assert_eq!(
        t.issue.as_ref().unwrap().kind,
        AgentRuntimeIssueKind::Stalled
    );
    obs(
        &mut t,
        "ch-1",
        "turn_failed",
        json!({"threadId": "sess-1", "turnId": "bg-1"}),
        400_000,
    );
    assert_eq!(
        t.issue.as_ref().unwrap().kind,
        AgentRuntimeIssueKind::Failed
    );

    // 3. Codex capacity retry / goal continuation: Turn 2 starts while Turn 1 is still active
    // with Retrying -> clears Turn 1's Retrying and observes Turn 2's traces.
    let mut t = active();
    obs(
        &mut t,
        "ch-1",
        "runtime_event",
        json!({"threadId": "th-1", "turnId": "turn-1", "category": "connection", "status": "retrying"}),
        2_000,
    );
    assert_eq!(
        t.issue.as_ref().unwrap().kind,
        AgentRuntimeIssueKind::Retrying
    );
    obs(
        &mut t,
        "ch-1",
        "runtime_event",
        json!({"threadId": "th-1", "turnId": "turn-2", "category": "turn", "status": "started"}),
        3_000,
    );
    assert!(t.active && t.issue.is_none());
    t.tick(3_000 + NO_PROGRESS_MS);
    assert_eq!(
        t.issue.as_ref().unwrap().kind,
        AgentRuntimeIssueKind::Stalled
    );

    // 4. Busy presence advancing active_turn_id clears prior turn's Failed/tools,
    // while same active_turn_id does not clear Failed.
    let mut t = active();
    t.observe_failure(Some("ch-1"), 2_000);
    let same_turn = turn_state("ch-1", Some("th-1"), Some("turn-1"));
    t.observe_presence(Some("busy"), Some("busy"), Some(&same_turn), 2_500);
    assert_eq!(
        t.issue.as_ref().unwrap().kind,
        AgentRuntimeIssueKind::Failed
    );
    let next_turn = turn_state("ch-1", Some("th-1"), Some("turn-2"));
    t.observe_presence(Some("busy"), Some("busy"), Some(&next_turn), 3_000);
    assert!(t.active && t.issue.is_none());
}

#[test]
fn observe_tool_handles_all_acp_terminal_statuses_case_insensitively_and_tool_call_delta() {
    for terminal in [
        "canceled",
        "ERROR",
        "Done",
        "succeeded",
        "finished",
        "rejected",
        "aborted",
    ] {
        let mut t = active();
        obs(
            &mut t,
            "ch-1",
            "tool_call",
            json!({"update": {"toolCallId": "tc-1", "status": "in_progress"}}),
            2_000,
        );
        // tool_call_delta counts as progress without leaving an uncorrelated open tool.
        obs(
            &mut t,
            "ch-1",
            "runtime_event",
            json!({"category": "connection", "status": "retrying"}),
            2_500,
        );
        obs(
            &mut t,
            "ch-1",
            "tool_call_delta",
            json!({"details": {"toolCall": {"tool_name": "bash", "output": "working"}}}),
            3_000,
        );
        assert!(t.issue.is_none());
        t.tick(3_000 + NO_PROGRESS_MS);
        assert!(t.issue.is_none(), "open tool should still suppress stall");

        obs(
            &mut t,
            "ch-1",
            "tool_call_update",
            json!({"update": {"toolCallId": "tc-1", "status": terminal}}),
            400_000,
        );
        t.tick(400_000 + NO_PROGRESS_MS);
        assert_eq!(
            t.issue.as_ref().map(|i| (i.kind, i.since_millis)),
            Some((AgentRuntimeIssueKind::Stalled, 400_000)),
            "terminal status {terminal} must close the open tool"
        );
    }
}
