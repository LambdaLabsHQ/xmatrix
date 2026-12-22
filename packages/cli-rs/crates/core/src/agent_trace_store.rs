use std::collections::{HashSet, VecDeque};
use std::sync::Arc;

use tokio::sync::Notify;

use serde::{Deserialize, Serialize};

use crate::protocol::SerializedAgent;

/// Retention: how much of one Instance's trace the host keeps readable.
pub(crate) const HOST_TRACE_MAX_EVENTS: usize = 5_000;
pub(crate) const HOST_TRACE_MAX_BYTES: usize = 16 * 1024 * 1024;
pub(crate) const HOST_TRACE_MAX_AGE_MS: u64 = 24 * 60 * 60 * 1_000;
/// One event larger than this is dropped (and the history marked incomplete)
/// so any single event still fits one Hub page.
pub(crate) const HOST_TRACE_MAX_EVENT_BYTES: usize = 512 * 1024;
/// One page of a history read. Retention is paged through `before` cursors;
/// a page never exceeds these bounds, whatever the caller asks for.
pub(crate) const HOST_TRACE_PAGE_MAX_EVENTS: usize = 500;
pub(crate) const HOST_TRACE_PAGE_MAX_BYTES: usize = 512 * 1024;
const HOST_TRACE_TERMINAL_TOMBSTONES: usize = 32;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AgentTraceOrder {
    pub stream_id: String,
    pub sequence: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AgentHostTraceEvent {
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub trace_order: Option<AgentTraceOrder>,
    pub id: String,
    #[serde(rename = "type")]
    pub event_type: String,
    pub workspace_user_id: String,
    pub agent_id: String,
    pub agent_name: String,
    pub channel_id: String,
    pub metadata: serde_json::Value,
    pub timestamp: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum AgentHostTraceAvailability {
    Available,
    Unavailable,
    Expired,
}

impl AgentHostTraceAvailability {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Available => "available",
            Self::Unavailable => "unavailable",
            Self::Expired => "expired",
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub(crate) struct AgentHostTraceHistory {
    pub availability: AgentHostTraceAvailability,
    /// No older retained event remains and nothing was ever evicted.
    pub complete: bool,
    /// Newest first in the requested receive order, or legacy (instant, id) order.
    pub events: Vec<AgentHostTraceEvent>,
    /// Pass back as `before` to read the next older page.
    pub next_cursor: Option<String>,
}

/// One page request. `since` bounds the newest side (inclusive), `before`
/// the oldest side (exclusive cursor from a previous page).
#[derive(Debug, Clone, Copy, Default)]
pub(crate) struct AgentHostTraceHistoryQuery<'a> {
    pub received_order: bool,
    pub max_events: usize,
    pub max_bytes: Option<usize>,
    pub since: Option<&'a str>,
    pub before: Option<&'a str>,
}

#[derive(Debug, Clone)]
struct BoundTraceSession {
    stream_id: String,
    next_sequence: u64,
    instance_id: String,
    owner_user_id: String,
    agent_id: String,
    agent_name: String,
    agent_type: String,
}

#[derive(Debug, Clone)]
struct StoredTraceEvent {
    event: AgentHostTraceEvent,
    timestamp_epoch_nanos: i128,
    encoded_bytes: usize,
    recorded_at_ms: u64,
}

/// Process-local, session-scoped trace authority for one Agent Instance.
///
/// The store deliberately owns no cloud path. A transient network disconnect
/// does not touch it; only a real terminal transition clears the live binding.
/// TTL expiry clears the old history window but a still-live session can begin
/// a new suffix. Bounded eviction is explicit through `complete=false` so a
/// caller cannot mistake a retained suffix for complete history.
#[derive(Debug, Default)]
pub(crate) struct AgentHostTraceStore {
    session: Option<BoundTraceSession>,
    events: VecDeque<StoredTraceEvent>,
    encoded_bytes: usize,
    truncated: bool,
    history_expired: bool,
    terminal_instances: VecDeque<String>,
    terminal_instance_set: HashSet<String>,
    /// Woken whenever the readable history changes, so a waiting read can
    /// answer as soon as a new event lands.
    changed: Arc<Notify>,
}

impl AgentHostTraceStore {
    pub(crate) fn change_signal(&self) -> Arc<Notify> {
        self.changed.clone()
    }

    pub(crate) fn bind_session(&mut self, agent: &SerializedAgent, now_ms: u64) {
        let Some(instance_id) = non_empty(agent.instance_id.as_deref()) else {
            self.clear_active();
            return;
        };
        self.prune_expired(now_ms);
        if self
            .session
            .as_ref()
            .is_some_and(|session| session.instance_id == instance_id)
        {
            if let Some(session) = self.session.as_mut() {
                session.owner_user_id = agent.user_id.clone();
                session.agent_id = agent.id.clone();
                session.agent_name = agent.name.clone();
                session.agent_type = agent.agent_type.clone();
            }
            return;
        }

        self.clear_active();
        if self.terminal_instance_set.contains(instance_id) {
            return;
        }
        self.session = Some(BoundTraceSession {
            stream_id: uuid::Uuid::new_v4().to_string(),
            next_sequence: 1,
            instance_id: instance_id.to_string(),
            owner_user_id: agent.user_id.clone(),
            agent_id: agent.id.clone(),
            agent_name: agent.name.clone(),
            agent_type: agent.agent_type.clone(),
        });
    }

    pub fn record(
        &mut self,
        channel_id: &str,
        payload: serde_json::Value,
        event_id: String,
        timestamp: String,
        now_ms: u64,
    ) {
        self.prune_expired(now_ms);
        let Some(session) = self.session.clone() else {
            return;
        };
        if self.history_expired {
            // TTL expiration ends only the previous retention window. The
            // live Agent Instance remains authoritative and may begin a new
            // bounded suffix, which must not claim whole-session completeness.
            self.history_expired = false;
            self.truncated = true;
        }
        let Some(channel_id) = non_empty(Some(channel_id)) else {
            self.truncated = true;
            return;
        };
        let payload = force_session_agent(payload, &session);
        let event = AgentHostTraceEvent {
            trace_order: Some(AgentTraceOrder {
                stream_id: session.stream_id,
                sequence: session.next_sequence,
            }),
            id: event_id,
            event_type: "event_published".to_string(),
            workspace_user_id: session.owner_user_id,
            agent_id: session.agent_id,
            agent_name: session.agent_name,
            channel_id: channel_id.to_string(),
            metadata: serde_json::json!({
                "eventType": "llm_trace",
                "payload": payload,
            }),
            timestamp,
        };
        let Some(timestamp_epoch_nanos) = trace_timestamp_epoch_nanos(&event.timestamp) else {
            self.truncated = true;
            return;
        };
        let Ok(encoded) = serde_json::to_vec(&event) else {
            self.truncated = true;
            return;
        };
        if encoded.len() > HOST_TRACE_MAX_EVENT_BYTES {
            self.truncated = true;
            return;
        }
        if session.next_sequence >= 9_007_199_254_740_991 {
            self.truncated = true;
            return;
        }
        self.session.as_mut().unwrap().next_sequence += 1;
        self.encoded_bytes = self.encoded_bytes.saturating_add(encoded.len());
        self.events.push_back(StoredTraceEvent {
            timestamp_epoch_nanos,
            event,
            encoded_bytes: encoded.len(),
            recorded_at_ms: now_ms,
        });
        while self.events.len() > HOST_TRACE_MAX_EVENTS || self.encoded_bytes > HOST_TRACE_MAX_BYTES
        {
            self.evict_oldest();
        }
        self.changed.notify_waiters();
    }

    pub(crate) fn history(
        &mut self,
        instance_id: &str,
        query: AgentHostTraceHistoryQuery<'_>,
        now_ms: u64,
    ) -> AgentHostTraceHistory {
        self.prune_expired(now_ms);
        if self.terminal_instance_set.contains(instance_id) {
            return empty_history(AgentHostTraceAvailability::Expired);
        }
        let Some(session) = self.session.as_ref() else {
            return empty_history(AgentHostTraceAvailability::Unavailable);
        };
        if session.instance_id != instance_id {
            return empty_history(AgentHostTraceAvailability::Unavailable);
        }
        if self.history_expired && self.events.is_empty() {
            return empty_history(AgentHostTraceAvailability::Expired);
        }
        let received_since = query
            .since
            .filter(|_| query.received_order)
            .and_then(parse_received_cursor);
        let received_before = query
            .before
            .filter(|_| query.received_order)
            .and_then(parse_received_cursor);
        for cursor in [&received_since, &received_before].into_iter().flatten() {
            if cursor.0 != session.stream_id {
                return empty_history(AgentHostTraceAvailability::Expired);
            }
        }
        let since = match query
            .since
            .filter(|_| received_since.is_none())
            .map(trace_timestamp_epoch_nanos)
        {
            Some(None) => return empty_history(AgentHostTraceAvailability::Available),
            since => since.flatten(),
        };
        let before = match query
            .before
            .filter(|_| received_before.is_none())
            .map(parse_trace_cursor)
        {
            Some(None) => return empty_history(AgentHostTraceAvailability::Available),
            before => before.flatten(),
        };
        let mut eligible = self
            .events
            .iter()
            .rev()
            .filter(|stored| {
                let sequence = stored.event.trace_order.as_ref().unwrap().sequence;
                received_since
                    .as_ref()
                    .is_none_or(|(_, since)| sequence >= *since)
                    && received_before
                        .as_ref()
                        .is_none_or(|(_, before)| sequence < *before)
                    && since.is_none_or(|waterline| stored.timestamp_epoch_nanos >= waterline)
                    && before.as_ref().is_none_or(|(timestamp, id)| {
                        (stored.timestamp_epoch_nanos, stored.event.id.as_str())
                            < (*timestamp, id.as_str())
                    })
            })
            .collect::<Vec<_>>();
        if !query.received_order {
            eligible.sort_by(|left, right| {
                (right.timestamp_epoch_nanos, right.event.id.as_str())
                    .cmp(&(left.timestamp_epoch_nanos, left.event.id.as_str()))
            });
        }
        let max_events = query.max_events.clamp(1, HOST_TRACE_PAGE_MAX_EVENTS);
        let max_bytes = query
            .max_bytes
            .unwrap_or(HOST_TRACE_PAGE_MAX_BYTES)
            .clamp(1, HOST_TRACE_PAGE_MAX_BYTES);
        let mut page_bytes = 0usize;
        let mut page = Vec::new();
        for stored in &eligible {
            // The first event is always taken so a page can never stall.
            if page.len() >= max_events
                || (!page.is_empty() && page_bytes + stored.encoded_bytes > max_bytes)
            {
                break;
            }
            page_bytes += stored.encoded_bytes;
            page.push(*stored);
        }
        let next_cursor = (page.len() < eligible.len())
            .then(|| {
                page.last().map(|stored| {
                    if query.received_order {
                        received_cursor(stored.event.trace_order.as_ref().unwrap())
                    } else {
                        trace_cursor(&stored.event)
                    }
                })
            })
            .flatten();
        AgentHostTraceHistory {
            availability: AgentHostTraceAvailability::Available,
            complete: !self.truncated && next_cursor.is_none(),
            events: page
                .into_iter()
                .map(|stored| {
                    let mut event = stored.event.clone();
                    if !query.received_order {
                        event.trace_order = None;
                    }
                    event
                })
                .collect(),
            next_cursor,
        }
    }

    /// Reap trace payloads whose host-local retention window has elapsed.
    ///
    /// The connection host calls this on a timer so a silent or paused live
    /// session cannot keep payloads past their TTL merely because no bind,
    /// record, or history operation happens. Expiry deliberately preserves
    /// the live session binding so a resumed session may start a new suffix.
    pub(crate) fn reap_expired(&mut self, now_ms: u64) {
        self.prune_expired(now_ms);
    }

    pub(crate) fn terminate(&mut self, instance_id: Option<&str>) {
        let terminal_id = instance_id
            .and_then(|value| non_empty(Some(value)).map(str::to_string))
            .or_else(|| {
                self.session
                    .as_ref()
                    .map(|session| session.instance_id.clone())
            });
        self.clear_active();
        if let Some(instance_id) = terminal_id {
            self.remember_terminal(instance_id);
        }
        self.changed.notify_waiters();
    }

    #[cfg(test)]
    pub(crate) fn current_instance_id(&self) -> Option<&str> {
        self.session
            .as_ref()
            .map(|session| session.instance_id.as_str())
    }

    #[cfg(test)]
    pub(crate) fn retained_event_count(&self) -> usize {
        self.events.len()
    }

    #[cfg(test)]
    pub(crate) fn has_expired_history(&self) -> bool {
        self.history_expired
    }

    fn prune_expired(&mut self, now_ms: u64) {
        let had_events = !self.events.is_empty();
        let mut expired_any = false;
        while self.events.front().is_some_and(|event| {
            now_ms.saturating_sub(event.recorded_at_ms) > HOST_TRACE_MAX_AGE_MS
        }) {
            self.evict_oldest();
            expired_any = true;
        }
        if had_events && expired_any && self.events.is_empty() {
            self.history_expired = true;
        }
    }

    fn evict_oldest(&mut self) {
        if let Some(event) = self.events.pop_front() {
            self.encoded_bytes = self.encoded_bytes.saturating_sub(event.encoded_bytes);
            self.truncated = true;
        }
    }

    fn clear_active(&mut self) {
        self.session = None;
        self.events.clear();
        self.encoded_bytes = 0;
        self.truncated = false;
        self.history_expired = false;
    }

    fn remember_terminal(&mut self, instance_id: String) {
        if !self.terminal_instance_set.insert(instance_id.clone()) {
            return;
        }
        self.terminal_instances.push_back(instance_id);
        while self.terminal_instances.len() > HOST_TRACE_TERMINAL_TOMBSTONES {
            if let Some(expired) = self.terminal_instances.pop_front() {
                self.terminal_instance_set.remove(&expired);
            }
        }
    }
}

pub(crate) fn trace_timestamp_now() -> String {
    time::OffsetDateTime::now_utc()
        .format(&time::format_description::well_known::Rfc3339)
        .unwrap_or_else(|_| "1970-01-01T00:00:00Z".to_string())
}

fn trace_timestamp_epoch_nanos(value: &str) -> Option<i128> {
    if !trace_timestamp_has_supported_rfc3339_shape(value) {
        return None;
    }
    time::OffsetDateTime::parse(value, &time::format_description::well_known::Rfc3339)
        .ok()
        .map(time::OffsetDateTime::unix_timestamp_nanos)
}

fn trace_timestamp_has_supported_rfc3339_shape(value: &str) -> bool {
    let bytes = value.as_bytes();
    if bytes.len() < 20
        || bytes.get(4) != Some(&b'-')
        || bytes.get(7) != Some(&b'-')
        || !matches!(bytes.get(10), Some(b'T' | b't'))
        || bytes.get(13) != Some(&b':')
        || bytes.get(16) != Some(&b':')
        || !bytes[..4]
            .iter()
            .chain(&bytes[5..7])
            .chain(&bytes[8..10])
            .chain(&bytes[11..13])
            .chain(&bytes[14..16])
            .chain(&bytes[17..19])
            .all(u8::is_ascii_digit)
        || bytes[17] > b'5'
    {
        return false;
    }

    let mut offset_start = 19;
    if bytes.get(offset_start) == Some(&b'.') {
        offset_start += 1;
        let fraction_start = offset_start;
        while bytes.get(offset_start).is_some_and(u8::is_ascii_digit) {
            offset_start += 1;
        }
        if !(1..=9).contains(&(offset_start - fraction_start)) {
            return false;
        }
    }

    match &bytes[offset_start..] {
        [b'Z' | b'z'] => true,
        [b'+' | b'-', h1, h2, b':', m1, m2] => [h1, h2, m1, m2]
            .into_iter()
            .all(|digit| digit.is_ascii_digit()),
        _ => false,
    }
}

/// A page cursor names the oldest event of the previous page. Hub derives the
/// same shape from any event it stops at, so both sides must agree on it.
fn trace_cursor(event: &AgentHostTraceEvent) -> String {
    format!("{}|{}", event.timestamp, event.id)
}

fn received_cursor(order: &AgentTraceOrder) -> String {
    format!("received:{}:{}", order.stream_id, order.sequence)
}

fn parse_received_cursor(cursor: &str) -> Option<(String, u64)> {
    let (stream, sequence) = cursor.strip_prefix("received:")?.split_once(':')?;
    if uuid::Uuid::parse_str(stream).ok()?.to_string() != stream || sequence.starts_with('0') {
        return None;
    }
    if sequence.len() > 16 || !sequence.bytes().all(|byte| byte.is_ascii_digit()) {
        return None;
    }
    let sequence = sequence.parse::<u64>().ok()?;
    (sequence > 0 && sequence <= 9_007_199_254_740_991).then(|| (stream.into(), sequence))
}

fn parse_trace_cursor(cursor: &str) -> Option<(i128, String)> {
    let (timestamp, id) = cursor.split_once('|')?;
    if id.is_empty() || id.len() > 160 {
        return None;
    }
    Some((trace_timestamp_epoch_nanos(timestamp)?, id.to_string()))
}

fn empty_history(availability: AgentHostTraceAvailability) -> AgentHostTraceHistory {
    AgentHostTraceHistory {
        availability,
        complete: false,
        events: Vec::new(),
        next_cursor: None,
    }
}

fn non_empty(value: Option<&str>) -> Option<&str> {
    value.map(str::trim).filter(|value| !value.is_empty())
}

fn force_session_agent(
    mut payload: serde_json::Value,
    session: &BoundTraceSession,
) -> serde_json::Value {
    let Some(record) = payload.as_object_mut() else {
        return payload;
    };
    let mut agent = record
        .get("agent")
        .and_then(serde_json::Value::as_object)
        .cloned()
        .unwrap_or_default();
    agent.insert(
        "id".to_string(),
        serde_json::Value::String(session.agent_id.clone()),
    );
    agent.insert(
        "instanceId".to_string(),
        serde_json::Value::String(session.instance_id.clone()),
    );
    agent.insert(
        "runtimeInstanceId".to_string(),
        serde_json::Value::String(session.instance_id.clone()),
    );
    agent.insert(
        "name".to_string(),
        serde_json::Value::String(session.agent_name.clone()),
    );
    agent.insert(
        "type".to_string(),
        serde_json::Value::String(session.agent_type.clone()),
    );
    record.insert("agent".to_string(), serde_json::Value::Object(agent));
    payload
}

#[cfg(test)]
mod tests {
    use super::{AgentHostTraceAvailability as Avail, AgentHostTraceHistoryQuery as Query, *};
    use crate::test_support::{SplitMix64, test_agent};

    fn agent(id: &str) -> SerializedAgent {
        SerializedAgent {
            id: "agent:owner:one".into(),
            user_id: "owner".into(),
            name: "codex".into(),
            email: "owner@example.com".into(),
            ..test_agent(id)
        }
    }

    fn read(
        s: &mut AgentHostTraceStore,
        inst: &str,
        max_events: usize,
        since: Option<&str>,
        now_ms: u64,
    ) -> AgentHostTraceHistory {
        s.history(
            inst,
            Query {
                max_events,
                since,
                ..Default::default()
            },
            now_ms,
        )
    }

    fn rec_at(s: &mut AgentHostTraceStore, id: &str, ts: &str, now_ms: u64) {
        let p = serde_json::json!({
            "agent": { "id": "spoofed", "instanceId": "spoofed" },
            "payload": { "delta": id },
        });
        s.record("channel:one", p, id.into(), ts.into(), now_ms);
    }

    fn rec(s: &mut AgentHostTraceStore, id: &str, now_ms: u64) {
        let ts = time::OffsetDateTime::from_unix_timestamp_nanos(
            1_784_505_600_000_000_000 + i128::from(now_ms) * 1_000_000,
        )
        .unwrap()
        .format(&time::format_description::well_known::Rfc3339)
        .unwrap();
        rec_at(s, id, &ts, now_ms);
    }

    fn one_store() -> AgentHostTraceStore {
        let mut s = AgentHostTraceStore::default();
        s.bind_session(&agent("i:1"), 0);
        rec(&mut s, "e:1", 1_000);
        s
    }

    fn assert_empty(h: &AgentHostTraceHistory, avail: Avail) {
        assert_eq!(h.availability, avail);
        assert!(!h.complete && h.events.is_empty() && h.next_cursor.is_none());
    }

    fn walk(
        s: &mut AgentHostTraceStore,
        max_events: usize,
        max_bytes: Option<usize>,
        now_ms: u64,
    ) -> (Vec<String>, usize, bool) {
        let (mut ids, mut pages, mut cursor) = (Vec::new(), 0, None::<String>);
        loop {
            let q = Query {
                max_events,
                max_bytes,
                before: cursor.as_deref(),
                ..Default::default()
            };
            let h = s.history("i:1", q, now_ms);
            pages += 1;
            ids.extend(h.events.iter().map(|e| e.id.clone()));
            match h.next_cursor {
                Some(next) => {
                    assert!(!h.complete);
                    cursor = Some(next);
                }
                None => return (ids, pages, h.complete),
            }
        }
    }

    #[test]
    fn session_binding_replacement_termination_and_ttl_expiry() {
        let mut s = one_store();
        s.bind_session(&agent("i:1"), 2_000);
        let r = read(&mut s, "i:1", 500, None, 2_000);
        assert_eq!((r.availability, r.events.len()), (Avail::Available, 1));
        assert_eq!(
            r.events[0].metadata["payload"]["agent"]["id"],
            "agent:owner:one"
        );
        assert_eq!(
            r.events[0].metadata["payload"]["agent"]["instanceId"],
            "i:1"
        );

        s.bind_session(&agent("i:2"), 3_000);
        assert_eq!(
            read(&mut s, "i:1", 500, None, 3_000).availability,
            Avail::Unavailable
        );
        assert!(read(&mut s, "i:2", 500, None, 3_000).events.is_empty());

        let mut s = one_store();
        s.terminate(Some("i:1"));
        assert_empty(&read(&mut s, "i:1", 500, None, 2_000), Avail::Expired);
        s.bind_session(&agent("i:1"), 3_000);
        assert_eq!(s.current_instance_id(), None);
        assert_eq!(
            read(&mut s, "i:1", 500, None, 3_000).availability,
            Avail::Expired
        );

        let mut s = one_store();
        let ttl = 1_000 + HOST_TRACE_MAX_AGE_MS + 1;
        let max = HOST_TRACE_MAX_EVENTS;
        assert_empty(&read(&mut s, "i:1", max, None, ttl), Avail::Expired);
        assert_eq!(s.current_instance_id(), Some("i:1"));
        rec(&mut s, "e:2", ttl + 1);
        let r = read(&mut s, "i:1", max, None, ttl + 1);
        assert_eq!(
            (r.availability, r.events.len(), r.complete),
            (Avail::Available, 1, false)
        );
        assert_eq!(r.events[0].id, "e:2");

        let mut s = one_store();
        s.reap_expired(ttl);
        assert_eq!(
            (s.retained_event_count(), s.has_expired_history()),
            (0, true)
        );
        assert_eq!(s.current_instance_id(), Some("i:1"));
    }

    #[test]
    fn pagination_byte_budgets_eviction_and_seeded_ordering_property() {
        let mut s = AgentHostTraceStore::default();
        s.bind_session(&agent("i:1"), 0);
        let max = HOST_TRACE_MAX_EVENTS;
        for i in 0..=max {
            rec(&mut s, &format!("e:{i}"), i as u64 * 1_000);
        }
        let now = max as u64 * 1_000;
        let first = read(&mut s, "i:1", max, None, now);
        assert_eq!(first.events.len(), HOST_TRACE_PAGE_MAX_EVENTS);
        assert_eq!(first.events[0].id, format!("e:{max}"));
        let (ids, _, complete) = walk(&mut s, HOST_TRACE_PAGE_MAX_EVENTS, None, now);
        assert_eq!((ids.len(), complete), (max, false));
        assert_eq!(ids.last().map(String::as_str), Some("e:1"));

        let mut small = one_store();
        rec(&mut small, "e:2", 2_000);
        let lim = read(&mut small, "i:1", 1, None, 2_000);
        assert_eq!((lim.events.len(), lim.complete), (1, false));

        let mut big = AgentHostTraceStore::default();
        big.bind_session(&agent("i:1"), 0);
        let huge = serde_json::json!({ "output": "x".repeat(HOST_TRACE_MAX_EVENT_BYTES) });
        big.record(
            "channel:one",
            huge,
            "e:huge".into(),
            "2026-07-20T00:00:00Z".into(),
            1_000,
        );
        rec(&mut big, "e:small", 1_000);
        let h = read(&mut big, "i:1", 500, None, 1_000);
        assert_eq!((h.events.len(), h.complete), (1, false));

        let mut rng = SplitMix64::new(0x7a1e_5700_0001);
        for trial in 0..12 {
            let mut s = AgentHostTraceStore::default();
            s.bind_session(&agent("i:1"), 0);
            let n = 6 + rng.range(24);
            let mut expected: Vec<(u64, String)> = Vec::with_capacity(n);
            for i in 0..n {
                let ts = 1_000 + (rng.range(6) as u64) * 1_000;
                let id = format!("e:{trial}:{i:02}:{}", rng.range(10));
                rec(&mut s, &id, ts);
                expected.push((ts, id));
            }
            expected.sort_by(|a, b| b.cmp(a));
            let want: Vec<String> = expected.into_iter().map(|(_, id)| id).collect();
            let psz = 1 + rng.range(7);
            let budget = [None, Some(1), Some(s.events[0].encoded_bytes * 2)][trial % 3];
            let (ids, pages, complete) = walk(&mut s, psz, budget, 10_000);
            assert_eq!(ids, want, "trial {trial}");
            assert!(complete, "trial {trial}");
            if budget == Some(1) {
                assert_eq!(pages, n);
            }
        }
    }

    #[test]
    fn timestamps_since_filters_fail_closed_cursors_and_received_order() {
        assert_eq!(
            trace_timestamp_epoch_nanos("2026-07-20T00:00:00.1Z"),
            trace_timestamp_epoch_nanos("2026-07-19t19:00:00.100000000-05:00")
        );
        assert!(trace_timestamp_epoch_nanos("2026-07-20T00:00:00.123456789Z").is_some());
        for bad in [
            "2026-07-20",
            "2026-07-20 00:00:00Z",
            "2026-07-20T00:00:00+0000",
            "2026-07-20T00:00:00.1234567890Z",
            "2026-07-20T00:00:60Z",
            "2026-02-30T00:00:00Z",
        ] {
            assert_eq!(trace_timestamp_epoch_nanos(bad), None, "{bad}");
        }

        let max = HOST_TRACE_MAX_EVENTS;
        let mut s = one_store();
        for cur in ["no-separator", "not-a-time|e:1", "2026-07-20T00:00:00Z|"] {
            let q = Query {
                max_events: 500,
                before: Some(cur),
                ..Default::default()
            };
            assert_empty(&s.history("i:1", q, 1_000), Avail::Available);
        }
        assert_empty(
            &read(&mut s, "i:1", max, Some("bad"), 1_000),
            Avail::Available,
        );

        let mut bad = AgentHostTraceStore::default();
        bad.bind_session(&agent("i:1"), 0);
        rec_at(&mut bad, "e:bad", "2026-07-20T00:00:00.1234567890Z", 1_000);
        for since in [None, Some("2026-07-20T00:00:00Z")] {
            assert_empty(&read(&mut bad, "i:1", max, since, 1_000), Avail::Available);
        }

        let mut s = AgentHostTraceStore::default();
        s.bind_session(&agent("i:1"), 0);
        for (i, (id, ts)) in [
            ("before-offset", "2026-07-20T01:00:00.100000000+02:00"),
            ("equal-offset", "2026-07-19T19:00:00.100000000-05:00"),
            ("equal-precision", "2026-07-20T00:00:00.100000000Z"),
            ("after-subms", "2026-07-20T00:00:00.100000001Z"),
            ("before-subms", "2026-07-20T00:00:00.099999999Z"),
        ]
        .into_iter()
        .enumerate()
        {
            rec_at(&mut s, id, ts, (i as u64 + 1) * 1_000);
        }
        let h = read(&mut s, "i:1", max, Some("2026-07-20T00:00:00.1Z"), 5_000);
        assert!(h.complete);
        let ids: Vec<_> = h.events.iter().map(|e| e.id.as_str()).collect();
        assert_eq!(ids, ["after-subms", "equal-precision", "equal-offset"]);

        let mut s = AgentHostTraceStore::default();
        s.bind_session(&agent("i:1"), 0);
        for (id, at) in [
            ("z-first", "2026-07-20T00:00:02Z"),
            ("a-second", "2026-07-20T00:00:02Z"),
            ("m-third", "2026-07-20T00:00:01Z"),
        ] {
            rec_at(&mut s, id, at, 1_000);
        }
        let q = Query {
            received_order: true,
            max_events: 1,
            ..Default::default()
        };
        let newest = s.history("i:1", q, 1_000);
        assert_eq!(newest.events[0].id, "m-third");
        let before = newest.next_cursor.unwrap();
        let older = s.history(
            "i:1",
            Query {
                before: Some(&before),
                ..q
            },
            1_000,
        );
        assert_eq!(older.events[0].id, "a-second");
        let wl = format!(
            "received:{}:2",
            older.events[0].trace_order.as_ref().unwrap().stream_id
        );
        let delta = s.history(
            "i:1",
            Query {
                max_events: 10,
                since: Some(&wl),
                ..q
            },
            1_000,
        );
        let d_ids: Vec<_> = delta.events.iter().map(|e| e.id.as_str()).collect();
        assert_eq!(d_ids, ["m-third", "a-second"]);
        s.bind_session(&agent("i:1"), 2_000);
        assert_eq!(
            s.history("i:1", q, 2_000).events[0].trace_order,
            newest.events[0].trace_order
        );
        s.bind_session(&agent("i:2"), 3_000);
        rec_at(&mut s, "new-stream", "2026-07-20T00:00:03Z", 3_000);
        let stale = s.history(
            "i:2",
            Query {
                since: Some(&wl),
                ..q
            },
            3_000,
        );
        assert_eq!(stale.availability, Avail::Expired);
    }
}
