///|
/// Unified Document Work Delivery, Targeted Receipt Exclusivity, and
/// Instance-First Mention Resolution Algebras.
///
/// Formally proved via Z3 (`moon prove --deny-warn`) to structurally prevent:
///   1. Unmentioned Flow comments diverging from Flow document edits in live/resting wake scope.
///   2. Targeted live deliveries with missing or confirmed receipts falling through to duplicate
///      resting wakes or fresh agent launches (`@target?` reuse, Memory Dream, comment `@`).
///   3. Multi-instance same-name channels (`@antigravity:1`, `@antigravity:3`) wiping out
///      explicit ordinal mention highlights via bare-name conflict deletion.

///|
/// Surface codes:
///   0 = channel_append
///   1 = channel_edit
///   2 = channel_comment
///   3 = page_edit
///   4 = page_comment
///
/// Actor kind codes:
///   0 = user (human)
///   1 = agent
///   2 = system
///
/// Audience codes:
///   0 = none
///   1 = targeted_only
///   2 = all_eligible
pub(all) struct DocumentWorkDeliveryPlan {
  live_audience : Int
  resting_audience : Int
  deliver_passive_live : Bool
  persist_inbox : Bool
  dispatch_summons : Bool
  strip_excerpt : Bool
  notify_humans : Bool
}

///|
/// Single authoritative delivery-routing plan shared across Channel appends,
/// Channel edits, Flow comments, Page edits, and Page comments.
#export_name("plan_document_work_delivery")
pub fn plan_document_work_delivery(
  surface : Int,
  actor_kind : Int,
  is_crystallize : Bool,
  is_lifecycle_control : Bool,
  has_broadcast : Bool,
  has_exact_target : Bool,
  has_new_summon : Bool,
  has_explicit_source_flows : Bool,
  is_source_flow : Bool,
  cross_source_restricted : Bool,
) -> DocumentWorkDeliveryPlan where {
  proof_require: surface >= 0 &&
    surface <= 4 &&
    actor_kind >= 0 &&
    actor_kind <= 2,
  proof_ensure: res => res.live_audience >= 0 &&
    res.live_audience <= 2 &&
    res.resting_audience >= 0 &&
    res.resting_audience <= 2,
  proof_ensure: res => res.strip_excerpt == cross_source_restricted,
  proof_ensure: res => res.deliver_passive_live == (surface >= 3),
  proof_ensure: res => if actor_kind == 2 {
    !res.notify_humans
  } else if surface == 0 || surface == 2 || surface == 4 {
    res.notify_humans
  } else {
    !res.notify_humans
  },
  proof_ensure: res => if !has_new_summon || is_lifecycle_control {
    !res.dispatch_summons
  } else if actor_kind == 0 || is_crystallize {
    res.dispatch_summons
  } else {
    !res.dispatch_summons
  },
  proof_ensure: res => if surface != 2 && surface != 4 {
    !res.persist_inbox
  } else if res.live_audience > 0 || res.resting_audience > 0 {
    res.persist_inbox
  } else {
    !res.persist_inbox
  },
  proof_ensure: res => if is_lifecycle_control {
    res.live_audience == 0 && res.resting_audience == 0
  } else if is_crystallize {
    res.live_audience == (if has_exact_target { 1 } else { 0 }) &&
    res.resting_audience == (if has_exact_target { 1 } else { 0 })
  } else if has_broadcast {
    res.live_audience == 2 &&
    res.resting_audience == (if surface >= 3 && actor_kind == 1 { 0 } else { 2 })
  } else if has_exact_target {
    res.live_audience == 1 &&
    res.resting_audience == (if surface >= 3 && actor_kind == 1 { 0 } else { 1 })
  } else if has_new_summon || actor_kind == 1 {
    res.live_audience == 0 && res.resting_audience == 0
  } else if surface <= 2 {
    res.live_audience == 2 && res.resting_audience == 2
  } else if has_explicit_source_flows {
    res.live_audience == (if is_source_flow { 2 } else { 0 }) &&
    res.resting_audience == (if is_source_flow { 2 } else { 0 })
  } else {
    res.live_audience == 2 && res.resting_audience == 0
  },
} {
  let is_page = surface >= 3
  let is_comment = surface == 2 || surface == 4
  let live_audience = if is_lifecycle_control {
    0
  } else if is_crystallize {
    if has_exact_target { 1 } else { 0 }
  } else if has_broadcast {
    2
  } else if has_exact_target {
    1
  } else if has_new_summon || actor_kind == 1 {
    0
  } else if !is_page {
    2
  } else if has_explicit_source_flows {
    if is_source_flow { 2 } else { 0 }
  } else {
    2
  }
  let resting_audience = if is_lifecycle_control {
    0
  } else if is_crystallize {
    if has_exact_target { 1 } else { 0 }
  } else if is_page && actor_kind == 1 {
    0
  } else if has_broadcast {
    2
  } else if has_exact_target {
    1
  } else if has_new_summon || actor_kind == 1 {
    0
  } else if !is_page {
    2
  } else if has_explicit_source_flows {
    if is_source_flow { 2 } else { 0 }
  } else {
    0
  }
  let persist_inbox = if is_comment {
    live_audience > 0 || resting_audience > 0
  } else {
    false
  }
  let dispatch_summons = if !has_new_summon || is_lifecycle_control {
    false
  } else {
    actor_kind == 0 || is_crystallize
  }
  let notify_humans = if actor_kind == 2 {
    false
  } else {
    surface == 0 || surface == 2 || surface == 4
  }
  {
    live_audience,
    resting_audience,
    deliver_passive_live: is_page,
    persist_inbox,
    dispatch_summons,
    strip_excerpt: cross_source_restricted,
    notify_humans,
  }
}

///|
/// @formal-theorem
/// Proves that human Flow comments (`surface == 2`) and human Flow edits
/// (`surface == 1`) have identical live and resting wake audiences for all
/// mention/summon/control inputs, and that Flow comments always persist inbox
/// entries whenever any agent audience is woken.
pub fn flow_comment_edit_parity_holds(
  is_lifecycle_control : Bool,
  has_broadcast : Bool,
  has_exact_target : Bool,
  has_new_summon : Bool,
  cross_source_restricted : Bool,
) -> Bool where {
  proof_ensure: res => res == true,
} {
  let edit_plan = plan_document_work_delivery(
    1,
    0,
    false,
    is_lifecycle_control,
    has_broadcast,
    has_exact_target,
    has_new_summon,
    false,
    false,
    cross_source_restricted,
  )
  let comment_plan = plan_document_work_delivery(
    2,
    0,
    false,
    is_lifecycle_control,
    has_broadcast,
    has_exact_target,
    has_new_summon,
    false,
    false,
    cross_source_restricted,
  )
  let has_agent = comment_plan.live_audience > 0 ||
    comment_plan.resting_audience > 0
  let strip_ok = (comment_plan.strip_excerpt && cross_source_restricted) ||
    (!comment_plan.strip_excerpt && !cross_source_restricted)
  let inbox_ok = (comment_plan.persist_inbox && has_agent) ||
    (!comment_plan.persist_inbox && !has_agent)
  edit_plan.live_audience == comment_plan.live_audience &&
  edit_plan.resting_audience == comment_plan.resting_audience &&
  strip_ok &&
  inbox_ok
}

///|
/// Targeted delivery decision codes:
///   0 = delivered_live
///   1 = wake_resting
///   2 = woken_resting
///   3 = fresh_fallback
///   4 = delivery_failed
///   5 = receipt_unverified
pub(all) struct TargetedDeliveryDecision {
  status : Int
  try_resting_wake : Bool
  try_fresh_fallback : Bool
  report_delivery_failed : Bool
}

///|
/// Authoritative decision algebra for targeted Agent work delivery across
/// inline comments, `@target?` / `reuse:idle`, and Memory Dream.
/// Guarantees that:
///   - A confirmed live delivery NEVER triggers resting wake, fresh launch, or failure warning.
///   - An unverified receipt NEVER silently degrades to resting wake or fresh launch.
#export_name("decide_targeted_delivery_outcome")
pub fn decide_targeted_delivery_outcome(
  receipt_verified : Bool,
  live_confirmed : Bool,
  resting_attempted : Bool,
  resting_woken : Bool,
  allow_fresh_fallback : Bool,
) -> TargetedDeliveryDecision where {
  proof_ensure: res => res.status >= 0 && res.status <= 5,
  proof_ensure: res => !(res.try_resting_wake && res.try_fresh_fallback),
  proof_ensure: res => if !receipt_verified {
    res.status == 5 &&
    !res.try_resting_wake &&
    !res.try_fresh_fallback &&
    res.report_delivery_failed
  } else if live_confirmed {
    res.status == 0 &&
    !res.try_resting_wake &&
    !res.try_fresh_fallback &&
    !res.report_delivery_failed
  } else if !resting_attempted {
    res.status == 1 &&
    res.try_resting_wake &&
    !res.try_fresh_fallback &&
    !res.report_delivery_failed
  } else if resting_woken {
    res.status == 2 &&
    !res.try_resting_wake &&
    !res.try_fresh_fallback &&
    !res.report_delivery_failed
  } else if allow_fresh_fallback {
    res.status == 3 &&
    !res.try_resting_wake &&
    res.try_fresh_fallback &&
    !res.report_delivery_failed
  } else {
    res.status == 4 &&
    !res.try_resting_wake &&
    !res.try_fresh_fallback &&
    res.report_delivery_failed
  },
} {
  if !receipt_verified {
    {
      status: 5,
      try_resting_wake: false,
      try_fresh_fallback: false,
      report_delivery_failed: true,
    }
  } else if live_confirmed {
    {
      status: 0,
      try_resting_wake: false,
      try_fresh_fallback: false,
      report_delivery_failed: false,
    }
  } else if !resting_attempted {
    {
      status: 1,
      try_resting_wake: true,
      try_fresh_fallback: false,
      report_delivery_failed: false,
    }
  } else if resting_woken {
    {
      status: 2,
      try_resting_wake: false,
      try_fresh_fallback: false,
      report_delivery_failed: false,
    }
  } else if allow_fresh_fallback {
    {
      status: 3,
      try_resting_wake: false,
      try_fresh_fallback: true,
      report_delivery_failed: false,
    }
  } else {
    {
      status: 4,
      try_resting_wake: false,
      try_fresh_fallback: false,
      report_delivery_failed: true,
    }
  }
}

///|
/// @formal-theorem
/// Proves targeted live-delivery exclusivity and unverified-receipt safety:
/// neither a confirmed live delivery nor an unverified receipt can ever spawn
/// a duplicate resting wake or fresh fallback launch.
pub fn targeted_live_exclusivity_holds(
  resting_attempted : Bool,
  resting_woken : Bool,
  allow_fresh_fallback : Bool,
) -> Bool where {
  proof_ensure: res => res == true,
} {
  let live = decide_targeted_delivery_outcome(
    true,
    true,
    resting_attempted,
    resting_woken,
    allow_fresh_fallback,
  )
  let unverified = decide_targeted_delivery_outcome(
    false,
    false,
    resting_attempted,
    resting_woken,
    allow_fresh_fallback,
  )
  live.status == 0 &&
  !live.try_resting_wake &&
  !live.try_fresh_fallback &&
  !live.report_delivery_failed &&
  unverified.status == 5 &&
  !unverified.try_resting_wake &&
  !unverified.try_fresh_fallback &&
  unverified.report_delivery_failed
}

///|
/// Mention address resolution codes:
///   0 = plain_text
///   1 = exact_instance (`@name:ordinal` matched in instance directory)
///   2 = unique_name (unambiguous bare name in channel directory)
///   3 = message_launch (resolved by the message's own single launch)
///   4 = unresolved_capability (bare harness shout highlighted without read cursor)
pub(all) struct MentionAddressResolution {
  resolution_kind : Int
  highlight : Bool
  borrow_read_cursor : Bool
}

///|
/// Authoritative mention-resolution policy shared across Read, Edit, and Comment
/// surfaces. Resolves exact `name:ordinal` instance addresses BEFORE bare-name
/// ambiguity checks so multi-instance same-name channels never strip highlights.
#export_name("resolve_mention_address_policy")
pub fn resolve_mention_address_policy(
  is_operational : Bool,
  has_ordinal : Bool,
  exact_instance_exists : Bool,
  same_name_count : Int,
  has_message_scoped_target : Bool,
  is_bare_capability : Bool,
) -> MentionAddressResolution where {
  proof_require: same_name_count >= 0 && same_name_count <= 10000,
  proof_ensure: res => res.resolution_kind >= 0 && res.resolution_kind <= 4,
  proof_ensure: res => res.highlight == (res.resolution_kind != 0),
  proof_ensure: res => res.borrow_read_cursor ==
    (res.resolution_kind >= 1 && res.resolution_kind <= 3),
  proof_ensure: res => if !is_operational {
    res.resolution_kind == 0
  } else if has_ordinal {
    if exact_instance_exists {
      res.resolution_kind == 1
    } else if has_message_scoped_target {
      res.resolution_kind == 3
    } else if same_name_count == 1 {
      res.resolution_kind == 4
    } else {
      res.resolution_kind == 0
    }
  } else if has_message_scoped_target {
    res.resolution_kind == 3
  } else if same_name_count == 1 {
    res.resolution_kind == 2
  } else if is_bare_capability {
    res.resolution_kind == 4
  } else {
    res.resolution_kind == 0
  },
} {
  if !is_operational {
    { resolution_kind: 0, highlight: false, borrow_read_cursor: false }
  } else if has_ordinal {
    if exact_instance_exists {
      { resolution_kind: 1, highlight: true, borrow_read_cursor: true }
    } else if has_message_scoped_target {
      { resolution_kind: 3, highlight: true, borrow_read_cursor: true }
    } else if same_name_count == 1 {
      // Unknown ordinal on a known single name keeps its highlight as unresolved
      // and must NEVER borrow the sibling's read cursor.
      { resolution_kind: 4, highlight: true, borrow_read_cursor: false }
    } else {
      { resolution_kind: 0, highlight: false, borrow_read_cursor: false }
    }
  } else if has_message_scoped_target {
    { resolution_kind: 3, highlight: true, borrow_read_cursor: true }
  } else if same_name_count == 1 {
    { resolution_kind: 2, highlight: true, borrow_read_cursor: true }
  } else if is_bare_capability {
    { resolution_kind: 4, highlight: true, borrow_read_cursor: false }
  } else {
    { resolution_kind: 0, highlight: false, borrow_read_cursor: false }
  }
}

///|
/// @formal-theorem
/// Proves that an operational `@name:N` address pointing to an existing channel
/// instance ALWAYS resolves as `exact_instance` with highlight enabled regardless
/// of how many same-name instances exist (`same_name_count >= 2`), that an unknown
/// ordinal (`@name:99`) on a known single name NEVER borrows the sibling's read
/// cursor, and that unresolved bare capabilities never borrow read cursors.
pub fn ordinal_mention_conflict_immunity_holds(
  same_name_count : Int,
  has_message_scoped_target : Bool,
  is_bare_capability : Bool,
) -> Bool where {
  proof_require: same_name_count >= 2 && same_name_count <= 10000,
  proof_ensure: res => res == true,
} {
  let ordinal_res = resolve_mention_address_policy(
    true,
    true,
    true,
    same_name_count,
    has_message_scoped_target,
    is_bare_capability,
  )
  let unknown_ordinal = resolve_mention_address_policy(
    true,
    true,
    false,
    1,
    false,
    is_bare_capability,
  )
  let unresolved_cap = resolve_mention_address_policy(
    true,
    false,
    false,
    same_name_count,
    false,
    true,
  )
  ordinal_res.resolution_kind == 1 &&
  ordinal_res.highlight &&
  ordinal_res.borrow_read_cursor &&
  unknown_ordinal.resolution_kind == 4 &&
  unknown_ordinal.highlight &&
  !unknown_ordinal.borrow_read_cursor &&
  unresolved_cap.resolution_kind == 4 &&
  unresolved_cap.highlight &&
  !unresolved_cap.borrow_read_cursor
}
