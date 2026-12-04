/// Formally verified Space governance participation and Agent Run Channel-Space boundary rules.
///
/// Role codes:
///   0 = none (not a member)
///   1 = participant
///   2 = member
///   3 = admin
///   4 = owner
///
/// Governance participation decision codes:
///   0 = keep_existing_role
///   1 = grant_participant
///   2 = deny_space_not_open
///   3 = deny_github_required

///|
#export_name("space_governance_participation_decision")
pub fn space_governance_participation_decision(
  existing_role_code : Int,
  open_participation : Bool,
  has_github : Bool,
) -> Int where {
  proof_require: existing_role_code >= 0 && existing_role_code <= 4,
  proof_ensure: result => {
    if existing_role_code > 0 {
      result == 0
    } else if !open_participation {
      result == 2
    } else if !has_github {
      result == 3
    } else {
      result == 1
    }
  },
} {
  if existing_role_code > 0 {
    0
  } else if !open_participation {
    2
  } else if !has_github {
    3
  } else {
    1
  }
}

///|
#export_name("space_agent_run_channel_create_allowed")
pub fn space_agent_run_channel_create_allowed(
  has_requested_space : Bool,
  same_space : Bool,
) -> Bool where {
  proof_ensure: result => {
    result == (!has_requested_space || same_space)
  },
} {
  !has_requested_space || same_space
}

///|
#export_name("space_agent_run_channel_move_allowed")
pub fn space_agent_run_channel_move_allowed(
  is_agent_run : Bool,
  has_space_patch : Bool,
) -> Bool where {
  proof_ensure: result => {
    result == !(is_agent_run && has_space_patch)
  },
} {
  !(is_agent_run && has_space_patch)
}
