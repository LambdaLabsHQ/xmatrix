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

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DocumentWindowToken {
    pub content_revision: u64,
    pub first_block_id: Option<String>,
    pub last_block_id: Option<String>,
    pub total_chars: usize,
}

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ChannelDocumentTransclusionRef {
    pub page_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub section_slug: Option<String>,
    pub token_start: usize,
    pub token_end: usize,
}

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ChannelDocumentBlockSpan {
    pub block_id: String,
    pub start: usize,
    pub end: usize,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub entity_version: Option<u64>,
    pub editable: bool,
    pub has_attachments: bool,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub transclusions: Vec<ChannelDocumentTransclusionRef>,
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
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub window_token: Option<DocumentWindowToken>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub blocks: Vec<ChannelDocumentBlockSpan>,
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
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub content_revision: Option<u64>,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelDocumentCursorResponse {
    pub ok: bool,
    pub doc_offset: usize,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub doc_end: Option<usize>,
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
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub start_block_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub start_char_offset: Option<usize>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub end_block_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub end_char_offset: Option<usize>,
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

async fn fetch_resolved_document_window(
    hub_url: &str,
    token: &str,
    resolved_channel_id: &str,
    limit: Option<u32>,
) -> error::Result<ChannelDocumentView> {
    let url = with_route(
        hub_url,
        &document_read_route(resolved_channel_id, limit, None, None, None),
    );
    let envelope: ChannelDocumentReadEnvelope =
        http::request_json(&url, "GET", Some(token), None).await?;
    Ok(envelope.document)
}

fn build_block_directed_range(
    start_block: &str,
    start_char: Option<u64>,
    end_block: Option<&str>,
    end_char: Option<u64>,
) -> error::Result<serde_json::Value> {
    let anchor_offset = start_char.ok_or_else(|| {
        CliError::Http("--start-block requires --start-char <N>".into())
    })?;
    let (focus_block, focus_offset) = match end_block {
        Some(eb) => (
            eb,
            end_char.ok_or_else(|| {
                CliError::Http("--end-block requires --end-char <N>".into())
            })?,
        ),
        None => (start_block, end_char.unwrap_or(anchor_offset)),
    };
    Ok(serde_json::json!({
        "anchor": { "blockId": start_block, "charOffset": anchor_offset },
        "focus": { "blockId": focus_block, "charOffset": focus_offset },
    }))
}

struct AnchorSpec<'a> {
    quote: Option<String>,
    offset_key: &'static str,
    offset: Option<u64>,
    end: Option<u64>,
    start_block: Option<&'a str>,
    start_char: Option<u64>,
    end_block: Option<&'a str>,
    end_char: Option<u64>,
}

async fn insert_anchor_fields(
    hub_url: &str,
    token: &str,
    resolved_channel_id: &str,
    body: &mut serde_json::Map<String, serde_json::Value>,
    spec: AnchorSpec<'_>,
) -> error::Result<()> {
    if let Some(q) = spec.quote {
        body.insert("quote".into(), serde_json::Value::String(q));
    }
    if let Some(sb) = spec.start_block {
        let range = build_block_directed_range(sb, spec.start_char, spec.end_block, spec.end_char)?;
        body.insert("range".into(), range);
    } else if let Some(doc_start) = spec.offset {
        body.insert(
            spec.offset_key.into(),
            serde_json::Value::Number(doc_start.into()),
        );
        if let Some(doc_end) = spec.end {
            body.insert("docEnd".into(), serde_json::Value::Number(doc_end.into()));
        }
        let doc = fetch_resolved_document_window(hub_url, token, resolved_channel_id, None).await?;
        if let Some(wt) = doc.window_token {
            body.insert("windowToken".into(), serde_json::to_value(wt)?);
        }
    }
    Ok(())
}

async fn post_channel_doc_resolved<T: for<'de> Deserialize<'de>>(
    hub_url: &str,
    token: &str,
    resolved_channel_id: &str,
    suffix: &str,
    body: serde_json::Map<String, serde_json::Value>,
) -> error::Result<T> {
    let url = with_route(
        hub_url,
        &format!(
            "/api/channels/{}/document/{suffix}",
            urlencoding::encode(resolved_channel_id)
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

async fn post_channel_doc<T: for<'de> Deserialize<'de>>(
    hub_url: &str,
    token: &str,
    channel_id: &str,
    suffix: &str,
    body: serde_json::Map<String, serde_json::Value>,
) -> error::Result<T> {
    let resolved = resolve_channel_reference(hub_url, token, channel_id).await?;
    post_channel_doc_resolved(hub_url, token, &resolved, suffix, body).await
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
            start_block,
            start_char,
            end_block,
            end_char,
            body: text,
            json,
        } => {
            if quote.is_none() && start.is_none() && start_block.is_none() {
                return Err(CliError::Http(
                    "Pass --quote <text>, --start <N>, or --start-block <ID> --start-char <N> to anchor the comment"
                        .into(),
                ));
            }
            let resolved_channel_id = resolve_channel_reference(hub_url, token, &channel_id).await?;
            let mut body = serde_json::Map::new();
            body.insert("body".into(), serde_json::Value::String(text));
            insert_anchor_fields(
                hub_url,
                token,
                &resolved_channel_id,
                &mut body,
                AnchorSpec {
                    quote,
                    offset_key: "docStart",
                    offset: start,
                    end,
                    start_block: start_block.as_deref(),
                    start_char,
                    end_block: end_block.as_deref(),
                    end_char,
                },
            )
            .await?;
            let res: ChannelDocumentCommentEnvelope =
                post_channel_doc_resolved(hub_url, token, &resolved_channel_id, "comments", body).await?;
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
            range_start,
            range_end,
            expected_revision,
            json,
        } => {
            let resolved_channel_id = resolve_channel_reference(hub_url, token, &channel_id).await?;
            let mut body = serde_json::Map::new();
            body.insert("newText".into(), serde_json::Value::String(new_text));
            if let (Some(from), Some(to)) = (range_start, range_end) {
                if to < from {
                    return Err(CliError::Http("--range-end must be >= --range-start".into()));
                }
                let doc = fetch_resolved_document_window(hub_url, token, &resolved_channel_id, Some(200)).await?;
                if let Some(expected_rev) = expected_revision
                    && doc.content_revision.unwrap_or(0) != expected_rev
                {
                    return Err(CliError::Http(format!(
                        "Document contentRevision mismatch: expected {expected_rev}, current {}",
                        doc.content_revision.unwrap_or(0)
                    )));
                }
                let utf16: Vec<u16> = doc.text.encode_utf16().collect();
                let from_usize = usize::try_from(from).unwrap_or(usize::MAX);
                let to_usize = usize::try_from(to).unwrap_or(usize::MAX);
                if to_usize > utf16.len() {
                    return Err(CliError::Http(format!(
                        "Range {from}..{to} exceeds document length {}",
                        utf16.len()
                    )));
                }
                let expected_slice = if let Some(explicit_old) = old_text {
                    explicit_old
                } else {
                    String::from_utf16(&utf16[from_usize..to_usize]).map_err(|_| {
                        CliError::Http("Range boundaries split a UTF-16 surrogate pair".into())
                    })?
                };
                body.insert("mode".into(), serde_json::Value::String("replace_range".into()));
                body.insert("from".into(), serde_json::Value::Number(from.into()));
                body.insert("to".into(), serde_json::Value::Number(to.into()));
                body.insert(
                    "expectedText".into(),
                    serde_json::Value::String(expected_slice),
                );
                if let Some(wt) = doc.window_token {
                    body.insert("windowToken".into(), serde_json::to_value(wt)?);
                }
            } else if range_start.is_some() || range_end.is_some() {
                return Err(CliError::Http(
                    "Pass both --range-start <N> and --range-end <N> for range replacement".into(),
                ));
            } else {
                let old_text = old_text.unwrap_or_default();
                if old_text.is_empty() {
                    return Err(CliError::Http(
                        "Pass --old <text> or --range-start <N> --range-end <N>".into(),
                    ));
                }
                body.insert("mode".into(), serde_json::Value::String("patch".into()));
                body.insert("oldText".into(), serde_json::Value::String(old_text));
                if let Some(before) = before_context {
                    body.insert("contextBefore".into(), serde_json::Value::String(before));
                }
                if let Some(after) = after_context {
                    body.insert("contextAfter".into(), serde_json::Value::String(after));
                }
            }
            let res: ChannelDocumentPatchResponse =
                post_channel_doc_resolved(hub_url, token, &resolved_channel_id, "patch", body).await?;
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
            end,
            start_block,
            start_char,
            end_block,
            end_char,
            verb,
            object,
            json,
        } => {
            if quote.is_none() && offset.is_none() && start_block.is_none() {
                return Err(CliError::Http(
                    "Pass --quote <text>, --offset <N>, or --start-block <ID> --start-char <N> to place the document cursor"
                        .into(),
                ));
            }
            let resolved_channel_id = resolve_channel_reference(hub_url, token, &channel_id).await?;
            let mut body = serde_json::Map::new();
            insert_anchor_fields(
                hub_url,
                token,
                &resolved_channel_id,
                &mut body,
                AnchorSpec {
                    quote,
                    offset_key: "docOffset",
                    offset,
                    end,
                    start_block: start_block.as_deref(),
                    start_char,
                    end_block: end_block.as_deref(),
                    end_char,
                },
            )
            .await?;
            if let Some(v) = verb {
                body.insert("verb".into(), serde_json::Value::String(v));
            }
            if let Some(obj) = object {
                body.insert("object".into(), serde_json::Value::String(obj));
            }
            let res: ChannelDocumentCursorResponse =
                post_channel_doc_resolved(hub_url, token, &resolved_channel_id, "cursor", body).await?;
            if json {
                println!("{}", serde_json::to_string_pretty(&res)?);
            } else if let Some(doc_end) = res.doc_end.filter(|e| *e > res.doc_offset) {
                println!("Moved document selection to chars {}..{}", res.doc_offset, doc_end);
            } else {
                println!("Moved document cursor to char {}", res.doc_offset);
            }
            Ok(())
        }
        ChannelDocCommand::Undo {
            channel_id,
            undo_json,
            op_id,
            json,
        } => {
            let undo_val: serde_json::Value = serde_json::from_str(&undo_json).map_err(|err| {
                CliError::Http(format!("Invalid --undo JSON token: {err}"))
            })?;
            let resolved_op_id = op_id
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| format!("cli-undo-{}", uuid::Uuid::new_v4()));
            let mut body = serde_json::Map::new();
            body.insert("opId".into(), serde_json::Value::String(resolved_op_id));
            body.insert("undo".into(), undo_val);
            let res: serde_json::Value =
                post_channel_doc(hub_url, token, &channel_id, "transactions/undo", body).await?;
            if json {
                println!("{}", serde_json::to_string_pretty(&res)?);
            } else {
                let count = res["results"].as_array().map_or(0, Vec::len);
                println!("Undid unified document transaction across {count} source(s).");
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

fn print_comment_message_ref(prefix: &str, node: &serde_json::Value) {
    println!(
        "{prefix} [#{} ({})]",
        node["sequence"].as_u64().unwrap_or(0),
        node["messageId"].as_str().unwrap_or("")
    );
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
                let quote = res["comment"]["quote"].as_str().unwrap_or("");
                print_comment_message_ref(&format!("Commented on \"{quote}\""), &res["comment"]);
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
                print_comment_message_ref(&format!("Replied to comment {comment_id}"), &res["reply"]);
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
            delivery,
        } => {
            let mut body = serde_json::Map::new();
            if let Some(target) = delivery.to {
                body.insert("to".into(), serde_json::Value::String(target));
            }
            if let Some(note_text) = delivery.note {
                body.insert("note".into(), serde_json::Value::String(note_text));
            }
            insert_inline_comment_flags(&mut body, delivery.launch, delivery.wait, delivery.final_for);
            let suffix = format!("/{}/crystallize", urlencoding::encode(&comment_id));
            let res =
                send_inline_comment_json(hub_url, token, &channel_id, "POST", &suffix, body)
                    .await?;
            if delivery.json {
                println!("{}", serde_json::to_string_pretty(&res)?);
            } else if res["mode"].as_str() == Some("self") {
                println!("Marked inline comment {comment_id} as resolving (self)");
            } else {
                let resolver = res["resolver"].as_str().unwrap_or("auto");
                print_comment_message_ref(
                    &format!("Initiated crystallization on comment {comment_id} via @{resolver}"),
                    &res["triggerMessage"],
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
                    old_text: Some("blockless".into()),
                    new_text: "continuous".into(),
                    before_context: None,
                    after_context: None,
                    range_start: None,
                    range_end: None,
                    expected_revision: None,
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
                    end: None,
                    start_block: None,
                    start_char: None,
                    end_block: None,
                    end_char: None,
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
                        start_block: None,
                        start_char: None,
                        end_block: None,
                        end_char: None,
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

    #[tokio::test]
    async fn channel_doc_range_patch_two_endpoint_comment_and_undo_bind_window_token() {
        let _ = rustls::crypto::ring::default_provider().install_default();
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let hub_url = format!("http://{}", listener.local_addr().unwrap());
        let server = std::thread::spawn(move || {
            for _ in 0..4 {
                let (mut socket, _) = listener.accept().unwrap();
                let (headers, body) = crate::http_fixture::read_request(&mut socket);
                let payload = if headers.starts_with("GET /api/channels/ch-1/document?limit=200 ") {
                    serde_json::to_vec(&json!({
                        "ok": true,
                        "document": {
                            "channelId": "ch-1",
                            "text": "Alpha\n\nBravo",
                            "totalChars": 12,
                            "hasOlder": false,
                            "contentRevision": 7,
                            "windowToken": {
                                "contentRevision": 7,
                                "firstBlockId": "b-1",
                                "lastBlockId": "b-2",
                                "totalChars": 12
                            },
                            "blocks": [
                                { "blockId": "b-1", "start": 0, "end": 5, "editable": true, "hasAttachments": false },
                                { "blockId": "b-2", "start": 7, "end": 12, "editable": true, "hasAttachments": false }
                            ]
                        }
                    }))
                    .unwrap()
                } else if headers.starts_with("POST /api/channels/ch-1/document/patch ") {
                    let parsed: Value = serde_json::from_slice(&body).unwrap();
                    assert_eq!(parsed["mode"], "replace_range");
                    assert_eq!(parsed["from"], 3);
                    assert_eq!(parsed["to"], 9);
                    assert_eq!(parsed["expectedText"], "ha\n\nBr");
                    assert_eq!(parsed["newText"], "-");
                    assert_eq!(parsed["windowToken"]["contentRevision"], 7);
                    assert_eq!(parsed["windowToken"]["firstBlockId"], "b-1");
                    serde_json::to_vec(&json!({
                        "ok": true,
                        "mode": "replace_range",
                        "appliedStart": 3,
                        "appliedEnd": 4,
                        "totalChars": 7,
                        "mutatedChunks": 2,
                        "contentRevision": 8
                    }))
                    .unwrap()
                } else if headers.starts_with("POST /api/channels/ch-1/document/comments ") {
                    let parsed: Value = serde_json::from_slice(&body).unwrap();
                    assert_eq!(parsed["range"]["anchor"]["blockId"], "b-2");
                    assert_eq!(parsed["range"]["anchor"]["charOffset"], 5);
                    assert_eq!(parsed["range"]["focus"]["blockId"], "b-1");
                    assert_eq!(parsed["range"]["focus"]["charOffset"], 0);
                    serde_json::to_vec(&json!({
                        "ok": true,
                        "comment": {
                            "id": "cmt-2",
                            "docStart": 0,
                            "docEnd": 12,
                            "startBlockId": "b-1",
                            "startCharOffset": 0,
                            "endBlockId": "b-2",
                            "endCharOffset": 5,
                            "quote": "Alpha\n\nBravo",
                            "body": "Reverse cross-block comment",
                            "status": "open",
                            "authorLabel": "Daniel",
                            "authorKind": "user",
                            "createdAt": "2026-12-20T20:00:00.000Z",
                            "replies": []
                        }
                    }))
                    .unwrap()
                } else if headers.starts_with("POST /api/channels/ch-1/document/transactions/undo ") {
                    let parsed: Value = serde_json::from_slice(&body).unwrap();
                    assert_eq!(parsed["opId"], "op-undo-1");
                    assert_eq!(parsed["undo"]["transactionGroupId"], "grp-1");
                    serde_json::to_vec(&json!({
                        "ok": true,
                        "opId": "op-undo-1",
                        "results": [{ "source": { "kind": "flow", "channelId": "ch-1" }, "newRevision": 9 }]
                    }))
                    .unwrap()
                } else {
                    panic!("unexpected request: {headers}");
                };
                crate::http_fixture::write_response(&mut socket, "200 OK", "application/json", &payload);
            }
        });

        cmd_channel_doc(
            &hub_url,
            "tok",
            ChannelDocCommand::Patch {
                channel_id: "ch-1".into(),
                old_text: None,
                new_text: "-".into(),
                before_context: None,
                after_context: None,
                range_start: Some(3),
                range_end: Some(9),
                expected_revision: Some(7),
                json: true,
            },
        )
        .await
        .expect("range patch");

        let (comment_res, undo_res) = tokio::join!(
            cmd_channel_doc(
                &hub_url,
                "tok",
                ChannelDocCommand::Comment {
                    command: ChannelDocCommentCommand::Add {
                        channel_id: "ch-1".into(),
                        quote: None,
                        start: None,
                        end: None,
                        start_block: Some("b-2".into()),
                        start_char: Some(5),
                        end_block: Some("b-1".into()),
                        end_char: Some(0),
                        body: "Reverse cross-block comment".into(),
                        json: true,
                    },
                },
            ),
            cmd_channel_doc(
                &hub_url,
                "tok",
                ChannelDocCommand::Undo {
                    channel_id: "ch-1".into(),
                    undo_json: r#"{"transactionGroupId":"grp-1","inverseSpans":[]}"#.into(),
                    op_id: Some("op-undo-1".into()),
                    json: true,
                },
            ),
        );
        comment_res.expect("two-endpoint comment");
        undo_res.expect("doc transaction undo");
        server.join().unwrap();
    }
}
