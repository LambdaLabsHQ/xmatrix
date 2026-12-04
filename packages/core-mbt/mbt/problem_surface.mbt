///|
/// Verified problem-surface presentation algebra.
///
/// A stored failure reason (wake `rest_reason`, launch preview code, Jev
/// `failureCode`, reborn `errorCode`, routing `failureCode`) must never become
/// the person's primary reading by itself.
///
/// `problem_reason_is_code_shaped` classifies a parsed prefix token without
/// swallowing ordinary prose prefixes (`error: ...`, `git: ...`, `codex: ...`)
/// while catching snake_case, UPPER_SNAKE, dotted, and kebab-case codes.
///
/// `problem_surface_decide` selects the exact `primary_kind` and whether
/// Details holds the code:
///   0 = launch / wake-extra catalog words
///   1 = startup (`STARTUP_FAILURES`) catalog words
///   2 = reborn (`REBORN_FAILURE_REASONS`) catalog words
///   3 = routing (`ROUTING_FAILURE_CAUSES`) catalog words
///   4 = generic fallback sentence (never leaks a bare code or empty string)
///   5 = safe non-empty free-form prose
///
/// Proved invariants:
///   I1. `primary_kind` is bounded in 0..=5 with strict catalog precedence.
///   I2. Non-leakage: `reason_is_code_shaped` NEVER selects `prose` (5) and
///       ALWAYS places the code in Details.
///   I3. Empty safety: empty non-catalog input ALWAYS selects `generic` (4).
///   I4. Catalog membership ALWAYS places the code in Details.
///   I5. Non-code-shaped non-empty prose with no catalog hit preserves `prose` (5).

///|
pub(all) struct ProblemSurface {
  primary_kind : Int
  details_hold_code : Bool
}

///|
#export_name("problem_reason_is_code_shaped")
pub fn problem_reason_is_code_shaped(
  len : Int,
  all_token_chars : Bool,
  has_separator : Bool,
  is_upper_code : Bool,
  is_lower_word : Bool,
  has_colon_detail : Bool,
  is_known_code : Bool,
) -> Bool where {
  proof_require: len >= 0,
  // Known catalog codes are always recognized as codes (even single words like `forbidden`).
  proof_ensure: res => if is_known_code { res } else { true },
  // Invalid length or non-code characters are never code-shaped unless explicitly known.
  proof_ensure: res => if !is_known_code && len < 2 { !res } else { true },
  proof_ensure: res => if !is_known_code && len > 80 { !res } else { true },
  proof_ensure: res => if !is_known_code && !all_token_chars { !res } else { true },
  // Separated (`snake_case`, `a.b`, `a-b`) and uppercase (`ECONNREFUSED`) tokens are code-shaped.
  proof_ensure: res => if len >= 2 && len <= 80 && all_token_chars && has_separator {
    res
  } else {
    true
  },
  proof_ensure: res => if len >= 2 && len <= 80 && all_token_chars && is_upper_code {
    res
  } else {
    true
  },
  // Lowercase single-word prose prefixes (`error: ...`, `git: ...`) are never swallowed.
  proof_ensure: res => if !is_known_code && has_colon_detail && !has_separator && !is_upper_code {
    !res
  } else {
    true
  },
  // Bare single lowercase tokens without colon (`aborted`, `cancelled`) are code-shaped.
  proof_ensure: res => if len >= 2 && len <= 80 && all_token_chars && !has_colon_detail && is_lower_word {
    res
  } else {
    true
  },
} {
  if is_known_code {
    true
  } else if len < 2 || len > 80 || !all_token_chars {
    false
  } else if has_separator || is_upper_code {
    true
  } else {
    !has_colon_detail && is_lower_word
  }
}

///|
#export_name("problem_surface_decide")
pub fn problem_surface_decide(
  has_launch_words : Bool,
  has_startup_words : Bool,
  has_reborn_words : Bool,
  has_routing_words : Bool,
  reason_is_code_shaped : Bool,
  has_prose : Bool,
) -> ProblemSurface where {
  proof_ensure: res => res.primary_kind >= 0 && res.primary_kind <= 5,
  // I1: Strict catalog precedence, then generic vs prose fallback.
  proof_ensure: res => if has_launch_words {
    res.primary_kind == 0
  } else if has_startup_words {
    res.primary_kind == 1
  } else if has_reborn_words {
    res.primary_kind == 2
  } else if has_routing_words {
    res.primary_kind == 3
  } else if reason_is_code_shaped || !has_prose {
    res.primary_kind == 4
  } else {
    res.primary_kind == 5
  },
  // I2 (Non-leakage): A code-shaped reason NEVER reaches prose (5) and ALWAYS lands in Details.
  proof_ensure: res => if reason_is_code_shaped {
    res.primary_kind != 5 && res.details_hold_code
  } else {
    true
  },
  // I3: Empty input without catalog hit always uses generic (4).
  proof_ensure: res => if !has_launch_words &&
    !has_startup_words &&
    !has_reborn_words &&
    !has_routing_words &&
    !has_prose {
    res.primary_kind == 4
  } else {
    true
  },
  // I4: Details holds the code iff it matched a catalog or is code-shaped.
  proof_ensure: res => res.details_hold_code ==
    (
      reason_is_code_shaped ||
      has_launch_words ||
      has_startup_words ||
      has_reborn_words ||
      has_routing_words
    ),
  // I5: Free-form prose with no catalog hit and non-code shape stays prose (5).
  proof_ensure: res => if !has_launch_words &&
    !has_startup_words &&
    !has_reborn_words &&
    !has_routing_words &&
    !reason_is_code_shaped &&
    has_prose {
    res.primary_kind == 5 && !res.details_hold_code
  } else {
    true
  },
} {
  if has_launch_words {
    { primary_kind: 0, details_hold_code: true }
  } else if has_startup_words {
    { primary_kind: 1, details_hold_code: true }
  } else if has_reborn_words {
    { primary_kind: 2, details_hold_code: true }
  } else if has_routing_words {
    { primary_kind: 3, details_hold_code: true }
  } else if reason_is_code_shaped || !has_prose {
    { primary_kind: 4, details_hold_code: reason_is_code_shaped }
  } else {
    { primary_kind: 5, details_hold_code: false }
  }
}
