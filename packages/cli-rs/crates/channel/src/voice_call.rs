use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use xmatrix_cli_core::error::{self, CliError};
use xmatrix_cli_core::stdout::write_stdout_line;

use crate::hub::{Hub, channel_path, enc, non_empty, print_json};

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceCallInviteRecord {
    pub call_id: String,
    pub space_id: String,
    pub channel_id: String,
    pub channel_name: String,
    pub caller_kind: String,
    pub caller_id: String,
    pub caller_name: String,
    #[serde(default)]
    pub callee_user_ids: Vec<String>,
    #[serde(default)]
    pub accepted_user_ids: Vec<String>,
    #[serde(default)]
    pub declined_user_ids: Vec<String>,
    #[serde(default)]
    pub reason: Option<String>,
    pub status: String,
    pub created_at: u64,
    pub expires_at: u64,
    pub updated_at: u64,
}

#[derive(Deserialize)]
struct VoiceCallEnvelope {
    call: VoiceCallInviteRecord,
}

pub struct ChannelCallArgs {
    pub channel_id: String,
    pub to: Vec<String>,
    pub reason: Option<String>,
    pub timeout: Option<u64>,
    pub wait: bool,
    pub cancel: Option<String>,
    pub json: bool,
}

fn format_call_summary(call: &VoiceCallInviteRecord) -> String {
    let reason = call
        .reason
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .map(|s| format!(" — {s}"))
        .unwrap_or_default();
    let targets = call.callee_user_ids.len();
    match call.status.as_str() {
        "ringing" => format!(
            "Ringing {targets} member(s) in #{} [callId={}]{reason}",
            call.channel_name, call.call_id
        ),
        "accepted" => format!(
            "Call answered in #{} ({} joined) [callId={}]",
            call.channel_name,
            call.accepted_user_ids.len(),
            call.call_id
        ),
        "declined" => format!(
            "Call declined in #{} [callId={}]",
            call.channel_name, call.call_id
        ),
        "canceled" => format!(
            "Call canceled in #{} [callId={}]",
            call.channel_name, call.call_id
        ),
        "expired" => format!(
            "Call unanswered (timed out) in #{} [callId={}]",
            call.channel_name, call.call_id
        ),
        other => format!(
            "Call status: {other} in #{} [callId={}]",
            call.channel_name, call.call_id
        ),
    }
}

pub async fn cmd_channel_call(
    hub_url: &str,
    token: &str,
    args: ChannelCallArgs,
) -> error::Result<()> {
    let hub = Hub::new(hub_url, token);
    let resolved_channel_id = hub.resolve_channel(&args.channel_id).await?;

    if let Some(cancel_id) = non_empty(args.cancel.as_deref()) {
        let route = channel_path(
            &resolved_channel_id,
            &format!("/voice-room/calls/{}/cancel", enc(cancel_id)),
        );
        let res: VoiceCallEnvelope = hub.post(&route, Some(json!({}))).await?;
        if args.json {
            print_json(&res.call)?;
        } else {
            write_stdout_line(format_args!("{}", format_call_summary(&res.call)))?;
        }
        return Ok(());
    }

    let mut body = Map::new();
    let targets: Vec<String> = args
        .to
        .into_iter()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect();
    if !targets.is_empty() {
        body.insert("to".into(), json!(targets));
    }
    if let Some(reason) = non_empty(args.reason.as_deref()) {
        body.insert("reason".into(), json!(reason));
    }
    if let Some(ttl_seconds) = args.timeout {
        body.insert("ttlSeconds".into(), json!(ttl_seconds));
    }

    let route = channel_path(&resolved_channel_id, "/voice-room/calls");
    let created: VoiceCallEnvelope = hub.post(&route, Some(Value::Object(body))).await?;
    let mut call = created.call;

    if !args.wait {
        if args.json {
            print_json(&call)?;
        } else {
            write_stdout_line(format_args!("{}", format_call_summary(&call)))?;
        }
        return Ok(());
    }

    let max_wait = Duration::from_secs(args.timeout.unwrap_or(45).saturating_add(10));
    let deadline = Instant::now() + max_wait;
    let status_route = channel_path(
        &resolved_channel_id,
        &format!("/voice-room/calls/{}", enc(&call.call_id)),
    );
    while call.status == "ringing" && Instant::now() < deadline {
        tokio::time::sleep(Duration::from_millis(1_500)).await;
        let next: VoiceCallEnvelope = hub.get(&status_route).await?;
        call = next.call;
    }

    if args.json {
        print_json(&call)?;
    } else {
        write_stdout_line(format_args!("{}", format_call_summary(&call)))?;
    }

    if call.status == "accepted" {
        Ok(())
    } else {
        Err(CliError::Launch(format!(
            "Voice call ended with status: {}",
            call.status
        )))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use xmatrix_test_support::http as http_fixture;

    fn sample_call_json(status: &str) -> Value {
        json!({
            "call": {
                "callId": "call-42",
                "spaceId": "sp-1",
                "channelId": "ch-1",
                "channelName": "deploy",
                "callerKind": "agent",
                "callerId": "agent-1",
                "callerName": "antigravity",
                "calleeUserIds": ["u-daniel"],
                "acceptedUserIds": if status == "accepted" { json!(["u-daniel"]) } else { json!([]) },
                "declinedUserIds": if status == "declined" { json!(["u-daniel"]) } else { json!([]) },
                "reason": "Need release confirmation",
                "status": status,
                "createdAt": 1000,
                "expiresAt": 46000,
                "updatedAt": 1000
            }
        })
    }

    #[tokio::test]
    async fn channel_call_creates_and_cancels_invite() {
        let _ = rustls::crypto::ring::default_provider().install_default();
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let base_url = format!("http://{}", listener.local_addr().unwrap());
        let server = tokio::spawn(async move {
            let (mut s1, _) = listener.accept().await.unwrap();
            let req1 = http_fixture::read_async_request(&mut s1).await;
            assert!(
                req1.starts_with("POST /api/channels/ch-1/voice-room/calls HTTP/1.1"),
                "unexpected req1: {req1}"
            );
            let body1 = req1.split("\r\n\r\n").nth(1).unwrap_or("");
            let parsed: Value = serde_json::from_str(body1).expect("json body");
            assert_eq!(parsed["reason"], "Need release confirmation");
            assert_eq!(parsed["to"], json!(["@Daniel"]));
            assert_eq!(parsed["ttlSeconds"], 30);
            http_fixture::write_async_json(
                &mut s1,
                "201 Created",
                &sample_call_json("ringing").to_string(),
            )
            .await;

            let (mut s2, _) = listener.accept().await.unwrap();
            let req2 = http_fixture::read_async_request(&mut s2).await;
            assert!(
                req2.starts_with("POST /api/channels/ch-1/voice-room/calls/call-42/cancel HTTP/1.1"),
                "unexpected req2: {req2}"
            );
            http_fixture::write_async_json(
                &mut s2,
                "200 OK",
                &sample_call_json("canceled").to_string(),
            )
            .await;
        });

        cmd_channel_call(
            &base_url,
            "tok",
            ChannelCallArgs {
                channel_id: "ch-1".into(),
                to: vec!["@Daniel".into()],
                reason: Some("Need release confirmation".into()),
                timeout: Some(30),
                wait: false,
                cancel: None,
                json: true,
            },
        )
        .await
        .expect("create call");

        cmd_channel_call(
            &base_url,
            "tok",
            ChannelCallArgs {
                channel_id: "ch-1".into(),
                to: vec![],
                reason: None,
                timeout: None,
                wait: false,
                cancel: Some("call-42".into()),
                json: true,
            },
        )
        .await
        .expect("cancel call");

        server.await.unwrap();
    }
}
