use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use urlencoding::encode as enc;
use xmatrix_cli_args::{ChannelDocCommand, ChannelDocCommentCommand, ChannelInlineCommentCommand};
use xmatrix_cli_core::error::{self, CliError};

use crate::hub::{
    Hub, channel_path, emit_json_or, format_block_address, non_empty, put_comment_flags,
    put_opt_str, str_map, with_query,
};

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DocumentWindowToken {
    pub content_revision: u64,
    pub first_block_id: Option<String>,
    pub last_block_id: Option<String>,
    pub total_chars: usize,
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
    pub undo: Option<Value>,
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
    pub attachments: Vec<Value>,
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
    pub attachments: Vec<Value>,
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
    pub source_spans: Vec<Value>,
    #[serde(default)]
    pub replies: Vec<ChannelDocumentCommentReply>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CommentEnvelope {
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
    let lim = limit.map(|n| n.to_string());
    let cur = before_cursor
        .filter(|_| before_position.is_none())
        .map(|n| n.to_string());
    with_query(
        &channel_path(channel_id, "/document"),
        &[
            ("limit", lim.as_deref()),
            ("beforePosition", before_position),
            ("beforeMessageId", before_position.and(before_message_id)),
            ("beforeCursor", cur.as_deref()),
        ],
    )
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

fn extract_document_undo(mut receipt: Value) -> error::Result<Value> {
    if let Some(undo) = receipt.get_mut("undo") {
        receipt = undo.take();
    }
    if receipt["transactionGroupId"]
        .as_str()
        .is_none_or(str::is_empty)
        || receipt["inverseSpans"].as_array().is_none_or(Vec::is_empty)
    {
        return Err(CliError::Http(
            "No undo token in this document receipt".into(),
        ));
    }
    Ok(receipt)
}

fn parse_window_token_arg(raw: Option<&str>) -> error::Result<Option<DocumentWindowToken>> {
    non_empty(raw)
        .map(|s| {
            serde_json::from_str(s)
                .map_err(|e| CliError::Http(format!("Invalid --window-token JSON: {e}")))
        })
        .transpose()
}

fn require_window_token_for_offsets(
    raw: Option<&str>,
    flag: &str,
) -> error::Result<DocumentWindowToken> {
    parse_window_token_arg(raw)?.ok_or_else(|| {
        CliError::Http(format!(
            "{flag} requires --window-token '<JSON>' from the `xmatrix channel doc read --json` window those offsets came from"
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
) -> error::Result<Map<String, Value>> {
    let anchor = start_char
        .ok_or_else(|| CliError::Http("--start-block requires --start-char <N>".into()))?;
    let (focus_block, focus) = match end_block {
        Some(eb) => (
            eb,
            end_char.ok_or_else(|| CliError::Http("--end-block requires --end-char <N>".into()))?,
        ),
        None => (start_block, end_char.unwrap_or(anchor)),
    };
    Ok(Map::from_iter([
        (
            "anchor".into(),
            json!({ "blockId": start_block, "charOffset": anchor }),
        ),
        (
            "focus".into(),
            json!({ "blockId": focus_block, "charOffset": focus }),
        ),
    ]))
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
    body: &mut Map<String, Value>,
    mut range: Map<String, Value>,
    wt: Option<DocumentWindowToken>,
) -> error::Result<()> {
    if let Some(token) = wt {
        let val = serde_json::to_value(&token)?;
        range.insert("windowToken".into(), val.clone());
        body.insert("windowToken".into(), val);
    }
    body.insert("range".into(), Value::Object(range));
    Ok(())
}

fn set_replace_range_payload(
    body: &mut Map<String, Value>,
    mut range: Map<String, Value>,
    old_text: Option<String>,
    new_text: String,
    wt: Option<DocumentWindowToken>,
) -> error::Result<()> {
    put_opt_str(&mut range, "quote", old_text.as_deref());
    body.insert("mode".into(), json!("replace_range"));
    body.insert("text".into(), json!(new_text));
    bind_range_window_token(body, range, wt)
}

fn insert_anchor_fields(body: &mut Map<String, Value>, spec: AnchorSpec<'_>) -> error::Result<()> {
    check_target_form(
        spec.start_block.is_some(),
        spec.start_char.is_some() || spec.end_block.is_some() || spec.end_char.is_some(),
        spec.offset.is_some() || spec.end.is_some(),
    )?;
    put_opt_str(body, "quote", spec.quote.as_deref());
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
            let range = Map::from_iter([
                ("anchor".into(), json!({ "docOffset": doc_start })),
                ("focus".into(), json!({ "docOffset": focus })),
            ]);
            return bind_range_window_token(body, range, Some(wt));
        }
        body.insert(spec.offset_key.into(), json!(doc_start));
        if let Some(doc_end) = spec.end {
            body.insert("docEnd".into(), json!(doc_end));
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

async fn post_channel_doc<T: for<'de> Deserialize<'de>>(
    hub: Hub<'_>,
    channel_id: &str,
    suffix: &str,
    body: Map<String, Value>,
) -> error::Result<T> {
    let (_, route) = hub
        .channel_route(channel_id, &format!("/document/{suffix}"))
        .await?;
    hub.post(&route, Some(Value::Object(body))).await
}

fn comment_location(c: &ChannelDocumentCommentView) -> String {
    if c.outside_window != Some(true) {
        return format!("{}..{}", c.doc_start, c.doc_end);
    }
    match (
        &c.start_block_id,
        c.start_char_offset,
        &c.end_block_id,
        c.end_char_offset,
    ) {
        (Some(s), Some(f), Some(e), Some(t)) => format!("{s}:{f}..{e}:{t}"),
        _ => "outside window".into(),
    }
}

fn warn_on_delivery_failure(failed: bool) {
    if failed {
        eprintln!("Comment saved. At least one requested agent could not be reached.");
    }
}

fn print_comment_summary(c: &ChannelDocumentCommentView) {
    let print_files = |files: &[Value]| {
        for f in files {
            if let Some(name) = f["name"].as_str() {
                println!("      [attachment] {name}");
            }
        }
    };
    println!(
        "[{}] {} ({}, {}): \"{}\"\n  {}",
        c.status,
        c.id,
        comment_location(c),
        c.author_label,
        c.quote,
        c.body
    );
    print_files(&c.attachments);
    for r in &c.replies {
        println!("    - {}: {}", r.author_label, r.body);
        print_files(&r.attachments);
    }
}

async fn cmd_channel_doc_comment(
    hub: Hub<'_>,
    command: ChannelDocCommentCommand,
) -> error::Result<()> {
    match command {
        ChannelDocCommentCommand::List {
            channel_id,
            all,
            json,
        } => {
            #[derive(Deserialize)]
            struct List {
                comments: Vec<ChannelDocumentCommentView>,
            }
            let suffix = if all {
                "/document/comments?includeResolved=true"
            } else {
                "/document/comments"
            };
            let (_, route) = hub.channel_route(&channel_id, suffix).await?;
            let res: List = hub.get(&route).await?;
            emit_json_or(json, &res.comments, || {
                if res.comments.is_empty() {
                    println!("No document comments.");
                } else {
                    res.comments.iter().for_each(print_comment_summary);
                }
            })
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
                    "Pass --quote <text>, --start <N> --window-token '<JSON>', --start-block <ID> --start-char <N>, or --source-spans-json '<JSON>' to anchor the comment".into(),
                ));
            }
            let mut body = str_map(&[("body", Some(&text))]);
            if let Some(raw) = source_spans_json {
                let parsed: Value = serde_json::from_str(&raw).map_err(|e| {
                    CliError::Http(format!("Invalid --source-spans-json payload: {e}"))
                })?;
                if parsed.as_array().is_none_or(Vec::is_empty) {
                    return Err(CliError::Http(
                        "--source-spans-json must be a non-empty JSON array".into(),
                    ));
                }
                body.insert("sourceSpans".into(), parsed);
            }
            let spec = AnchorSpec {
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
            };
            insert_anchor_fields(&mut body, spec)?;
            let res: CommentEnvelope = post_channel_doc(hub, &channel_id, "comments", body).await?;
            warn_on_delivery_failure(res.delivery_failed);
            emit_json_or(json, &res.comment, || print_comment_summary(&res.comment))
        }
        ChannelDocCommentCommand::Reply {
            channel_id,
            comment_id,
            body: text,
            json,
        } => {
            update_document_comment(hub, &channel_id, &comment_id, "reply", Some(text), json).await
        }
        ChannelDocCommentCommand::Resolve {
            channel_id,
            comment_id,
            json,
        } => update_document_comment(hub, &channel_id, &comment_id, "resolve", None, json).await,
    }
}

async fn update_document_comment(
    hub: Hub<'_>,
    channel_id: &str,
    comment_id: &str,
    action: &str,
    reply_body: Option<String>,
    json: bool,
) -> error::Result<()> {
    let body = str_map(&[("action", Some(action)), ("body", reply_body.as_deref())]);
    let res: CommentEnvelope = post_channel_doc(
        hub,
        channel_id,
        &format!("comments/{}", enc(comment_id)),
        body,
    )
    .await?;
    warn_on_delivery_failure(res.delivery_failed);
    emit_json_or(json, &res.comment, || {
        if action == "resolve" {
            println!("Resolved document comment {}", res.comment.id);
        } else {
            print_comment_summary(&res.comment);
        }
    })
}

pub async fn cmd_channel_doc(
    hub_url: &str,
    token: &str,
    command: ChannelDocCommand,
) -> error::Result<()> {
    let hub = Hub::new(hub_url, token);
    match command {
        ChannelDocCommand::Read {
            channel_id,
            limit,
            before_position,
            before_message_id,
            before_cursor,
            json,
        } => {
            let (pos, mid) = (
                non_empty(before_position.as_deref()),
                non_empty(before_message_id.as_deref()),
            );
            if mid.is_some() && pos.is_none() {
                return Err(CliError::Http(
                    "--before-message-id requires --before-position".into(),
                ));
            }
            let route = document_read_route(
                &hub.resolve_channel(&channel_id).await?,
                limit,
                pos,
                mid,
                before_cursor,
            );
            let doc = hub.get::<Value>(&route).await?["document"].take();
            emit_json_or(json, &doc, || {
                let text = doc["text"].as_str().unwrap_or("");
                print!("{text}");
                if !text.ends_with('\n') {
                    println!();
                }
            })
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
                let flag = if append_at_tail {
                    "--append-at-tail"
                } else {
                    "--remove-attachment"
                };
                let wt = require_window_token_for_offsets(window_token.as_deref(), flag)?;
                let (resolved_id, tx_route) = hub
                    .channel_route(&channel_id, "/document/transactions")
                    .await?;
                let (from, to, expected_text) = if append_at_tail {
                    (wt.total_chars as u64, wt.total_chars as u64, String::new())
                } else {
                    let (Some(f), Some(t)) = (range_start, range_end) else {
                        return Err(CliError::Http("--remove-attachment requires --range-start <N> --range-end <N> --window-token '<JSON>'".into()));
                    };
                    (f.min(t), f.max(t), old_text.unwrap_or_default())
                };
                let mut span = json!({
                    "source": { "kind": "flow", "channelId": resolved_id },
                    "expectedRevision": expected_revision.unwrap_or(wt.content_revision),
                    "from": from, "to": to, "windowToken": wt, "expectedText": expected_text,
                });
                if !remove_attachments.is_empty() {
                    span["removeAttachmentIds"] = json!(remove_attachments);
                }
                if append_at_tail {
                    span["appendAtTail"] = json!(true);
                }
                let res: Value = hub
                    .post(
                        &tx_route,
                        Some(json!({ "opId": op_id, "insertText": new_text, "spans": [span] })),
                    )
                    .await?;
                return emit_json_or(json, &res, || println!("Committed document transaction."));
            }
            check_target_form(
                start_block.is_some(),
                start_char.is_some() || end_block.is_some() || end_char.is_some(),
                range_start.is_some() || range_end.is_some(),
            )?;
            let mut body = str_map(&[("opId", Some(&op_id))]);
            if let Some(rev) = expected_revision {
                body.insert("expectedRevision".into(), json!(rev));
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
                if let Some(rev) = expected_revision
                    && wt.content_revision != rev
                {
                    return Err(CliError::Http(format!(
                        "--expected-revision ({rev}) disagrees with --window-token contentRevision ({})",
                        wt.content_revision
                    )));
                }
                if usize::try_from(from.max(to)).unwrap_or(usize::MAX) > wt.total_chars {
                    return Err(CliError::Http(format!(
                        "Range {from}..{to} exceeds --window-token totalChars ({})",
                        wt.total_chars
                    )));
                }
                let range = Map::from_iter([
                    ("anchor".into(), json!({ "docOffset": from })),
                    ("focus".into(), json!({ "docOffset": to })),
                ]);
                set_replace_range_payload(&mut body, range, old_text, new_text, Some(wt))?;
            } else if range_start.is_some() || range_end.is_some() {
                return Err(CliError::Http(
                    "Pass both --range-start <N> and --range-end <N> with --window-token '<JSON>'"
                        .into(),
                ));
            } else {
                let old_text = old_text.unwrap_or_default();
                if old_text.is_empty() {
                    return Err(CliError::Http("Pass --old <text>, --start-block <ID> --start-char <N>, or --range-start <N> --range-end <N> --window-token '<JSON>'".into()));
                }
                body.extend(str_map(&[
                    ("mode", Some("patch")),
                    ("oldText", Some(&old_text)),
                    ("newText", Some(&new_text)),
                    ("contextBefore", before_context.as_deref()),
                    ("contextAfter", after_context.as_deref()),
                ]));
                if let Some(wt) = parse_window_token_arg(window_token.as_deref())? {
                    body.insert("windowToken".into(), serde_json::to_value(wt)?);
                }
            }
            let mut res: ChannelDocumentPatchResponse =
                post_channel_doc(hub, &channel_id, "patch", body).await?;
            res.op_id = Some(op_id);
            emit_json_or(json, &res, || {
                println!(
                    "Patched document (chars {}..{}, totalChars {})",
                    res.applied_start, res.applied_end, res.total_chars
                )
            })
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
                return Err(CliError::Http("Pass --quote <text>, --offset <N> --window-token '<JSON>', or --start-block <ID> --start-char <N> to place the document cursor".into()));
            }
            let mut body = str_map(&[("verb", verb.as_deref()), ("object", object.as_deref())]);
            let spec = AnchorSpec {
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
            };
            insert_anchor_fields(&mut body, spec)?;
            let res: ChannelDocumentCursorResponse =
                post_channel_doc(hub, &channel_id, "cursor", body).await?;
            emit_json_or(json, &res, || {
                match res.doc_end.filter(|e| *e > res.doc_offset) {
                    Some(e) => {
                        println!("Moved document selection to chars {}..{e}", res.doc_offset)
                    }
                    None => println!("Moved document cursor to char {}", res.doc_offset),
                }
            })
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
            .map_err(|e| CliError::Http(format!("Invalid --undo JSON: {e}")))?;
            let mut body = str_map(&[("opId", Some(&document_operation_id(op_id)?))]);
            body.insert("undo".into(), extract_document_undo(receipt)?);
            let res: Value = post_channel_doc(hub, &channel_id, "transactions/undo", body).await?;
            emit_json_or(json, &res, || {
                println!(
                    "Undid unified document transaction across {} source(s).",
                    res["results"].as_array().map_or(0, Vec::len)
                );
            })
        }
        ChannelDocCommand::Comment { command } => cmd_channel_doc_comment(hub, command).await,
        ChannelDocCommand::Outline {
            channel_id,
            limit,
            json,
        } => {
            let route = document_read_route(
                &hub.resolve_channel(&channel_id).await?,
                limit,
                None,
                None,
                None,
            );
            let outline = hub.get::<Value>(&route).await?["document"]["outline"]
                .as_array()
                .cloned()
                .unwrap_or_default();
            emit_json_or(json, &outline, || {
                if outline.is_empty() {
                    println!("No headings in channel document.");
                } else {
                    for h in &outline {
                        let indent = "  "
                            .repeat(h["level"].as_u64().unwrap_or(1).saturating_sub(1) as usize);
                        println!(
                            "{indent}- {} (@{})",
                            h["title"].as_str().unwrap_or(""),
                            h["docOffset"].as_u64().unwrap_or(0)
                        );
                    }
                }
            })
        }
    }
}

async fn send_inline_comment_json(
    hub: Hub<'_>,
    channel_ref: &str,
    method: &str,
    suffix: &str,
    mut body: Map<String, Value>,
    flags: (bool, bool, Option<&str>),
) -> error::Result<Value> {
    put_comment_flags(&mut body, flags.0, flags.1, flags.2);
    let (_, route) = hub
        .channel_route(channel_ref, &format!("/inline-comments{suffix}"))
        .await?;
    let receipt: Value = hub
        .request(method, &route, Some(Value::Object(body)))
        .await?;
    warn_on_delivery_failure(receipt["deliveryFailed"] == true);
    Ok(receipt)
}

fn comment_reference(node: &Value) -> String {
    format_block_address(
        node["messageId"].as_str().or_else(|| node["id"].as_str()),
        node["sequence"].as_u64(),
    )
}

pub async fn cmd_channel_inline_comment(
    hub_url: &str,
    token: &str,
    command: ChannelInlineCommentCommand,
) -> error::Result<()> {
    let hub = Hub::new(hub_url, token);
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
            let body = str_map(&[
                ("quote", Some(&quote)),
                ("body", Some(&text)),
                ("targetMessageId", target.as_deref()),
                ("contextBefore", before.as_deref()),
                ("contextAfter", after.as_deref()),
            ]);
            let res = send_inline_comment_json(
                hub,
                &channel_id,
                "POST",
                "",
                body,
                (launch, wait, final_for.as_deref()),
            )
            .await?;
            emit_json_or(json, &res, || {
                let q = res["comment"]["quote"].as_str().unwrap_or("");
                println!("Commented on \"{q}\"{}", comment_reference(&res["comment"]));
            })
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
            let suffix = format!("/{}/replies", enc(&comment_id));
            let res = send_inline_comment_json(
                hub,
                &channel_id,
                "POST",
                &suffix,
                str_map(&[("body", Some(&text))]),
                (launch, wait, final_for.as_deref()),
            )
            .await?;
            emit_json_or(json, &res, || {
                println!(
                    "Replied to comment {comment_id}{}",
                    comment_reference(&res["reply"])
                );
            })
        }
        ChannelInlineCommentCommand::Resolve {
            channel_id,
            comment_id,
            reopen,
            note,
            final_for,
            json,
        } => {
            let body = str_map(&[
                ("status", Some(if reopen { "open" } else { "resolved" })),
                ("note", note.as_deref()),
            ]);
            let suffix = format!("/{}", enc(&comment_id));
            let res = send_inline_comment_json(
                hub,
                &channel_id,
                "PATCH",
                &suffix,
                body,
                (false, false, final_for.as_deref()),
            )
            .await?;
            emit_json_or(json, &res, || {
                println!(
                    "{} inline comment {comment_id}",
                    if reopen { "Reopened" } else { "Resolved" }
                );
            })
        }
        ChannelInlineCommentCommand::Crystallize {
            channel_id,
            comment_id,
            delivery: d,
        } => {
            let body = str_map(&[("to", d.to.as_deref()), ("note", d.note.as_deref())]);
            let suffix = format!("/{}/crystallize", enc(&comment_id));
            let res = send_inline_comment_json(
                hub,
                &channel_id,
                "POST",
                &suffix,
                body,
                (d.launch, d.wait, d.final_for.as_deref()),
            )
            .await?;
            emit_json_or(d.json, &res, || {
                if res["mode"] == "self" {
                    println!("Marked inline comment {comment_id} as resolving (self)");
                } else {
                    let resolver = res["resolver"].as_str().unwrap_or("auto");
                    println!(
                        "Initiated crystallization on comment {comment_id} via @{resolver}{}",
                        comment_reference(&res["triggerMessage"])
                    );
                }
            })
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{ChannelDocCommand as Cmd, ChannelDocCommentCommand as CmtCmd, *};
    use crate::hub::test_util::{assert_ptrs, parse};

    fn patch_cmd(
        op: Option<&str>,
        old: Option<&str>,
        new: &str,
        range: Option<(u64, u64)>,
        wt: Option<(&str, u64)>,
        rm: &[&str],
        tail: bool,
    ) -> Cmd {
        Cmd::Patch {
            op_id: op.map(Into::into),
            channel_id: "ch-1".into(),
            old_text: old.map(Into::into),
            new_text: new.into(),
            before_context: None,
            after_context: None,
            range_start: range.map(|r| r.0),
            range_end: range.map(|r| r.1),
            start_block: None,
            start_char: None,
            end_block: None,
            end_char: None,
            window_token: wt.map(|(t, _)| t.into()),
            expected_revision: wt.map(|(_, r)| r),
            remove_attachments: rm.iter().map(|s| (*s).into()).collect(),
            append_at_tail: tail,
            json: true,
        }
    }

    fn cursor_cmd(
        q: Option<&str>,
        range: Option<(u64, u64)>,
        wt: Option<&str>,
        verb: Option<&str>,
    ) -> Cmd {
        Cmd::Cursor {
            channel_id: "ch-1".into(),
            quote: q.map(Into::into),
            offset: range.map(|r| r.0),
            end: range.map(|r| r.1),
            start_block: None,
            start_char: None,
            end_block: None,
            end_char: None,
            window_token: wt.map(Into::into),
            verb: verb.map(Into::into),
            object: None,
            json: true,
        }
    }

    fn comment_cmd(
        q: Option<&str>,
        range: Option<(u64, u64)>,
        wt: Option<&str>,
        body: &str,
    ) -> Cmd {
        let (start, end) = (range.map(|r| r.0), range.map(|r| r.1));
        Cmd::Comment {
            command: CmtCmd::Add {
                body: body.into(),
                channel_id: "ch-1".into(),
                quote: q.map(Into::into),
                start,
                end,
                window_token: wt.map(Into::into),
                source_spans_json: None,
                start_block: None,
                start_char: None,
                end_block: None,
                end_char: None,
                json: true,
            },
        }
    }

    fn mock_cmt(id: &str, quote: &str, body: &str, status: &str) -> Value {
        json!({"id": id, "docStart": 0, "docEnd": 12, "quote": quote, "body": body, "status": status, "authorLabel": "Daniel", "authorKind": "user", "createdAt": "2026-12-05T22:20:00Z", "replies": []})
    }

    #[test]
    fn document_receipts_undo_anchors_and_routes() {
        let cmt: ChannelDocumentCommentView = parse(
            r#"{"id":"c","docStart":0,"docEnd":0,"outsideWindow":true,"version":7,"startBlockId":"a","startCharOffset":4,"endBlockId":"b","endCharOffset":8,"quote":"q","body":"","status":"resolving","attachments":[{"id":"file"}],"authorLabel":"A","authorKind":"user","createdAt":"now","replies":[{"id":"r","body":"","authorLabel":"B","authorKind":"user","createdAt":"now","attachments":[{"id":"second"}]}]}"#,
        );
        assert_eq!(comment_location(&cmt), "a:4..b:8");
        let val = serde_json::to_value(cmt).unwrap();
        assert_ptrs(
            &val,
            r#"{"/outsideWindow":true,"/version":7,"/attachments/0/id":"file","/replies/0/attachments/0/id":"second"}"#,
        );
        for (input, exp) in [
            (val, " [c]"),
            (json!({"messageId": "r"}), " [r]"),
            (json!({"messageId": "old", "sequence": 42}), " [#42 (old)]"),
            (Value::Null, ""),
        ] {
            assert_eq!(comment_reference(&input), exp);
        }

        let token: Value = parse(
            r#"{"transactionGroupId":"group","inverseSpans":[{"source":{"kind":"flow","channelId":"one"},"expectedRevision":8,"from":2,"to":3,"expectedText":"Q","restoreText":"乙\n\n丙"}]}"#,
        );
        let patch = json!({"ok": true, "mode": "replace_range", "opId": "edit-1", "appliedStart": 2, "appliedEnd": 3, "totalChars": 5, "mutatedChunks": 2, "undo": token, "windowToken": {"contentRevision": 8, "firstBlockId": "a", "lastBlockId": "a", "totalChars": 5}});
        let out = serde_json::to_value(
            serde_json::from_value::<ChannelDocumentPatchResponse>(patch.clone()).unwrap(),
        )
        .unwrap();
        assert_eq!(out, patch);
        for src in [
            out,
            token.clone(),
            json!({"undo": token, "results": [{"pageBody": "x"}]}),
        ] {
            assert_eq!(extract_document_undo(src).unwrap(), token);
        }
        assert!(extract_document_undo(json!({"ok": true})).is_err());
        assert!(
            document_operation_id(Some(" ".into())).is_err()
                && document_operation_id(Some("🎵".repeat(101))).is_err()
        );

        let cur: Value = parse(
            r#"{"ok":true,"docOffset":2,"docEnd":6,"startBlockId":"a","startCharOffset":2,"endBlockId":"b","endCharOffset":1}"#,
        );
        let cur_rt: ChannelDocumentCursorResponse = serde_json::from_value(cur.clone()).unwrap();
        assert_eq!(serde_json::to_value(cur_rt).unwrap(), cur);

        let wt = r#"{"contentRevision":9,"firstBlockId":"a","lastBlockId":"b","totalChars":12}"#;
        for key in ["docOffset", "docStart"] {
            let mut body = Map::new();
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
            assert_ptrs(
                &Value::Object(body.clone()),
                r#"{"/range/anchor/docOffset":7,"/range/focus/docOffset":3}"#,
            );
            assert!(body["range"]["windowToken"] == body["windowToken"] && !body.contains_key(key));
        }
        assert!(
            check_target_form(true, true, true).is_err()
                && check_target_form(false, true, false).is_err()
        );

        let r0 = "/api/channels/ch-1/document";
        assert_eq!(document_read_route("ch-1", None, None, None, None), r0);
        assert_eq!(
            document_read_route("ch-1", Some(40), None, None, Some(120)),
            format!("{r0}?limit=40&beforeCursor=120")
        );
        assert_eq!(
            document_read_route("ch-1", Some(25), Some("0044V"), Some("m44"), Some(120)),
            format!("{r0}?limit=25&beforePosition=0044V&beforeMessageId=m44")
        );
    }

    #[tokio::test]
    async fn channel_doc_wire_contracts_window_tokens_and_transactions() {
        let _ = rustls::crypto::ring::default_provider().install_default();
        let p_missing = patch_cmd(None, None, "-", Some((0, 5)), None, &[], false);
        for missing in [
            p_missing,
            cursor_cmd(None, Some((0, 5)), None, None),
            comment_cmd(None, Some((0, 5)), None, "Note"),
        ] {
            let err = cmd_channel_doc("http://127.0.0.1:9", "tok", missing)
                .await
                .unwrap_err();
            assert!(err.to_string().contains("requires --window-token"), "{err}");
        }

        let (hub, server) = crate::http_fixture::spawn_barrier_server(
            12,
            "application/json",
            |h, b| {
                if h.starts_with("GET /api/channels/ch-1/document?limit=25&beforePosition=050&beforeMessageId=m50 ") {
                return br#"{"ok":true,"document":{"channelId":"ch-1","text":"Hello blockless world","totalChars":21,"hasOlder":true,"beforeCursor":44,"beforePosition":"044","beforeMessageId":"m44","windowStartPosition":"044","windowEndPosition":"049","historyHeadSequence":99,"contentRevision":12}}"#.to_vec();
            }
                let p: Value = serde_json::from_slice(b).unwrap();
                if h.starts_with("POST /api/channels/ch-1/document/patch ") {
                    if p["mode"] == "patch" {
                        assert!(uuid::Uuid::parse_str(p["opId"].as_str().unwrap()).is_ok());
                        assert_ptrs(&p, r#"{"/oldText":"blockless","/newText":"continuous"}"#);
                        return br#"{"ok":true,"mode":"patch","appliedStart":6,"appliedEnd":16,"totalChars":22,"mutatedChunks":1}"#.to_vec();
                    }
                    assert_ptrs(
                        &p,
                        r#"{"/mode":"replace_range","/opId":"replay-121","/text":"Edited 121","/range/anchor/docOffset":13,"/range/focus/docOffset":0,"/range/quote":"P121","/range/windowToken/contentRevision":55,"/range/windowToken/firstBlockId":"m-121","/range/windowToken/lastBlockId":"m-200","/windowToken/firstBlockId":"m-121"}"#,
                    );
                    return br#"{"ok":true,"mode":"replace_range","appliedStart":1800,"appliedEnd":1810,"totalChars":2877,"mutatedChunks":1,"contentRevision":56}"#.to_vec();
                }
                if h.starts_with("POST /api/channels/ch-1/document/cursor ") {
                    if p.get("quote").is_some() {
                        assert_ptrs(&p, r#"{"/quote":"continuous","/verb":"reading"}"#);
                        return br#"{"ok":true,"docOffset":6}"#.to_vec();
                    }
                    assert_ptrs(
                        &p,
                        r#"{"/docOffset":0,"/docEnd":13,"/windowToken/firstBlockId":"m-121","/windowToken/contentRevision":55}"#,
                    );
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
                        assert_ptrs(
                            &p,
                            r#"{"/range/anchor/blockId":"b-2","/range/anchor/charOffset":5,"/range/focus/blockId":"b-1","/range/focus/charOffset":0}"#,
                        );
                        mock_cmt("cmt-2", "Alpha\n\nBravo", "Reverse", "open")
                    } else {
                        assert_ptrs(&p, r#"{"/quote":"continuous","/body":"Tighten"}"#);
                        mock_cmt("cmt-1", "continuous", "Tighten", "open")
                    };
                    return serde_json::to_vec(&json!({"ok": true, "comment": c})).unwrap();
                }
                if h.starts_with("POST /api/channels/ch-1/document/transactions/undo ") {
                    assert_ptrs(
                        &p,
                        r#"{"/opId":"op-undo-1","/undo/transactionGroupId":"grp-1","/undo/inverseSpans/0/restoreText":"P121"}"#,
                    );
                    return br#"{"ok":true,"opId":"op-undo-1","results":[{"source":{"kind":"flow","channelId":"ch-1"},"newRevision":57}]}"#.to_vec();
                }
                if h.starts_with("POST /api/channels/ch-1/document/transactions ") {
                    let span = &p["spans"][0];
                    if span["appendAtTail"] == true {
                        assert_ptrs(span, r#"{"/from":40,"/to":40}"#);
                        assert_eq!(p["insertText"], "Tail note");
                    } else {
                        assert_ptrs(
                            span,
                            r#"{"/removeAttachmentIds":["att-vid"],"/from":5,"/to":18}"#,
                        );
                    }
                    return serde_json::to_vec(&json!({"ok": true, "transactionGroupId": "grp-m1", "opId": p["opId"], "results": [{"source": {"kind": "flow", "channelId": "ch-1"}, "newRevision": 9}], "undo": {"transactionGroupId": "grp-m1", "inverseSpans": []}})).unwrap();
                }
                panic!("unexpected request: {h}");
            },
        );

        let wt55 = r#"{"contentRevision":55,"firstBlockId":"m-121","lastBlockId":"m-200","totalChars":1080}"#;
        let wt8 = r#"{"contentRevision":8,"firstBlockId":"m1","lastBlockId":"m2","totalChars":40}"#;
        let spans = r#"[{"source":{"kind":"flow","channelId":"ch-1"},"expectedRevision":8,"startBlockId":"m1","startCharOffset":0,"endBlockId":"m1","endCharOffset":9,"quote":"FlowAlpha"},{"source":{"kind":"page","spaceId":"sp-1","pageId":"pg-1"},"expectedRevision":1,"startCharOffset":0,"endCharOffset":5,"quote":"Bravo"}]"#;
        let undo_j =
            r#"{"undo":{"transactionGroupId":"grp-1","inverseSpans":[{"restoreText":"P121"}]}}"#;
        let mut c_blk = comment_cmd(None, None, None, "Reverse");
        if let Cmd::Comment {
            command:
                CmtCmd::Add {
                    start_block,
                    start_char,
                    end_block,
                    end_char,
                    ..
                },
        } = &mut c_blk
        {
            (*start_block, *start_char, *end_block, *end_char) =
                (Some("b-2".into()), Some(5), Some("b-1".into()), Some(0));
        }
        let mut c_cross = comment_cmd(None, None, Some(wt8), "Cross");
        if let Cmd::Comment {
            command: CmtCmd::Add {
                source_spans_json, ..
            },
        } = &mut c_cross
        {
            *source_spans_json = Some(spans.into());
        }
        let p_text = patch_cmd(
            None,
            Some("blockless"),
            "continuous",
            None,
            None,
            &[],
            false,
        );
        let p_range = patch_cmd(
            Some("replay-121"),
            Some("P121"),
            "Edited 121",
            Some((13, 0)),
            Some((wt55, 55)),
            &[],
            false,
        );
        let p_rm = patch_cmd(
            Some("op-m1"),
            Some("old"),
            " ",
            Some((5, 18)),
            Some((wt8, 8)),
            &["att-vid"],
            false,
        );
        let p_tail = patch_cmd(
            Some("op-t1"),
            None,
            "Tail note",
            None,
            Some((wt8, 8)),
            &[],
            true,
        );
        let cmds = [
            Cmd::Read {
                channel_id: "ch-1".into(),
                limit: Some(25),
                before_position: Some("050".into()),
                before_message_id: Some("m50".into()),
                before_cursor: None,
                json: true,
            },
            p_text,
            cursor_cmd(Some("continuous"), None, None, Some("reading")),
            comment_cmd(Some("continuous"), None, None, "Tighten"),
            Cmd::Comment {
                command: CmtCmd::Resolve {
                    channel_id: "ch-1".into(),
                    comment_id: "cmt-1".into(),
                    json: true,
                },
            },
            p_range,
            cursor_cmd(None, Some((0, 13)), Some(wt55), Some("editing")),
            c_blk,
            Cmd::Undo {
                channel_id: "ch-1".into(),
                undo_json: undo_j.into(),
                op_id: Some("op-undo-1".into()),
                json: true,
            },
            p_rm,
            p_tail,
            c_cross,
        ];
        for r in futures_util::future::join_all(
            cmds.into_iter().map(|c| cmd_channel_doc(&hub, "tok", c)),
        )
        .await
        {
            r.unwrap();
        }
        server.join().unwrap();
    }
}
