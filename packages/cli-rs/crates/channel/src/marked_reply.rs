//! A reply an Agent marked in its text (`⟦say⟧ … ⟦/say⟧`), sent for it by its
//! Run's runtime. It is the message `xmatrix send` would have sent from inside
//! the Run: the same author, the same journaled append through the daemon,
//! the same wait for the Run's first presentation, and the same attachment
//! upload path. Mentions start no one unless the marker explicitly carries
//! `launch`.

use std::path::PathBuf;

use super::{
    AgentSenderIdentity, OutgoingMessage, agent_sender_env_value, append_message,
    command_refusal_message, load_channel_file_attachments, message_receipt,
    resolve_channel_reference, upload_channel_file_attachments, uploaded_attachment_bindings,
};

/// The Agent a Run's runtime registered as, which is who its replies are from.
pub struct ReplyAuthor<'a> {
    pub agent_name: &'a str,
    pub agent_id: &'a str,
    pub instance_id: Option<&'a str>,
}

pub struct MarkedReply<'a> {
    /// The message id chosen when the reply opened.
    pub message_id: &'a str,
    pub body: &'a str,
    pub reply_to: Option<&'a str>,
    /// Insert immediately after this block (`⟦say after:<messageId>⟧`).
    pub after: Option<&'a str>,
    /// Attach under this block as a child (`⟦say under:<messageId>⟧`).
    pub under: Option<&'a str>,
    /// The execution this reply ends, when it is the final one.
    pub final_for: Option<&'a str>,
    /// Start mentioned Agents instead of only mentioning them (`⟦say launch⟧`).
    pub launch: bool,
    /// Mark that the sender is waiting on whoever the message mentions (`⟦say wait⟧`).
    pub wait: bool,
    /// Local files to upload and attach (`⟦say attach:<path>⟧`).
    pub attachments: &'a [PathBuf],
}

/// Committed receipt from publishing a marked reply over HTTP.
#[derive(Default, Clone, Debug, PartialEq, Eq)]
pub struct MarkedReplyReceipt {
    pub sequence: Option<u64>,
    pub notice: Option<String>,
}

/// Committed outcome from editing an existing Channel message over HTTP.
#[derive(Default, Clone, Debug, PartialEq, Eq)]
pub struct EditMessageOutcome {
    pub body: Option<String>,
    pub sequence: Option<u64>,
}

/// Send `reply` to `channel_id`. `Ok` is a published message with its committed
/// `#seq` and any command notice the Agent must still hear about; `Err` is why
/// nothing was published, worded for the Agent.
pub async fn send_marked_reply(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    author: ReplyAuthor<'_>,
    reply: MarkedReply<'_>,
) -> std::result::Result<MarkedReplyReceipt, String> {
    let sender = AgentSenderIdentity {
        agent_name: Some(author.agent_name.to_string()),
        agent_id: Some(author.agent_id.to_string()),
        instance_id: author.instance_id.map(str::to_string),
        run_id: agent_sender_env_value(&["XMATRIX_RUN_ID"]),
        execution_key: xmatrix_cli_core::access::run_execution_key(),
    };
    if reply.final_for.is_some() && !sender.is_run_session() {
        return Err("a final reply requires the authenticated Agent Run session".into());
    }
    let message_id = message_receipt::validated_message_id(reply.message_id)
        .map_err(|error| error.to_string())?;
    let pending_attachments =
        load_channel_file_attachments(reply.attachments).map_err(|error| error.to_string())?;
    let resolved_channel_id = resolve_channel_reference(hub_url, token, channel_id)
        .await
        .map_err(|error| error.to_string())?;
    let uploaded = upload_channel_file_attachments(
        hub_url,
        token,
        &resolved_channel_id,
        message_id,
        pending_attachments,
    )
    .await
    .map_err(|error| error.to_string())?;
    let outgoing = outgoing(
        &resolved_channel_id,
        message_id,
        &reply,
        uploaded_attachment_bindings(&uploaded),
    );
    match append_message(hub_url, token, sender, outgoing).await {
        Ok(response) => {
            let notice = (!response.command_refusals.is_empty())
                .then(|| command_refusal_message(&response.command_refusals));
            Ok(MarkedReplyReceipt {
                sequence: response.message.sequence.filter(|seq| *seq > 0),
                notice,
            })
        }
        Err(error) => Err(error.to_string()),
    }
}

/// Options for an in-place block edit (`⟦doc edit:…⟧` / `⟦doc patch:…⟧`).
#[derive(Default, Clone, Copy, Debug, PartialEq, Eq)]
pub struct EditMessageOptions<'a> {
    /// Pre-edit snapshot used by the Hub for concurrent 3-way merge / conflict detection.
    pub base_body: Option<&'a str>,
    /// Optional CAS version read by the caller before generating this edit.
    pub expected_entity_version: Option<u64>,
}

/// Authoritative snapshot of one block returned by `GET /api/channels/:id/document`.
#[derive(Clone, Debug, PartialEq)]
pub struct DocumentSectionSnapshot {
    pub body: String,
    pub entity_version: Option<u64>,
    pub window_token: Option<serde_json::Value>,
}

/// HTTP refusals and ambiguous transport errors are returned to the caller.
/// Retrying through the message API could overwrite a fresher document revision.
pub async fn edit_marked_reply_with_options(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    message_id: &str,
    body: &str,
    options: EditMessageOptions<'_>,
) -> std::result::Result<EditMessageOutcome, String> {
    if body.trim().is_empty() {
        return Err("a new message body is required".into());
    }
    let message_id =
        message_receipt::validated_message_id(message_id.trim()).map_err(|err| err.to_string())?;
    xmatrix_cli_core::presentation_barrier::wait_for_current_presentation().await;
    let channel = resolve_channel_reference(hub_url, token, channel_id)
        .await
        .map_err(|error| error.to_string())?;
    let document = format!("/api/channels/{}/document", urlencoding::encode(&channel));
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
    let mut payload = serde_json::json!({
        "opId": format!("agent-edit-{}", uuid::Uuid::new_v4()),
        "mode": "replace_range", "wholeBlock": true, "text": body,
        "range": {
            "anchor": { "blockId": message_id, "charOffset": 0 },
            "focus": { "blockId": message_id, "charOffset": base.encode_utf16().count() },
            "quote": base,
        },
    });
    if let Some(token_val) = window_token {
        payload["windowToken"] = token_val.clone();
    }
    let url = xmatrix_cli_core::protocol::with_route(hub_url, &format!("{document}/patch"));
    let receipt: serde_json::Value =
        xmatrix_cli_core::http::request_json(&url, "POST", Some(token), Some(payload))
            .await
            .map_err(|error| error.to_string())?;
    if receipt["ok"] != true {
        return Err("document edit was not acknowledged".into());
    }
    let updated = receipt["updatedBlocks"]
        .as_array()
        .and_then(|blocks| blocks.iter().find(|block| block["blockId"] == message_id));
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

/// Read the exact section for both full edits and patch hunks. A missing
/// section or an invalid span must never select a nearby block or cached text.
pub async fn fetch_document_section(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    block_id: &str,
) -> std::result::Result<String, String> {
    fetch_document_section_snapshot(hub_url, token, channel_id, block_id)
        .await
        .map(|snapshot| snapshot.body)
}

pub async fn fetch_document_section_snapshot(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    block_id: &str,
) -> std::result::Result<DocumentSectionSnapshot, String> {
    let id = urlencoding::encode(block_id);
    let channel = urlencoding::encode(channel_id);
    let url = xmatrix_cli_core::protocol::with_route(
        hub_url,
        &format!("/api/channels/{channel}/document?anchorBlockId={id}&focusBlockId={id}"),
    );
    let response: serde_json::Value =
        xmatrix_cli_core::http::request_json(&url, "GET", Some(token), None)
            .await
            .map_err(|error| error.to_string())?;
    let document = &response["document"];
    if response["ok"] != true || document["channelId"] != channel_id {
        return Err("unexpected document response for the requested Channel".into());
    }
    let body = section_body(document, block_id)
        .ok_or_else(|| "document section not found or unavailable".to_string())?;
    let entity_version = document["blocks"]
        .as_array()
        .and_then(|blocks| blocks.iter().find(|b| b["blockId"] == block_id))
        .and_then(|b| b["entityVersion"].as_u64())
        .filter(|&v| v >= 1);
    let window_token = document
        .get("windowToken")
        .filter(|val| val.is_object())
        .cloned();
    Ok(DocumentSectionSnapshot {
        body,
        entity_version,
        window_token,
    })
}

fn section_body(document: &serde_json::Value, id: &str) -> Option<String> {
    let mut matches = document["blocks"]
        .as_array()?
        .iter()
        .filter(|b| b["blockId"] == id);
    let block = matches.next()?;
    if matches.next().is_some() {
        return None;
    }
    let start = usize::try_from(block["start"].as_u64()?).ok()?;
    let end = usize::try_from(block["end"].as_u64()?).ok()?;
    let text: Vec<_> = document["text"].as_str()?.encode_utf16().collect();
    String::from_utf16(text.get(start..end)?).ok()
}

/// A marked reply as the append route takes it: starting Agents only when
/// `reply.launch` is set and marking `awaitsResponse` only when `reply.wait` is set.
fn outgoing<'a>(
    channel_id: &'a str,
    message_id: &'a str,
    reply: &MarkedReply<'a>,
    attachments: Vec<serde_json::Value>,
) -> OutgoingMessage<'a> {
    OutgoingMessage {
        channel_id,
        client_message_id: message_id,
        body: reply.body.to_string(),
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
    use serde_json::json;

    fn sender() -> AgentSenderIdentity {
        AgentSenderIdentity {
            agent_name: Some("claude".into()),
            agent_id: Some("agent:1".into()),
            instance_id: Some("channel:1".into()),
            run_id: Some("channel:1#1".into()),
            execution_key: Some("key".into()),
        }
    }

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

    fn build_payload(
        chan: &str,
        r: &MarkedReply<'_>,
        atts: Vec<serde_json::Value>,
    ) -> serde_json::Value {
        serde_json::Value::Object(super::super::message_payload(
            sender(),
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
        assert_eq!(
            build_payload("channel", &r1, vec![]),
            json!({
                "body": "@builder:2 look", "clientMessageId": "m-1", "replyToMessageId": "m-0",
                "finalReplyExecutionId": "11111111-1111-4111-8111-111111111111", "senderAgentId": "agent:1",
                "senderAgentName": "claude", "senderAgentInstanceId": "channel:1", "senderRunId": "channel:1#1", "senderExecutionKey": "key"
            })
        );

        let path = PathBuf::from("/tmp/diagram.png");
        let r2 = MarkedReply {
            after: Some("m-1"),
            launch: true,
            wait: true,
            attachments: std::slice::from_ref(&path),
            ..base_reply("m-2", "see")
        };
        let b = json!({ "attachmentId": "att-1", "objectKey": "objects/abc", "contentHash": "abc", "encodedBytes": 42, "mimeType": "image/png", "name": "diagram.png" });
        let p2 = build_payload("ch-2", &r2, vec![b.clone()]);
        assert_eq!(
            (&p2["launch"], &p2["awaitsResponse"], &p2["afterMessageId"]),
            (&json!(true), &json!(true), &json!("m-1"))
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
        assert_eq!(p3["underMessageId"], "m-1");
        assert!(p3.get("afterMessageId").is_none());

        let doc =
            json!({ "text": "😀\n\n改😀", "blocks": [{"blockId": "b", "start": 4, "end": 7}] });
        assert_eq!(section_body(&doc, "b").as_deref(), Some("改😀"));
        assert_eq!(section_body(&doc, "a"), None);
        let mut bad = doc.clone();
        bad["blocks"][0]["end"] = 6.into();
        assert_eq!(section_body(&bad, "b"), None);
        bad["blocks"] = json!([doc["blocks"][0], doc["blocks"][0]]);
        assert_eq!(section_body(&bad, "b"), None);
    }

    #[tokio::test]
    async fn send_and_edit_validate_locally_and_read_merged_hub_response() {
        let missing = PathBuf::from("/nonexistent/xmatrix-marked-reply-missing.png");
        let author = ReplyAuthor {
            agent_name: "claude",
            agent_id: "agent:1",
            instance_id: Some("channel:1"),
        };
        let err = send_marked_reply(
            "http://127.0.0.1:1",
            "tok",
            "ch-1",
            author,
            MarkedReply {
                attachments: std::slice::from_ref(&missing),
                ..base_reply("m-3", "x")
            },
        )
        .await
        .unwrap_err();
        assert!(err.contains("Cannot read"), "{err}");

        let empty = edit_marked_reply_with_options(
            "http://127.0.0.1:1",
            "tok",
            "ch-1",
            "m-1",
            "  ",
            EditMessageOptions::default(),
        )
        .await
        .unwrap_err();
        assert!(empty.contains("body is required"), "{empty}");

        let _ = rustls::crypto::ring::default_provider().install_default();
        let (hub, server) = crate::http_fixture::spawn_barrier_server(
            1,
            "application/json",
            |h, body| {
                assert!(h.starts_with("POST /api/channels/ch-1/document/patch HTTP/1.1\r\n"));
                let p: serde_json::Value = serde_json::from_slice(body).unwrap();
                assert_eq!(p["mode"], "replace_range");
                assert_eq!(p["wholeBlock"], true);
                assert_eq!(p["text"], "v2-local");
                assert!(p["opId"].as_str().unwrap().starts_with("agent-edit-"));
                assert_eq!(p["range"]["anchor"]["blockId"], "m-9");
                assert_eq!(p["range"]["focus"]["charOffset"], 2);
                assert_eq!(p["range"]["quote"], "v1");
                br#"{"ok":true,"mode":"replace_range","appliedStart":0,"appliedEnd":9,"totalChars":9,"mutatedChunks":1,"updatedBlocks":[{"blockId":"m-9","entityVersion":2,"body":"v2-merged","sequence":9,"editedAt":"2026-12-20T22:00:00Z"}]}"#.to_vec()
            },
        );
        let out = edit_marked_reply_with_options(
            &hub,
            "run-token",
            "ch-1",
            "m-9",
            "v2-local",
            EditMessageOptions {
                base_body: Some("v1"),
                expected_entity_version: None,
            },
        )
        .await
        .unwrap();
        assert_eq!(
            (out.body.as_deref(), out.sequence),
            (Some("v2-merged"), Some(9))
        );
        server.join().unwrap();
    }
}
