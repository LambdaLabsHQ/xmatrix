// Formal Composer Launch Preview intent admission & workspace override mutex.
// Proved by Z3 via `moon prove`.
//
// Intent mode codes: 0 = none, 1 = explicit_summon, 2 = new_conversation
// Workspace override codes: 0 = keep_written, 1 = use_repo_clear_pwd, 2 = use_pwd_clear_repo

///|
#export_name("launch_preview_intent_mode")
pub fn launch_preview_intent_mode(
  blocked_syntax : Bool,
  launch_count : Int,
  summon_has_error : Bool,
  summon_incomplete_no_history : Bool,
  mention_count : Int,
  starts_or_empty : Bool,
  trimmed_len : Int,
  has_trailing_mention : Bool,
  has_plain_at : Bool,
) -> Int where {
  proof_require: launch_count >= 0,
  proof_require: mention_count >= 0,
  proof_require: trimmed_len >= 0,
  proof_ensure: res => res >= 0 && res <= 2,
  proof_ensure: res => if blocked_syntax || launch_count > 1 { res == 0 } else { true },
  proof_ensure: res => if !blocked_syntax && launch_count == 1 {
    if summon_has_error || summon_incomplete_no_history { res == 0 } else { res == 1 }
  } else {
    true
  },
  proof_ensure: res => if !blocked_syntax && launch_count == 0 {
    if mention_count > 0 || !starts_or_empty || trimmed_len < 2 || has_trailing_mention || has_plain_at { res == 0 } else { res == 2 }
  } else {
    true
  },
} {
  if blocked_syntax {
    0
  } else if launch_count == 1 {
    if summon_has_error || summon_incomplete_no_history {
      0
    } else {
      1
    }
  } else if launch_count > 1 || mention_count > 0 {
    0
  } else if !starts_or_empty || trimmed_len < 2 || has_trailing_mention || has_plain_at {
    0
  } else {
    2
  }
}

///|
/// Workspace overrides are mutually exclusive: explicit `pwd` takes precedence
/// over `repo` (matching `effectivePreviewTags` order), clearing the sibling key.
#export_name("launch_workspace_override_mode")
pub fn launch_workspace_override_mode(
  has_repo_override : Bool,
  has_pwd_override : Bool,
) -> Int where {
  proof_ensure: res => res >= 0 && res <= 2,
  proof_ensure: res => if has_pwd_override { res == 2 } else if has_repo_override { res == 1 } else { res == 0 },
} {
  if has_pwd_override {
    2
  } else if has_repo_override {
    1
  } else {
    0
  }
}
