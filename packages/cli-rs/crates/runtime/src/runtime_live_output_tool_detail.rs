//! Redaction and allowlisted target extraction for live tool call summaries.

use serde_json::Value;
use xmatrix_cli_core::protocol::LIVE_OUTPUT_TOOL_DETAIL_MAX_CHARS;

use crate::runtime_live_output_diff::{extract_acp_diff_path, extract_codex_changes_detail};

/// Sanitizes a tool target summary into a single-line, redacted string of at
/// most `LIVE_OUTPUT_TOOL_DETAIL_MAX_CHARS` chars. Never returns secrets or
/// control characters.
pub(crate) fn sanitize_tool_detail(raw: &str) -> Option<String> {
    let first_line = raw.lines().find(|line| !line.trim().is_empty())?;
    let collapsed: String = first_line
        .chars()
        .map(|c| {
            if c.is_control() || c.is_whitespace() || c == '\u{FEFF}' {
                ' '
            } else {
                c
            }
        })
        .collect();
    let redacted = redact_tool_detail_tokens(&collapsed);
    let trimmed = redacted.trim();
    if trimmed.is_empty() {
        return None;
    }
    if trimmed.chars().count() <= LIVE_OUTPUT_TOOL_DETAIL_MAX_CHARS {
        return Some(trimmed.to_string());
    }
    let mut out: String = trimmed
        .chars()
        .take(LIVE_OUTPUT_TOOL_DETAIL_MAX_CHARS - 1)
        .collect();
    out.push('…');
    Some(out)
}

fn is_secret_key(key: &str) -> bool {
    let lower = key.trim_start_matches('-').to_ascii_lowercase();
    [
        "token",
        "secret",
        "password",
        "passwd",
        "api_key",
        "apikey",
        "api-key",
        "auth",
        "cookie",
        "credential",
        "private_key",
        "private-key",
    ]
    .iter()
    .any(|needle| lower.contains(needle))
}

fn is_secret_token(word: &str) -> bool {
    let clean = word.trim_matches(|c: char| matches!(c, '"' | '\'' | ',' | ';' | ')' | '('));
    const PREFIXES: &[&str] = &[
        "sk-",
        "sk_live_",
        "sk_test_",
        "rk_live_",
        "rk_test_",
        "whsec_",
        "ghp_",
        "gho_",
        "ghu_",
        "ghs_",
        "ghr_",
        "github_pat_",
        "xoxb-",
        "xoxp-",
        "xoxa-",
        "xoxs-",
        "glpat-",
        "AKIA",
        "AIza",
    ];
    PREFIXES.iter().any(|prefix| clean.starts_with(prefix))
        || (clean.starts_with("eyJ") && clean.len() >= 20 && clean.contains('.'))
}

fn redact_url_secrets(word: &str) -> Option<String> {
    let scheme_end = word.find("://")?;
    let after_scheme = &word[scheme_end + 3..];
    let authority_end = after_scheme
        .find(['/', '?', '#'])
        .unwrap_or(after_scheme.len());
    let authority = &after_scheme[..authority_end];
    let mut result = String::with_capacity(word.len());
    result.push_str(&word[..scheme_end + 3]);
    if let Some(at) = authority.rfind('@') {
        result.push_str("[redacted]@");
        result.push_str(&authority[at + 1..]);
    } else {
        result.push_str(authority);
    }
    let rest = &after_scheme[authority_end..];
    if let Some(q) = rest.find('?') {
        result.push_str(&rest[..=q]);
        let (query, frag) = match rest[q + 1..].find('#') {
            Some(f) => (&rest[q + 1..q + 1 + f], Some(&rest[q + 1 + f..])),
            None => (&rest[q + 1..], None),
        };
        let parts: Vec<String> = query
            .split('&')
            .map(|pair| match pair.split_once('=') {
                Some((k, _)) if is_secret_key(k) => format!("{k}=[redacted]"),
                _ => pair.to_string(),
            })
            .collect();
        result.push_str(&parts.join("&"));
        if let Some(frag) = frag {
            result.push_str(frag);
        }
    } else {
        result.push_str(rest);
    }
    Some(result)
}

pub(crate) fn redact_tool_detail_tokens(text: &str) -> String {
    let mut out = Vec::new();
    let mut redact_next = false;
    for raw_word in text.split_whitespace() {
        if redact_next {
            let suffix: String = raw_word
                .chars()
                .rev()
                .take_while(|c| matches!(c, '\'' | '"' | ',' | ';'))
                .collect::<String>()
                .chars()
                .rev()
                .collect();
            out.push(format!("[redacted]{suffix}"));
            redact_next = false;
            continue;
        }
        let lower = raw_word.to_ascii_lowercase();
        if lower == "bearer" || lower == "basic" {
            out.push(raw_word.to_string());
            redact_next = true;
            continue;
        }
        if raw_word.starts_with('-') && !raw_word.contains('=') && is_secret_key(raw_word) {
            out.push(raw_word.to_string());
            redact_next = true;
            continue;
        }
        if let Some(redacted_url) = redact_url_secrets(raw_word) {
            out.push(redacted_url);
            continue;
        }
        if let Some((key, val)) = raw_word.split_once('=')
            && !key.is_empty()
            && (is_secret_key(key) || is_secret_token(val))
        {
            out.push(format!("{key}=[redacted]"));
            continue;
        }
        if is_secret_token(raw_word) {
            out.push("[redacted]".to_string());
            continue;
        }
        out.push(raw_word.to_string());
    }
    out.join(" ")
}

/// Compact display form of a filesystem path (keeps at most the trailing 3
/// segments for long absolute paths so the relevant filename stays visible).
pub(crate) fn compact_path(path: &str) -> String {
    let trimmed = path.trim();
    let sep = if trimmed.contains('\\') && !trimmed.contains('/') {
        '\\'
    } else {
        '/'
    };
    let parts: Vec<&str> = trimmed.split(sep).filter(|part| !part.is_empty()).collect();
    if parts.len() > 4 && (trimmed.starts_with('/') || trimmed.chars().nth(1) == Some(':')) {
        parts[parts.len() - 3..].join("/")
    } else {
        trimmed.to_string()
    }
}

/// Extracts a safe, allowlisted target summary from structured tool arguments.
/// Never reads tool outputs or file contents.
pub(super) fn extract_tool_detail_from_input(input: Option<&Value>) -> Option<String> {
    let map = input?.as_object()?;
    let pick = |keys: &[&str], compact: bool| {
        keys.iter().find_map(|key| {
            let value = map.get(*key)?.as_str()?;
            if compact {
                (!value.trim().is_empty()).then(|| sanitize_tool_detail(&compact_path(value)))?
            } else {
                sanitize_tool_detail(value)
            }
        })
    };
    pick(&["toolSummary", "description"], false)
        .or_else(|| {
            pick(
                &[
                    "file_path",
                    "path",
                    "Path",
                    "TargetFile",
                    "notebook_path",
                    "SearchPath",
                    "DirectoryPath",
                ],
                true,
            )
        })
        .or_else(|| {
            pick(
                &["pattern", "Pattern", "query", "Query", "url", "Url", "uri"],
                false,
            )
        })
        .or_else(|| {
            ["command", "CommandLine"]
                .iter()
                .find_map(|key| match map.get(*key) {
                    Some(Value::String(cmd)) => sanitize_tool_detail(cmd),
                    Some(Value::Array(words)) => sanitize_tool_detail(
                        &words
                            .iter()
                            .filter_map(Value::as_str)
                            .collect::<Vec<_>>()
                            .join(" "),
                    ),
                    _ => None,
                })
        })
}

pub(super) fn extract_acp_tool_detail(update: Option<&Value>) -> Option<String> {
    let update = update?;
    if let Some(path) = update
        .get("locations")
        .and_then(Value::as_array)
        .and_then(|items| items.first())
        .and_then(|loc| loc.get("path"))
        .and_then(Value::as_str)
        .filter(|path| !path.trim().is_empty())
    {
        return sanitize_tool_detail(&compact_path(path));
    }
    extract_acp_diff_path(Some(update))
        .and_then(|path| sanitize_tool_detail(&path))
        .or_else(|| {
            extract_tool_detail_from_input(update.get("rawInput").or_else(|| update.get("args")))
        })
}

pub(super) fn extract_codex_tool_detail(payload: &Value) -> Option<String> {
    let details = payload.get("details");
    extract_codex_changes_detail(payload)
        .and_then(|path| sanitize_tool_detail(&path))
        .or_else(|| {
            [
                details,
                details.and_then(|d| d.get("input")),
                details.and_then(|d| d.get("args")),
            ]
            .into_iter()
            .find_map(extract_tool_detail_from_input)
        })
        .or_else(|| {
            details
                .and_then(|d| d.get("arguments"))
                .and_then(Value::as_str)
                .and_then(|raw| serde_json::from_str::<Value>(raw).ok())
                .and_then(|parsed| extract_tool_detail_from_input(Some(&parsed)))
        })
}
