use serde::{Deserialize, Serialize};
use xmatrix_cli_args::{ChannelDocCommand, ChannelDocCommentCommand, ChannelInlineCommentCommand};
use xmatrix_cli_core::error::{self, CliError};
use xmatrix_cli_core::http;
use xmatrix_cli_core::protocol::with_route;

use crate::resolve_channel_reference;

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelDocumentHeading {
    pub level: u8,
    pub title: String,
    pub doc_offset: usize,
    pub doc_end: usize,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelDocumentView {
    pub channel_id: String,
    pub text: String,
    pub total_chars: usize,
    pub has_older: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub before_cursor: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub before_position: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub before_message_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub window_start_position: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub window_end_position: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub history_head_sequence: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub content_revision: Option<u64>,
    #[serde(default)]
    pub outline: Vec<ChannelDocumentHeading>,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelDocumentReadEnvelope {
    pub ok: bool,
    pub document: ChannelDocumentView,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelDocumentPatchResponse {
    pub ok: bool,
    pub mode: String,
    pub applied_start: usize,
    pub applied_end: usize,
    pub total_chars: usize,
    pub mutated_chunks: usize,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelDocumentCursorResponse {
    pub ok: bool,
    pub doc_offset: usize,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelDocumentCommentReply {
    pub id: String,
    pub body: String,
    pub author_label: String,
    pub author_kind: String,
    pub created_at: String,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelDocumentCommentView {
    pub id: String,
    pub doc_start: usize,
    pub doc_end: usize,
    pub quote: String,
    pub body: String,
    pub status: String,
    pub author_label: String,
    pub author_kind: String,
    pub created_at: String,
    #[serde(default)]
    pub resolved_at: Option<String>,
    #[serde(default)]
    pub resolved_by: Option<String>,
    #[serde(default)]
    pub replies: Vec<ChannelDocumentCommentReply>,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct ChannelDocumentCommentListEnvelope {
    ok: bool,
    comments: Vec<ChannelDocumentCommentView>,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct ChannelDocumentCommentEnvelope {
    ok: bool,
    comment: ChannelDocumentCommentView,
}

fn document_read_route(
    channel_id: &str,
    limit: Option<u32>,
    before_position: Option<&str>,
    before_message_id: Option<&str>,
    before_cursor: Option<u64>,
) -> String {
    let mut query = Vec::new();
    if let Some(limit) = limit {
        query.push(format!("limit={limit}"));
    }
    if let Some(pos) = before_position {
        query.push(format!("beforePosition={}", urlencoding::encode(pos)));
        if let Some(msg_id) = before_message_id {
            query.push(format!("beforeMessageId={}", urlencoding::encode(msg_id)));
        }
    } else if let Some(before) = before_cursor {
        query.push(format!("beforeCursor={before}"));
    }
    let encoded = urlencoding::encode(channel_id);
    if query.is_empty() {
        format!("/api/channels/{encoded}/document")
    } else {
        format!("/api/channels/{encoded}/document?{}", query.join("&"))
    }
}

async fn post_channel_doc<T: for<'de> Deserialize<'de>>(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    suffix: &str,
    body: serde_json::Map<String, serde_json::Value>,
) -> error::Result<T> {
    let channel_id = resolve_channel_reference(hub_url, token, channel_id).await?;
    let url = with_route(
        hub_url,
        &format!(
            "/api/channels/{}/document/{suffix}",
            urlencoding::encode(&channel_id)
        ),
    );
    http::request_json(
        &url,
        "POST",
        Some(token),
        Some(serde_json::Value::Object(body)),
    )
    .await
}

fn print_comment_summary(comment: &ChannelDocumentCommentView) {
    println!(
        "[{}] {} ({}..{}, {}): \"{}\"\n  {}",
        comment.status,
        comment.id,
        comment.doc_start,
        comment.doc_end,
        comment.author_label,
        comment.quote,
        comment.body
    );
    for reply in &comment.replies {
        println!("    - {}: {}", reply.author_label, reply.body);
    }
}

async fn cmd_channel_doc_comment(
    hub_url: &str,
    token: &str,
    command: ChannelDocCommentCommand,
) -> error::Result<()> {
    match command {
        ChannelDocCommentCommand::List {
            channel_id,
            all,
            json,
        } => {
            let channel_id = resolve_channel_reference(hub_url, token, &channel_id).await?;
            let suffix = if all {
                "comments?includeResolved=true"
            } else {
                "comments"
            };
            let url = with_route(
                hub_url,
                &format!(
                    "/api/channels/{}/document/{suffix}",
                    urlencoding::encode(&channel_id)
                ),
            );
            let res: ChannelDocumentCommentListEnvelope =
                http::request_json(&url, "GET", Some(token), None).await?;
            if json {
                println!("{}", serde_json::to_string_pretty(&res.comments)?);
            } else if res.comments.is_empty() {
                println!("No document comments.");
            } else {
                for comment in &res.comments {
                    print_comment_summary(comment);
                }
            }
            Ok(())
        }
        ChannelDocCommentCommand::Add {
            channel_id,
            quote,
            start,
            end,
            body: text,
            json,
        } => {
            if quote.is_none() && start.is_none() {
                return Err(CliError::Http(
                    "Pass --quote <text> or --start <N> to anchor the comment".into(),
                ));
            }
            let mut body = serde_json::Map::new();
            body.insert("body".into(), serde_json::Value::String(text));
            if let Some(q) = quote {
                body.insert("quote".into(), serde_json::Value::String(q));
            }
            if let Some(doc_start) = start {
                body.insert("docStart".into(), serde_json::Value::Number(doc_start.into()));
            }
            if let Some(doc_end) = end {
                body.insert("docEnd".into(), serde_json::Value::Number(doc_end.into()));
            }
            let res: ChannelDocumentCommentEnvelope =
                post_channel_doc(hub_url, token, &channel_id, "comments", body).await?;
            if json {
                println!("{}", serde_json::to_string_pretty(&res.comment)?);
            } else {
                print_comment_summary(&res.comment);
            }
            Ok(())
        }
        ChannelDocCommentCommand::Reply {
            channel_id,
            comment_id,
            body: text,
            json,
        } => {
            update_document_comment(
                hub_url,
                token,
                &channel_id,
                &comment_id,
                "reply",
                Some(text),
                json,
            )
            .await
        }
        ChannelDocCommentCommand::Resolve {
            channel_id,
            comment_id,
            json,
        } => {
            update_document_comment(hub_url, token, &channel_id, &comment_id, "resolve", None, json)
                .await
        }
    }
}

async fn update_document_comment(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    comment_id: &str,
    action: &str,
    reply_body: Option<String>,
    json: bool,
) -> error::Result<()> {
    let mut body = serde_json::Map::new();
    body.insert("action".into(), serde_json::Value::String(action.into()));
    if let Some(text) = reply_body {
        body.insert("body".into(), serde_json::Value::String(text));
    }
    let suffix = format!("comments/{}", urlencoding::encode(comment_id));
    let res: ChannelDocumentCommentEnvelope =
        post_channel_doc(hub_url, token, channel_id, &suffix, body).await?;
    if json {
        println!("{}", serde_json::to_string_pretty(&res.comment)?);
    } else if action == "resolve" {
        println!("Resolved document comment {}", res.comment.id);
    } else {
        print_comment_summary(&res.comment);
    }
    Ok(())
}

pub async fn cmd_channel_doc(
    hub_url: &str,
    token: &str,
    command: ChannelDocCommand,
) -> error::Result<()> {
    match command {
        ChannelDocCommand::Read {
            channel_id,
            limit,
            before_position,
            before_message_id,
            before_cursor,
            json,
        } => {
            let trimmed_position = before_position
                .as_deref()
                .map(str::trim)
                .filter(|v| !v.is_empty());
            let trimmed_message_id = before_message_id
                .as_deref()
                .map(str::trim)
                .filter(|v| !v.is_empty());
            if trimmed_message_id.is_some() && trimmed_position.is_none() {
                return Err(CliError::Http(
                    "--before-message-id requires --before-position".into(),
                ));
            }
            let channel_id = resolve_channel_reference(hub_url, token, &channel_id).await?;
            let url = with_route(
                hub_url,
                &document_read_route(
                    &channel_id,
                    limit,
                    trimmed_position,
                    trimmed_message_id,
                    before_cursor,
                ),
            );
            let envelope: ChannelDocumentReadEnvelope =
                http::request_json(&url, "GET", Some(token), None).await?;
            let doc = envelope.document;
            if json {
                println!("{}", serde_json::to_string_pretty(&doc)?);
            } else {
                print!("{}", doc.text);
                if !doc.text.ends_with('\n') {
                    println!();
                }
            }
            Ok(())
        }
        ChannelDocCommand::Patch {
            channel_id,
            old_text,
            new_text,
            before_context,
            after_context,
            json,
        } => {
            if old_text.is_empty() {
                return Err(CliError::Http("--old must not be empty".into()));
            }
            let mut body = serde_json::Map::new();
            body.insert("mode".into(), serde_json::Value::String("patch".into()));
            body.insert("oldText".into(), serde_json::Value::String(old_text));
            body.insert("newText".into(), serde_json::Value::String(new_text));
            if let Some(before) = before_context {
                body.insert("contextBefore".into(), serde_json::Value::String(before));
            }
            if let Some(after) = after_context {
                body.insert("contextAfter".into(), serde_json::Value::String(after));
            }
            let res: ChannelDocumentPatchResponse =
                post_channel_doc(hub_url, token, &channel_id, "patch", body).await?;
            if json {
                println!("{}", serde_json::to_string_pretty(&res)?);
            } else {
                println!(
                    "Patched document (chars {}..{}, totalChars {})",
                    res.applied_start, res.applied_end, res.total_chars
                );
            }
            Ok(())
        }
        ChannelDocCommand::Cursor {
            channel_id,
            quote,
            offset,
            verb,
            object,
            json,
        } => {
            if quote.is_none() && offset.is_none() {
                return Err(CliError::Http(
                    "Pass --quote <text> or --offset <N> to place the document cursor".into(),
                ));
            }
            let mut body = serde_json::Map::new();
            if let Some(q) = quote {
                body.insert("quote".into(), serde_json::Value::String(q));
            }
            if let Some(doc_offset) = offset {
                body.insert(
                    "docOffset".into(),
                    serde_json::Value::Number(doc_offset.into()),
                );
            }
            if let Some(v) = verb {
                body.insert("verb".into(), serde_json::Value::String(v));
            }
            if let Some(obj) = object {
                body.insert("object".into(), serde_json::Value::String(obj));
            }
            let res: ChannelDocumentCursorResponse =
                post_channel_doc(hub_url, token, &channel_id, "cursor", body).await?;
            if json {
                println!("{}", serde_json::to_string_pretty(&res)?);
            } else {
                println!("Moved document cursor to char {}", res.doc_offset);
            }
            Ok(())
        }
        ChannelDocCommand::Comment { command } => {
            cmd_channel_doc_comment(hub_url, token, command).await
        }
        ChannelDocCommand::Outline {
            channel_id,
            limit,
            json,
        } => {
            let channel_id = resolve_channel_reference(hub_url, token, &channel_id).await?;
            let url = with_route(
                hub_url,
                &document_read_route(&channel_id, limit, None, None, None),
            );
            let envelope: ChannelDocumentReadEnvelope =
                http::request_json(&url, "GET", Some(token), None).await?;
            let outline = envelope.document.outline;
            if json {
                println!("{}", serde_json::to_string_pretty(&outline)?);
            } else if outline.is_empty() {
                println!("No headings in channel document.");
            } else {
                for heading in &outline {
                    let indent = "  ".repeat(heading.level.saturating_sub(1) as usize);
                    println!("{indent}- {} (@{})", heading.title, heading.doc_offset);
                }
            }
            Ok(())
        }
    }
}

fn insert_inline_comment_flags(
    body: &mut serde_json::Map<String, serde_json::Value>,
    launch: bool,
    wait: bool,
    final_for: Option<String>,
) {
    if launch {
        body.insert("launch".into(), serde_json::Value::Bool(true));
    }
    if wait {
        body.insert("wait".into(), serde_json::Value::Bool(true));
    }
    if let Some(exec_id) = final_for {
        body.insert(
            "finalForExecutionId".into(),
            serde_json::Value::String(exec_id),
        );
    }
}

async fn send_inline_comment_json(
    hub_url: &str,
    token: &str,
    channel_ref: &str,
    method: &str,
    suffix: &str,
    body: serde_json::Map<String, serde_json::Value>,
) -> error::Result<serde_json::Value> {
    let channel_id = resolve_channel_reference(hub_url, token, channel_ref).await?;
    let url = with_route(
        hub_url,
        &format!(
            "/api/channels/{}/inline-comments{suffix}",
            urlencoding::encode(&channel_id)
        ),
    );
    http::request_json(
        &url,
        method,
        Some(token),
        Some(serde_json::Value::Object(body)),
    )
    .await
}

pub async fn cmd_channel_inline_comment(
    hub_url: &str,
    token: &str,
    command: ChannelInlineCommentCommand,
) -> error::Result<()> {
    match command {
        ChannelInlineCommentCommand::Add {
            channel_id,
            quote,
            target,
            before,
            after,
            body: text,
            launch,
            wait,
            final_for,
            json,
        } => {
            let mut body = serde_json::Map::new();
            body.insert("quote".into(), serde_json::Value::String(quote));
            body.insert("body".into(), serde_json::Value::String(text));
            if let Some(target_id) = target {
                body.insert("targetMessageId".into(), serde_json::Value::String(target_id));
            }
            if let Some(ctx_before) = before {
                body.insert("contextBefore".into(), serde_json::Value::String(ctx_before));
            }
            if let Some(ctx_after) = after {
                body.insert("contextAfter".into(), serde_json::Value::String(ctx_after));
            }
            insert_inline_comment_flags(&mut body, launch, wait, final_for);
            let res =
                send_inline_comment_json(hub_url, token, &channel_id, "POST", "", body).await?;
            if json {
                println!("{}", serde_json::to_string_pretty(&res)?);
            } else {
                let c = &res["comment"];
                println!(
                    "Commented on \"{}\" [#{} ({})]",
                    c["quote"].as_str().unwrap_or(""),
                    c["sequence"].as_u64().unwrap_or(0),
                    c["messageId"].as_str().unwrap_or("")
                );
            }
            Ok(())
        }
        ChannelInlineCommentCommand::Reply {
            channel_id,
            comment_id,
            body: text,
            launch,
            wait,
            final_for,
            json,
        } => {
            let mut body = serde_json::Map::new();
            body.insert("body".into(), serde_json::Value::String(text));
            insert_inline_comment_flags(&mut body, launch, wait, final_for);
            let suffix = format!("/{}/replies", urlencoding::encode(&comment_id));
            let res =
                send_inline_comment_json(hub_url, token, &channel_id, "POST", &suffix, body)
                    .await?;
            if json {
                println!("{}", serde_json::to_string_pretty(&res)?);
            } else {
                let r = &res["reply"];
                println!(
                    "Replied to comment {comment_id} [#{} ({})]",
                    r["sequence"].as_u64().unwrap_or(0),
                    r["messageId"].as_str().unwrap_or("")
                );
            }
            Ok(())
        }
        ChannelInlineCommentCommand::Resolve {
            channel_id,
            comment_id,
            reopen,
            note,
            final_for,
            json,
        } => {
            let mut body = serde_json::Map::new();
            body.insert(
                "status".into(),
                serde_json::Value::String(if reopen { "open" } else { "resolved" }.into()),
            );
            if let Some(note_text) = note {
                body.insert("note".into(), serde_json::Value::String(note_text));
            }
            insert_inline_comment_flags(&mut body, false, false, final_for);
            let suffix = format!("/{}", urlencoding::encode(&comment_id));
            let res =
                send_inline_comment_json(hub_url, token, &channel_id, "PATCH", &suffix, body)
                    .await?;
            if json {
                println!("{}", serde_json::to_string_pretty(&res)?);
            } else {
                let verb = if reopen { "Reopened" } else { "Resolved" };
                println!("{verb} inline comment {comment_id}");
            }
            Ok(())
        }
        ChannelInlineCommentCommand::Crystallize {
            channel_id,
            comment_id,
            to,
            note,
            launch,
            wait,
            final_for,
            json,
        } => {
            let mut body = serde_json::Map::new();
            if let Some(target) = to {
                body.insert("to".into(), serde_json::Value::String(target));
            }
            if let Some(note_text) = note {
                body.insert("note".into(), serde_json::Value::String(note_text));
            }
            insert_inline_comment_flags(&mut body, launch, wait, final_for);
            let suffix = format!("/{}/crystallize", urlencoding::encode(&comment_id));
            let res =
                send_inline_comment_json(hub_url, token, &channel_id, "POST", &suffix, body)
                    .await?;
            if json {
                println!("{}", serde_json::to_string_pretty(&res)?);
            } else if res["mode"].as_str() == Some("self") {
                println!("Marked inline comment {comment_id} as resolving (self)");
            } else {
                let resolver = res["resolver"].as_str().unwrap_or("auto");
                let trig = &res["triggerMessage"];
                println!(
                    "Initiated crystallization on comment {comment_id} via @{resolver} [#{} ({})]",
                    trig["sequence"].as_u64().unwrap_or(0),
                    trig["messageId"].as_str().unwrap_or("")
                );
            }
            Ok(())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{Value, json};

    #[test]
    fn document_read_route_builds_clean_query() {
        assert_eq!(
            document_read_route("ch-1", None, None, None, None),
            "/api/channels/ch-1/document"
        );
        assert_eq!(
            document_read_route("ch-1", Some(40), None, None, Some(120)),
            "/api/channels/ch-1/document?limit=40&beforeCursor=120"
        );
        assert_eq!(
            document_read_route(
                "ch-1",
                Some(25),
                Some("0000000000000000044V"),
                Some("msg-44"),
                Some(120),
            ),
            "/api/channels/ch-1/document?limit=25&beforePosition=0000000000000000044V&beforeMessageId=msg-44"
        );
    }

    #[tokio::test]
    async fn channel_doc_read_patch_cursor_and_comments_match_hub_wire_contract() {
        let _ = rustls::crypto::ring::default_provider().install_default();
        let (hub_url, server) =
            crate::http_fixture::spawn_barrier_server(5, "application/json", |headers, body| {
                if headers.starts_with(
                    "GET /api/channels/ch-1/document?limit=25&beforePosition=0000000000000000050&beforeMessageId=msg-50 ",
                ) {
                    return serde_json::to_vec(&json!({
                        "ok": true,
                        "document": {
                            "channelId": "ch-1",
                            "text": "Hello blockless world",
                            "totalChars": 21,
                            "hasOlder": true,
                            "beforeCursor": 44,
                            "beforePosition": "0000000000000000044",
                            "beforeMessageId": "msg-44",
                            "windowStartPosition": "0000000000000000044",
                            "windowEndPosition": "0000000000000000049",
                            "historyHeadSequence": 99,
                            "contentRevision": 12
                        }
                    }))
                    .unwrap();
                }
                if headers.starts_with("POST /api/channels/ch-1/document/patch ") {
                    let parsed: Value = serde_json::from_slice(body).unwrap();
                    assert_eq!(parsed["mode"], "patch");
                    assert_eq!(parsed["oldText"], "blockless");
                    assert_eq!(parsed["newText"], "continuous");
                    return serde_json::to_vec(&json!({
                        "ok": true,
                        "mode": "patch",
                        "appliedStart": 6,
                        "appliedEnd": 16,
                        "totalChars": 22,
                        "mutatedChunks": 1
                    }))
                    .unwrap();
                }
                if headers.starts_with("POST /api/channels/ch-1/document/cursor ") {
                    let parsed: Value = serde_json::from_slice(body).unwrap();
                    assert_eq!(parsed["quote"], "continuous");
                    assert_eq!(parsed["verb"], "reading");
                    return serde_json::to_vec(&json!({
                        "ok": true,
                        "docOffset": 6
                    }))
                    .unwrap();
                }
                if headers.starts_with("POST /api/channels/ch-1/document/comments ") {
                    let parsed: Value = serde_json::from_slice(body).unwrap();
                    assert_eq!(parsed["quote"], "continuous");
                    assert_eq!(parsed["body"], "Tighten wording");
                    return serde_json::to_vec(&json!({
                        "ok": true,
                        "comment": {
                            "id": "cmt-1",
                            "docStart": 6,
                            "docEnd": 16,
                            "quote": "continuous",
                            "body": "Tighten wording",
                            "status": "open",
                            "authorLabel": "Daniel",
                            "authorKind": "user",
                            "createdAt": "2026-12-05T22:20:00.000Z",
                            "replies": []
                        }
                    }))
                    .unwrap();
                }
                if headers.starts_with("POST /api/channels/ch-1/document/comments/cmt-1 ") {
                    let parsed: Value = serde_json::from_slice(body).unwrap();
                    assert_eq!(parsed["action"], "resolve");
                    return serde_json::to_vec(&json!({
                        "ok": true,
                        "comment": {
                            "id": "cmt-1",
                            "docStart": 6,
                            "docEnd": 16,
                            "quote": "continuous",
                            "body": "Tighten wording",
                            "status": "resolved",
                            "authorLabel": "Daniel",
                            "authorKind": "user",
                            "createdAt": "2026-12-05T22:20:00.000Z",
                            "resolvedAt": "2026-12-05T22:21:00.000Z",
                            "resolvedBy": "Daniel",
                            "replies": []
                        }
                    }))
                    .unwrap();
                }
                panic!("unexpected request: {headers}");
            });

        let (read_res, patch_res, cursor_res, add_res, resolve_res) = tokio::join!(
            cmd_channel_doc(
                &hub_url,
                "tok",
                ChannelDocCommand::Read {
                    channel_id: "ch-1".into(),
                    limit: Some(25),
                    before_position: Some("0000000000000000050".into()),
                    before_message_id: Some("msg-50".into()),
                    before_cursor: None,
                    json: true,
                },
            ),
            cmd_channel_doc(
                &hub_url,
                "tok",
                ChannelDocCommand::Patch {
                    channel_id: "ch-1".into(),
                    old_text: "blockless".into(),
                    new_text: "continuous".into(),
                    before_context: None,
                    after_context: None,
                    json: true,
                },
            ),
            cmd_channel_doc(
                &hub_url,
                "tok",
                ChannelDocCommand::Cursor {
                    channel_id: "ch-1".into(),
                    quote: Some("continuous".into()),
                    offset: None,
                    verb: Some("reading".into()),
                    object: None,
                    json: true,
                },
            ),
            cmd_channel_doc(
                &hub_url,
                "tok",
                ChannelDocCommand::Comment {
                    command: ChannelDocCommentCommand::Add {
                        channel_id: "ch-1".into(),
                        quote: Some("continuous".into()),
                        start: None,
                        end: None,
                        body: "Tighten wording".into(),
                        json: true,
                    },
                },
            ),
            cmd_channel_doc(
                &hub_url,
                "tok",
                ChannelDocCommand::Comment {
                    command: ChannelDocCommentCommand::Resolve {
                        channel_id: "ch-1".into(),
                        comment_id: "cmt-1".into(),
                        json: true,
                    },
                },
            ),
        );
        read_res.expect("doc read");
        patch_res.expect("doc patch");
        cursor_res.expect("doc cursor");
        add_res.expect("doc comment add");
        resolve_res.expect("doc comment resolve");
        server.join().unwrap();
    }
}
