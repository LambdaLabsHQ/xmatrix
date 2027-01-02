use std::sync::LazyLock;

use regex::Regex;
use serde::Deserialize;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Grammar {
    schema_version: u8,
    mention_boundary: MentionBoundary,
    rules: Vec<Rule>,
    #[cfg(test)]
    limits: Limits,
    #[cfg(test)]
    argument_formats: std::collections::HashMap<String, String>,
    #[cfg(test)]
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

#[cfg(test)]
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Limits {
    body_length: usize,
    terms: usize,
    depth: usize,
}

#[derive(Deserialize)]
struct Rule {
    id: String,
    operation: String,
    #[cfg(test)]
    mode: String,
    #[cfg(test)]
    #[serde(default)]
    retired: bool,
    terms: Vec<Term>,
}

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "lowercase")]
enum Term {
    Literal {
        values: Vec<String>,
    },
    #[cfg_attr(not(test), allow(dead_code))]
    Argument {
        name: String,
        format: String,
    },
    Space,
    #[cfg_attr(not(test), allow(dead_code))]
    Optional {
        terms: Vec<Term>,
    },
}

struct CompiledGrammar {
    open_char: Regex,
    close_char: Regex,
    rules: Vec<Rule>,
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

fn load_grammar() -> Grammar {
    let grammar: Grammar = serde_json::from_str(include_str!(
        "../../../../protocol/src/document-interaction-grammar.json"
    ))
    .expect("checked-in interaction grammar");
    assert_eq!(grammar.schema_version, 1);
    grammar
}

static GRAMMAR: LazyLock<CompiledGrammar> = LazyLock::new(|| {
    let grammar = load_grammar();
    let b = grammar.mention_boundary;
    let char_class = |punct: &str| {
        Regex::new(&format!(
            r"^[{JS_WS_CLASS}{}{}{}&&[^\p{{N}}]]$",
            b.brackets_and_quotes, b.scripts, punct
        ))
        .expect("valid mention boundary character class")
    };
    CompiledGrammar {
        open_char: char_class(&b.open_punctuation),
        close_char: char_class(&b.close_punctuation),
        rules: grammar.rules,
    }
});

static DOMAIN_OR_ID_CONT_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^[\p{L}\p{N}_]$").expect("valid domain continuation regex"));

fn matches_char(re: &Regex, ch: char) -> bool {
    let mut buf = [0u8; 4];
    re.is_match(ch.encode_utf8(&mut buf))
}

fn open_boundary_ok(prefix: &str) -> bool {
    prefix
        .trim_end_matches(['*', '_'])
        .chars()
        .next_back()
        .is_none_or(|prev| matches_char(&GRAMMAR.open_char, prev))
}

fn close_boundary_ok(tail: &str) -> bool {
    let mut chars = tail.trim_start_matches(['*', '_']).chars();
    match chars.next() {
        None => true,
        Some('[' | '{') => false,
        Some('.') => chars
            .next()
            .is_none_or(|after| !matches_char(&DOMAIN_OR_ID_CONT_RE, after)),
        Some(':') => chars.next().is_none_or(is_js_whitespace),
        Some(next) => matches_char(&GRAMMAR.close_char, next),
    }
}

pub fn mention_boundaries_ok(prefix: &str, tail: &str) -> bool {
    open_boundary_ok(prefix) && close_boundary_ok(tail)
}

pub fn runtime_control_operation(token: &str) -> Option<&'static str> {
    GRAMMAR
        .rules
        .iter()
        .filter(|rule| rule.id.starts_with("runtime."))
        .find_map(|rule| {
            rule.terms
                .iter()
                .any(|term| {
                    matches!(term, Term::Literal { values } if values.iter().any(|v| v.starts_with('/') && v.eq_ignore_ascii_case(token)))
                })
                .then_some(rule.operation.as_str())
        })
}

#[cfg(test)]
mod tests {
    use std::collections::{BTreeMap, HashMap, HashSet};

    use super::*;

    #[derive(Debug, Clone, PartialEq, Eq)]
    struct InteractionGrammarMatch {
        start: usize,
        end: usize,
        arguments: BTreeMap<String, String>,
    }

    struct CompiledRule {
        rule: Rule,
        arg_names: Vec<String>,
        pattern: Regex,
    }

    struct TestCompiledGrammar {
        body_length_limit: usize,
        launch_fields: Vec<String>,
        rules: Vec<CompiledRule>,
        by_id: HashMap<String, usize>,
    }

    fn compile_terms(
        terms: &[Term],
        formats: &HashMap<String, String>,
        limits: &Limits,
        names: &mut HashSet<String>,
        ordered: &mut Vec<String>,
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
                        (1..=16).contains(&values.len())
                            && values.iter().all(|v| (1..=128).contains(&v.len())),
                        "invalid interaction literal"
                    );
                    let alts: Vec<_> = values.iter().map(|v| regex::escape(v)).collect();
                    out.push_str(&format!("(?:{})", alts.join("|")));
                }
                Term::Space => out.push_str(&format!("[{JS_WS_CLASS}]+")),
                Term::Optional { terms: inner } => {
                    out.push_str(&format!(
                        "(?:{})?",
                        compile_terms(inner, formats, limits, names, ordered, depth + 1)
                    ));
                }
                Term::Argument { name, format } => {
                    assert!(
                        names.insert(name.clone()),
                        "duplicate interaction argument {name}"
                    );
                    let fmt = formats
                        .get(format)
                        .unwrap_or_else(|| panic!("unknown argument format {format}"))
                        .replace(r"[\s\S]", r"(?s:.)");
                    ordered.push(name.clone());
                    out.push_str(&format!("(?P<{name}>{fmt})"));
                }
            }
        }
        out
    }

    static TEST_GRAMMAR: LazyLock<TestCompiledGrammar> = LazyLock::new(|| {
        let grammar = load_grammar();
        let mut rules = Vec::with_capacity(grammar.rules.len());
        let mut by_id = HashMap::with_capacity(grammar.rules.len());
        for rule in grammar.rules {
            let (mut names, mut arg_names) = (HashSet::new(), Vec::new());
            let src = compile_terms(
                &rule.terms,
                &grammar.argument_formats,
                &grammar.limits,
                &mut names,
                &mut arg_names,
                0,
            );
            let re = if rule.mode == "mention" {
                format!(r"(?iu)(?P<invocation>{src})")
            } else {
                format!(r"(?iu)^[{JS_WS_CLASS}]*(?P<invocation>{src})[{JS_WS_CLASS}]*$")
            };
            by_id.insert(rule.id.clone(), rules.len());
            rules.push(CompiledRule {
                rule,
                arg_names,
                pattern: Regex::new(&re).expect("valid compiled interaction grammar rule"),
            });
        }
        TestCompiledGrammar {
            body_length_limit: grammar.limits.body_length,
            launch_fields: grammar.launch_fields,
            rules,
            by_id,
        }
    });

    fn build_match(
        body: &str,
        compiled: &CompiledRule,
        caps: &regex::Captures<'_>,
    ) -> InteractionGrammarMatch {
        let inv = caps.name("invocation").expect("invocation capture");
        let arguments = compiled
            .arg_names
            .iter()
            .filter_map(|name| Some((name.clone(), caps.name(name)?.as_str().to_string())))
            .collect();
        InteractionGrammarMatch {
            start: body[..inv.start()].encode_utf16().count(),
            end: body[..inv.end()].encode_utf16().count(),
            arguments,
        }
    }

    fn match_interaction_grammar(rule_id: &str, body: &str) -> Vec<InteractionGrammarMatch> {
        if body.encode_utf16().count() > TEST_GRAMMAR.body_length_limit {
            return Vec::new();
        }
        let Some(&idx) = TEST_GRAMMAR.by_id.get(rule_id) else {
            return Vec::new();
        };
        let compiled = &TEST_GRAMMAR.rules[idx];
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
                    cursor = inv.start()
                        + body[inv.start()..].chars().next().map_or(1, char::len_utf8);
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

    fn is_retired_interaction_rule(rule_id: &str) -> bool {
        TEST_GRAMMAR
            .by_id
            .get(rule_id)
            .is_some_and(|&idx| TEST_GRAMMAR.rules[idx].rule.retired)
    }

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
            "../../../../protocol/test/document-interaction-vectors.json"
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
        assert!(TEST_GRAMMAR.launch_fields.iter().any(|field| field == "goal"));
        assert_eq!(runtime_control_operation("/model"), Some("model"));
        assert_eq!(runtime_control_operation("/reasoning"), Some("effort"));
        assert_eq!(runtime_control_operation("/goal"), Some("goal"));
    }
}
