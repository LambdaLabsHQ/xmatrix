///|
/// Formally verified device-login, setup-intent, page-publication, and
/// workspace-target policies.

///|
/// Gate for `describe` and `decline` on a waiting CLI device login request.
///
/// Proves:
/// - No code oracle: missing session, expired/declined session, and mismatched
///   `userCode` all map identically to 404.
/// - Approved sign-ins can never be described or declined (409).
/// - Only an existing, unexpired, matching-code, pending request returns 200.
#export_name("device_waiting_request_status")
pub fn device_waiting_request_status(
  session_exists : Bool,
  expired : Bool,
  code_matches : Bool,
  is_pending : Bool,
) -> Int where {
  proof_ensure: result => {
    if !session_exists {
      result == 404
    } else if expired {
      result == 404
    } else if !code_matches {
      result == 404
    } else if !is_pending {
      result == 409
    } else {
      result == 200
    }
  },
} {
  if !session_exists {
    404
  } else if expired {
    404
  } else if !code_matches {
    404
  } else if !is_pending {
    409
  } else {
    200
  }
}

///|
/// Gate for approving a CLI device login request (including setup-intent approval).
///
/// Proves:
/// - Missing session -> 404.
/// - Expired or declined session -> 410 (a declined request can never be approved).
/// - Mismatched verification code -> 403.
/// - Owner mismatch on a setup-intent approval -> 404.
/// - Already approved by another user -> 409.
/// - Otherwise -> 200.
#export_name("device_approve_gate_status")
pub fn device_approve_gate_status(
  session_exists : Bool,
  expired : Bool,
  code_matches : Bool,
  owner_matches : Bool,
  other_user_approved : Bool,
) -> Int where {
  proof_ensure: result => {
    if !session_exists {
      result == 404
    } else if expired {
      result == 410
    } else if !code_matches {
      result == 403
    } else if !owner_matches {
      result == 404
    } else if other_user_approved {
      result == 409
    } else {
      result == 200
    }
  },
} {
  if !session_exists {
    404
  } else if expired {
    410
  } else if !code_matches {
    403
  } else if !owner_matches {
    404
  } else if other_user_approved {
    409
  } else {
    200
  }
}

///|
/// Gate for attaching a terminal to a setup intent.
///
/// Proves single-terminal mutual exclusion:
/// - Unknown/expired intent -> 404 (`setup_intent_expired`).
/// - Active unexpired pending terminal already attached -> 409 (`setup_intent_busy`).
/// - Otherwise -> 200.
#export_name("setup_intent_attach_status")
pub fn setup_intent_attach_status(
  intent_exists : Bool,
  has_pending_terminal : Bool,
) -> Int where {
  proof_ensure: result => {
    if !intent_exists {
      result == 404
    } else if has_pending_terminal {
      result == 409
    } else {
      result == 200
    }
  },
} {
  if !intent_exists {
    404
  } else if has_pending_terminal {
    409
  } else {
    200
  }
}

///|
/// Derived setup-intent UI phase:
///   0 = waiting
///   1 = approval
///   2 = connecting
///   3 = connected
///
/// Proves:
/// - Before a machine reports (`!has_machine`): never `connected`; `waiting`
///   without a terminal, `approval` when pending, `connecting` once approved.
/// - After a machine reports (`has_machine`): `connected` iff its daemon is
///   registered, otherwise still `connecting`.
#export_name("setup_intent_phase_code")
pub fn setup_intent_phase_code(
  has_machine : Bool,
  daemon_found : Bool,
  has_terminal : Bool,
  terminal_approved : Bool,
) -> Int where {
  proof_ensure: result => {
    if has_machine {
      if daemon_found {
        result == 3
      } else {
        result == 2
      }
    } else if !has_terminal {
      result == 0
    } else if terminal_approved {
      result == 2
    } else {
      result == 1
    }
  },
} {
  if has_machine {
    if daemon_found {
      3
    } else {
      2
    }
  } else if !has_terminal {
    0
  } else if terminal_approved {
    2
  } else {
    1
  }
}

///|
/// Gate for publishing/unpublishing a Page.
///
/// Proves:
/// - Non-owner/non-admin -> 403 (`page_publish_admin_only`).
/// - Missing page -> 404 (`page_not_found`).
/// - Publishing a restricted page -> 409 (`page_not_publishable`).
/// - Otherwise -> 200.
#export_name("page_publish_gate_status")
pub fn page_publish_gate_status(
  is_admin_or_owner : Bool,
  page_exists : Bool,
  requested_publish : Bool,
  open_to_every_member : Bool,
) -> Int where {
  proof_ensure: result => {
    if !is_admin_or_owner {
      result == 403
    } else if !page_exists {
      result == 404
    } else if requested_publish {
      if open_to_every_member {
        result == 200
      } else {
        result == 409
      }
    } else {
      result == 200
    }
  },
} {
  if !is_admin_or_owner {
    403
  } else if !page_exists {
    404
  } else if requested_publish {
    if open_to_every_member {
      200
    } else {
      409
    }
  } else {
    200
  }
}

///|
/// Workspace launch-target filter: an xMatrix-owned directory (e.g. Run
/// worktree, mirror, or repo pool) is never permitted as a Workspace or
/// launch target.
#export_name("workspace_launch_target_allowed")
pub fn workspace_launch_target_allowed(
  is_xmatrix_owned_dir : Bool,
) -> Bool where {
  proof_ensure: result => {
    if is_xmatrix_owned_dir {
      !result
    } else {
      result
    }
  },
} {
  !is_xmatrix_owned_dir
}
