//! Per-turn timing, reported to the Hub so routing can tell Machines apart.
//!
//! The wrapper observes its provider's own stream, as `runtime_wake_metrics`
//! does, and times each turn: when the prompt was handed over, when the first
//! model output arrived, how long tool calls took (overlapping calls counted
//! once), how many model requests it made and how many tokens it produced.
//! When the turn ends, the timing is sent to the Hub with the model and effort
//! the Run was on. The Hub files it under the Machine and harness of the Run's
//! registration; nothing here names them.
//!
//! Only durations, counts and the model and effort names leave the machine:
//! never message text, tool input, model output or session ids. Sending is
//! best effort and follows the telemetry consent the other client metrics do.

use std::collections::HashSet;
use std::sync::{Mutex, OnceLock};

use serde::Serialize;
use serde_json::Value;
use xmatrix_cli_core::agent_instance_connection::TurnTimingReporter;

/// A turn longer than this is not reported: the Hub refuses it.
const MAX_TURN_MS: u64 = 86_400_000;
/// Tool calls tracked at once; a provider that never closes its calls cannot grow this.
const MAX_OPEN_TOOLS: usize = 256;

/// One finished turn, as sent to the Hub.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct TurnTiming {
    pub started_at_millis: u64,
    pub turn_ms: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub first_output_ms: Option<u64>,
    pub tool_ms: u64,
    /// The harness's own measure of time in model requests (Claude).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub api_ms: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub model_requests: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub output_tokens: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub model: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub effort: Option<String>,
}

#[derive(Debug, Default)]
struct OpenTurn {
    started_at: u64,
    first_output_at: Option<u64>,
    open_tools: HashSet<String>,
    /// When the first of the currently open tool calls began.
    tools_since: Option<u64>,
    tool_ms: u64,
    model_requests: u32,
    output_tokens: Option<u64>,
    api_ms: Option<u64>,
    /// Codex: cumulative output tokens before this turn.
    codex_output_baseline: Option<u64>,
}

impl OpenTurn {
    fn first_output(&mut self, now: u64) {
        self.first_output_at.get_or_insert(now);
    }

    fn tool_started(&mut self, id: &str, now: u64) {
        if id.is_empty() || self.open_tools.len() >= MAX_OPEN_TOOLS {
            return;
        }
        if self.open_tools.insert(id.to_string()) {
            self.tools_since.get_or_insert(now);
        }
    }

    fn tool_ended(&mut self, id: &str, now: u64) {
        if self.open_tools.remove(id) && self.open_tools.is_empty() {
            self.close_tools(now);
        }
    }

    fn close_tools(&mut self, now: u64) {
        if let Some(since) = self.tools_since.take() {
            self.tool_ms = self.tool_ms.saturating_add(now.saturating_sub(since));
        }
        self.open_tools.clear();
    }

    fn finish(mut self, now: u64) -> Option<TurnTiming> {
        self.close_tools(now);
        let turn_ms = now.saturating_sub(self.started_at);
        if turn_ms > MAX_TURN_MS {
            return None;
        }
        Some(TurnTiming {
            started_at_millis: self.started_at,
            turn_ms,
            first_output_ms: self
                .first_output_at
                .map(|at| at.saturating_sub(self.started_at).min(turn_ms)),
            tool_ms: self.tool_ms.min(turn_ms),
            api_ms: self.api_ms.filter(|ms| *ms <= MAX_TURN_MS),
            model_requests: (self.model_requests > 0).then_some(self.model_requests),
            output_tokens: self.output_tokens,
            model: None,
            effort: None,
        })
    }
}

/// Times a Run's turns from its provider's frames. A pure state machine: the
/// caller supplies the clock.
#[derive(Debug, Default)]
pub(crate) struct TurnTimingObserver {
    turn: Option<OpenTurn>,
    /// Codex: the latest cumulative output tokens of the thread.
    codex_output_total: Option<u64>,
}

impl TurnTimingObserver {
    /// The prompt was handed to the harness (Claude, ACP). A prompt joined to
    /// a turn already running belongs to that turn.
    pub(crate) fn prompt_sent(&mut self, now: u64) {
        if self.turn.is_none() {
            self.turn = Some(OpenTurn {
                started_at: now,
                ..OpenTurn::default()
            });
        }
    }

    fn finish(&mut self, now: u64) -> Option<TurnTiming> {
        self.turn.take()?.finish(now)
    }

    /// One Claude stream-json frame of the main agent.
    pub(crate) fn observe_claude(&mut self, frame: &Value, now: u64) -> Option<TurnTiming> {
        let turn = self.turn.as_mut()?;
        let blocks = |kind: &'static str, id: &'static str| {
            frame
                .pointer("/message/content")
                .and_then(Value::as_array)
                .into_iter()
                .flatten()
                .filter(move |block| block.get("type").and_then(Value::as_str) == Some(kind))
                .filter_map(move |block| block.get(id).and_then(Value::as_str))
        };
        match frame.get("type").and_then(Value::as_str) {
            Some("stream_event") => {
                turn.first_output(now);
                if frame.pointer("/event/type").and_then(Value::as_str) == Some("message_start") {
                    turn.model_requests = turn.model_requests.saturating_add(1);
                }
                None
            }
            Some("assistant") => {
                turn.first_output(now);
                for id in blocks("tool_use", "id") {
                    turn.tool_started(id, now);
                }
                None
            }
            Some("user") => {
                for id in blocks("tool_result", "tool_use_id") {
                    turn.tool_ended(id, now);
                }
                None
            }
            Some("result") => {
                // A turn Claude started by itself ends without ending ours.
                if crate::runtime_claude_turn::claude_result_is_cli_originated(frame) {
                    return None;
                }
                turn.output_tokens = frame
                    .pointer("/usage/output_tokens")
                    .and_then(Value::as_u64);
                turn.api_ms = frame.get("duration_api_ms").and_then(Value::as_u64);
                self.finish(now)
            }
            _ => None,
        }
    }

    /// One message from a Codex app-server or ACP provider.
    pub(crate) fn observe_provider(&mut self, message: &Value, now: u64) -> Option<TurnTiming> {
        let params = message.get("params").unwrap_or(&Value::Null);
        match message.get("method").and_then(Value::as_str) {
            Some("session/update") => {
                self.observe_acp_update(params, now);
                None
            }
            Some(method) => self.observe_codex(method, params, now),
            None => self.observe_acp_response(message, now),
        }
    }

    fn observe_codex(&mut self, method: &str, params: &Value, now: u64) -> Option<TurnTiming> {
        if method == "thread/tokenUsage/updated" {
            let output = |path: &str| params.pointer(path).and_then(Value::as_u64);
            let total = output("/tokenUsage/total/outputTokens")?;
            self.codex_output_total = Some(total);
            let turn = self.turn.as_mut()?;
            // Without a total from before the turn, its first update carries
            // the only request it contains so far.
            let baseline = *turn.codex_output_baseline.get_or_insert_with(|| {
                total.saturating_sub(output("/tokenUsage/last/outputTokens").unwrap_or(0))
            });
            turn.model_requests = turn.model_requests.saturating_add(1);
            turn.output_tokens = Some(total.saturating_sub(baseline));
            return None;
        }
        if method == "turn/started" {
            if self.turn.is_none() {
                self.turn = Some(OpenTurn {
                    started_at: now,
                    codex_output_baseline: self.codex_output_total,
                    ..OpenTurn::default()
                });
            }
            return None;
        }
        if method == "turn/completed" {
            return self.finish(now);
        }
        let turn = self.turn.as_mut()?;
        let item_type = params.pointer("/item/type").and_then(Value::as_str);
        if !(method.starts_with("item/") || method.starts_with("rawResponseItem/"))
            || matches!(item_type, Some("userMessage" | "contextCompaction"))
        {
            return None;
        }
        turn.first_output(now);
        // Everything Codex runs for the model, as opposed to what the model writes.
        let tool = item_type.is_some_and(|kind| {
            !matches!(kind, "agentMessage" | "reasoning" | "plan" | "todoList")
        });
        if let (true, Some(id)) = (tool, params.pointer("/item/id").and_then(Value::as_str)) {
            match method {
                "item/started" => turn.tool_started(id, now),
                "item/completed" => turn.tool_ended(id, now),
                _ => {}
            }
        }
        None
    }

    fn observe_acp_update(&mut self, params: &Value, now: u64) {
        let Some(turn) = self.turn.as_mut() else {
            return;
        };
        let update = params.get("update").unwrap_or(&Value::Null);
        let kind = update.get("sessionUpdate").and_then(Value::as_str);
        if !matches!(
            kind,
            Some(
                "agent_message_chunk"
                    | "agent_thought_chunk"
                    | "tool_call"
                    | "tool_call_update"
                    | "plan"
            )
        ) {
            return;
        }
        turn.first_output(now);
        if !matches!(kind, Some("tool_call" | "tool_call_update")) {
            return;
        }
        let Some(id) = update.get("toolCallId").and_then(Value::as_str) else {
            return;
        };
        match update.get("status").and_then(Value::as_str) {
            Some("completed" | "failed" | "cancelled") => turn.tool_ended(id, now),
            // An update without a status (a title, more output) says nothing new about a call.
            None if kind == Some("tool_call_update") => {}
            _ => turn.tool_started(id, now),
        }
    }

    fn observe_acp_response(&mut self, message: &Value, now: u64) -> Option<TurnTiming> {
        let result = message.get("result")?;
        result.get("stopReason")?;
        let turn = self.turn.as_mut()?;
        turn.output_tokens = [
            result.get("usage"),
            result.pointer("/_meta/usage"),
            result.get("_meta"),
        ]
        .into_iter()
        .flatten()
        .find_map(crate::runtime_wake_metrics::acp_usage)
        .and_then(|usage| usage.output_tokens);
        self.finish(now)
    }
}

// ---------------------------------------------------------------------------
// The wrapper's process-wide recorder
// ---------------------------------------------------------------------------

#[derive(Default)]
struct Recorder {
    observer: TurnTimingObserver,
    model: Option<String>,
    effort: Option<String>,
}

fn recorder() -> Option<&'static Mutex<Recorder>> {
    static RECORDER: OnceLock<Option<Mutex<Recorder>>> = OnceLock::new();
    RECORDER
        .get_or_init(|| {
            // Unit tests drive `TurnTimingObserver` directly. Only a
            // daemon-managed Run has a registration to file a turn under.
            if cfg!(test) {
                return None;
            }
            xmatrix_cli_core::run_env::var_os("XMATRIX_RUN_STATUS_FILE")?;
            Some(Mutex::new(Recorder::default()))
        })
        .as_ref()
}

static REPORTER: OnceLock<(tokio::runtime::Handle, TurnTimingReporter)> = OnceLock::new();

/// The Run's relay is registered: finished turns can be sent from here on.
pub(crate) fn set_reporter(reporter: TurnTimingReporter) {
    if let Ok(handle) = tokio::runtime::Handle::try_current() {
        let _ = REPORTER.set((handle, reporter));
    }
}

/// Feeds the Run's observer one frame, and sends the turn it finished, if any.
/// `runtime_wake_metrics` calls this beside its own observer, so both read
/// every provider frame from the same hook.
pub(crate) fn record(observe: impl FnOnce(&mut TurnTimingObserver, u64) -> Option<TurnTiming>) {
    let Some(recorder) = recorder() else {
        return;
    };
    let finished = {
        let mut recorder = recorder.lock().unwrap_or_else(|poison| poison.into_inner());
        let finished = observe(&mut recorder.observer, crate::unix_millis_now());
        finished.map(|timing| TurnTiming {
            model: recorder.model.clone(),
            effort: recorder.effort.clone(),
            ..timing
        })
    };
    let (Some(timing), Some((handle, reporter))) = (finished, REPORTER.get()) else {
        return;
    };
    let Ok(body) = serde_json::to_value(&timing) else {
        return;
    };
    let reporter = reporter.clone();
    handle.spawn(async move { reporter.report(body).await });
}

/// The prompt of a turn was handed to a Claude or ACP harness.
pub(crate) fn record_prompt_sent() {
    record(|observer, now| {
        observer.prompt_sent(now);
        None
    });
}

/// The model the Run is on changed, as its sidecar records it.
pub(crate) fn note_model(model: Option<String>) {
    if let Some(recorder) = recorder() {
        recorder
            .lock()
            .unwrap_or_else(|poison| poison.into_inner())
            .model = model;
    }
}

/// The effort the Run is on changed, as its sidecar records it.
pub(crate) fn note_effort(effort: Option<String>) {
    if let Some(recorder) = recorder() {
        recorder
            .lock()
            .unwrap_or_else(|poison| poison.into_inner())
            .effort = effort;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn a_claude_turn_times_first_output_overlapping_tools_and_requests() {
        let mut observer = TurnTimingObserver::default();
        // Frames before a prompt belong to no turn.
        assert_eq!(
            observer.observe_claude(&json!({"type": "assistant"}), 900),
            None
        );
        observer.prompt_sent(1_000);
        let event = |kind: &str| json!({"type": "stream_event", "event": {"type": kind}});
        assert_eq!(
            observer.observe_claude(&event("message_start"), 1_800),
            None
        );
        observer.observe_claude(&event("content_block_delta"), 1_900);
        let uses = json!({"type": "assistant", "message": {"content": [
            {"type": "text", "text": "never read"},
            {"type": "tool_use", "id": "a"}, {"type": "tool_use", "id": "b"}]}});
        observer.observe_claude(&uses, 2_000);
        let result = |id: &str| json!({"type": "user", "message": {"content": [{"type": "tool_result", "tool_use_id": id}]}});
        // Two calls open together count once: 2000..5000.
        observer.observe_claude(&result("a"), 3_000);
        observer.observe_claude(&result("b"), 5_000);
        observer.observe_claude(&event("message_start"), 5_100);
        // A turn Claude started itself does not end this one.
        let own = json!({"type": "result", "origin": {"kind": "task-notification"}, "usage": {"output_tokens": 9}});
        assert_eq!(observer.observe_claude(&own, 5_200), None);
        let done =
            json!({"type": "result", "duration_api_ms": 4_200, "usage": {"output_tokens": 640}});
        assert_eq!(
            observer.observe_claude(&done, 9_000),
            Some(TurnTiming {
                started_at_millis: 1_000,
                turn_ms: 8_000,
                first_output_ms: Some(800),
                tool_ms: 3_000,
                api_ms: Some(4_200),
                model_requests: Some(2),
                output_tokens: Some(640),
                model: None,
                effort: None,
            })
        );
        // The turn is over: a later frame reports nothing until the next prompt.
        assert_eq!(observer.observe_claude(&done, 9_500), None);
    }

    #[test]
    fn a_codex_turn_counts_its_own_requests_tokens_and_tool_items() {
        let mut observer = TurnTimingObserver::default();
        let message = |method: &str, params: Value| json!({"method": method, "params": params});
        let usage = |total: u64, last: u64| {
            message(
                "thread/tokenUsage/updated",
                json!({"tokenUsage": {"total": {"outputTokens": total}, "last": {"outputTokens": last}}}),
            )
        };
        // An earlier turn's total is this turn's baseline.
        observer.observe_provider(&usage(1_000, 100), 10);
        observer.observe_provider(
            &message("turn/started", json!({"turn": {"id": "t"}})),
            2_000,
        );
        let item = |method: &str, kind: &str, id: &str| {
            message(method, json!({"item": {"type": kind, "id": id}}))
        };
        // The echoed prompt is not model output.
        observer.observe_provider(&item("item/started", "userMessage", "u"), 2_100);
        observer.observe_provider(&item("item/started", "reasoning", "r"), 2_600);
        observer.observe_provider(&item("item/started", "commandExecution", "c"), 3_000);
        observer.observe_provider(&usage(1_050, 50), 3_100);
        observer.observe_provider(&item("item/completed", "commandExecution", "c"), 7_000);
        observer.observe_provider(&usage(1_250, 200), 8_000);
        // A call the provider never closed ends with the turn.
        observer.observe_provider(&item("item/started", "mcpToolCall", "m"), 8_500);
        assert_eq!(
            observer.observe_provider(
                &message("turn/completed", json!({"turn": {"id": "t"}})),
                9_000
            ),
            Some(TurnTiming {
                started_at_millis: 2_000,
                turn_ms: 7_000,
                first_output_ms: Some(600),
                tool_ms: 4_500,
                api_ms: None,
                model_requests: Some(2),
                output_tokens: Some(250),
                model: None,
                effort: None,
            })
        );
    }

    #[test]
    fn an_acp_turn_runs_from_its_prompt_to_its_stop_reason() {
        let mut observer = TurnTimingObserver::default();
        let update =
            |update: Value| json!({"method": "session/update", "params": {"update": update}});
        // A `session/load` replay before any prompt is not a turn.
        observer.observe_provider(&update(json!({"sessionUpdate": "agent_message_chunk"})), 50);
        observer.prompt_sent(100);
        // A prompt joined to the running turn does not restart it.
        observer.prompt_sent(150);
        observer.observe_provider(
            &update(json!({"sessionUpdate": "agent_thought_chunk"})),
            1_300,
        );
        observer.observe_provider(
            &update(json!({"sessionUpdate": "tool_call", "toolCallId": "x", "status": "pending"})),
            2_000,
        );
        observer.observe_provider(
            &update(json!({"sessionUpdate": "tool_call_update", "toolCallId": "x"})),
            2_500,
        );
        observer.observe_provider(&update(json!({"sessionUpdate": "tool_call_update", "toolCallId": "x", "status": "completed"})), 4_000);
        // A response to another request carries no stop reason.
        assert_eq!(
            observer.observe_provider(&json!({"id": 3, "result": {}}), 4_100),
            None
        );
        let stopped = json!({"id": 4, "result": {"stopReason": "end_turn", "_meta": {"usage": {"inputTokens": 10, "outputTokens": 77}}}});
        assert_eq!(
            observer.observe_provider(&stopped, 6_100),
            Some(TurnTiming {
                started_at_millis: 100,
                turn_ms: 6_000,
                first_output_ms: Some(1_200),
                tool_ms: 2_000,
                api_ms: None,
                model_requests: None,
                output_tokens: Some(77),
                model: None,
                effort: None,
            })
        );
    }

    #[test]
    fn a_timing_serializes_without_what_was_not_measured() {
        let timing = TurnTiming {
            started_at_millis: 5,
            turn_ms: 7,
            tool_ms: 0,
            ..TurnTiming::default()
        };
        assert_eq!(
            serde_json::to_value(timing).unwrap(),
            json!({"startedAtMillis": 5, "turnMs": 7, "toolMs": 0})
        );
        // A turn longer than the Hub accepts is not sent at all.
        let mut observer = TurnTimingObserver::default();
        observer.prompt_sent(1);
        assert_eq!(
            observer.observe_provider(
                &json!({"result": {"stopReason": "end_turn"}}),
                MAX_TURN_MS + 2
            ),
            None
        );
    }
}
