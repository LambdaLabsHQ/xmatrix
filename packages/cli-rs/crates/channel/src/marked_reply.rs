//! A reply an Agent marked in its text (`⟦say⟧ … ⟦/say⟧`), sent for it by its
//! Run's runtime. Shares the exact author, journaled append, presentation
//! barrier, and attachment upload path with `xmatrix send`.

use std::path::PathBuf;

use serde_json::{Value, json};

use crate::hub::{Hub, channel_path, with_query};
use crate::{
    AgentSenderIdentity, OutgoingMessage, agent_sender_env_value, append_message,
    command_refusal_message, load_channel_file_attachments, message_receipt,
    upload_channel_file_attachments, uploaded_attachment_bindings,
};

pub struct ReplyAuthor<'a> {
    pub agent_name: &'a str,
    pub agent_id: &'a str,
    pub instance_id: Option<&'a str>,
}

pub struct MarkedReply<'a> {
    pub message_id: &'a str,
    pub body: &'a str,
    pub reply_to: Option<&'a str>,
    pub after: Option<&'a str>,
    pub under: Option<&'a str>,
    pub final_for: Option<&'a str>,
    pub launch: bool,
    pub wait: bool,
    pub attachments: &'a [PathBuf],
}

#[derive(Default, Clone, Debug, PartialEq, Eq)]
pub struct MarkedReplyReceipt {
    pub sequence: Option<u64>,
    pub notice: Option<String>,
}

#[derive(Default, Clone, Debug, PartialEq, Eq)]
pub struct EditMessageOutcome {
    pub body: Option<String>,
    pub sequence: Option<u64>,
}

pub async fn send_marked_reply(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    author: ReplyAuthor<'_>,
    reply: MarkedReply<'_>,
) -> Result<MarkedReplyReceipt, String> {
    let hub = Hub::new(hub_url, token);
    let sender = AgentSenderIdentity {
        agent_name: Some(author.agent_name.into()),
        agent_id: Some(author.agent_id.into()),
        instance_id: author.instance_id.map(Into::into),
        run_id: agent_sender_env_value(&["XMATRIX_RUN_ID"]),
        execution_key: xmatrix_cli_core::access::run_execution_key(),
    };
    if reply.final_for.is_some() && !sender.is_run_session() {
        return Err("a final reply requires the authenticated Agent Run session".into());
    }
    let message_id =
        message_receipt::validated_message_id(reply.message_id).map_err(|e| e.to_string())?;
    let pending = load_channel_file_attachments(reply.attachments).map_err(|e| e.to_string())?;
    let resolved = hub
        .resolve_channel(channel_id)
        .await
        .map_err(|e| e.to_string())?;
    let uploaded = upload_channel_file_attachments(hub_url, token, &resolved, message_id, pending)
        .await
        .map_err(|e| e.to_string())?;
    let out = outgoing(
        &resolved,
        message_id,
        &reply,
        uploaded_attachment_bindings(&uploaded),
    );
    let res = append_message(hub_url, token, sender, out)
        .await
        .map_err(|e| e.to_string())?;
    Ok(MarkedReplyReceipt {
        sequence: res.message.sequence.filter(|seq| *seq > 0),
        notice: (!res.command_refusals.is_empty())
            .then(|| command_refusal_message(&res.command_refusals)),
    })
}

#[derive(Default, Clone, Copy, Debug, PartialEq, Eq)]
pub struct EditMessageOptions<'a> {
    pub base_body: Option<&'a str>,
    pub expected_entity_version: Option<u64>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct DocumentSectionSnapshot {
    pub body: String,
    pub entity_version: Option<u64>,
    pub window_token: Option<Value>,
}

pub async fn edit_marked_reply_with_options(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    message_id: &str,
    body: &str,
    options: EditMessageOptions<'_>,
) -> Result<EditMessageOutcome, String> {
    if body.trim().is_empty() {
        return Err("new block text is required".into());
    }
    let message_id =
        message_receipt::validated_message_id(message_id.trim()).map_err(|e| e.to_string())?;
    xmatrix_cli_core::presentation_barrier::wait_for_current_presentation().await;
    let hub = Hub::new(hub_url, token);
    let (channel, patch_route) = hub
        .channel_route(channel_id, "/document/patch")
        .await
        .map_err(|e| e.to_string())?;
    let fetched;
    let (base, window_token) = match options.base_body {
        Some(base) => (base, None),
        None => {
            fetched = fetch_document_section_snapshot(hub_url, token, &channel, message_id).await?;
            if let (Some(expected), Some(current)) =
                (options.expected_entity_version, fetched.entity_version)
                && expected != current
            {
                return Err(format!(
                    "Block {message_id} was concurrently modified (current v{current}, expected v{expected}); reread before editing"
                ));
            }
            (fetched.body.as_str(), fetched.window_token.as_ref())
        }
    };
    let mut payload = json!({
        "opId": format!("agent-edit-{}", uuid::Uuid::new_v4()),
        "mode": "replace_range", "wholeBlock": true, "text": body,
        "range": {
            "anchor": { "blockId": message_id, "charOffset": 0 },
            "focus": { "blockId": message_id, "charOffset": base.encode_utf16().count() },
            "quote": base,
        },
    });
    if let Some(tok) = window_token {
        payload["windowToken"] = tok.clone();
    }
    let receipt: Value = hub
        .post(&patch_route, Some(payload))
        .await
        .map_err(|e| e.to_string())?;
    if receipt["ok"] != true {
        return Err("document edit was not acknowledged".into());
    }
    let updated = receipt["updatedBlocks"]
        .as_array()
        .and_then(|bs| bs.iter().find(|b| b["blockId"] == message_id));
    Ok(EditMessageOutcome {
        body: Some(
            updated
                .and_then(|b| b["body"].as_str())
                .unwrap_or(body)
                .to_owned(),
        ),
        sequence: updated
            .and_then(|b| b["sequence"].as_u64())
            .filter(|seq| *seq > 0),
    })
}

pub async fn fetch_document_section(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    block_id: &str,
) -> Result<String, String> {
    fetch_document_section_snapshot(hub_url, token, channel_id, block_id)
        .await
        .map(|s| s.body)
}

pub async fn fetch_document_section_snapshot(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    block_id: &str,
) -> Result<DocumentSectionSnapshot, String> {
    let route = with_query(
        &channel_path(channel_id, "/document"),
        &[
            ("anchorBlockId", Some(block_id)),
            ("focusBlockId", Some(block_id)),
        ],
    );
    let res: Value = Hub::new(hub_url, token)
        .get(&route)
        .await
        .map_err(|e| e.to_string())?;
    let doc = &res["document"];
    if res["ok"] != true || doc["channelId"] != channel_id {
        return Err("unexpected document response for the requested Channel".into());
    }
    let body = section_body(doc, block_id)
        .ok_or_else(|| "document section not found or unavailable".to_string())?;
    let entity_version = doc["blocks"]
        .as_array()
        .and_then(|bs| bs.iter().find(|b| b["blockId"] == block_id))
        .and_then(|b| b["entityVersion"].as_u64())
        .filter(|&v| v >= 1);
    Ok(DocumentSectionSnapshot {
        body,
        entity_version,
        window_token: doc.get("windowToken").filter(|v| v.is_object()).cloned(),
    })
}

fn section_body(doc: &Value, id: &str) -> Option<String> {
    let mut matches = doc["blocks"]
        .as_array()?
        .iter()
        .filter(|b| b["blockId"] == id);
    let block = matches.next()?;
    if matches.next().is_some() {
        return None;
    }
    let (start, end) = (
        usize::try_from(block["start"].as_u64()?).ok()?,
        usize::try_from(block["end"].as_u64()?).ok()?,
    );
    let text: Vec<_> = doc["text"].as_str()?.encode_utf16().collect();
    String::from_utf16(text.get(start..end)?).ok()
}

fn outgoing<'a>(
    channel_id: &'a str,
    message_id: &'a str,
    reply: &MarkedReply<'a>,
    attachments: Vec<Value>,
) -> OutgoingMessage<'a> {
    OutgoingMessage {
        channel_id,
        client_message_id: message_id,
        body: reply.body.into(),
        final_for: reply.final_for,
        reply_to: reply.reply_to,
        after: reply.after,
        under: reply.under,
        wait: reply.wait,
        launch: reply.launch,
        attachments,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::hub::test_util::{assert_ptrs, parse};

    fn base_reply<'a>(id: &'a str, body: &'a str) -> MarkedReply<'a> {
        MarkedReply {
            message_id: id,
            body,
            reply_to: None,
            after: None,
            under: None,
            final_for: None,
            launch: false,
            wait: false,
            attachments: &[],
        }
    }

    fn build_payload(chan: &str, r: &MarkedReply<'_>, atts: Vec<Value>) -> Value {
        let sender = AgentSenderIdentity {
            agent_name: Some("claude".into()),
            agent_id: Some("agent:1".into()),
            instance_id: Some("channel:1".into()),
            run_id: Some("channel:1#1".into()),
            execution_key: Some("key".into()),
        };
        Value::Object(crate::message_payload(
            sender,
            outgoing(chan, r.message_id, r, atts),
        ))
    }

    #[test]
    fn marked_reply_payload_and_utf16_section_reads() {
        let r1 = MarkedReply {
            reply_to: Some("m-0"),
            final_for: Some("11111111-1111-4111-8111-111111111111"),
            ..base_reply("m-1", "@builder:2 look")
        };
        let exp1: Value = parse(
            r#"{"body":"@builder:2 look","clientMessageId":"m-1","replyToMessageId":"m-0","finalReplyExecutionId":"11111111-1111-4111-8111-111111111111","senderAgentId":"agent:1","senderAgentName":"claude","senderAgentInstanceId":"channel:1","senderRunId":"channel:1#1","senderExecutionKey":"key"}"#,
        );
        assert_eq!(build_payload("channel", &r1, vec![]), exp1);

        let path = PathBuf::from("/tmp/diagram.png");
        let r2 = MarkedReply {
            after: Some("m-1"),
            launch: true,
            wait: true,
            attachments: std::slice::from_ref(&path),
            ..base_reply("m-2", "see")
        };
        let b: Value = parse(
            r#"{"attachmentId":"att-1","objectKey":"objects/abc","contentHash":"abc","encodedBytes":42,"mimeType":"image/png","name":"diagram.png"}"#,
        );
        let p2 = build_payload("ch-2", &r2, vec![b.clone()]);
        assert_ptrs(
            &p2,
            r#"{"/launch":true,"/awaitsResponse":true,"/afterMessageId":"m-1"}"#,
        );
        assert!(p2.get("underMessageId").is_none() && p2["attachments"] == json!([b]));

        let p3 = build_payload(
            "ch-2",
            &MarkedReply {
                under: Some("m-1"),
                ..base_reply("m-2b", "child")
            },
            vec![],
        );
        assert!(p3["underMessageId"] == "m-1" && p3.get("afterMessageId").is_none());

        let doc: Value =
            parse(r#"{"text":"😀\n\n改😀","blocks":[{"blockId":"b","start":4,"end":7}]}"#);
        assert!(
            section_body(&doc, "b").as_deref() == Some("改😀") && section_body(&doc, "a").is_none()
        );
        let mut bad = doc.clone();
        bad["blocks"][0]["end"] = 6.into();
        assert!(section_body(&bad, "b").is_none());
        bad["blocks"] = json!([doc["blocks"][0], doc["blocks"][0]]);
        assert!(section_body(&bad, "b").is_none());
    }

    #[tokio::test]
    async fn send_and_edit_validate_locally_and_read_merged_hub_response() {
        let missing = PathBuf::from("/nonexistent/xmatrix-marked-reply-missing.png");
        let author = ReplyAuthor {
            agent_name: "claude",
            agent_id: "agent:1",
            instance_id: Some("channel:1"),
        };
        let r_missing = MarkedReply {
            attachments: std::slice::from_ref(&missing),
            ..base_reply("m-3", "x")
        };
        assert!(
            send_marked_reply("http://127.0.0.1:1", "tok", "ch-1", author, r_missing)
                .await
                .unwrap_err()
                .contains("Cannot read")
        );
        assert!(
            edit_marked_reply_with_options(
                "http://127.0.0.1:1",
                "tok",
                "ch-1",
                "m-1",
                "  ",
                EditMessageOptions::default()
            )
            .await
            .unwrap_err()
            .contains("new block text is required")
        );

        let _ = rustls::crypto::ring::default_provider().install_default();
        let (hub, server) = crate::http_fixture::spawn_barrier_server(
            1,
            "application/json",
            |h, body| {
                assert!(h.starts_with("POST /api/channels/ch-1/document/patch HTTP/1.1\r\n"));
                let p: Value = serde_json::from_slice(body).unwrap();
                assert!(p["opId"].as_str().unwrap().starts_with("agent-edit-"));
                assert_ptrs(
                    &p,
                    r#"{"/mode":"replace_range","/wholeBlock":true,"/text":"v2-local","/range/anchor/blockId":"m-9","/range/focus/charOffset":2,"/range/quote":"v1"}"#,
                );
                br#"{"ok":true,"mode":"replace_range","appliedStart":0,"appliedEnd":9,"totalChars":9,"mutatedChunks":1,"updatedBlocks":[{"blockId":"m-9","entityVersion":2,"body":"v2-merged","sequence":9,"editedAt":"2026-12-20T22:00:00Z"}]}"#.to_vec()
            },
        );
        let opts = EditMessageOptions {
            base_body: Some("v1"),
            expected_entity_version: None,
        };
        let out =
            edit_marked_reply_with_options(&hub, "run-token", "ch-1", "m-9", "v2-local", opts)
                .await
                .unwrap();
        assert_eq!(
            (out.body.as_deref(), out.sequence),
            (Some("v2-merged"), Some(9))
        );
        server.join().unwrap();
    }
}
