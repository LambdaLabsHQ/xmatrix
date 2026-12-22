//! The same bounded grammar artifact as `@xmatrix/protocol`. This module parses
//! data only; resolving identities and granting execution remain Hub duties.
//!
//! Offsets returned by [`match_interaction_grammar`] are UTF-16 code-unit
//! positions in the original message, matching TypeScript's string indexing.
use std::collections::{BTreeMap, HashMap, HashSet};
use std::sync::LazyLock;

use regex::Regex;
use serde::Deserialize;

#[derive(Deserialize)]
struct Grammar {
    #[serde(rename = "schemaVersion")]
    version: u8,
    limits: Limits,
    #[serde(rename = "mentionBoundary")]
    mention_boundary: MentionBoundary,
    rules: Vec<Rule>,
    #[serde(rename = "argumentFormats")]
    argument_formats: HashMap<String, String>,
    #[serde(rename = "launchFields")]
    launch_fields: Vec<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MentionBoundary {
    brackets_and_quotes: String,
    scripts: String,
    open_punctuation: String,
    close_punctuation: String,
}

#[derive(Deserialize)]
struct Limits {
    #[serde(rename = "bodyLength")]
    body_length: usize,
    terms: usize,
    depth: usize,
}

#[derive(Deserialize)]
struct Rule {
    id: String,
    operation: String,
    mode: String,
    #[serde(default)]
    retired: bool,
    terms: Vec<Term>,
}

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "lowercase")]
enum Term {
    Literal { values: Vec<String> },
    Argument { name: String, format: String },
    Space,
    Optional { terms: Vec<Term> },
}

struct CompiledRule {
    rule: Rule,
    arg_names: Vec<String>,
    pattern: Regex,
}

struct CompiledGrammar {
    body_length_limit: usize,
    open_char: Regex,
    close_char: Regex,
    launch_fields: Vec<String>,
    rules: Vec<CompiledRule>,
    by_id: HashMap<String, usize>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct InteractionGrammarMatch {
    /// UTF-16 start offset in `body`.
    pub start: usize,
    /// UTF-16 end offset in `body`.
    pub end: usize,
    pub arguments: BTreeMap<String, String>,
}

const JS_WS_CLASS: &str = r"\t\n\x0B\x0C\r \u{00A0}\u{1680}\u{2000}-\u{200A}\u{2028}\u{2029}\u{202F}\u{205F}\u{3000}\u{FEFF}";

fn is_js_whitespace(ch: char) -> bool {
    matches!(
        ch,
        '\t' | '\n' | '\u{000B}' | '\u{000C}' | '\r' | ' ' | '\u{00A0}' | '\u{1680}' | '\u{2000}'
            ..='\u{200A}'
                | '\u{2028}'
                | '\u{2029}'
                | '\u{202F}'
                | '\u{205F}'
                | '\u{3000}'
                | '\u{FEFF}'
    )
}

fn compile_terms(
    terms: &[Term],
    formats: &HashMap<String, String>,
    limits: &Limits,
    names: &mut HashSet<String>,
    ordered_names: &mut Vec<String>,
    depth: usize,
) -> String {
    assert!(
        depth <= limits.depth && terms.len() <= limits.terms,
        "interaction grammar exceeds its limits"
    );
    let mut out = String::new();
    for term in terms {
        match term {
            Term::Literal { values } => {
                assert!(
                    !values.is_empty()
                        && values.len() <= 16
                        && values.iter().all(|v| !v.is_empty() && v.len() <= 128),
                    "invalid interaction literal"
                );
                out.push_str("(?:");
                for (idx, value) in values.iter().enumerate() {
                    if idx > 0 {
                        out.push('|');
                    }
                    out.push_str(&regex::escape(value));
                }
                out.push(')');
            }
            Term::Space => out.push_str(&format!("[{JS_WS_CLASS}]+")),
            Term::Optional { terms: inner } => {
                out.push_str("(?:");
                out.push_str(&compile_terms(
                    inner,
                    formats,
                    limits,
                    names,
                    ordered_names,
                    depth + 1,
                ));
                out.push_str(")?");
            }
            Term::Argument { name, format } => {
                assert!(
                    names.insert(name.clone()),
                    "duplicate interaction argument {name}"
                );
                let fmt = formats
                    .get(format)
                    .unwrap_or_else(|| panic!("unknown argument format {format}"));
                // Convert JS `[\s\S]` to `(?s:.)` or keep valid Rust regex syntax.
                let rust_fmt = fmt.replace(r"[\s\S]", r"(?s:.)");
                ordered_names.push(name.clone());
                out.push_str(&format!("(?P<{name}>{rust_fmt})"));
            }
        }
    }
    out
}

static GRAMMAR: LazyLock<CompiledGrammar> = LazyLock::new(|| {
    let grammar: Grammar = serde_json::from_str(include_str!(
        "../../../../protocol/src/message-interaction-grammar.json"
    ))
    .expect("checked-in interaction grammar");
    assert_eq!(grammar.version, 1);

    let mut rules = Vec::with_capacity(grammar.rules.len());
    let mut by_id = HashMap::with_capacity(grammar.rules.len());
    for rule in grammar.rules {
        let mut names = HashSet::new();
        let mut ordered_names = Vec::new();
        let source = compile_terms(
            &rule.terms,
            &grammar.argument_formats,
            &grammar.limits,
            &mut names,
            &mut ordered_names,
            0,
        );
        let regex_source = if rule.mode == "mention" {
            format!(r"(?iu)(?P<invocation>{source})")
        } else {
            format!(r"(?iu)^[{JS_WS_CLASS}]*(?P<invocation>{source})[{JS_WS_CLASS}]*$")
        };
        let pattern = Regex::new(&regex_source).expect("valid compiled interaction grammar rule");
        let idx = rules.len();
        by_id.insert(rule.id.clone(), idx);
        rules.push(CompiledRule {
            rule,
            arg_names: ordered_names,
            pattern,
        });
    }

    let boundary = grammar.mention_boundary;
    let char_class = |punctuation: &str| {
        Regex::new(&format!(
            r"^[{JS_WS_CLASS}{}{}{}&&[^\p{{N}}]]$",
            boundary.brackets_and_quotes, boundary.scripts, punctuation
        ))
        .expect("valid mention boundary character class")
    };
    CompiledGrammar {
        open_char: char_class(&boundary.open_punctuation),
        close_char: char_class(&boundary.close_punctuation),
        body_length_limit: grammar.limits.body_length,
        launch_fields: grammar.launch_fields,
        rules,
        by_id,
    }
});

fn utf16_offset(s: &str, byte_idx: usize) -> usize {
    s[..byte_idx].encode_utf16().count()
}

static DOMAIN_OR_ID_CONT_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^[\p{L}\p{N}_]$").expect("valid domain continuation regex"));

fn open_boundary_ok(prefix: &str) -> bool {
    let trimmed = prefix.trim_end_matches(['*', '_']);
    let Some(prev) = trimmed.chars().next_back() else {
        return true;
    };
    let mut buf = [0u8; 4];
    GRAMMAR.open_char.is_match(prev.encode_utf8(&mut buf))
}

fn close_boundary_ok(tail: &str) -> bool {
    let trimmed = tail.trim_start_matches(['*', '_']);
    let mut chars = trimmed.chars();
    let Some(next) = chars.next() else {
        return true;
    };
    if next == '[' || next == '{' {
        return false;
    }
    if next == '.' {
        return match chars.next() {
            None => true,
            Some(after) => {
                let mut buf = [0u8; 4];
                !DOMAIN_OR_ID_CONT_RE.is_match(after.encode_utf8(&mut buf))
            }
        };
    }
    if next == ':' {
        return match chars.next() {
            None => true,
            Some(after) => is_js_whitespace(after),
        };
    }
    let mut buf = [0u8; 4];
    GRAMMAR.close_char.is_match(next.encode_utf8(&mut buf))
}

/// Checks whether a candidate `@mention` token bounded by `prefix` (text before
/// `@`) and `tail` (text immediately after the mention handle) satisfies the
/// shared `message-interaction-grammar.json` open/close boundary rules.
pub fn mention_boundaries_ok(prefix: &str, tail: &str) -> bool {
    open_boundary_ok(prefix) && close_boundary_ok(tail)
}

fn build_match(
    body: &str,
    compiled: &CompiledRule,
    caps: &regex::Captures<'_>,
) -> InteractionGrammarMatch {
    let inv = caps.name("invocation").expect("invocation capture");
    let mut arguments = BTreeMap::new();
    for name in &compiled.arg_names {
        if let Some(m) = caps.name(name) {
            arguments.insert(name.clone(), m.as_str().to_string());
        }
    }
    InteractionGrammarMatch {
        start: utf16_offset(body, inv.start()),
        end: utf16_offset(body, inv.end()),
        arguments,
    }
}

/// Match a checked-in grammar rule against `body`, returning UTF-16 offsets
/// identical to `@xmatrix/protocol`'s `matchInteractionGrammar`.
pub fn match_interaction_grammar(rule_id: &str, body: &str) -> Vec<InteractionGrammarMatch> {
    if body.encode_utf16().count() > GRAMMAR.body_length_limit {
        return Vec::new();
    }
    let Some(&idx) = GRAMMAR.by_id.get(rule_id) else {
        return Vec::new();
    };
    let compiled = &GRAMMAR.rules[idx];
    let mut matches = Vec::new();

    if compiled.rule.mode == "mention" {
        let mut cursor = 0usize;
        while cursor <= body.len() {
            let Some(caps) = compiled.pattern.captures_at(body, cursor) else {
                break;
            };
            let inv = caps.name("invocation").expect("invocation capture");
            let full = caps.get(0).expect("full match");
            if open_boundary_ok(&body[..inv.start()]) && close_boundary_ok(&body[inv.end()..]) {
                matches.push(build_match(body, compiled, &caps));
                cursor = full.end().max(cursor + 1);
            } else {
                // Advance past the start of the failed invocation so later mentions still match.
                let next_char_len = body[inv.start()..]
                    .chars()
                    .next()
                    .map(char::len_utf8)
                    .unwrap_or(1);
                cursor = inv.start() + next_char_len;
            }
            while cursor < body.len() && !body.is_char_boundary(cursor) {
                cursor += 1;
            }
        }
    } else if let Some(caps) = compiled.pattern.captures(body) {
        matches.push(build_match(body, compiled, &caps));
    }

    matches
}

/// Whether `rule_id` is marked retired in the shared grammar artifact.
pub fn is_retired_interaction_rule(rule_id: &str) -> bool {
    GRAMMAR
        .by_id
        .get(rule_id)
        .map(|&idx| GRAMMAR.rules[idx].rule.retired)
        .unwrap_or(false)
}

/// Launch condition fields declared by the shared grammar artifact.
pub fn launch_fields() -> &'static [String] {
    &GRAMMAR.launch_fields
}

/// Runtime control tokens come from the shared grammar rather than another
/// hard-coded `/model`, `/effort`, `/reasoning`, `/goal` list in each adapter.
pub fn runtime_control_operation(token: &str) -> Option<&'static str> {
    GRAMMAR
        .rules
        .iter()
        .filter(|compiled| compiled.rule.id.starts_with("runtime."))
        .find_map(|compiled| {
            compiled.rule.terms.iter().find_map(|term| match term {
                Term::Literal { values }
                    if values.iter().any(|value| {
                        value.starts_with('/') && value.eq_ignore_ascii_case(token)
                    }) =>
                {
                    Some(compiled.rule.operation.as_str())
                }
                _ => None,
            })
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[derive(Deserialize)]
    struct VectorMatch {
        start: usize,
        end: usize,
        arguments: BTreeMap<String, String>,
    }

    #[derive(Deserialize)]
    struct Vector {
        rule: String,
        body: String,
        matches: Vec<VectorMatch>,
    }

    #[test]
    fn shared_ts_and_rust_grammar_vectors_match_exactly() {
        let vectors: Vec<Vector> = serde_json::from_str(include_str!(
            "../../../../protocol/test/message-interaction-vectors.json"
        ))
        .expect("shared protocol grammar vectors");
        assert!(!vectors.is_empty());
        for vector in vectors {
            let actual = match_interaction_grammar(&vector.rule, &vector.body);
            let expected: Vec<InteractionGrammarMatch> = vector
                .matches
                .into_iter()
                .map(|m| InteractionGrammarMatch {
                    start: m.start,
                    end: m.end,
                    arguments: m.arguments,
                })
                .collect();
            assert_eq!(
                actual, expected,
                "rule={} body={:?}",
                vector.rule, vector.body
            );
        }
    }

    #[test]
    fn retired_flags_and_launch_fields_match_grammar_artifact() {
        assert!(is_retired_interaction_rule("lifecycle.stop.v1"));
        assert!(is_retired_interaction_rule("lifecycle.reborn.v1"));
        assert!(is_retired_interaction_rule("lifecycle.handoff.v1"));
        assert!(is_retired_interaction_rule("lifecycle.interrupt.v1"));
        assert!(is_retired_interaction_rule("runtime.model.v1"));
        assert!(is_retired_interaction_rule("runtime.effort.v1"));
        assert!(is_retired_interaction_rule("runtime.goal.v1"));
        assert!(!is_retired_interaction_rule("launch.address.v1"));
        assert!(!is_retired_interaction_rule("block.history.v1"));
        assert!(!is_retired_interaction_rule("block.undo.v1"));
        assert!(launch_fields().iter().any(|field| field == "goal"));
        assert_eq!(runtime_control_operation("/model"), Some("model"));
        assert_eq!(runtime_control_operation("/reasoning"), Some("effort"));
        assert_eq!(runtime_control_operation("/goal"), Some("goal"));
    }
}
