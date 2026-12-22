//! Host side of a trace history read, including a live delta that waits
//! (long-polls) for an event newer than its watermark.

use std::sync::Mutex;

use crate::agent_instance_connection::now_ms;
use crate::agent_trace_store::{
    AgentHostTraceAvailability, AgentHostTraceHistory, AgentHostTraceHistoryQuery,
    AgentHostTraceStore,
};
use crate::protocol::AgentInstanceClientMessage;

/// Longest a live trace delta may wait on the host for a newer event.
pub(crate) const TRACE_HISTORY_MAX_WAIT_MS: u32 = 25_000;
/// Waiting reads held at once on one connection; past this a read answers now.
pub(crate) const TRACE_HISTORY_MAX_WAITS: usize = 16;

pub(crate) struct TraceHistoryRead {
    pub(crate) received_order: bool,
    pub(crate) request_id: String,
    pub(crate) instance_id: String,
    pub(crate) max_events: usize,
    pub(crate) max_bytes: Option<usize>,
    pub(crate) since: Option<String>,
    pub(crate) before: Option<String>,
}

impl TraceHistoryRead {
    pub(crate) fn response(&self, history: AgentHostTraceHistory) -> AgentInstanceClientMessage {
        AgentInstanceClientMessage::TraceHistoryResult {
            request_id: self.request_id.clone(),
            instance_id: self.instance_id.clone(),
            availability: history.availability.as_str().to_string(),
            complete: history.complete,
            events: history.events,
            next_cursor: history.next_cursor,
        }
    }
}

pub(crate) fn read_trace_history(
    store: &Mutex<AgentHostTraceStore>,
    read: &TraceHistoryRead,
) -> AgentHostTraceHistory {
    let query = AgentHostTraceHistoryQuery {
        received_order: read.received_order,
        max_events: read.max_events,
        max_bytes: read.max_bytes,
        since: read.since.as_deref(),
        before: read.before.as_deref(),
    };
    match store.lock() {
        Ok(mut store) => store.history(&read.instance_id, query, now_ms()),
        Err(_) => AgentHostTraceHistory {
            availability: AgentHostTraceAvailability::Unavailable,
            complete: false,
            events: Vec::new(),
            next_cursor: None,
        },
    }
}

pub(crate) fn try_start_trace_wait(waits: &std::sync::atomic::AtomicUsize) -> bool {
    crate::atomic_limit::try_reserve(waits, 1, TRACE_HISTORY_MAX_WAITS)
}

/// Answer a `since` delta once it holds more than it did when asked, the
/// history stops being available, or `wait` elapses. `since` is inclusive,
/// so the events already at the watermark are the baseline, not news.
pub(crate) async fn wait_for_trace_history(
    store: &Mutex<AgentHostTraceStore>,
    read: &TraceHistoryRead,
    wait: std::time::Duration,
) -> AgentHostTraceHistory {
    let deadline = tokio::time::Instant::now() + wait;
    let Some(signal) = store.lock().ok().map(|store| store.change_signal()) else {
        return read_trace_history(store, read);
    };
    let mut baseline = None;
    loop {
        // Register before reading, so an event recorded in between still wakes us.
        let notified = signal.notified();
        tokio::pin!(notified);
        notified.as_mut().enable();
        let history = read_trace_history(store, read);
        let count = history.events.len();
        let settled = history.availability != AgentHostTraceAvailability::Available
            || count >= read.max_events
            || baseline.is_some_and(|baseline| count > baseline);
        if settled || tokio::time::Instant::now() >= deadline {
            return history;
        }
        baseline.get_or_insert(count);
        if tokio::time::timeout_at(deadline, notified).await.is_err() {
            return read_trace_history(store, read);
        }
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;
    use std::time::{Duration, Instant};

    use super::*;
    use crate::test_support::test_agent;

    fn trace_store_with(events: &[(&str, &str)]) -> Arc<Mutex<AgentHostTraceStore>> {
        let store = Arc::new(Mutex::new(AgentHostTraceStore::default()));
        {
            let mut guard = store.lock().unwrap();
            guard.bind_session(&test_agent("instance:1"), now_ms());
            for (id, at) in events {
                guard.record(
                    "channel:1",
                    serde_json::json!({ "phase": "tool_call" }),
                    (*id).into(),
                    (*at).into(),
                    now_ms(),
                );
            }
        }
        store
    }

    fn read_req(since: &str) -> TraceHistoryRead {
        TraceHistoryRead {
            received_order: false,
            request_id: "request:1".into(),
            instance_id: "instance:1".into(),
            max_events: 500,
            max_bytes: None,
            since: Some(since.into()),
            before: None,
        }
    }

    #[tokio::test]
    async fn waiting_delta_answers_on_new_event_termination_or_timeout_and_bounds_waits() {
        let req = read_req("2026-07-20T00:00:01Z");

        // 1. Answers immediately when a newer event lands.
        let store = trace_store_with(&[("event:1", "2026-07-20T00:00:01Z")]);
        let rec = store.clone();
        tokio::spawn(async move {
            tokio::time::sleep(Duration::from_millis(50)).await;
            rec.lock().unwrap().record(
                "channel:1",
                serde_json::json!({ "phase": "tool_call" }),
                "event:2".into(),
                "2026-07-20T00:00:02Z".into(),
                now_ms(),
            );
        });
        async fn wait_promptly(
            store: &Arc<Mutex<AgentHostTraceStore>>,
            req: &TraceHistoryRead,
        ) -> AgentHostTraceHistory {
            let started = Instant::now();
            let history = wait_for_trace_history(store, req, Duration::from_secs(10)).await;
            assert!(started.elapsed() < Duration::from_secs(5));
            history
        }

        let history = wait_promptly(&store, &req).await;
        assert_eq!(
            history
                .events
                .iter()
                .map(|e| e.id.as_str())
                .collect::<Vec<_>>(),
            ["event:2", "event:1"]
        );

        // 2. Inclusive watermark alone is baseline and waits out the deadline.
        let store = trace_store_with(&[("event:1", "2026-07-20T00:00:01Z")]);
        let started = Instant::now();
        let history = wait_for_trace_history(&store, &req, Duration::from_millis(200)).await;
        assert!(started.elapsed() >= Duration::from_millis(200));
        assert_eq!(
            (history.availability, history.events.len()),
            (AgentHostTraceAvailability::Available, 1)
        );

        // 3. Answers promptly when the session ends.
        let store = trace_store_with(&[("event:1", "2026-07-20T00:00:01Z")]);
        let term = store.clone();
        tokio::spawn(async move {
            tokio::time::sleep(Duration::from_millis(50)).await;
            term.lock().unwrap().terminate(None);
        });
        let history = wait_promptly(&store, &req).await;
        assert_eq!(history.availability, AgentHostTraceAvailability::Expired);

        // 4. Per-connection wait cap.
        let waits = std::sync::atomic::AtomicUsize::new(0);
        for _ in 0..TRACE_HISTORY_MAX_WAITS {
            assert!(try_start_trace_wait(&waits));
        }
        assert!(!try_start_trace_wait(&waits));
    }
}
