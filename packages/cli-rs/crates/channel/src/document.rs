use serde::{Deserialize, Serialize};
use xmatrix_cli_args::ChannelDocCommand;
use xmatrix_cli_core::error::{self, CliError};
use xmatrix_cli_core::http;
use xmatrix_cli_core::protocol::with_route;

use crate::resolve_channel_reference;

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelDocumentViewResponse {
    pub channel_id: String,
    pub version: String,
    pub text: String,
    pub total_chars: usize,
    pub has_earlier: bool,
    #[serde(default)]
    pub window_start_sequence: Option<u64>,
    #[serde(default)]
    pub window_end_sequence: Option<u64>,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelDocumentPatchResponse {
    pub ok: bool,
    pub channel_id: String,
    pub version: String,
    pub char_offset: usize,
    pub char_end: usize,
    pub touched_chunks: usize,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelDocumentCursorResponse {
    pub ok: bool,
    pub channel_id: String,
    pub cleared: bool,
    #[serde(default)]
    pub doc_offset: Option<usize>,
    #[serde(default)]
    pub doc_end: Option<usize>,
}

fn document_read_route(channel_id: &str, limit: Option<u32>, before_seq: Option<u64>) -> String {
    let mut query = Vec::new();
    if let Some(limit) = limit {
        query.push(format!("limit={limit}"));
    }
    if let Some(before) = before_seq {
        query.push(format!("beforeSequence={before}"));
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

pub async fn cmd_channel_doc(
    hub_url: &str,
    token: &str,
    command: ChannelDocCommand,
) -> error::Result<()> {
    match command {
        ChannelDocCommand::Read {
            channel_id,
            limit,
            before_seq,
            json,
        } => {
            let channel_id = resolve_channel_reference(hub_url, token, &channel_id).await?;
            let url = with_route(hub_url, &document_read_route(&channel_id, limit, before_seq));
            let doc: ChannelDocumentViewResponse =
                http::request_json(&url, "GET", Some(token), None).await?;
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
            expected_version,
            json,
        } => {
            if old_text.is_empty() {
                return Err(CliError::Http("--old must not be empty".into()));
            }
            let mut body = serde_json::Map::new();
            body.insert("oldText".into(), serde_json::Value::String(old_text));
            body.insert("newText".into(), serde_json::Value::String(new_text));
            if let Some(before) = before_context {
                body.insert("beforeContext".into(), serde_json::Value::String(before));
            }
            if let Some(after) = after_context {
                body.insert("afterContext".into(), serde_json::Value::String(after));
            }
            if let Some(version) = expected_version {
                body.insert(
                    "expectedVersion".into(),
                    serde_json::Value::String(version),
                );
            }
            let res: ChannelDocumentPatchResponse =
                post_channel_doc(hub_url, token, &channel_id, "patch", body).await?;
            if json {
                println!("{}", serde_json::to_string_pretty(&res)?);
            } else {
                println!(
                    "Patched document (chars {}..{}, version {})",
                    res.char_offset, res.char_end, res.version
                );
            }
            Ok(())
        }
        ChannelDocCommand::Cursor {
            channel_id,
            quote,
            offset,
            end,
            state,
            label,
            clear,
            json,
        } => {
            if !clear && quote.is_none() && offset.is_none() {
                return Err(CliError::Http(
                    "Pass --quote <text>, --offset <N>, or --clear to update the document cursor"
                        .into(),
                ));
            }
            let mut body = serde_json::Map::new();
            if clear {
                body.insert("state".into(), serde_json::Value::String("clear".into()));
            } else {
                if let Some(q) = quote {
                    body.insert("quote".into(), serde_json::Value::String(q));
                }
                if let Some(doc_offset) = offset {
                    body.insert(
                        "docOffset".into(),
                        serde_json::Value::Number(doc_offset.into()),
                    );
                }
                if let Some(doc_end) = end {
                    body.insert("docEnd".into(), serde_json::Value::Number(doc_end.into()));
                }
                if let Some(st) = state {
                    body.insert("state".into(), serde_json::Value::String(st));
                }
                if let Some(lbl) = label {
                    body.insert("label".into(), serde_json::Value::String(lbl));
                }
            }
            let res: ChannelDocumentCursorResponse =
                post_channel_doc(hub_url, token, &channel_id, "cursor", body).await?;
            if json {
                println!("{}", serde_json::to_string_pretty(&res)?);
            } else if res.cleared {
                println!("Cleared document cursor");
            } else {
                println!(
                    "Moved document cursor to chars {:?}..{:?}",
                    res.doc_offset, res.doc_end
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
            document_read_route("ch-1", None, None),
            "/api/channels/ch-1/document"
        );
        assert_eq!(
            document_read_route("ch-1", Some(40), Some(120)),
            "/api/channels/ch-1/document?limit=40&beforeSequence=120"
        );
    }

    #[tokio::test]
    async fn channel_doc_read_patch_and_cursor_hit_blockless_endpoints() {
        let _ = rustls::crypto::ring::default_provider().install_default();
        let (hub_url, server) =
            crate::http_fixture::spawn_barrier_server(3, "application/json", |headers, body| {
                if headers.starts_with("GET /api/channels/ch-1/document?limit=25 ") {
                    return serde_json::to_vec(&json!({
                        "channelId": "ch-1",
                        "version": "1:5:abc123",
                        "text": "Hello blockless world",
                        "totalChars": 21,
                        "hasEarlier": false,
                        "windowStartSequence": 1,
                        "windowEndSequence": 5
                    }))
                    .unwrap();
                }
                if headers.starts_with("POST /api/channels/ch-1/document/patch ") {
                    let parsed: Value = serde_json::from_slice(body).unwrap();
                    assert_eq!(parsed["oldText"], "blockless");
                    assert_eq!(parsed["newText"], "continuous");
                    assert_eq!(parsed["expectedVersion"], "1:5:abc123");
                    return serde_json::to_vec(&json!({
                        "ok": true,
                        "channelId": "ch-1",
                        "version": "1:5:def456",
                        "charOffset": 6,
                        "charEnd": 16,
                        "touchedChunks": 1
                    }))
                    .unwrap();
                }
                if headers.starts_with("POST /api/channels/ch-1/document/cursor ") {
                    let parsed: Value = serde_json::from_slice(body).unwrap();
                    assert_eq!(parsed["quote"], "continuous");
                    assert_eq!(parsed["state"], "reading");
                    return serde_json::to_vec(&json!({
                        "ok": true,
                        "channelId": "ch-1",
                        "cleared": false,
                        "docOffset": 6,
                        "docEnd": 16
                    }))
                    .unwrap();
                }
                panic!("unexpected request: {headers}");
            });

        let (read_res, patch_res, cursor_res) = tokio::join!(
            cmd_channel_doc(
                &hub_url,
                "tok",
                ChannelDocCommand::Read {
                    channel_id: "ch-1".into(),
                    limit: Some(25),
                    before_seq: None,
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
                    expected_version: Some("1:5:abc123".into()),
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
                    state: Some("reading".into()),
                    label: None,
                    clear: false,
                    json: true,
                },
            ),
        );
        read_res.expect("doc read");
        patch_res.expect("doc patch");
        cursor_res.expect("doc cursor");
        server.join().unwrap();
    }
}
