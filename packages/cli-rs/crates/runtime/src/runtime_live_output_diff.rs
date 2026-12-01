//! Bounded, secret-redacted file-diff extraction for live work rows and
//! committed `work` channel activity steps across Claude Code, ACP
//! (Antigravity, Cursor, OpenCode, Grok) and Codex.

use serde_json::Value;
use xmatrix_cli_core::protocol::WORK_STEP_DIFF_MAX_CHARS;

use crate::runtime_live_output::{compact_path, redact_tool_detail_tokens};

const DIFF_CONTEXT_LINES: usize = 2;
const MAX_LCS_CELLS: usize = 200_000;
const TRUNCATED_SUFFIX: &str = "\n… (truncated)";

/// Normalizes line endings, strips disallowed control characters, redacts
/// secrets/credentials and PEM blocks, and bounds the diff to `max_chars`.
pub(crate) fn sanitize_tool_diff(raw: &str, max_chars: usize) -> Option<String> {
    if max_chars == 0 {
        return None;
    }
    let normalized = raw.replace("\r\n", "\n").replace('\r', "\n");
    let mut lines = Vec::new();
    let mut in_pem_block = false;
    for raw_line in normalized.split('\n') {
        let cleaned = strip_disallowed_controls(raw_line);
        let trimmed = cleaned.trim();
        if trimmed.contains("-----BEGIN ") && trimmed.contains("PRIVATE KEY-----") {
            in_pem_block = true;
            let prefix = diff_line_prefix(&cleaned);
            lines.push(format!("{prefix}[redacted private key]"));
            continue;
        }
        if in_pem_block {
            if trimmed.contains("-----END ") && trimmed.contains("PRIVATE KEY-----") {
                in_pem_block = false;
            }
            continue;
        }
        lines.push(redact_diff_line(&cleaned));
    }
    while lines.last().is_some_and(|line| line.is_empty()) {
        lines.pop();
    }
    if lines.iter().all(|line| line.trim().is_empty()) {
        return None;
    }
    let joined = lines.join("\n");
    truncate_diff(&joined, max_chars)
}

fn strip_disallowed_controls(line: &str) -> String {
    line.chars()
        .filter(|&c| c == '\t' || !c.is_control())
        .collect()
}

fn diff_line_prefix(line: &str) -> &str {
    match line.as_bytes().first() {
        Some(b'+') if !line.starts_with("+++") => "+",
        Some(b'-') if !line.starts_with("---") => "-",
        Some(b' ') => " ",
        _ => "",
    }
}

/// Redacts credential tokens on a single diff line while preserving its leading
/// diff marker (`+`/`-`/` `) and indentation.
fn redact_diff_line(line: &str) -> String {
    let prefix = diff_line_prefix(line);
    let after_prefix = &line[prefix.len()..];
    let indent_len = after_prefix
        .bytes()
        .take_while(|&b| b == b' ' || b == b'\t')
        .count();
    let indent = &after_prefix[..indent_len];
    let rest = &after_prefix[indent_len..];
    if rest.is_empty() {
        return line.to_string();
    }
    let redacted = redact_tool_detail_tokens(rest);
    if redacted == rest {
        // Keep exact internal spacing when nothing needed redaction.
        line.to_string()
    } else {
        format!("{prefix}{indent}{redacted}")
    }
}

/// Truncates `text` to at most `max_chars`, cutting at a line boundary when
/// possible so the final diff stays readable and valid on the wire.
pub(crate) fn truncate_diff(text: &str, max_chars: usize) -> Option<String> {
    if text.trim().is_empty() || max_chars == 0 {
        return None;
    }
    if text.chars().count() <= max_chars {
        return Some(text.to_string());
    }
    let suffix_chars = TRUNCATED_SUFFIX.chars().count();
    if max_chars <= suffix_chars + 1 {
        let mut out: String = text.chars().take(max_chars.saturating_sub(1)).collect();
        out.push('…');
        return (!out.trim().is_empty()).then_some(out);
    }
    let budget = max_chars - suffix_chars;
    let mut out = String::new();
    let mut used = 0usize;
    for (idx, line) in text.split('\n').enumerate() {
        let sep = usize::from(idx > 0);
        let line_chars = line.chars().count();
        if used + sep + line_chars > budget {
            if idx == 0 {
                let clipped: String = line.chars().take(budget).collect();
                out.push_str(&clipped);
            }
            break;
        }
        if idx > 0 {
            out.push('\n');
            used += 1;
        }
        out.push_str(line);
        used += line_chars;
    }
    if out.trim().is_empty() {
        return None;
    }
    out.push_str(TRUNCATED_SUFFIX);
    Some(out)
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum DiffOp {
    Context(usize),
    Remove(usize),
    Add(usize),
}

/// Computes a compact unified diff from `(old_text, new_text)`.
/// Returns `None` when the texts are identical.
pub(crate) fn unified_diff_from_pair(old_text: &str, new_text: &str) -> Option<String> {
    let old_norm = old_text.replace("\r\n", "\n").replace('\r', "\n");
    let new_norm = new_text.replace("\r\n", "\n").replace('\r', "\n");
    if old_norm == new_norm {
        return None;
    }
    let old_lines: Vec<&str> = split_lines(&old_norm);
    let new_lines: Vec<&str> = split_lines(&new_norm);
    let ops = compute_diff_ops(&old_lines, &new_lines);
    let rendered = format_hunks(&old_lines, &new_lines, &ops);
    (!rendered.is_empty()).then_some(rendered)
}

/// Renders newly written file content as added unified-diff lines.
pub(crate) fn diff_for_new_content(content: &str) -> Option<String> {
    let norm = content.replace("\r\n", "\n").replace('\r', "\n");
    let lines = split_lines(&norm);
    if lines.is_empty() {
        return None;
    }
    let mut out = String::new();
    for (idx, line) in lines.iter().enumerate() {
        if idx > 0 {
            out.push('\n');
        }
        out.push('+');
        out.push_str(line);
    }
    Some(out)
}

fn split_lines(text: &str) -> Vec<&str> {
    if text.is_empty() {
        return Vec::new();
    }
    let mut lines: Vec<&str> = text.split('\n').collect();
    if text.ends_with('\n') && lines.last() == Some(&"") {
        lines.pop();
    }
    lines
}

fn compute_diff_ops(old_lines: &[&str], new_lines: &[&str]) -> Vec<DiffOp> {
    let mut prefix = 0usize;
    let min_len = old_lines.len().min(new_lines.len());
    while prefix < min_len && old_lines[prefix] == new_lines[prefix] {
        prefix += 1;
    }
    let mut suffix = 0usize;
    while suffix < (old_lines.len() - prefix).min(new_lines.len() - prefix)
        && old_lines[old_lines.len() - 1 - suffix] == new_lines[new_lines.len() - 1 - suffix]
    {
        suffix += 1;
    }

    let mut ops = Vec::with_capacity(old_lines.len() + new_lines.len());
    for idx in 0..prefix {
        ops.push(DiffOp::Context(idx));
    }

    let old_mid = &old_lines[prefix..old_lines.len() - suffix];
    let new_mid = &new_lines[prefix..new_lines.len() - suffix];

    if old_mid.len().saturating_mul(new_mid.len()) <= MAX_LCS_CELLS {
        let rows = old_mid.len() + 1;
        let cols = new_mid.len() + 1;
        let mut dp = vec![0u32; rows * cols];
        for i in (0..old_mid.len()).rev() {
            for j in (0..new_mid.len()).rev() {
                dp[i * cols + j] = if old_mid[i] == new_mid[j] {
                    dp[(i + 1) * cols + (j + 1)] + 1
                } else {
                    dp[(i + 1) * cols + j].max(dp[i * cols + (j + 1)])
                };
            }
        }
        let (mut i, mut j) = (0usize, 0usize);
        while i < old_mid.len() && j < new_mid.len() {
            if old_mid[i] == new_mid[j] {
                ops.push(DiffOp::Context(prefix + i));
                i += 1;
                j += 1;
            } else if dp[(i + 1) * cols + j] >= dp[i * cols + (j + 1)] {
                ops.push(DiffOp::Remove(prefix + i));
                i += 1;
            } else {
                ops.push(DiffOp::Add(prefix + j));
                j += 1;
            }
        }
        while i < old_mid.len() {
            ops.push(DiffOp::Remove(prefix + i));
            i += 1;
        }
        while j < new_mid.len() {
            ops.push(DiffOp::Add(prefix + j));
            j += 1;
        }
    } else {
        for idx in 0..old_mid.len() {
            ops.push(DiffOp::Remove(prefix + idx));
        }
        for idx in 0..new_mid.len() {
            ops.push(DiffOp::Add(prefix + idx));
        }
    }

    let old_tail = old_lines.len() - suffix;
    for idx in old_tail..old_lines.len() {
        ops.push(DiffOp::Context(idx));
    }
    ops
}

fn format_hunks(old_lines: &[&str], new_lines: &[&str], ops: &[DiffOp]) -> String {
    let changed_indices: Vec<usize> = ops
        .iter()
        .enumerate()
        .filter_map(|(idx, op)| (!matches!(op, DiffOp::Context(_))).then_some(idx))
        .collect();
    if changed_indices.is_empty() {
        return String::new();
    }
    let mut ranges: Vec<(usize, usize)> = Vec::new();
    for idx in changed_indices {
        let start = idx.saturating_sub(DIFF_CONTEXT_LINES);
        let end = (idx + DIFF_CONTEXT_LINES + 1).min(ops.len());
        if let Some(last) = ranges.last_mut()
            && start <= last.1
        {
            last.1 = last.1.max(end);
        } else {
            ranges.push((start, end));
        }
    }
    let multi_hunk = ranges.len() > 1;
    let mut out_lines = Vec::new();
    for (range_idx, (start, end)) in ranges.into_iter().enumerate() {
        if multi_hunk && range_idx > 0 {
            out_lines.push("@@ ... @@".to_string());
        }
        for op in &ops[start..end] {
            match *op {
                DiffOp::Context(i) => out_lines.push(format!(" {}", old_lines[i])),
                DiffOp::Remove(i) => out_lines.push(format!("-{}", old_lines[i])),
                DiffOp::Add(j) => out_lines.push(format!("+{}", new_lines[j])),
            }
        }
    }
    out_lines.join("\n")
}

fn is_file_write_tool(tool_name: Option<&str>) -> bool {
    let Some(name) = tool_name else {
        return false;
    };
    let lower = name.trim().to_ascii_lowercase();
    matches!(
        lower.as_str(),
        "write"
            | "write_file"
            | "write_to_file"
            | "create_file"
            | "notebookedit"
            | "notebook_edit"
            | "edit"
            | "edit_file"
    )
}

fn first_str<'a>(map: &'a serde_json::Map<String, Value>, keys: &[&str]) -> Option<&'a str> {
    keys.iter()
        .find_map(|key| map.get(*key).and_then(Value::as_str))
}

/// Extracts a sanitized unified diff from structured tool arguments across
/// Claude Code, Antigravity/ACP, and Codex tool shapes.
pub(crate) fn extract_tool_diff_from_input(
    tool_name: Option<&str>,
    input: Option<&Value>,
) -> Option<String> {
    let map = input?.as_object()?;

    if let Some(raw_diff) = first_str(map, &["diff", "patch", "Patch", "Diff"])
        && let Some(sanitized) = sanitize_tool_diff(raw_diff, WORK_STEP_DIFF_MAX_CHARS)
    {
        return Some(sanitized);
    }

    if let Some(edits) = map
        .get("edits")
        .or_else(|| map.get("ReplacementChunks"))
        .and_then(Value::as_array)
    {
        let mut hunks = Vec::new();
        for edit in edits {
            if let Some(edit_map) = edit.as_object()
                && let Some(diff) = extract_pair_diff(edit_map)
            {
                hunks.push(diff);
            }
        }
        if !hunks.is_empty() {
            return sanitize_tool_diff(&hunks.join("\n@@ ... @@\n"), WORK_STEP_DIFF_MAX_CHARS);
        }
    }

    if let Some(diff) = extract_pair_diff(map) {
        return sanitize_tool_diff(&diff, WORK_STEP_DIFF_MAX_CHARS);
    }

    if is_file_write_tool(tool_name)
        && let Some(content) = first_str(map, &["content", "Content", "CodeContent", "new_source"])
        && let Some(diff) = diff_for_new_content(content)
    {
        return sanitize_tool_diff(&diff, WORK_STEP_DIFF_MAX_CHARS);
    }

    None
}

fn extract_pair_diff(map: &serde_json::Map<String, Value>) -> Option<String> {
    const PAIRS: &[(&str, &str)] = &[
        ("old_string", "new_string"),
        ("oldText", "newText"),
        ("old_text", "new_text"),
        ("Target", "Replacement"),
        ("TargetContent", "ReplacementContent"),
        ("old_source", "new_source"),
    ];
    for (old_key, new_key) in PAIRS {
        if let (Some(old), Some(new)) = (
            map.get(*old_key).and_then(Value::as_str),
            map.get(*new_key).and_then(Value::as_str),
        ) {
            return unified_diff_from_pair(old, new);
        }
    }
    None
}

/// Extracts a sanitized diff from an ACP `tool_call` or `tool_call_update`
/// payload: checks standard ACP `content` diff blocks first, then `rawInput`/`args`.
pub(crate) fn extract_acp_tool_diff(update: Option<&Value>) -> Option<String> {
    let update = update?;
    if let Some(items) = update.get("content").and_then(Value::as_array) {
        let mut parts: Vec<(Option<String>, String)> = Vec::new();
        for item in items {
            if item.get("type").and_then(Value::as_str) != Some("diff") {
                continue;
            }
            let path = item
                .get("path")
                .and_then(Value::as_str)
                .filter(|p| !p.trim().is_empty())
                .map(compact_path);
            let old = item
                .get("oldText")
                .or_else(|| item.get("old_text"))
                .and_then(Value::as_str)
                .unwrap_or("");
            let Some(new) = item
                .get("newText")
                .or_else(|| item.get("new_text"))
                .and_then(Value::as_str)
            else {
                continue;
            };
            let diff = if old.is_empty() {
                diff_for_new_content(new)
            } else {
                unified_diff_from_pair(old, new)
            };
            if let Some(diff) = diff {
                parts.push((path, diff));
            }
        }
        if !parts.is_empty() {
            let combined = join_file_diffs(&parts);
            return sanitize_tool_diff(&combined, WORK_STEP_DIFF_MAX_CHARS);
        }
    }

    let tool_name = update
        .get("title")
        .or_else(|| update.get("kind"))
        .and_then(Value::as_str);
    extract_tool_diff_from_input(
        tool_name,
        update.get("rawInput").or_else(|| update.get("args")),
    )
}

/// Extracts the primary modified path (if any) from an ACP `content` diff block.
pub(crate) fn extract_acp_diff_path(update: Option<&Value>) -> Option<String> {
    update?
        .get("content")
        .and_then(Value::as_array)?
        .iter()
        .filter(|item| item.get("type").and_then(Value::as_str) == Some("diff"))
        .find_map(|item| item.get("path").and_then(Value::as_str))
        .filter(|path| !path.trim().is_empty())
        .map(compact_path)
}

/// Extracts a concise file path summary from a Codex `fileChange` `details.changes` array.
pub(crate) fn extract_codex_changes_detail(payload: &Value) -> Option<String> {
    let changes = payload
        .get("details")
        .and_then(|details| details.get("changes"))
        .and_then(Value::as_array)?;
    let paths: Vec<String> = changes
        .iter()
        .filter_map(|change| change.get("path").and_then(Value::as_str))
        .filter(|path| !path.trim().is_empty())
        .map(compact_path)
        .collect();
    let first = paths.first()?;
    if paths.len() == 1 {
        Some(first.clone())
    } else {
        Some(format!("{first} (+{} more)", paths.len() - 1))
    }
}

/// Extracts a sanitized unified diff from a Codex tool trace event (`fileChange`
/// `details.changes`, direct `patch`/`diff`, or structured tool arguments).
pub(crate) fn extract_codex_tool_diff(payload: &Value) -> Option<String> {
    let details = payload.get("details");
    if let Some(changes) = details
        .and_then(|d| d.get("changes"))
        .and_then(Value::as_array)
    {
        let mut parts: Vec<(Option<String>, String)> = Vec::new();
        for change in changes {
            let Some(diff) = change
                .get("diff")
                .or_else(|| change.get("patch"))
                .and_then(Value::as_str)
                .filter(|text| !text.trim().is_empty())
            else {
                continue;
            };
            let path = change
                .get("path")
                .and_then(Value::as_str)
                .filter(|p| !p.trim().is_empty())
                .map(compact_path);
            parts.push((path, diff.to_string()));
        }
        if !parts.is_empty() {
            return sanitize_tool_diff(&join_file_diffs(&parts), WORK_STEP_DIFF_MAX_CHARS);
        }
    }
    let tool_name = payload
        .get("toolName")
        .or_else(|| payload.get("itemType"))
        .and_then(Value::as_str);
    extract_tool_diff_from_input(tool_name, details)
        .or_else(|| extract_tool_diff_from_input(tool_name, details.and_then(|d| d.get("input"))))
        .or_else(|| extract_tool_diff_from_input(tool_name, details.and_then(|d| d.get("args"))))
        .or_else(|| {
            details
                .and_then(|d| d.get("arguments"))
                .and_then(Value::as_str)
                .and_then(|raw| {
                    serde_json::from_str::<Value>(raw)
                        .ok()
                        .and_then(|parsed| extract_tool_diff_from_input(tool_name, Some(&parsed)))
                        .or_else(|| {
                            raw.contains("*** Begin Patch")
                                .then(|| sanitize_tool_diff(raw, WORK_STEP_DIFF_MAX_CHARS))
                                .flatten()
                        })
                })
        })
}

fn join_file_diffs(parts: &[(Option<String>, String)]) -> String {
    if parts.len() == 1 {
        return parts[0].1.clone();
    }
    parts
        .iter()
        .map(|(path, diff)| match path {
            Some(path) if !diff.starts_with("--- ") => {
                format!("--- a/{path}\n+++ b/{path}\n{diff}")
            }
            _ => diff.clone(),
        })
        .collect::<Vec<_>>()
        .join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unified_diff_extracts_minimal_hunks_with_context() {
        let old = "line1\nline2\nline3\nold_val\nline5\nline6\nline7";
        let new = "line1\nline2\nline3\nnew_val\nline5\nline6\nline7";
        let diff = unified_diff_from_pair(old, new).unwrap();
        assert_eq!(diff, " line2\n line3\n-old_val\n+new_val\n line5\n line6");
        assert_eq!(unified_diff_from_pair(old, old), None);
    }

    #[test]
    fn sanitize_tool_diff_redacts_secrets_pem_and_bounds_length() {
        let raw = "+const api_key = \"sk-1234567890abcdef\";\r\n+Authorization: Bearer topsecret\n+-----BEGIN PRIVATE KEY-----\n+MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcw\n+-----END PRIVATE KEY-----\n+const ok = 1;\u{0007}";
        let clean = sanitize_tool_diff(raw, WORK_STEP_DIFF_MAX_CHARS).unwrap();
        assert!(!clean.contains("sk-1234567890abcdef"));
        assert!(!clean.contains("topsecret"));
        assert!(!clean.contains("MIIEvQ"));
        assert!(!clean.contains('\r'));
        assert!(!clean.contains('\u{0007}'));
        assert!(clean.contains("[redacted private key]"));
        assert!(clean.contains("+const ok = 1;"));

        let huge = (0..500)
            .map(|i| format!("+const line_{i} = \"{}\";", "x".repeat(20)))
            .collect::<Vec<_>>()
            .join("\n");
        let bounded = sanitize_tool_diff(&huge, 200).unwrap();
        assert!(bounded.chars().count() <= 200);
        assert!(bounded.ends_with(TRUNCATED_SUFFIX));
    }

    #[test]
    fn extracts_diffs_across_claude_acp_and_codex_shapes() {
        let claude_edit = serde_json::json!({
            "file_path": "apps/web/src/a.tsx",
            "old_string": "const a = 1;\nconst b = 2;",
            "new_string": "const a = 1;\nconst b = 3;"
        });
        assert_eq!(
            extract_tool_diff_from_input(Some("Edit"), Some(&claude_edit)).as_deref(),
            Some(" const a = 1;\n-const b = 2;\n+const b = 3;")
        );

        let claude_write = serde_json::json!({
            "file_path": "apps/web/src/new.ts",
            "content": "export const x = 1;\n"
        });
        assert_eq!(
            extract_tool_diff_from_input(Some("Write"), Some(&claude_write)).as_deref(),
            Some("+export const x = 1;")
        );

        let acp_update = serde_json::json!({
            "kind": "edit",
            "content": [{
                "type": "diff",
                "path": "/repo/src/lib.rs",
                "oldText": "fn a() {}",
                "newText": "fn a() { ok() }"
            }]
        });
        assert_eq!(
            extract_acp_tool_diff(Some(&acp_update)).as_deref(),
            Some("-fn a() {}\n+fn a() { ok() }")
        );

        let agy_edit = serde_json::json!({
            "kind": "edit",
            "rawInput": {
                "Path": "/repo/src/lib.rs",
                "Target": "old",
                "Replacement": "new"
            }
        });
        assert_eq!(
            extract_acp_tool_diff(Some(&agy_edit)).as_deref(),
            Some("-old\n+new")
        );

        let codex_file_change = serde_json::json!({
            "itemType": "fileChange",
            "details": {
                "changes": [{
                    "path": "apps/web/src/a.tsx",
                    "diff": "@@ -1 +1 @@\n-old\n+new"
                }]
            }
        });
        assert_eq!(
            extract_codex_changes_detail(&codex_file_change).as_deref(),
            Some("apps/web/src/a.tsx")
        );
        assert_eq!(
            extract_codex_tool_diff(&codex_file_change).as_deref(),
            Some("@@ -1 +1 @@\n-old\n+new")
        );
    }
}
