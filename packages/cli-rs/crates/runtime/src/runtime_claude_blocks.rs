// Decoding Claude's stream messages: assistant text and tool use.

/// Compact, human-meaningful subset of the Claude `system`/`init` payload.
///
/// The raw init event dumps the entire session configuration (every tool, MCP
/// server, slash command, skill, memory path, ...) which floods the trace with
/// noise. Keep only the fields that help someone understand which session
/// started.
use serde_json::Value;

use crate::JsonExt;
use crate::runtime_claude_stream_io::ClaudeStreamTraceState;

pub(crate) fn claude_init_details(value: &Value) -> Value {
    let mut details = serde_json::Map::new();
    for key in [
        "model",
        "cwd",
        "session_id",
        "permissionMode",
        "output_style",
    ] {
        if let Some(field) = value.get(key)
            && !field.is_null()
        {
            details.insert(key.to_string(), field.clone());
        }
    }
    for (src, dst) in [("tools", "toolCount"), ("mcp_servers", "mcpServerCount")] {
        if let Some(items) = value.arr_field(src) {
            details.insert(dst.to_string(), Value::from(items.len()));
        }
    }
    Value::Object(details)
}

/// Whether a stream-json frame belongs to a subagent (Agent/Task tool) rather
/// than to the main conversation. Claude Code stamps `assistant`/`user` frames
/// with `parent_tool_use_id`: `null` on the main thread, the spawning Agent
/// tool_use id on a subagent's own frames (2.1.280, observed for a background
/// subagent). A subagent's narration is internal to that subagent: it is never
/// the channel turn's answer, output, or failure.
pub(crate) fn claude_frame_is_subagent(value: &Value) -> bool {
    value.trimmed_str("parent_tool_use_id").is_some()
}

pub(crate) fn claude_message_content_blocks(value: &Value) -> Vec<&Value> {
    value
        .pointer("/message/content")
        .and_then(Value::as_array)
        .map(|content| content.iter().collect())
        .unwrap_or_default()
}

pub(crate) fn claude_message_id(value: &Value) -> Option<String> {
    value
        .str_at("/message/id")
        .and_then(crate::non_empty_trimmed)
        .or_else(|| value.first_trimmed_str(&["message_id", "id"]))
        .map(ToString::to_string)
}

fn claude_text_blocks(value: &Value) -> Vec<&str> {
    claude_message_content_blocks(value)
        .into_iter()
        .filter(|block| block.str_field("type") == Some("text"))
        .filter_map(|block| block.str_field("text"))
        .collect()
}

pub(crate) fn claude_assistant_text(value: &Value) -> String {
    claude_text_blocks(value).join("")
}

/// Every text a user message carries, string content or text blocks alike,
/// one per line: a replay of merged inputs holds one block per input.
pub(crate) fn claude_replay_text(value: &Value) -> String {
    if let Some(text) = value.str_at("/message/content") {
        return text.to_owned();
    }
    claude_text_blocks(value).join("\n")
}

pub(crate) fn claude_tool_use_blocks(value: &Value) -> Vec<Value> {
    claude_message_content_blocks(value)
        .into_iter()
        .filter(|block| claude_is_tool_use_block(block))
        .cloned()
        .collect()
}

pub(crate) fn claude_tool_name(tool: &Value) -> Option<String> {
    tool.first_trimmed_str(&["name", "toolName", "tool_name", "tool"])
        .map(str::to_string)
}

pub(crate) fn claude_is_tool_use_block(block: &Value) -> bool {
    match block.str_field("type") {
        Some("tool_use" | "tool_call" | "server_tool_use") => return true,
        Some("text" | "tool_result") => return false,
        _ => {}
    }
    let has_name = block
        .first_trimmed_str(&["name", "toolName", "tool_name", "tool"])
        .is_some();
    let has_call_id = block
        .first_trimmed_str(&["id", "call_id", "callId"])
        .is_some();
    let has_input = ["input", "arguments", "args"]
        .iter()
        .any(|k| block.get(*k).is_some_and(|v| !v.is_null()));
    has_name && (has_call_id || has_input)
}

pub(crate) fn claude_tool_result_blocks(value: &Value) -> Vec<Value> {
    claude_message_content_blocks(value)
        .into_iter()
        .filter(|block| block.str_field("type") == Some("tool_result"))
        .cloned()
        .collect()
}

pub(crate) fn claude_tool_item_key(item: &Value) -> String {
    item.first_trimmed_str(&["id", "call_id", "callId", "tool_use_id", "name"])
        .map(ToString::to_string)
        .unwrap_or_else(|| item.to_string())
}

pub(crate) fn claude_assistant_delta_for_message(
    state: &mut ClaudeStreamTraceState,
    message_id: Option<&str>,
    text: &str,
) -> String {
    if text.is_empty() {
        return String::new();
    }
    let new_message = message_id
        .filter(|id| !id.trim().is_empty())
        .is_some_and(|id| state.last_message_id.as_deref() != Some(id));
    if new_message {
        state.current_message_text.clear();
    }
    if let Some(id) = message_id.filter(|id| !id.trim().is_empty()) {
        state.last_message_id = Some(id.to_string());
    }

    let delta = if text.starts_with(state.current_message_text.as_str()) {
        text[state.current_message_text.len()..].to_string()
    } else {
        text.to_string()
    };
    if delta.is_empty() {
        return String::new();
    }

    state.current_message_text = text.to_string();
    let separator = if new_message && !state.visible_assistant_text.is_empty() {
        if state.visible_assistant_text.ends_with('\n') || delta.starts_with('\n') {
            "\n"
        } else {
            "\n\n"
        }
    } else {
        ""
    };
    state.visible_assistant_text.push_str(separator);
    state.visible_assistant_text.push_str(&delta);
    format!("{separator}{delta}")
}

/// Text a partial `stream_event` adds to the assistant message being written
/// (`--include-partial-messages`), reported as the delta that message, once it
/// lands whole, then no longer repeats.
pub(crate) fn claude_partial_assistant_delta(
    state: &mut ClaudeStreamTraceState,
    value: &Value,
) -> String {
    let Some(event) = value.get("event") else {
        return String::new();
    };
    match event.str_field("type") {
        Some("message_start") => {
            state.partial_message_id = event.str_at("/message/id").map(str::to_string);
            String::new()
        }
        Some("content_block_delta") => {
            let Some(text) = event
                .get("delta")
                .filter(|d| d.str_field("type") == Some("text_delta"))
                .and_then(|d| d.str_field("text"))
            else {
                return String::new();
            };
            let id = state.partial_message_id.clone();
            let whole = if id.is_some() && state.last_message_id == id {
                format!("{}{text}", state.current_message_text)
            } else {
                text.to_string()
            };
            claude_assistant_delta_for_message(state, id.as_deref(), &whole)
        }
        _ => String::new(),
    }
}

/// The `runtime_event` payload for a Claude stream event that tells a watcher
/// why the agent is slow or stuck, or `None` for everything else. Shapes follow
/// `@anthropic-ai/claude-agent-sdk` 0.3.281 (`SDKAPIRetryMessage`,
/// `SDKRateLimitEvent`).
///
/// - `system/api_retry` becomes `connection/retrying`, which the trace stream
///   renders as one "Connection reconnecting" section that the next event
///   resolves. A first-byte timeout can wait minutes without other output.
/// - `rate_limit_event` arrives on every turn with `status: "allowed"`; only a
///   warning or a rejection is worth showing.
pub(crate) fn claude_runtime_notice_payload(value: &Value) -> Option<Value> {
    let event_type = value.str_field("type");
    if event_type == Some("system") && value.str_field("subtype") == Some("api_retry") {
        let attempt = value.u64_field("attempt").unwrap_or(0);
        let max_retries = value.u64_field("max_retries").unwrap_or(0);
        let delay_secs = value
            .u64_field("retry_delay_ms")
            .unwrap_or(0)
            .div_ceil(1000);
        let cause = match value.get("no_response") {
            Some(no_response) => format!(
                "no response from the Claude API after {}s",
                no_response.u64_field("waited_ms").unwrap_or(0) / 1000
            ),
            None => {
                let error = value.str_field("error").unwrap_or("unknown");
                match value.u64_field("error_status") {
                    Some(status) => format!("Claude API error {status} ({error})"),
                    None => format!("Claude API error ({error})"),
                }
            }
        };
        let message = format!("{cause}; retry {attempt}/{max_retries} in {delay_secs}s");
        return Some(serde_json::json!({
            "category": "connection",
            "status": "retrying",
            "summary": format!("connection retrying: {message}"),
            "message": message,
            "runtimeMethod": "system/api_retry",
        }));
    }
    if event_type != Some("rate_limit_event") {
        return None;
    }
    let info = value.get("rate_limit_info")?;
    let (category, trace_status, verb) = match info.str_field("status")? {
        "allowed_warning" => ("quota", "warning", "is nearly used up"),
        "rejected" => ("error", "failed", "is used up"),
        _ => return None,
    };
    let window = info.str_field("rateLimitType").unwrap_or("usage");
    let mut message = format!("Claude {window} limit {verb}");
    if let Some(percent) = info.get("utilization").and_then(Value::as_f64) {
        // `utilization` is a 0..1 fraction.
        message.push_str(&format!(" ({:.0}% used)", percent * 100.0));
    }
    if let Some(resets_at) = xmatrix_harness::quota::claude::claude_resets_at(info) {
        message.push_str(&format!("; resets {resets_at}"));
    }
    Some(serde_json::json!({
        "category": category,
        "status": trace_status,
        "summary": message,
        "message": message,
        "runtimeMethod": "rate_limit_event",
        "details": info,
    }))
}
