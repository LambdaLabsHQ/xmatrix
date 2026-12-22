use futures_util::stream;
use serde_json::{Value, json};
use tokio_tungstenite::tungstenite::error::CapacityError;
use tokio_tungstenite::tungstenite::{Error as WsError, Message as WsMessage};

use super::{
    BACKLOG_BYTES, BACKLOG_MESSAGES, spawn_stdio_json_value_reader, spawn_ws_json_value_reader,
};

fn ws_text(value: &Value) -> Result<WsMessage, WsError> {
    Ok(WsMessage::Text(value.to_string().into()))
}

#[tokio::test]
async fn provider_inbox_parses_ws_and_stdio_and_reports_transport_errors() {
    // 1. Capacity error preserves vendor and byte limits without retryability.
    let mut cap = spawn_ws_json_value_reader(
        stream::iter([Err(WsError::Capacity(CapacityError::MessageTooLong {
            size: 20_184_530,
            max_size: 16_777_216,
        }))]),
        "Codex".into(),
    );
    assert!(cap.recv().await.is_none() && cap.has_failure() && !cap.retryable());
    assert!(cap.error().to_string().contains(
        "Codex WebSocket transport: message too large (20184530 bytes; limit 16777216 bytes)"
    ));

    // 2. Invalid JSON fails closed without retryability.
    let mut bad = spawn_ws_json_value_reader(
        stream::iter([Ok(WsMessage::Text("{not-json".into()))]),
        "Grok".into(),
    );
    assert!(bad.recv().await.is_none() && !bad.retryable());
    assert!(
        bad.error()
            .to_string()
            .contains("Grok WebSocket transport: invalid JSON at line 1, column")
    );

    // 3. WS skips ping/pong and delivers text; stdio skips banners and parses JSON lines.
    let ws_payload = json!({"jsonrpc":"2.0","id":1,"result":{"ok":true}});
    let mut ws = spawn_ws_json_value_reader(
        stream::iter([
            Ok(WsMessage::Ping(Vec::new().into())),
            ws_text(&ws_payload),
            Ok(WsMessage::Pong(Vec::new().into())),
        ]),
        "Codex".into(),
    );
    assert_eq!(ws.recv().await.as_ref(), Some(&ws_payload));
    assert!(ws.recv().await.is_none() && !ws.has_failure());

    let stdio_payload = json!({"jsonrpc":"2.0","id":7,"result":{}});
    let mut stdio = spawn_stdio_json_value_reader(
        std::io::Cursor::new(format!("starting up\n{stdio_payload}\n")),
        "Grok".into(),
    );
    assert_eq!(stdio.recv().await.as_ref(), Some(&stdio_payload));
    assert!(stdio.recv().await.is_none() && !stdio.has_failure());
}

#[tokio::test]
async fn provider_inbox_replays_deferred_first_and_enforces_message_and_byte_budgets() {
    let live = json!({"method":"turn/completed"});
    let deferred = json!({"method":"item/commandExecution/approval"});
    let mut inbox = spawn_ws_json_value_reader(stream::iter([ws_text(&live)]), "Codex".into());
    inbox.defer(deferred.clone()).unwrap();
    assert_eq!(inbox.next().await.as_ref(), Some(&deferred));
    assert_eq!(inbox.next().await.as_ref(), Some(&live));

    // Message count overflow fails closed.
    let empty = || stream::iter(Vec::<Result<WsMessage, WsError>>::new());
    let mut count_box = spawn_ws_json_value_reader(empty(), "Codex".into());
    let notice = json!({"method":"item/agentMessage/delta","delta":"x"});
    for _ in 0..BACKLOG_MESSAGES {
        count_box.defer(notice.clone()).unwrap();
    }
    let err = count_box.defer(deferred).unwrap_err().to_string();
    assert!(
        err.contains("Codex WebSocket transport: notification backlog full")
            && err.contains(&format!(
                "{}/{BACKLOG_MESSAGES} messages",
                BACKLOG_MESSAGES + 1
            ))
            && count_box.next().await.is_none()
            && count_box.has_failure()
            && !count_box.retryable()
    );

    // Byte budget overflow fails closed.
    let mut byte_box = spawn_ws_json_value_reader(empty(), "Codex".into());
    let bulky = json!({"blob": "a".repeat(64 * 1024)});
    let mut accepted = 0usize;
    while byte_box.defer(bulky.clone()).is_ok() {
        accepted += 1;
        assert!(accepted < 2_000, "byte budget never filled");
    }
    assert!(accepted > 0);
    let err = byte_box.error().to_string();
    assert!(
        err.contains("notification backlog full")
            && err.contains(&format!("{BACKLOG_BYTES} bytes"))
    );
}
