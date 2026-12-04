///|
/// Formally verified Hub Access, Attribution, Personal-Space, Member-Creation,
/// and Content-Revision Policy Algebra.
///
/// Replaces slow multi-worker E2E permission/validation matrices with Z3-proved
/// total functions wired directly into Hub route guards and authorities.
///
/// Role codes:
///   0 = none, 1 = participant, 2 = member, 3 = admin, 4 = owner
///
/// Space member-creation decision codes:
///   0 = allow
///   1 = deny_owner_required       (actor != machine owner, whatever Space role)
///   2 = deny_creation_restricted  (policy is admins-only and caller is not admin/owner or acts via Agent Run)
///
/// Personal-Space creation decision codes:
///   0 = deny_agent
///   1 = noop_has_space
///   2 = create_personal
///
/// Content-revision mutation codes:
///   0 = read, 1 = append, 2 = edit, 3 = reaction, 4 = recall, 5 = hard_delete

///|
#export_name("platform_admin_access_allowed")
pub fn platform_admin_access_allowed(
  is_agent_run : Bool,
  email_in_allowlist : Bool,
  has_pinned_space : Bool,
  is_pinned_space_member : Bool,
) -> Bool where {
  proof_ensure: res => if is_agent_run {
    !res
  } else if email_in_allowlist {
    res
  } else if has_pinned_space && is_pinned_space_member {
    res
  } else {
    !res
  },
} {
  if is_agent_run {
    false
  } else if email_in_allowlist {
    true
  } else {
    has_pinned_space && is_pinned_space_member
  }
}

///|
#export_name("space_member_creation_decision")
pub fn space_member_creation_decision(
  is_machine_owner : Bool,
  role_code : Int,
  by_agent : Bool,
  policy_admins_only : Bool,
) -> Int where {
  proof_require: role_code >= 0 && role_code <= 4,
  proof_ensure: res => if !is_machine_owner {
    res == 1
  } else if !policy_admins_only {
    res == 0
  } else if by_agent {
    res == 2
  } else if role_code < 3 {
    res == 2
  } else {
    res == 0
  },
} {
  if !is_machine_owner {
    1
  } else if !policy_admins_only {
    0
  } else if by_agent {
    2
  } else if role_code < 3 {
    2
  } else {
    0
  }
}

///|
#export_name("personal_space_create_decision")
pub fn personal_space_create_decision(
  is_agent_run : Bool,
  existing_space_count : Int,
) -> Int where {
  proof_require: existing_space_count >= 0,
  proof_ensure: res => res >= 0 &&
    res <= 2 &&
    (if is_agent_run {
      res == 0
    } else if existing_space_count > 0 {
      res == 1
    } else {
      res == 2
    }),
} {
  if is_agent_run {
    0
  } else if existing_space_count > 0 {
    1
  } else {
    2
  }
}

///|
#export_name("run_attribution_identity_matches")
pub fn run_attribution_identity_matches(
  has_principal : Bool,
  agent_match : Bool,
  run_match : Bool,
  exec_key_match : Bool,
  instance_match : Bool,
) -> Bool where {
  proof_ensure: res => res ==
    (!has_principal || (agent_match && run_match && exec_key_match && instance_match)),
} {
  !has_principal || (agent_match && run_match && exec_key_match && instance_match)
}

///|
#export_name("read_through_sequence_valid")
pub fn read_through_sequence_valid(
  has_value : Bool,
  is_safe_int : Bool,
  seq : Int64,
) -> Bool where {
  proof_ensure: res => (if !has_value { res } else { res == (is_safe_int && seq >= 0L) }),
} {
  !has_value || (is_safe_int && seq >= 0L)
}

///|
#export_name("content_revision_advance")
pub fn content_revision_advance(
  prev_rev : Int64,
  mutation_kind : Int,
) -> Int64 where {
  proof_require: prev_rev >= 0L && prev_rev < 4611686018427387903L && mutation_kind >= 0 && mutation_kind <= 5,
  proof_ensure: res => res >= prev_rev &&
    (if mutation_kind <= 1 { res == prev_rev } else { res == prev_rev + 1L }),
} {
  if mutation_kind <= 1 {
    prev_rev
  } else {
    prev_rev + 1L
  }
}
