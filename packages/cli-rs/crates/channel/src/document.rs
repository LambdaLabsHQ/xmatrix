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
pub struct ChannelDocumentBlockAttachment {
    pub id: String,
    pub slot: usize,
    pub content_hash: String,
    pub mime_type: String,
    pub name: String,
    pub size: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub media_ref: Option<String>,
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
    pub attachments: Vec<ChannelDocumentBlockAttachment>,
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
    pub op_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub window_token: Option<DocumentWindowToken>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub undo: Option<serde_json::Value>,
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
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub start_block_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub start_char_offset: Option<usize>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub end_block_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub end_char_offset: Option<usize>,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelDocumentCommentReply {
    pub id: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub attachments: Vec<serde_json::Value>,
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
    pub outside_window: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub version: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub start_block_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub start_char_offset: Option<usize>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub end_block_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub end_char_offset: Option<usize>,
    pub quote: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub attachments: Vec<serde_json::Value>,
    pub body: String,
    pub status: String,
    pub author_label: String,
    pub author_kind: String,
    pub created_at: String,
    #[serde(default)]
    pub resolved_at: Option<String>,
    #[serde(default)]
    pub resolved_by: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cross_source: Option<bool>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub source_spans: Vec<serde_json::Value>,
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
    #[serde(default)]
    delivery_failed: bool,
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

fn document_operation_id(id: Option<String>) -> error::Result<String> {
    match id {
        Some(s) if s.trim().is_empty() || s.trim().encode_utf16().count() > 200 => Err(
            CliError::Http("Provide a nonempty --op-id of at most 200 UTF-16 units".into()),
        ),
        Some(s) => Ok(s.trim().to_owned()),
        None => Ok(uuid::Uuid::new_v4().to_string()),
    }
}

// Only forward the opaque inverse. A full receipt may include other material
// such as a page body, which has no place in an undo request.
fn extract_document_undo(mut receipt: serde_json::Value) -> error::Result<serde_json::Value> {
    if let Some(undo) = receipt.get_mut("undo") {
        receipt = undo.take();
    }
    if receipt["transactionGroupId"]
        .as_str()
        .is_none_or(|s| s.is_empty())
        || receipt["inverseSpans"]
            .as_array()
            .is_none_or(|a| a.is_empty())
    {
        return Err(CliError::Http(
            "No undo token in this document receipt".into(),
        ));
    }
    Ok(receipt)
}

fn parse_window_token_arg(raw: Option<&str>) -> error::Result<Option<DocumentWindowToken>> {
    let Some(trimmed) = raw.map(str::trim).filter(|s| !s.is_empty()) else {
        return Ok(None);
    };
    let parsed: DocumentWindowToken = serde_json::from_str(trimmed)
        .map_err(|err| CliError::Http(format!("Invalid --window-token JSON: {err}")))?;
    Ok(Some(parsed))
}

fn require_window_token_for_offsets(
    raw: Option<&str>,
    flag_label: &str,
) -> error::Result<DocumentWindowToken> {
    parse_window_token_arg(raw)?.ok_or_else(|| {
        CliError::Http(format!(
            "{flag_label} requires --window-token '<JSON>' from the `xmatrix channel doc read --json` window those offsets came from"
        ))
    })
}

fn check_target_form(block: bool, local_offsets: bool, window_offsets: bool) -> error::Result<()> {
    if block && window_offsets {
        return Err(CliError::Http(
            "Choose either block endpoints or window offsets".into(),
        ));
    }
    if !block && local_offsets {
        return Err(CliError::Http(
            "Block endpoint flags require --start-block".into(),
        ));
    }
    Ok(())
}

fn build_block_directed_range(
    start_block: &str,
    start_char: Option<u64>,
    end_block: Option<&str>,
    end_char: Option<u64>,
) -> error::Result<serde_json::Map<String, serde_json::Value>> {
    let anchor_offset = start_char
        .ok_or_else(|| CliError::Http("--start-block requires --start-char <N>".into()))?;
    let (focus_block, focus_offset) = match end_block {
        Some(eb) => (
            eb,
            end_char.ok_or_else(|| CliError::Http("--end-block requires --end-char <N>".into()))?,
        ),
        None => (start_block, end_char.unwrap_or(anchor_offset)),
    };
    let mut map = serde_json::Map::new();
    map.insert(
        "anchor".into(),
        serde_json::json!({ "blockId": start_block, "charOffset": anchor_offset }),
    );
    map.insert(
        "focus".into(),
        serde_json::json!({ "blockId": focus_block, "charOffset": focus_offset }),
    );
    Ok(map)
}

struct AnchorSpec<'a> {
    quote: Option<String>,
    offset_key: &'static str,
    offset_flag_label: &'static str,
    offset: Option<u64>,
    end: Option<u64>,
    start_block: Option<&'a str>,
    start_char: Option<u64>,
    end_block: Option<&'a str>,
    end_char: Option<u64>,
    window_token: Option<&'a str>,
}

fn bind_range_window_token(
    body: &mut serde_json::Map<String, serde_json::Value>,
    mut range: serde_json::Map<String, serde_json::Value>,
    wt: Option<DocumentWindowToken>,
) -> error::Result<()> {
    if let Some(token) = wt {
        let wt_val = serde_json::to_value(&token)?;
        range.insert("windowToken".into(), wt_val.clone());
        body.insert("windowToken".into(), wt_val);
    }
    body.insert("range".into(), serde_json::Value::Object(range));
    Ok(())
}

fn set_replace_range_payload(
    body: &mut serde_json::Map<String, serde_json::Value>,
    mut range: serde_json::Map<String, serde_json::Value>,
    old_text: Option<String>,
    new_text: String,
    wt: Option<DocumentWindowToken>,
) -> error::Result<()> {
    if let Some(quote) = old_text {
        range.insert("quote".into(), serde_json::Value::String(quote));
    }
    body.insert(
        "mode".into(),
        serde_json::Value::String("replace_range".into()),
    );
    body.insert("text".into(), serde_json::Value::String(new_text));
    bind_range_window_token(body, range, wt)
}

fn insert_anchor_fields(
    body: &mut serde_json::Map<String, serde_json::Value>,
    spec: AnchorSpec<'_>,
) -> error::Result<()> {
    check_target_form(
        spec.start_block.is_some(),
        spec.start_char.is_some() || spec.end_block.is_some() || spec.end_char.is_some(),
        spec.offset.is_some() || spec.end.is_some(),
    )?;
    if let Some(q) = spec.quote {
        body.insert("quote".into(), serde_json::Value::String(q));
    }
    if let Some(sb) = spec.start_block {
        let range = build_block_directed_range(sb, spec.start_char, spec.end_block, spec.end_char)?;
        bind_range_window_token(body, range, parse_window_token_arg(spec.window_token)?)?;
    } else if let Some(doc_start) = spec.offset {
        let wt = require_window_token_for_offsets(spec.window_token, spec.offset_flag_label)?;
        let focus = spec.end.unwrap_or(doc_start);
        if doc_start.max(focus) > wt.total_chars as u64 {
            return Err(CliError::Http(
                "Offset exceeds the original document window".into(),
            ));
        }
        if focus < doc_start {
            let mut range = serde_json::Map::new();
            range.insert(
                "anchor".into(),
                serde_json::json!({ "docOffset": doc_start }),
            );
            range.insert("focus".into(), serde_json::json!({ "docOffset": focus }));
            return bind_range_window_token(body, range, Some(wt));
        }
        body.insert(
            spec.offset_key.into(),
            serde_json::Value::Number(doc_start.into()),
        );
        if let Some(doc_end) = spec.end {
            body.insert("docEnd".into(), serde_json::Value::Number(doc_end.into()));
        }
        body.insert("windowToken".into(), serde_json::to_value(wt)?);
    } else if spec.end.is_some() {
        return Err(CliError::Http(format!(
            "--end requires {}",
            spec.offset_flag_label
        )));
    } else if let Some(wt) = parse_window_token_arg(spec.window_token)? {
        body.insert("windowToken".into(), serde_json::to_value(wt)?);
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

fn comment_location(comment: &ChannelDocumentCommentView) -> String {
    if comment.outside_window != Some(true) {
        return format!("{}..{}", comment.doc_start, comment.doc_end);
    }
    match (
        &comment.start_block_id,
        comment.start_char_offset,
        &comment.end_block_id,
        comment.end_char_offset,
    ) {
        (Some(start), Some(from), Some(end), Some(to)) => format!("{start}:{from}..{end}:{to}"),
        _ => "outside window".into(),
    }
}

fn warn_on_delivery_failure(failed: bool) {
    if failed {
        eprintln!("Comment saved. At least one requested agent could not be reached.");
    }
}

fn print_comment_files(files: &[serde_json::Value]) {
    for file in files {
        if let Some(name) = file["name"].as_str() {
            println!("      [attachment] {name}");
        }
    }
}

fn print_comment_summary(comment: &ChannelDocumentCommentView) {
    println!(
        "[{}] {} ({}, {}): \"{}\"\n  {}",
        comment.status,
        comment.id,
        comment_location(comment),
        comment.author_label,
        comment.quote,
        comment.body
    );
    print_comment_files(&comment.attachments);
    for reply in &comment.replies {
        println!("    - {}: {}", reply.author_label, reply.body);
        print_comment_files(&reply.attachments);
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
            window_token,
            source_spans_json,
            body: text,
            json,
        } => {
            if quote.is_none()
                && start.is_none()
                && start_block.is_none()
                && source_spans_json.is_none()
            {
                return Err(CliError::Http(
                    "Pass --quote <text>, --start <N> --window-token '<JSON>', --start-block <ID> --start-char <N>, or --source-spans-json '<JSON>' to anchor the comment"
                        .into(),
                ));
            }
            let mut body = serde_json::Map::new();
            body.insert("body".into(), serde_json::Value::String(text));
            if let Some(raw_spans) = source_spans_json {
                let parsed: serde_json::Value =
                    serde_json::from_str(&raw_spans).map_err(|err| {
                        CliError::Http(format!("Invalid --source-spans-json payload: {err}"))
                    })?;
                if parsed.as_array().is_none_or(|arr| arr.is_empty()) {
                    return Err(CliError::Http(
                        "--source-spans-json must be a non-empty JSON array".into(),
                    ));
                }
                body.insert("sourceSpans".into(), parsed);
            }
            insert_anchor_fields(
                &mut body,
                AnchorSpec {
                    quote,
                    offset_key: "docStart",
                    offset_flag_label: "--start",
                    offset: start,
                    end,
                    start_block: start_block.as_deref(),
                    start_char,
                    end_block: end_block.as_deref(),
                    end_char,
                    window_token: window_token.as_deref(),
                },
            )?;
            let resolved_channel_id =
                resolve_channel_reference(hub_url, token, &channel_id).await?;
            let res: ChannelDocumentCommentEnvelope =
                post_channel_doc_resolved(hub_url, token, &resolved_channel_id, "comments", body)
                    .await?;
            warn_on_delivery_failure(res.delivery_failed);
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
            update_document_comment(
                hub_url,
                token,
                &channel_id,
                &comment_id,
                "resolve",
                None,
                json,
            )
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
    warn_on_delivery_failure(res.delivery_failed);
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
            start_block,
            start_char,
            end_block,
            end_char,
            window_token,
            expected_revision,
            op_id,
            remove_attachments,
            append_at_tail,
            json,
        } => {
            let op_id = document_operation_id(op_id)?;
            if append_at_tail || !remove_attachments.is_empty() {
                let wt = require_window_token_for_offsets(
                    window_token.as_deref(),
                    if append_at_tail {
                        "--append-at-tail"
                    } else {
                        "--remove-attachment"
                    },
                )?;
                let resolved_channel_id =
                    resolve_channel_reference(hub_url, token, &channel_id).await?;
                let (from, to, expected_text) = if append_at_tail {
                    (wt.total_chars as u64, wt.total_chars as u64, String::new())
                } else {
                    let (Some(f), Some(t)) = (range_start, range_end) else {
                        return Err(CliError::Http(
                            "--remove-attachment requires --range-start <N> --range-end <N> --window-token '<JSON>'"
                                .into(),
                        ));
                    };
                    (f.min(t), f.max(t), old_text.unwrap_or_default())
                };
                let mut span = serde_json::Map::new();
                span.insert(
                    "source".into(),
                    serde_json::json!({ "kind": "flow", "channelId": resolved_channel_id }),
                );
                span.insert(
                    "expectedRevision".into(),
                    serde_json::Value::Number(
                        expected_revision.unwrap_or(wt.content_revision).into(),
                    ),
                );
                span.insert("from".into(), serde_json::Value::Number(from.into()));
                span.insert("to".into(), serde_json::Value::Number(to.into()));
                span.insert("windowToken".into(), serde_json::to_value(&wt)?);
                span.insert(
                    "expectedText".into(),
                    serde_json::Value::String(expected_text),
                );
                if !remove_attachments.is_empty() {
                    span.insert(
                        "removeAttachmentIds".into(),
                        serde_json::json!(remove_attachments),
                    );
                }
                if append_at_tail {
                    span.insert("appendAtTail".into(), serde_json::Value::Bool(true));
                }
                let mut tx_body = serde_json::Map::new();
                tx_body.insert("opId".into(), serde_json::Value::String(op_id));
                tx_body.insert("insertText".into(), serde_json::Value::String(new_text));
                tx_body.insert(
                    "spans".into(),
                    serde_json::Value::Array(vec![serde_json::Value::Object(span)]),
                );
                let res: serde_json::Value = post_channel_doc_resolved(
                    hub_url,
                    token,
                    &resolved_channel_id,
                    "transactions",
                    tx_body,
                )
                .await?;
                if json {
                    println!("{}", serde_json::to_string_pretty(&res)?);
                } else {
                    println!("Committed document transaction.");
                }
                return Ok(());
            }
            check_target_form(
                start_block.is_some(),
                start_char.is_some() || end_block.is_some() || end_char.is_some(),
                range_start.is_some() || range_end.is_some(),
            )?;
            let mut body = serde_json::Map::new();
            body.insert("opId".into(), serde_json::Value::String(op_id.clone()));
            if let Some(expected_rev) = expected_revision {
                body.insert(
                    "expectedRevision".into(),
                    serde_json::Value::Number(expected_rev.into()),
                );
            }
            if let Some(sb) = start_block.as_deref() {
                let range =
                    build_block_directed_range(sb, start_char, end_block.as_deref(), end_char)?;
                set_replace_range_payload(
                    &mut body,
                    range,
                    old_text,
                    new_text,
                    parse_window_token_arg(window_token.as_deref())?,
                )?;
            } else if let (Some(from), Some(to)) = (range_start, range_end) {
                let wt = require_window_token_for_offsets(
                    window_token.as_deref(),
                    "--range-start/--range-end",
                )?;
                if let Some(expected_rev) = expected_revision
                    && wt.content_revision != expected_rev
                {
                    return Err(CliError::Http(format!(
                        "--expected-revision ({expected_rev}) disagrees with --window-token contentRevision ({})",
                        wt.content_revision
                    )));
                }
                if usize::try_from(from.max(to)).unwrap_or(usize::MAX) > wt.total_chars {
                    return Err(CliError::Http(format!(
                        "Range {from}..{to} exceeds --window-token totalChars ({})",
                        wt.total_chars
                    )));
                }
                let mut range = serde_json::Map::new();
                range.insert("anchor".into(), serde_json::json!({ "docOffset": from }));
                range.insert("focus".into(), serde_json::json!({ "docOffset": to }));
                set_replace_range_payload(&mut body, range, old_text, new_text, Some(wt))?;
            } else if range_start.is_some() || range_end.is_some() {
                return Err(CliError::Http(
                    "Pass both --range-start <N> and --range-end <N> with --window-token '<JSON>'"
                        .into(),
                ));
            } else {
                let old_text = old_text.unwrap_or_default();
                if old_text.is_empty() {
                    return Err(CliError::Http(
                        "Pass --old <text>, --start-block <ID> --start-char <N>, or --range-start <N> --range-end <N> --window-token '<JSON>'".into(),
                    ));
                }
                body.insert("mode".into(), serde_json::Value::String("patch".into()));
                body.insert("oldText".into(), serde_json::Value::String(old_text));
                body.insert("newText".into(), serde_json::Value::String(new_text));
                if let Some(before) = before_context {
                    body.insert("contextBefore".into(), serde_json::Value::String(before));
                }
                if let Some(after) = after_context {
                    body.insert("contextAfter".into(), serde_json::Value::String(after));
                }
                if let Some(wt) = parse_window_token_arg(window_token.as_deref())? {
                    body.insert("windowToken".into(), serde_json::to_value(wt)?);
                }
            }
            let resolved_channel_id =
                resolve_channel_reference(hub_url, token, &channel_id).await?;
            let mut res: ChannelDocumentPatchResponse =
                post_channel_doc_resolved(hub_url, token, &resolved_channel_id, "patch", body)
                    .await?;
            res.op_id = Some(op_id);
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
            window_token,
            verb,
            object,
            json,
        } => {
            if quote.is_none() && offset.is_none() && start_block.is_none() {
                return Err(CliError::Http(
                    "Pass --quote <text>, --offset <N> --window-token '<JSON>', or --start-block <ID> --start-char <N> to place the document cursor"
                        .into(),
                ));
            }
            let mut body = serde_json::Map::new();
            insert_anchor_fields(
                &mut body,
                AnchorSpec {
                    quote,
                    offset_key: "docOffset",
                    offset_flag_label: "--offset",
                    offset,
                    end,
                    start_block: start_block.as_deref(),
                    start_char,
                    end_block: end_block.as_deref(),
                    end_char,
                    window_token: window_token.as_deref(),
                },
            )?;
            if let Some(v) = verb {
                body.insert("verb".into(), serde_json::Value::String(v));
            }
            if let Some(obj) = object {
                body.insert("object".into(), serde_json::Value::String(obj));
            }
            let resolved_channel_id =
                resolve_channel_reference(hub_url, token, &channel_id).await?;
            let res: ChannelDocumentCursorResponse =
                post_channel_doc_resolved(hub_url, token, &resolved_channel_id, "cursor", body)
                    .await?;
            if json {
                println!("{}", serde_json::to_string_pretty(&res)?);
            } else if let Some(doc_end) = res.doc_end.filter(|e| *e > res.doc_offset) {
                println!(
                    "Moved document selection to chars {}..{}",
                    res.doc_offset, doc_end
                );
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
            let receipt = if undo_json == "-" {
                serde_json::from_reader(std::io::stdin().lock())
            } else {
                serde_json::from_str(&undo_json)
            }
            .map_err(|err| CliError::Http(format!("Invalid --undo JSON: {err}")))?;
            let undo_val = extract_document_undo(receipt)?;
            let resolved_op_id = document_operation_id(op_id)?;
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
    let receipt: serde_json::Value = http::request_json(
        &url,
        method,
        Some(token),
        Some(serde_json::Value::Object(body)),
    )
    .await?;
    warn_on_delivery_failure(receipt["deliveryFailed"] == true);
    Ok(receipt)
}

fn comment_reference(node: &serde_json::Value) -> String {
    let Some(id) = node["messageId"].as_str().or_else(|| node["id"].as_str()) else {
        return String::new();
    };
    match node["sequence"].as_u64().filter(|seq| *seq > 0) {
        Some(seq) => format!(" [#{seq} ({id})]"),
        None => format!(" [{id}]"),
    }
}

fn print_comment_message_ref(prefix: &str, node: &serde_json::Value) {
    println!("{prefix}{}", comment_reference(node));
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
                body.insert(
                    "targetMessageId".into(),
                    serde_json::Value::String(target_id),
                );
            }
            if let Some(ctx_before) = before {
                body.insert(
                    "contextBefore".into(),
                    serde_json::Value::String(ctx_before),
                );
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
            let res = send_inline_comment_json(hub_url, token, &channel_id, "POST", &suffix, body)
                .await?;
            if json {
                println!("{}", serde_json::to_string_pretty(&res)?);
            } else {
                print_comment_message_ref(
                    &format!("Replied to comment {comment_id}"),
                    &res["reply"],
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
            let res = send_inline_comment_json(hub_url, token, &channel_id, "PATCH", &suffix, body)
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
            insert_inline_comment_flags(
                &mut body,
                delivery.launch,
                delivery.wait,
                delivery.final_for,
            );
            let suffix = format!("/{}/crystallize", urlencoding::encode(&comment_id));
            let res = send_inline_comment_json(hub_url, token, &channel_id, "POST", &suffix, body)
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
    use super::{ChannelDocCommand as Cmd, ChannelDocCommentCommand as CmtCmd, *};
    use serde_json::{Value, json};

    fn ptrs(v: &Value, expected: &[(&str, Value)]) {
        for (p, want) in expected {
            assert_eq!(v.pointer(p), Some(want), "{p} in {v}");
        }
    }

    #[derive(Default)]
    struct PatchArgs<'a> {
        op: Option<&'a str>,
        old: Option<&'a str>,
        new: &'a str,
        range: Option<(u64, u64)>,
        wt: Option<&'a str>,
        rev: Option<u64>,
        rm: &'a [&'a str],
        tail: bool,
    }

    fn patch_cmd(a: PatchArgs<'_>) -> Cmd {
        Cmd::Patch {
            op_id: a.op.map(str::to_string),
            channel_id: "ch-1".into(),
            old_text: a.old.map(str::to_string),
            new_text: a.new.into(),
            before_context: None,
            after_context: None,
            range_start: a.range.map(|r| r.0),
            range_end: a.range.map(|r| r.1),
            start_block: None,
            start_char: None,
            end_block: None,
            end_char: None,
            window_token: a.wt.map(str::to_string),
            expected_revision: a.rev,
            remove_attachments: a.rm.iter().map(|s| (*s).into()).collect(),
            append_at_tail: a.tail,
            json: true,
        }
    }

    fn cursor_cmd(q: Option<&str>, range: Option<(u64, u64)>, wt: Option<&str>, verb: Option<&str>) -> Cmd {
        Cmd::Cursor {
            channel_id: "ch-1".into(),
            quote: q.map(str::to_string),
            offset: range.map(|r| r.0),
            end: range.map(|r| r.1),
            start_block: None,
            start_char: None,
            end_block: None,
            end_char: None,
            window_token: wt.map(str::to_string),
            verb: verb.map(str::to_string),
            object: None,
            json: true,
        }
    }

    #[derive(Default)]
    struct CmtArgs<'a> {
        quote: Option<&'a str>,
        range: Option<(u64, u64)>,
        blocks: Option<(&'a str, u64, &'a str, u64)>,
        wt: Option<&'a str>,
        spans: Option<&'a str>,
        body: &'a str,
    }

    fn comment_cmd(a: CmtArgs<'_>) -> Cmd {
        Cmd::Comment {
            command: CmtCmd::Add {
                channel_id: "ch-1".into(),
                quote: a.quote.map(str::to_string),
                start: a.range.map(|r| r.0),
                end: a.range.map(|r| r.1),
                start_block: a.blocks.map(|b| b.0.into()),
                start_char: a.blocks.map(|b| b.1),
                end_block: a.blocks.map(|b| b.2.into()),
                end_char: a.blocks.map(|b| b.3),
                window_token: a.wt.map(str::to_string),
                source_spans_json: a.spans.map(str::to_string),
                body: a.body.into(),
                json: true,
            },
        }
    }

    fn mock_cmt(id: &str, quote: &str, body: &str, status: &str) -> Value {
        json!({
            "id": id, "docStart": 0, "docEnd": 12, "quote": quote, "body": body, "status": status,
            "authorLabel": "Daniel", "authorKind": "user", "createdAt": "2026-12-05T22:20:00Z", "replies": []
        })
    }

    #[test]
    fn document_receipts_undo_anchors_and_routes() {
        let cmt: ChannelDocumentCommentView = serde_json::from_value(json!({
            "id": "c", "docStart": 0, "docEnd": 0, "outsideWindow": true, "version": 7,
            "startBlockId": "a", "startCharOffset": 4, "endBlockId": "b", "endCharOffset": 8,
            "quote": "q", "body": "", "status": "resolving", "attachments": [{"id": "file"}],
            "authorLabel": "A", "authorKind": "user", "createdAt": "now",
            "replies": [{"id": "r", "body": "", "authorLabel": "B", "authorKind": "user",
                         "createdAt": "now", "attachments": [{"id": "second"}]}]
        }))
        .unwrap();
        assert_eq!(comment_location(&cmt), "a:4..b:8");
        let val = serde_json::to_value(cmt).unwrap();
        ptrs(&val, &[
            ("/outsideWindow", json!(true)),
            ("/version", json!(7)),
            ("/attachments/0/id", json!("file")),
            ("/replies/0/attachments/0/id", json!("second")),
        ]);
        for (input, exp) in [
            (val, " [c]"),
            (json!({"messageId": "r"}), " [r]"),
            (json!({"messageId": "old", "sequence": 42}), " [#42 (old)]"),
            (Value::Null, ""),
        ] {
            assert_eq!(comment_reference(&input), exp);
        }

        let token = json!({
            "transactionGroupId": "group",
            "inverseSpans": [{"source": {"kind": "flow", "channelId": "one"},
                "expectedRevision": 8, "from": 2, "to": 3, "expectedText": "Q", "restoreText": "乙\n\n丙"}]
        });
        let patch = json!({
            "ok": true, "mode": "replace_range", "opId": "edit-1", "appliedStart": 2,
            "appliedEnd": 3, "totalChars": 5, "mutatedChunks": 2, "undo": token,
            "windowToken": {"contentRevision": 8, "firstBlockId": "a", "lastBlockId": "a", "totalChars": 5}
        });
        let rt: ChannelDocumentPatchResponse = serde_json::from_value(patch.clone()).unwrap();
        let out = serde_json::to_value(rt).unwrap();
        assert_eq!(out, patch);
        for src in [out, token.clone(), json!({"undo": token, "results": [{"pageBody": "x"}]})] {
            assert_eq!(extract_document_undo(src).unwrap(), token);
        }
        assert!(extract_document_undo(json!({"ok": true})).is_err());
        assert!(document_operation_id(Some(" ".into())).is_err());
        assert!(document_operation_id(Some("🎵".repeat(101))).is_err());

        let cur = json!({
            "ok": true, "docOffset": 2, "docEnd": 6,
            "startBlockId": "a", "startCharOffset": 2, "endBlockId": "b", "endCharOffset": 1
        });
        let cur_rt: ChannelDocumentCursorResponse = serde_json::from_value(cur.clone()).unwrap();
        assert_eq!(serde_json::to_value(cur_rt).unwrap(), cur);

        let wt = r#"{"contentRevision":9,"firstBlockId":"a","lastBlockId":"b","totalChars":12}"#;
        for key in ["docOffset", "docStart"] {
            let mut body = serde_json::Map::new();
            let spec = AnchorSpec {
                quote: Some("beta".into()),
                offset_key: key,
                offset_flag_label: "--start",
                offset: Some(7),
                end: Some(3),
                start_block: None,
                end_block: None,
                start_char: None,
                end_char: None,
                window_token: Some(wt),
            };
            insert_anchor_fields(&mut body, spec).unwrap();
            assert_eq!(body["range"]["anchor"]["docOffset"], 7);
            assert_eq!(body["range"]["focus"]["docOffset"], 3);
            assert_eq!(body["range"]["windowToken"], body["windowToken"]);
            assert!(!body.contains_key(key));
        }
        assert!(check_target_form(true, true, true).is_err());
        assert!(check_target_form(false, true, false).is_err());

        let r0 = "/api/channels/ch-1/document";
        assert_eq!(document_read_route("ch-1", None, None, None, None), r0);
        let r1 = document_read_route("ch-1", Some(40), None, None, Some(120));
        assert_eq!(r1, format!("{r0}?limit=40&beforeCursor=120"));
        let r2 = document_read_route("ch-1", Some(25), Some("0044V"), Some("m44"), Some(120));
        assert_eq!(r2, format!("{r0}?limit=25&beforePosition=0044V&beforeMessageId=m44"));
    }

    #[tokio::test]
    async fn channel_doc_wire_contracts_window_tokens_and_transactions() {
        let _ = rustls::crypto::ring::default_provider().install_default();
        for missing in [
            patch_cmd(PatchArgs { new: "-", range: Some((0, 5)), ..Default::default() }),
            cursor_cmd(None, Some((0, 5)), None, None),
            comment_cmd(CmtArgs { range: Some((0, 5)), body: "Note", ..Default::default() }),
        ] {
            let err = cmd_channel_doc("http://127.0.0.1:9", "tok", missing).await.unwrap_err();
            assert!(err.to_string().contains("requires --window-token"), "{err}");
        }

        let (hub, server) = crate::http_fixture::spawn_barrier_server(12, "application/json", |h, b| {
            if h.starts_with("GET /api/channels/ch-1/document?limit=25&beforePosition=050&beforeMessageId=m50 ") {
                return br#"{"ok":true,"document":{"channelId":"ch-1","text":"Hello blockless world","totalChars":21,"hasOlder":true,"beforeCursor":44,"beforePosition":"044","beforeMessageId":"m44","windowStartPosition":"044","windowEndPosition":"049","historyHeadSequence":99,"contentRevision":12}}"#.to_vec();
            }
            let p: Value = serde_json::from_slice(b).unwrap();
            if h.starts_with("POST /api/channels/ch-1/document/patch ") {
                if p["mode"] == "patch" {
                    assert!(uuid::Uuid::parse_str(p["opId"].as_str().unwrap()).is_ok());
                    ptrs(&p, &[("/oldText", json!("blockless")), ("/newText", json!("continuous"))]);
                    return br#"{"ok":true,"mode":"patch","appliedStart":6,"appliedEnd":16,"totalChars":22,"mutatedChunks":1}"#.to_vec();
                }
                ptrs(&p, &[
                    ("/mode", json!("replace_range")),
                    ("/opId", json!("replay-121")),
                    ("/text", json!("Edited 121")),
                    ("/range/anchor/docOffset", json!(13)),
                    ("/range/focus/docOffset", json!(0)),
                    ("/range/quote", json!("P121")),
                    ("/range/windowToken/contentRevision", json!(55)),
                    ("/range/windowToken/firstBlockId", json!("m-121")),
                    ("/range/windowToken/lastBlockId", json!("m-200")),
                    ("/windowToken/firstBlockId", json!("m-121")),
                ]);
                return br#"{"ok":true,"mode":"replace_range","appliedStart":1800,"appliedEnd":1810,"totalChars":2877,"mutatedChunks":1,"contentRevision":56}"#.to_vec();
            }
            if h.starts_with("POST /api/channels/ch-1/document/cursor ") {
                if p.get("quote").is_some() {
                    ptrs(&p, &[("/quote", json!("continuous")), ("/verb", json!("reading"))]);
                    return br#"{"ok":true,"docOffset":6}"#.to_vec();
                }
                ptrs(&p, &[
                    ("/docOffset", json!(0)),
                    ("/docEnd", json!(13)),
                    ("/windowToken/firstBlockId", json!("m-121")),
                    ("/windowToken/contentRevision", json!(55)),
                ]);
                return br#"{"ok":true,"docOffset":1800,"docEnd":1813}"#.to_vec();
            }
            if h.starts_with("POST /api/channels/ch-1/document/comments/cmt-1 ") {
                assert_eq!(p["action"], "resolve");
                let mut c = mock_cmt("cmt-1", "continuous", "Tighten", "resolved");
                c["resolvedAt"] = json!("2026-12-05T22:21:00Z");
                c["resolvedBy"] = json!("Daniel");
                return serde_json::to_vec(&json!({"ok": true, "comment": c})).unwrap();
            }
            if h.starts_with("POST /api/channels/ch-1/document/comments ") {
                let c = if p.get("sourceSpans").is_some() {
                    assert_eq!(p["sourceSpans"].as_array().unwrap().len(), 2);
                    let mut c = mock_cmt("cmt-x", "FlowAlpha", "Cross", "open");
                    c["crossSource"] = json!(true);
                    c["sourceSpans"] = p["sourceSpans"].clone();
                    c
                } else if p.get("range").is_some() {
                    ptrs(&p, &[
                        ("/range/anchor/blockId", json!("b-2")),
                        ("/range/anchor/charOffset", json!(5)),
                        ("/range/focus/blockId", json!("b-1")),
                        ("/range/focus/charOffset", json!(0)),
                    ]);
                    mock_cmt("cmt-2", "Alpha\n\nBravo", "Reverse", "open")
                } else {
                    ptrs(&p, &[("/quote", json!("continuous")), ("/body", json!("Tighten"))]);
                    mock_cmt("cmt-1", "continuous", "Tighten", "open")
                };
                return serde_json::to_vec(&json!({"ok": true, "comment": c})).unwrap();
            }
            if h.starts_with("POST /api/channels/ch-1/document/transactions/undo ") {
                ptrs(&p, &[
                    ("/opId", json!("op-undo-1")),
                    ("/undo/transactionGroupId", json!("grp-1")),
                    ("/undo/inverseSpans/0/restoreText", json!("P121")),
                ]);
                return br#"{"ok":true,"opId":"op-undo-1","results":[{"source":{"kind":"flow","channelId":"ch-1"},"newRevision":57}]}"#.to_vec();
            }
            if h.starts_with("POST /api/channels/ch-1/document/transactions ") {
                let span = &p["spans"][0];
                if span.get("appendAtTail") == Some(&json!(true)) {
                    ptrs(span, &[("/from", json!(40)), ("/to", json!(40))]);
                    assert_eq!(p["insertText"], "Tail note");
                } else {
                    ptrs(span, &[
                        ("/removeAttachmentIds", json!(["att-vid"])),
                        ("/from", json!(5)),
                        ("/to", json!(18)),
                    ]);
                }
                return serde_json::to_vec(&json!({
                    "ok": true, "transactionGroupId": "grp-m1", "opId": p["opId"],
                    "results": [{"source": {"kind": "flow", "channelId": "ch-1"}, "newRevision": 9}],
                    "undo": {"transactionGroupId": "grp-m1", "inverseSpans": []}
                }))
                .unwrap();
            }
            panic!("unexpected request: {h}");
        });

        let wt55 = r#"{"contentRevision":55,"firstBlockId":"m-121","lastBlockId":"m-200","totalChars":1080}"#;
        let wt8 = r#"{"contentRevision":8,"firstBlockId":"m1","lastBlockId":"m2","totalChars":40}"#;
        let spans = r#"[{"source":{"kind":"flow","channelId":"ch-1"},"expectedRevision":8,"startBlockId":"m1","startCharOffset":0,"endBlockId":"m1","endCharOffset":9,"quote":"FlowAlpha"},{"source":{"kind":"page","spaceId":"sp-1","pageId":"pg-1"},"expectedRevision":1,"startCharOffset":0,"endCharOffset":5,"quote":"Bravo"}]"#;
        let undo_j = r#"{"undo":{"transactionGroupId":"grp-1","inverseSpans":[{"restoreText":"P121"}]}}"#;
        let cmds = [
            Cmd::Read {
                channel_id: "ch-1".into(),
                limit: Some(25),
                before_position: Some("050".into()),
                before_message_id: Some("m50".into()),
                before_cursor: None,
                json: true,
            },
            patch_cmd(PatchArgs { old: Some("blockless"), new: "continuous", ..Default::default() }),
            cursor_cmd(Some("continuous"), None, None, Some("reading")),
            comment_cmd(CmtArgs { quote: Some("continuous"), body: "Tighten", ..Default::default() }),
            Cmd::Comment { command: CmtCmd::Resolve { channel_id: "ch-1".into(), comment_id: "cmt-1".into(), json: true } },
            patch_cmd(PatchArgs { op: Some("replay-121"), old: Some("P121"), new: "Edited 121", range: Some((13, 0)), wt: Some(wt55), rev: Some(55), ..Default::default() }),
            cursor_cmd(None, Some((0, 13)), Some(wt55), Some("editing")),
            comment_cmd(CmtArgs { blocks: Some(("b-2", 5, "b-1", 0)), body: "Reverse", ..Default::default() }),
            Cmd::Undo { channel_id: "ch-1".into(), undo_json: undo_j.into(), op_id: Some("op-undo-1".into()), json: true },
            patch_cmd(PatchArgs { op: Some("op-m1"), old: Some("old"), new: " ", range: Some((5, 18)), wt: Some(wt8), rev: Some(8), rm: &["att-vid"], ..Default::default() }),
            patch_cmd(PatchArgs { op: Some("op-t1"), new: "Tail note", wt: Some(wt8), rev: Some(8), tail: true, ..Default::default() }),
            comment_cmd(CmtArgs { wt: Some(wt8), spans: Some(spans), body: "Cross", ..Default::default() }),
        ];
        let futs: Vec<_> = cmds.into_iter().map(|c| cmd_channel_doc(&hub, "tok", c)).collect();
        for r in futures_util::future::join_all(futs).await {
            r.unwrap();
        }
        server.join().unwrap();
    }
}
