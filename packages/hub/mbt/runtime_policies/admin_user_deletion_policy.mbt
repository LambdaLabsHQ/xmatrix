///|
pub(all) struct MbtDeletionOwnedSpace {
  spaceId : String
  name : String
  members : Int
  hasPaidSubscription : Bool
  hasPendingCheckout : Bool
  isPinned : Bool
}

///|
pub(all) struct MbtDeletionSpaceImpact {
  spaceId : String
  name : String
}

///|
pub(all) struct MbtDeletionBlocker {
  kind : String
  spaceId : String?
  name : String?
  hasMembers : Bool
  members : Int
}

///|
pub(all) struct MbtDeletionPolicyInput {
  actorUserId : String
  targetUserId : String
  targetIsPlatformAdmin : Bool
  hasAuthUser : Bool
  authUserEmail : String?
  requestState : String?
  fencesCleared : Bool
  ownedSpaces : FixedArray[MbtDeletionOwnedSpace]
  memberships : FixedArray[MbtDeletionSpaceImpact]
  activeExecutions : Int
  credentialCapacityExceeded : Bool
  overflow : Bool
}

///|
pub(all) struct MbtDeletionPreview {
  userId : String
  email : String?
  eligible : Bool
  blockers : FixedArray[MbtDeletionBlocker]
  soloOwnedSpacesToClose : FixedArray[MbtDeletionSpaceImpact]
  membershipsToRemove : FixedArray[MbtDeletionSpaceImpact]
}

///|
pub(all) struct MbtDeletionBlockerFailure {
  code : String
  status : Int
  message : String
}

///|
fn simple_blocker(kind : String) -> MbtDeletionBlocker {
  { kind, spaceId: None, name: None, hasMembers: false, members: 0 }
}

///|
fn space_blocker(
  kind : String,
  space_id : String,
  name : String,
) -> MbtDeletionBlocker {
  {
    kind,
    spaceId: Some(space_id),
    name: Some(name),
    hasMembers: false,
    members: 0,
  }
}

///|
#export_name("buildAdminUserDeletionPreview")
pub fn build_admin_user_deletion_preview(
  input : MbtDeletionPolicyInput,
) -> MbtDeletionPreview {
  let blockers : Array[MbtDeletionBlocker] = []
  let solo_spaces : Array[MbtDeletionSpaceImpact] = []

  if input.targetUserId == input.actorUserId {
    blockers.push(simple_blocker("self"))
  }
  if input.targetIsPlatformAdmin {
    blockers.push(simple_blocker("platform_admin"))
  }
  match input.requestState {
    Some("committed") | Some("completed") =>
      blockers.push(simple_blocker("already_deleted"))
    Some("preparing") => blockers.push(simple_blocker("in_progress"))
    Some("blocked") =>
      if !input.fencesCleared {
        blockers.push(simple_blocker("in_progress"))
      }
    _ => ()
  }

  for i = 0; i < input.ownedSpaces.length(); i = i + 1 {
    let space = input.ownedSpaces[i]
    if space.isPinned {
      blockers.push(space_blocker("pinned_space", space.spaceId, space.name))
    } else if space.members > 1 {
      blockers.push({
        kind: "shared_owned_space",
        spaceId: Some(space.spaceId),
        name: Some(space.name),
        hasMembers: true,
        members: space.members,
      })
    } else if space.hasPaidSubscription {
      blockers.push(
        space_blocker("paid_subscription", space.spaceId, space.name),
      )
    } else if space.hasPendingCheckout {
      blockers.push(
        space_blocker("pending_checkout", space.spaceId, space.name),
      )
    } else {
      solo_spaces.push({ spaceId: space.spaceId, name: space.name })
    }
  }

  if input.activeExecutions > 0 {
    blockers.push(simple_blocker("active_execution"))
  }
  if input.credentialCapacityExceeded || input.overflow {
    blockers.push(simple_blocker("capacity"))
  }

  let email = match input.authUserEmail {
    Some(e) => if e.length() > 0 { Some(e) } else { None }
    None => None
  }

  {
    userId: input.targetUserId,
    email,
    eligible: input.hasAuthUser && blockers.length() == 0,
    blockers: FixedArray::from_array(blockers),
    soloOwnedSpacesToClose: FixedArray::from_array(solo_spaces),
    membershipsToRemove: input.memberships,
  }
}

///|
#export_name("adminUserDeletionBlockerFailure")
pub fn admin_user_deletion_blocker_failure(
  kind : String,
  spaceId : String?,
  name : String?,
) -> MbtDeletionBlockerFailure {
  match kind {
    "self" => {
      code: "admin_delete_self",
      status: 403,
      message: "You cannot delete your own account from Platform admin",
    }
    "platform_admin" => {
      code: "admin_delete_platform_admin",
      status: 403,
      message: "Platform admin accounts cannot be deleted here",
    }
    "pinned_space" => {
      code: "space_pinned",
      status: 403,
      message: "This account owns a deployment-pinned Space and cannot be deleted",
    }
    "shared_owned_space" => {
      let label = match name {
        Some(n) => n
        None =>
          match spaceId {
            Some(id) => id
            None => "Space"
          }
      }
      {
        code: "admin_delete_shared_owned_space",
        status: 409,
        message: "Cannot delete this account while it owns a shared Space (" +
        label +
        ")",
      }
    }
    "paid_subscription" => {
      let label = match name {
        Some(n) => n
        None => "the owned Space"
      }
      {
        code: "admin_delete_paid_subscription",
        status: 409,
        message: "Cancel the active paid subscription on " +
        label +
        " before deleting this account",
      }
    }
    "pending_checkout" => {
      let label = match name {
        Some(n) => n
        None => "the owned Space"
      }
      {
        code: "admin_delete_pending_checkout",
        status: 409,
        message: "Wait for the pending billing checkout on " +
        label +
        " to settle before deleting this account",
      }
    }
    "active_execution" => {
      code: "admin_delete_active_execution",
      status: 409,
      message: "Stop active Runs and pending Machine actions before deleting this account",
    }
    "capacity" => {
      code: "account_deletion_capacity",
      status: 409,
      message: "This account has too many sessions, Spaces, or credentials to delete in one admin action",
    }
    "already_deleted" => {
      code: "account_already_deleted",
      status: 409,
      message: "This account has already been deleted",
    }
    _ => {
      code: "account_deletion_in_progress",
      status: 409,
      message: "Account deletion is already in progress",
    }
  }
}
