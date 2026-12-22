use std::net::SocketAddr;
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use tokio::io::AsyncWriteExt;

use crate::protocol::{AgentInstanceServerMessage, ChannelMessage, SerializedAgent};

pub(crate) fn http_reply(status: &str, extra_headers: &str, body: &[u8]) -> Vec<u8> {
    let mut out = format!(
        "HTTP/1.1 {status}\r\n{extra_headers}content-length: {}\r\nconnection: close\r\n\r\n",
        body.len()
    )
    .into_bytes();
    out.extend_from_slice(body);
    out
}

pub(crate) fn http_json(status: &str, body: &str) -> Vec<u8> {
    http_reply(
        status,
        "content-type: application/json\r\n",
        body.as_bytes(),
    )
}

pub(crate) async fn spawn_http_replies(
    replies: Vec<Vec<u8>>,
) -> (
    SocketAddr,
    Arc<AtomicUsize>,
    tokio::task::JoinHandle<Vec<String>>,
) {
    let _ = rustls::crypto::ring::default_provider().install_default();
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let served = Arc::new(AtomicUsize::new(0));
    let count = served.clone();
    let handle = tokio::spawn(async move {
        let mut requests = Vec::with_capacity(replies.len());
        for reply in replies {
            let (mut stream, _) = listener.accept().await.unwrap();
            let req = xmatrix_test_support::http::read_async_request(&mut stream).await;
            count.fetch_add(1, Ordering::SeqCst);
            stream.write_all(&reply).await.unwrap();
            let _ = stream.shutdown().await;
            requests.push(req);
        }
        requests
    });
    (addr, served, handle)
}

pub(crate) fn test_agent(instance_id: &str) -> SerializedAgent {
    SerializedAgent {
        id: "agent:1".into(),
        instance_id: Some(instance_id.into()),
        user_id: "owner:1".into(),
        name: "builder".into(),
        agent_type: "codex".into(),
        lifetime: None,
        email: "owner@example.test".into(),
        metadata: serde_json::json!({}),
        connected_at: "2026-07-20T00:00:00Z".into(),
        last_seen_at: "2026-07-20T00:00:00Z".into(),
        status: "online".into(),
        avatar_url: None,
        runtime_state: None,
        model: None,
        usage: None,
        instances: None,
    }
}

pub(crate) fn channel_msg(
    message_id: &str,
    sequence: Option<u64>,
    kind: &str,
    identity_id: Option<&str>,
    body: &str,
) -> ChannelMessage {
    channel_msg_at(
        message_id,
        sequence,
        kind,
        identity_id,
        body,
        "2026-08-04T00:00:00Z",
    )
}

pub(crate) fn channel_msg_at(
    message_id: &str,
    sequence: Option<u64>,
    kind: &str,
    identity_id: Option<&str>,
    body: &str,
    sent_at: &str,
) -> ChannelMessage {
    crate::channel_fixtures::message(
        message_id,
        "ch-1",
        sequence,
        crate::channel_fixtures::sender(
            identity_id,
            kind,
            "sender",
            "user-1",
            "sender@example.com",
        ),
        body,
        sent_at,
    )
}

pub(crate) fn received_msg(
    message: ChannelMessage,
    delivery_intent: Option<&str>,
) -> AgentInstanceServerMessage {
    AgentInstanceServerMessage::ChannelMessageReceived {
        message,
        client_message_id: None,
        ack_required: Some(true),
        interrupt_requested: Some(true),
        steer_allowed: None,
        delivery_intent: delivery_intent.map(str::to_string),
        prompt: None,
        wake_entity_version: None,
    }
}

pub(crate) fn replay_msg(
    message: ChannelMessage,
    delivery_intent: Option<&str>,
) -> AgentInstanceServerMessage {
    AgentInstanceServerMessage::ChannelHistoryReplay {
        message,
        ack_required: Some(true),
        delivery_intent: delivery_intent.map(str::to_string),
        prompt: None,
        interrupt_requested: None,
        steer_allowed: None,
    }
}

pub(crate) struct SplitMix64(u64);

impl SplitMix64 {
    pub(crate) fn new(seed: u64) -> Self {
        Self(seed)
    }

    pub(crate) fn next_u64(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        z ^ (z >> 31)
    }

    pub(crate) fn range(&mut self, bound: usize) -> usize {
        (self.next_u64() as usize) % bound
    }
}

pub(crate) fn assert_json_subset(actual: &serde_json::Value, expected: &serde_json::Value) {
    match (actual, expected) {
        (serde_json::Value::Object(a), serde_json::Value::Object(e)) => {
            for (k, v) in e {
                let got = a.get(k).unwrap_or(&serde_json::Value::Null);
                assert_json_subset(got, v);
            }
        }
        (serde_json::Value::Array(a), serde_json::Value::Array(e)) => {
            assert!(a.len() >= e.len(), "array len {} < {}", a.len(), e.len());
            for (got, want) in a.iter().zip(e.iter()) {
                assert_json_subset(got, want);
            }
        }
        _ => assert_eq!(actual, expected),
    }
}
