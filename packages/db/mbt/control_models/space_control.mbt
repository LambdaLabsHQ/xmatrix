///|
pub(all) struct SpacePageLimitResult {
  ok : Bool
  limit : Int
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct SpaceMutationPolicyDecision {
  decision : String
  expected_version : Double
  next_version : Double
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct SpaceRestoreDecision {
  decision : String
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct MemberCreationPolicyDecision {
  ok : Bool
  expected_version : Double
  next_version : Double
  agent_creation : String
  automation_creation : String
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct SpaceMemberMutationDecision {
  ok : Bool
  needs_admin : Bool
  needs_seat_admission : Bool
  expected_version : Double
  entity_version : Double
  change_kind : String
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct ChannelAccessMutationDecision {
  ok : Bool
  expected_version : Double
  entity_version : Double
  change_kind : String
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct AcceptSpaceInviteDecision {
  decision : String
  next_status : String
  next_use_count : Double
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct JoinOpenSpaceDecision {
  decision : String
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct ChannelMetadataPatchResult {
  ok : Bool
  next_name : String
  metadata_json : String
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct TransferProposalReplayDecision {
  ok : Bool
  reused : Bool
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct MembershipRoutePayload {
  ok : Bool
  role : String
  membership_version : Double
  route_version : Double
  state : String
  updated_at : String
}

///|
#export_name("validateSpacePageLimit")
pub fn validate_space_page_limit(
  has_value : Bool,
  value : Double,
  max_page : Int,
) -> SpacePageLimitResult {
  let limit = if has_value { value } else { 100.0 }
  if !is_safe_int(limit) || limit < 1.0 {
    return {
      ok: false,
      limit: 0,
      error_code: Some("invalid_request"),
      error_status: 400,
      error_message: Some("limit is invalid"),
    }
  }
  let capped = if limit.to_int() > max_page { max_page } else { limit.to_int() }
  {
    ok: true,
    limit: capped,
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("validateSpaceExpectedVersion")
pub fn validate_space_expected_version(
  has_value : Bool,
  value : Double,
  minimum : Int,
) -> ControlGateResult {
  if has_value && (!is_safe_int(value) || value < minimum.to_double()) {
    return gate_err("invalid_command", 400, "expectedVersion is invalid")
  }
  gate_ok()
}

///|
#export_name("computeChannelNameStorageKey")
pub fn compute_channel_name_storage_key(
  portable_name : String,
  channel_id : String,
) -> String {
  let id_len = channel_id.length()
  let suffix = if id_len > 299 {
    slice_str(channel_id, id_len - 299, id_len)
  } else {
    channel_id
  }
  if suffix.length() == 299 {
    return suffix
  }
  let prefix_cap = 298 - suffix.length()
  let prefix = slice_str(portable_name, 0, prefix_cap)
  "\{prefix}\u{001f}\{suffix}"
}

///|
#export_name("validateSpaceInviteLimits")
pub fn validate_space_invite_limits(
  has_expires : Bool,
  expires_in_hours : Double,
  has_max_uses : Bool,
  max_uses : Double,
) -> ControlGateResult {
  let bad_expires = has_expires &&
    (!is_safe_int(expires_in_hours) || expires_in_hours < 1.0 || expires_in_hours > 720.0)
  let bad_uses = has_max_uses &&
    (!is_safe_int(max_uses) || max_uses < 1.0 || max_uses > 10000.0)
  if bad_expires || bad_uses {
    return gate_err("invalid_invite", 400, "invite limits are invalid")
  }
  gate_ok()
}

///|
#export_name("validateMetadataHistoryBounds")
pub fn validate_metadata_history_bounds(
  has_before : Bool,
  before_rev : Double,
  has_rev : Bool,
  rev : Double,
  limit : Double,
) -> ControlGateResult {
  if (has_before && has_rev) ||
     !is_safe_int(limit) || limit < 1.0 || limit > 100.0 ||
     (has_before && (!is_safe_int(before_rev) || before_rev < 0.0)) ||
     (has_rev && (!is_safe_int(rev) || rev < 0.0)) {
    return gate_err("invalid_command", 400, "Invalid metadata history bounds")
  }
  gate_ok()
}

///|
#export_name("normalizeSpaceFlowLimit")
pub fn normalize_space_flow_limit(
  has_limit : Bool,
  limit : Double,
  default_val : Int,
  max_val : Int,
) -> Int {
  if !has_limit || !is_finite(limit) {
    return default_val
  }
  let t = limit.trunc().to_int()
  let v = if t == 0 { default_val } else { t }
  if v < 1 { 1 } else if v > max_val { max_val } else { v }
}

///|
#export_name("decideSpaceMutationPolicy")
pub fn decide_space_mutation_policy(
  kind : String,
  has_expected_version : Bool,
  expected_version_input : Double,
  current_version : Double,
  actor_role : String?,
  has_closure : Bool,
  closure_mode : String?,
  current_owner_id : String,
  actor_user_id : String,
  has_other_members : Bool,
  scheduled_state : String?,
  scheduled_owner_id : String?,
) -> SpaceMutationPolicyDecision {
  let err_d = fn(code : String, status : Int, msg : String) -> SpaceMutationPolicyDecision {
    {
      decision: "error",
      expected_version: 0.0,
      next_version: 0.0,
      error_code: Some(code),
      error_status: status,
      error_message: Some(msg),
    }
  }
  if has_closure {
    if current_owner_id != actor_user_id {
      return err_d("forbidden", 403, "Space owner required")
    }
    if closure_mode == Some("admin_solo") && has_other_members {
      return err_d(
        "admin_delete_shared_owned_space",
        409,
        "Cannot close a Space that has other members during admin account deletion",
      )
    }
  }
  if kind == "space_delete" &&
     scheduled_state == Some("scheduled") &&
     scheduled_owner_id == Some(actor_user_id) {
    return {
      decision: "return_scheduled_reuse",
      expected_version: current_version,
      next_version: current_version,
      error_code: None,
      error_status: 200,
      error_message: None,
    }
  }
  let expected_version = if has_expected_version { expected_version_input } else { current_version }
  if current_version != expected_version {
    return err_d("conflict", 409, "Space version conflict")
  }
  let role_ok = if kind == "space_delete" {
    actor_role == Some("owner")
  } else {
    actor_role == Some("owner") || actor_role == Some("admin")
  }
  if !role_ok {
    return err_d(
      "forbidden",
      403,
      if kind == "space_delete" { "Space owner required" } else { "Space admin required" },
    )
  }
  {
    decision: "proceed",
    expected_version,
    next_version: expected_version + 1.0,
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("collectSortedUniqueIds")
pub fn collect_sorted_unique_ids(
  owner_id : String,
  member_ids : FixedArray[String],
) -> FixedArray[String] {
  let seen : Map[String, Bool] = Map([])
  let out : Array[String] = []
  seen[owner_id] = true
  out.push(owner_id)
  for i = 0; i < member_ids.length(); i = i + 1 {
    let id = member_ids[i]
    if !seen.contains(id) {
      seen[id] = true
      out.push(id)
    }
  }
  FixedArray::from_array(sort_strings_lex(out))
}

///|
#export_name("decideSpaceRestorePolicy")
pub fn decide_space_restore_policy(
  has_deletion : Bool,
  deletion_owner_id : String?,
  deletion_state : String?,
  actor_user_id : String,
  required_user_ids : FixedArray[String],
  prefetched_user_ids : FixedArray[String],
  deleted_account_ids : FixedArray[String],
) -> SpaceRestoreDecision {
  if !has_deletion || deletion_owner_id != Some(actor_user_id) {
    return {
      decision: "error",
      error_code: Some("not_found"),
      error_status: 404,
      error_message: Some("Space not found"),
    }
  }
  if deletion_state != Some("scheduled") {
    return {
      decision: "error",
      error_code: Some("space_purge_started"),
      error_status: 409,
      error_message: Some("Space deletion has already started"),
    }
  }
  let mut same = required_user_ids.length() == prefetched_user_ids.length()
  if same {
    for i = 0; i < required_user_ids.length(); i = i + 1 {
      if required_user_ids[i] != prefetched_user_ids[i] {
        same = false
        break
      }
    }
  }
  if !same {
    return {
      decision: "refresh_accounts",
      error_code: None,
      error_status: 200,
      error_message: None,
    }
  }
  if fixed_contains_str(deleted_account_ids, actor_user_id) {
    return {
      decision: "error",
      error_code: Some("forbidden"),
      error_status: 403,
      error_message: Some("Deleted accounts cannot restore Spaces"),
    }
  }
  {
    decision: "proceed",
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("mergeSpaceDeletionsJson")
pub fn merge_space_deletions_json(per_shard_json : String) -> String {
  let shards = match parse_json_arr(per_shard_json) {
    Some(a) => a
    None => return "[]"
  }
  let seen : Map[String, Bool] = Map([])
  let combined : Array[(String, Json)] = []
  for i = 0; i < shards.length(); i = i + 1 {
    match shards[i] {
      Array(list) =>
        for j = 0; j < list.length(); j = j + 1 {
          let item = list[j]
          let (id, purge_after) = match item {
            Object(o) => (
              match json_get_str(o, "spaceId") { Some(s) => s; None => "" },
              match json_get_str(o, "purgeAfter") { Some(s) => s; None => "" },
            )
            _ => ("", "")
          }
          if id.length() > 0 && seen.contains(id) {
            continue
          }
          if id.length() > 0 {
            seen[id] = true
          }
          combined.push((purge_after, item))
        }
      _ => ()
    }
  }
  combined.sort_by(fn(a, b) { str_compare_lex(a.0, b.0) })
  let out : Array[Json] = []
  for i = 0; i < combined.length(); i = i + 1 {
    out.push(combined[i].1)
  }
  Json::array(out).stringify()
}

///|
#export_name("decideMemberCreationPolicy")
pub fn decide_member_creation_policy(
  agent_input : String?,
  auto_input : String?,
  has_expected : Bool,
  expected_input : Double,
  has_current : Bool,
  current_agent : String?,
  current_auto : String?,
  current_version : Double,
) -> MemberCreationPolicyDecision {
  let err_d = fn(code : String, status : Int, msg : String) -> MemberCreationPolicyDecision {
    {
      ok: false,
      expected_version: 0.0,
      next_version: 0.0,
      agent_creation: "",
      automation_creation: "",
      error_code: Some(code),
      error_status: status,
      error_message: Some(msg),
    }
  }
  let expected_version = if has_expected {
    expected_input
  } else if has_current {
    current_version
  } else {
    0.0
  }
  if (!has_current && expected_version != 0.0) ||
     (has_current && current_version != expected_version) {
    return err_d("conflict", 409, "Member creation policy version conflict")
  }
  let cur_agent = match current_agent { Some(s) => s; None => "members" }
  let cur_auto = match current_auto { Some(s) => s; None => "members" }
  let next_agent = match agent_input { Some(s) => s; None => cur_agent }
  let next_auto = match auto_input { Some(s) => s; None => cur_auto }
  if has_current && next_agent == cur_agent && next_auto == cur_auto {
    return err_d("conflict", 409, "Member creation policy does not change")
  }
  {
    ok: true,
    expected_version,
    next_version: expected_version + 1.0,
    agent_creation: next_agent,
    automation_creation: next_auto,
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("decideSpaceMemberMutation")
pub fn decide_space_member_mutation(
  kind : String,
  actor_user_id : String,
  target_user_id : String,
  has_expected : Bool,
  expected_input : Double,
  has_current : Bool,
  current_role : String?,
  current_version : Double,
  reads_only_current : Bool,
  reads_only_next : Bool,
) -> SpaceMemberMutationDecision {
  let err_d = fn(code : String, status : Int, msg : String) -> SpaceMemberMutationDecision {
    {
      ok: false,
      needs_admin: false,
      needs_seat_admission: false,
      expected_version: 0.0,
      entity_version: 0.0,
      change_kind: "",
      error_code: Some(code),
      error_status: status,
      error_message: Some(msg),
    }
  }
  let needs_admin = kind != "space_member_remove" || actor_user_id != target_user_id
  let expected_version = if has_expected {
    expected_input
  } else if has_current {
    current_version
  } else {
    0.0
  }
  if current_role == Some("owner") {
    return err_d("forbidden", 403, "owner membership cannot be changed")
  }
  if kind == "space_member_put" {
    if (!has_current && expected_version != 0.0) ||
       (has_current && current_version != expected_version) {
      return err_d("conflict", 409, "membership version conflict")
    }
    let was_billable = has_current && !reads_only_current
    let will_be_billable = !reads_only_next
    return {
      ok: true,
      needs_admin,
      needs_seat_admission: !was_billable && will_be_billable,
      expected_version,
      entity_version: expected_version + 1.0,
      change_kind: if has_current { "entitlement_changed" } else { "granted" },
      error_code: None,
      error_status: 200,
      error_message: None,
    }
  }
  if !has_current {
    return err_d("not_found", 404, "membership not found")
  }
  if current_version != expected_version {
    return err_d("conflict", 409, "membership version conflict")
  }
  {
    ok: true,
    needs_admin,
    needs_seat_admission: false,
    expected_version,
    entity_version: expected_version + 1.0,
    change_kind: "revoked",
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("decideChannelAccessMutation")
pub fn decide_channel_access_mutation(
  kind : String,
  actor_user_id : String,
  subject_kind : String,
  subject_id : String,
  has_channel : Bool,
  channel_mode : String?,
  actor_role : String?,
  has_subject : Bool,
  has_grant : Bool,
  grant_version : Double,
  has_expected : Bool,
  expected_input : Double,
) -> ChannelAccessMutationDecision {
  let err_d = fn(code : String, status : Int, msg : String) -> ChannelAccessMutationDecision {
    {
      ok: false,
      expected_version: 0.0,
      entity_version: 0.0,
      change_kind: "",
      error_code: Some(code),
      error_status: status,
      error_message: Some(msg),
    }
  }
  if !has_channel {
    return err_d("not_found", 404, "channel not found")
  }
  let self_remove = kind == "channel_access_remove" &&
    subject_kind == "user" &&
    subject_id == actor_user_id
  let role_ok = match actor_role {
    None => false
    Some(r) => self_remove || r == "owner" || r == "admin"
  }
  if !role_ok {
    return err_d(
      "forbidden",
      403,
      if self_remove { "space membership required" } else { "Space admin required" },
    )
  }
  if channel_mode != Some("closed") {
    return err_d("conflict", 409, "ACL mutations require a closed channel")
  }
  if !has_subject {
    return err_d(
      "not_found",
      404,
      if subject_kind == "user" { "subject is not a Space member" } else { "Agent not found in Space" },
    )
  }
  let expected_version = if has_expected {
    expected_input
  } else if has_grant {
    grant_version
  } else {
    0.0
  }
  if kind == "channel_access_put" {
    if (!has_grant && expected_version != 0.0) ||
       (has_grant && grant_version != expected_version) {
      return err_d("conflict", 409, "grant version conflict")
    }
    return {
      ok: true,
      expected_version,
      entity_version: expected_version + 1.0,
      change_kind: "granted",
      error_code: None,
      error_status: 200,
      error_message: None,
    }
  }
  if !has_grant {
    return err_d("not_found", 404, "grant not found")
  }
  if grant_version != expected_version {
    return err_d("conflict", 409, "grant version conflict")
  }
  {
    ok: true,
    expected_version,
    entity_version: expected_version + 1.0,
    change_kind: "revoked",
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("decideAcceptSpaceInvite")
pub fn decide_accept_space_invite(
  invite_status : String,
  has_expires_at : Bool,
  expires_at_ms : Double,
  now_ms : Double,
  has_max_uses : Bool,
  max_uses : Double,
  use_count : Double,
  accepted_by_user_id : String?,
  actor_user_id : String,
  requires_approval : Bool,
  has_member : Bool,
  has_profile_fields : Bool,
) -> AcceptSpaceInviteDecision {
  let err_d = fn(code : String, status : Int, msg : String) -> AcceptSpaceInviteDecision {
    {
      decision: "error",
      next_status: "",
      next_use_count: use_count,
      error_code: Some(code),
      error_status: status,
      error_message: Some(msg),
    }
  }
  if has_expires_at && expires_at_ms <= now_ms {
    return err_d("invite_expired", 410, "This invite link has expired")
  }
  if invite_status == "expired" {
    return err_d("invite_expired", 410, "This invite link is no longer active")
  }
  if (has_max_uses && use_count >= max_uses) ||
     (!has_max_uses && invite_status != "active" && accepted_by_user_id != Some(actor_user_id)) {
    return err_d("invite_exhausted", 410, "This invite link has been used up")
  }
  if requires_approval && !has_member {
    return {
      decision: "join_request",
      next_status: invite_status,
      next_use_count: use_count,
      error_code: None,
      error_status: 200,
      error_message: None,
    }
  }
  let next_use_count = use_count + 1.0
  let exhausted = has_max_uses && next_use_count >= max_uses
  let next_status = if exhausted { "accepted" } else { "active" }
  let decision = if !has_member {
    "join_member"
  } else if has_profile_fields {
    "update_profile"
  } else {
    "noop_member"
  }
  {
    decision,
    next_status,
    next_use_count,
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("decideJoinOpenSpace")
pub fn decide_join_open_space(
  has_space : Bool,
  deletion_pending : Bool,
  join_policy : String?,
  has_existing_member : Bool,
) -> JoinOpenSpaceDecision {
  if !has_space || deletion_pending {
    return {
      decision: "error",
      error_code: Some("space_not_found"),
      error_status: 404,
      error_message: Some("Space not found"),
    }
  }
  if join_policy != Some("open") && join_policy != Some("approval") {
    return {
      decision: "error",
      error_code: Some("space_not_joinable"),
      error_status: 403,
      error_message: Some("This Space is invite-only"),
    }
  }
  if has_existing_member {
    return {
      decision: "already_member",
      error_code: None,
      error_status: 200,
      error_message: None,
    }
  }
  {
    decision: if join_policy == Some("approval") { "approval_request" } else { "direct_join" },
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("decideChannelConfigurePreflight")
pub fn decide_channel_configure_preflight(
  has_root : Bool,
  root_mode : String?,
  root_version : Double,
  has_expected_version : Bool,
  expected_version_input : Double,
  actor_role : String?,
  has_summary_author : Bool,
  has_transfer : Bool,
  has_mode : Bool,
  has_topic : Bool,
  has_space_id : Bool,
  has_restore_rev : Bool,
  restore_rev : Double,
  has_name : Bool,
  automatic_name : Bool,
  has_summary : Bool,
  has_expected_rev : Bool,
  expected_rev : Double,
  current_metadata_rev : Double,
) -> ControlGateResult {
  if !has_root || root_mode == Some("deleted") {
    return gate_err("not_found", 404, "channel not found")
  }
  let expected_version = if has_expected_version { expected_version_input } else { root_version }
  if root_version != expected_version {
    return gate_err("conflict", 409, "channel version conflict")
  }
  let admitted = match actor_role {
    Some("owner") | Some("admin") => true
    Some(_) => has_summary_author
    None => false
  }
  if !admitted && !has_transfer {
    return gate_err("forbidden", 403, "Space admin required")
  }
  if has_summary_author && (has_mode || has_topic || has_space_id || has_restore_rev || (has_name && !automatic_name)) {
    return gate_err(
      "channel_about_scope_invalid",
      403,
      "About may only update its summary and automatic name",
    )
  }
  if has_expected_rev && current_metadata_rev != expected_rev {
    return gate_err("metadata_revision_conflict", 409, "Channel metadata revision conflict")
  }
  if has_restore_rev {
    if !is_safe_int(restore_rev) || restore_rev < 0.0 || !has_expected_rev ||
       has_name || has_summary || has_space_id || has_summary_author {
      return gate_err(
        "invalid_command",
        400,
        "Restore requires restoreRevision and expectedRevision only",
      )
    }
  }
  gate_ok()
}

///|
#export_name("applyChannelMetadataPatchJson")
pub fn apply_channel_metadata_patch_json(
  root_name : String,
  root_metadata_json : String,
  patch_json : String,
  restored_row_json : String?,
  at : String,
) -> ChannelMetadataPatchResult {
  let metadata : Map[String, Json] = match parse_json_obj(root_metadata_json) {
    Some(o) => o
    None => Map([])
  }
  let patch = match parse_json_obj(patch_json) {
    Some(o) => o
    None => Map([])
  }
  let mut next_name = match json_get_str(patch, "name") {
    Some(n) => n
    None => root_name
  }
  match restored_row_json {
    Some(raw) =>
      match parse_json_obj(raw) {
        Some(restored) => {
          match json_get_str(restored, "name") {
            Some(n) => next_name = n
            None => ()
          }
          match restored.get("summary") {
            Some(Null) | None => metadata.remove("summary")
            Some(v) => metadata["summary"] = v
          }
          if json_get_bool(restored, "auto_name") {
            metadata["autoName"] = Json::boolean(true)
          } else {
            metadata.remove("autoName")
          }
          metadata.remove("autoNameSettled")
          match restored.get("summary_source_json") {
            Some(Null) | None => metadata.remove("summarySource")
            Some(v) => metadata["summarySource"] = v
          }
        }
        None => ()
      }
    None => ()
  }
  if json_has_non_null(patch, "name") {
    let automatic = json_get_bool(patch, "automaticName")
    if automatic && !json_get_bool(metadata, "autoName") {
      return {
        ok: false,
        next_name: "",
        metadata_json: "",
        error_code: Some("channel_named_by_person"),
        error_status: 409,
        error_message: Some("Someone named this conversation"),
      }
    }
    if !automatic {
      metadata.remove("autoName")
      metadata.remove("autoNameSettled")
    }
  }
  if json_get_bool(patch, "settleAutomaticName") && json_get_bool(metadata, "autoName") {
    metadata["autoNameSettled"] = Json::boolean(true)
  }
  match patch.get("topic") {
    None => ()
    Some(Null) => metadata.remove("topic")
    Some(String(s)) => metadata["topic"] = Json::string(trim_js(s))
    Some(_) => ()
  }
  match patch.get("summary") {
    None => ()
    Some(Null) => {
      metadata.remove("summary")
      metadata.remove("summarySource")
    }
    Some(String(s)) => {
      metadata["summary"] = Json::string(trim_js(s))
      metadata.remove("summarySource")
      match json_get_obj(patch, "summaryAuthor") {
        Some(author) => {
          let agent_name = match json_get_str(author, "agentName") { Some(a) => a; None => "" }
          let src : Map[String, Json] = Map([
            ("author", Json::object(Map([
              ("kind", Json::string("task")),
              ("agentName", Json::string(agent_name)),
            ]))),
            ("generatedAt", Json::string(at)),
          ])
          match json_get_num(author, "throughSequence") {
            Some(seq) if seq > 0.0 => src["throughSequence"] = Json::number(seq)
            _ => ()
          }
          match json_get_num(author, "throughContentRevision") {
            Some(rev) if is_safe_int(rev) && rev >= 0.0 =>
              src["throughContentRevision"] = Json::number(rev)
            _ => ()
          }
          metadata["summarySource"] = Json::object(src)
        }
        None => ()
      }
    }
    Some(_) => ()
  }
  if json_get_bool(patch, "deleteSpaceFlowSubscription") {
    metadata.remove("spaceFlowSubscription")
  }
  {
    ok: true,
    next_name,
    metadata_json: Json::object(metadata).stringify(),
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("verifyMoveTreeSnapshot")
pub fn verify_move_tree_snapshot(
  actual_ids : FixedArray[String],
  actual_versions : FixedArray[Double],
  expected_ids : FixedArray[String],
  expected_versions : FixedArray[Double],
) -> Bool {
  if actual_ids.length() != expected_ids.length() ||
     actual_ids.length() != actual_versions.length() ||
     expected_ids.length() != expected_versions.length() {
    return false
  }
  let a : Array[(String, Double)] = []
  let e : Array[(String, Double)] = []
  for i = 0; i < actual_ids.length(); i = i + 1 {
    a.push((actual_ids[i], actual_versions[i]))
    e.push((expected_ids[i], expected_versions[i]))
  }
  a.sort_by(fn(x, y) { str_compare_lex(x.0, y.0) })
  e.sort_by(fn(x, y) { str_compare_lex(x.0, y.0) })
  for i = 0; i < a.length(); i = i + 1 {
    if a[i].0 != e[i].0 || a[i].1 != e[i].1 {
      return false
    }
  }
  true
}

///|
#export_name("decideTransferProposalReplay")
pub fn decide_transfer_proposal_replay(
  has_existing : Bool,
  existing_channel_id : String?,
  existing_target_space_id : String?,
  existing_has_parent : Bool,
  existing_created_by_id : String?,
  existing_created_by_kind : String?,
  channel_id : String,
  target_space_id : String,
  principal_kind : String,
  principal_id : String,
) -> TransferProposalReplayDecision {
  if !has_existing {
    return {
      ok: true,
      reused: false,
      error_code: None,
      error_status: 200,
      error_message: None,
    }
  }
  if existing_channel_id != Some(channel_id) ||
     existing_target_space_id != Some(target_space_id) ||
     existing_has_parent ||
     existing_created_by_id != Some(principal_id) ||
     existing_created_by_kind != Some(principal_kind) {
    return {
      ok: false,
      reused: false,
      error_code: Some("transfer_id_conflict"),
      error_status: 409,
      error_message: Some("Proposal id belongs to a different request"),
    }
  }
  {
    ok: true,
    reused: true,
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("decideMembershipRoutePayload")
pub fn decide_membership_route_payload(
  has_source : Bool,
  commit_sequence : Double,
  head_updated_at : String?,
  role : String?,
  has_membership_version : Bool,
  membership_version : Double,
  membership_updated_at : String?,
) -> MembershipRoutePayload {
  if !has_source {
    return {
      ok: false,
      role: "",
      membership_version: 0.0,
      route_version: 0.0,
      state: "",
      updated_at: "",
    }
  }
  let active = match role { Some(_) => has_membership_version; None => false }
  {
    ok: true,
    role: if active { match role { Some(r) => r; None => "viewer" } } else { "viewer" },
    membership_version: if active { membership_version } else { commit_sequence },
    route_version: commit_sequence,
    state: if active { "active" } else { "deleted" },
    updated_at: if active {
      match membership_updated_at { Some(s) => s; None => "" }
    } else {
      match head_updated_at { Some(s) => s; None => "" }
    },
  }
}

///|
#export_name("buildArchiveStopTargetsJson")
pub fn build_archive_stop_targets_json(live_rows_json : String) -> String {
  let rows = match parse_json_arr(live_rows_json) {
    Some(a) => a
    None => return "[]"
  }
  let out : Array[Json] = []
  for i = 0; i < rows.length(); i = i + 1 {
    match rows[i] {
      Object(live) => {
        let meta = match json_get_obj(live, "metadata_json") { Some(m) => m; None => Map([]) }
        let machine_id = match json_get_str(meta, "machineId") { Some(s) => s; None => "" }
        if machine_id.length() == 0 {
          continue
        }
        let host_id = match json_get_str(meta, "hostId") { Some(s) => s; None => "" }
        let inst_id = match json_get_str(live, "instance_id") { Some(s) => s; None => "" }
        let target : Map[String, Json] = Map([
          ("instanceId", Json::string(inst_id)),
          ("runId", Json::string(match json_get_str(live, "run_id") { Some(s) => s; None => "" })),
          ("agentId", Json::string(inst_id)),
          ("ownerUserId", Json::string(match json_get_str(live, "owner_user_id") { Some(s) => s; None => "" })),
          ("machineOwnerUserId", Json::string(match json_get_str(live, "machine_owner_user_id") { Some(s) => s; None => "" })),
          ("machineId", Json::string(machine_id)),
          ("hostId", Json::string(host_id)),
        ])
        match json_get_str(meta, "executionKey") {
          Some(ek) => target["executionKey"] = Json::string(ek)
          None => ()
        }
        out.push(Json::object(target))
      }
      _ => ()
    }
  }
  Json::array(out).stringify()
}

///|
#export_name("serializeSpaceJson")
pub fn serialize_space_json(
  row_json : String,
  members_json : String,
  agent_creation_policy : String?,
  automation_creation_policy : String?,
  has_pending_count : Bool,
  pending_count : Double,
) -> String {
  let row = match parse_json_obj(row_json) {
    Some(o) => o
    None => return "{}"
  }
  let members_arr = match parse_json_arr(members_json) {
    Some(a) => a
    None => []
  }
  let out_members : Array[Json] = []
  for i = 0; i < members_arr.length(); i = i + 1 {
    match members_arr[i] {
      Object(m) => {
        let entry : Map[String, Json] = Map([
          ("userId", Json::string(match json_get_str(m, "user_id") { Some(s) => s; None => "" })),
          ("role", Json::string(match json_get_str(m, "role") { Some(s) => s; None => "" })),
          ("joinedAt", Json::string(match json_get_str(m, "joined_at") { Some(s) => s; None => "" })),
        ])
        match json_get_str(m, "email") {
          Some(s) if s.length() > 0 => entry["email"] = Json::string(s)
          _ => ()
        }
        let name_val = match json_get_str(m, "profile_name") {
          Some(s) if s.length() > 0 => Some(s)
          _ =>
            match json_get_str(m, "display_name") {
              Some(s) if s.length() > 0 => Some(s)
              _ => None
            }
        }
        match name_val {
          Some(n) => entry["name"] = Json::string(n)
          None => ()
        }
        match json_get_str(m, "profile_avatar_url") {
          Some(s) if s.length() > 0 => entry["avatarUrl"] = Json::string(s)
          _ => ()
        }
        match json_get_str(m, "profile_handle") {
          Some(s) if s.length() > 0 => entry["handle"] = Json::string(s)
          _ => ()
        }
        match json_get_str(m, "profile_bio") {
          Some(s) if s.length() > 0 => entry["bio"] = Json::string(s)
          _ => ()
        }
        match json_get_str(m, "profile_time_zone") {
          Some(s) if s.length() > 0 => entry["timeZone"] = Json::string(s)
          _ => ()
        }
        match json_get_num(m, "profile_version") {
          Some(n) if is_finite(n) => entry["profileVersion"] = Json::number(n)
          _ => ()
        }
        out_members.push(Json::object(entry))
      }
      _ => ()
    }
  }
  let perms : Map[String, Json] = Map([
    ("agentCreation", Json::string(if agent_creation_policy == Some("admins") { "admins" } else { "members" })),
    ("automationCreation", Json::string(if automation_creation_policy == Some("admins") { "admins" } else { "members" })),
  ])
  let out : Map[String, Json] = Map([
    ("id", Json::string(match json_get_str(row, "space_id") { Some(s) => s; None => "" })),
    ("ownerId", Json::string(match json_get_str(row, "owner_user_id") { Some(s) => s; None => "" })),
    ("name", Json::string(match json_get_str(row, "name") { Some(s) => s; None => "" })),
    ("members", Json::array(out_members)),
    ("memberPermissions", Json::object(perms)),
    ("createdAt", Json::string(match json_get_str(row, "created_at") { Some(s) => s; None => "" })),
    ("updatedAt", Json::string(match json_get_str(row, "updated_at") { Some(s) => s; None => "" })),
  ])
  if has_pending_count {
    out["pendingJoinRequestCount"] = Json::number(pending_count)
  }
  match json_get_obj(row, "metadata_json") {
    Some(meta) => out["metadata"] = Json::object(meta)
    None => ()
  }
  Json::object(out).stringify()
}

///|
#export_name("partitionChannelPublicRoutesJson")
pub fn partition_channel_public_routes_json(rows_json : String) -> String {
  let rows = match parse_json_arr(rows_json) {
    Some(a) => a
    None => return "{}"
  }
  let targets_by_space : Map[String, Array[Json]] = Map([])
  let unpublished_by_space : Map[String, Array[Json]] = Map([])
  let published_by_space : Map[String, Array[Json]] = Map([])
  for i = 0; i < rows.length(); i = i + 1 {
    match rows[i] {
      Object(row) => {
        let space_id = match json_get_str(row, "space_id") { Some(s) => s; None => "" }
        let channel_id = match json_get_str(row, "channel_id") { Some(s) => s; None => "" }
        let mode = match json_get_str(row, "mode") { Some(s) => s; None => "" }
        let public_id = json_get_str(row, "public_id")
        let published_at = json_get_str(row, "published_at")
        let target_list = match targets_by_space.get(space_id) {
          Some(l) => l
          None => {
            let l : Array[Json] = []
            targets_by_space[space_id] = l
            l
          }
        }
        target_list.push(Json::object(Map([
          ("targetId", Json::string(channel_id)),
          ("publicId", match public_id { Some(p) => Json::string(p); None => Json::null() }),
        ])))
        if mode != "open" || published_at == None {
          let unpub = match unpublished_by_space.get(space_id) {
            Some(l) => l
            None => {
              let l : Array[Json] = []
              unpublished_by_space[space_id] = l
              l
            }
          }
          unpub.push(Json::string(channel_id))
        } else {
          match (public_id, published_at) {
            (Some(pid), Some(pat)) if pid.length() > 0 => {
              let pub_list = match published_by_space.get(space_id) {
                Some(l) => l
                None => {
                  let l : Array[Json] = []
                  published_by_space[space_id] = l
                  l
                }
              }
              let updated_at = match json_get_str(row, "updated_at") {
                Some(u) if u.length() > 0 => u
                _ => pat
              }
              let entry : Map[String, Json] = Map([
                ("kind", Json::string("channel")),
                ("targetId", Json::string(channel_id)),
                ("publicId", Json::string(pid)),
                ("canonicalSegment", match row.get("canonical_segment") { Some(v) => v; None => Json::null() }),
                ("publishedAt", Json::string(pat)),
                ("contentUpdatedAt", Json::string(updated_at)),
              ])
              pub_list.push(Json::object(entry))
            }
            _ => ()
          }
        }
      }
      _ => ()
    }
  }
  let to_json_map = fn(src : Map[String, Array[Json]]) -> Json {
    let m : Map[String, Json] = Map([])
    for k, v in src {
      m[k] = Json::array(v)
    }
    Json::object(m)
  }
  Json::object(Map([
    ("targetsBySpace", to_json_map(targets_by_space)),
    ("unpublishedBySpace", to_json_map(unpublished_by_space)),
    ("publishedBySpace", to_json_map(published_by_space)),
  ])).stringify()
}

///|
#export_name("extractDeletedChannelVersionsJson")
pub fn extract_deleted_channel_versions_json(
  deleted_ids : FixedArray[String],
  projection_mutations_json : String,
  fallback_version : Double,
) -> String {
  let versions : Map[String, Double] = Map([])
  match parse_json_arr(projection_mutations_json) {
    Some(arr) =>
      for i = 0; i < arr.length(); i = i + 1 {
        match arr[i] {
          Object(m) =>
            match (json_get_str(m, "entityId"), json_get_num(m, "entityVersion")) {
              (Some(eid), Some(ver)) if is_safe_int(ver) => versions[eid] = ver
              _ => ()
            }
          _ => ()
        }
      }
    None => ()
  }
  let out : Array[Json] = []
  for i = 0; i < deleted_ids.length(); i = i + 1 {
    let id = deleted_ids[i]
    let ver = match versions.get(id) { Some(v) => v; None => fallback_version }
    out.push(Json::object(Map([
      ("channelId", Json::string(id)),
      ("entityVersion", Json::number(ver)),
    ])))
  }
  Json::array(out).stringify()
}

///|
pub(all) struct SerializeChannelResult {
  ok : Bool
  json : String
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
#export_name("serializeChannelJson")
pub fn serialize_channel_json(
  identity_json : String,
  metadata_json : String?,
  created_by_json : String?,
  mode : String,
  visibility_scope_id : String,
  history_head_sequence : Double,
  content_revision : Double,
  visible_human_ids : FixedArray[String],
  member_presence_json : String,
  created_at_iso : String,
  updated_at_iso : String,
) -> SerializeChannelResult {
  if !is_safe_int(content_revision) || content_revision < 0.0 {
    return {
      ok: false,
      json: "",
      error_code: Some("channel_content_revision_invalid"),
      error_status: 503,
      error_message: Some("Channel content revision is invalid"),
    }
  }
  let out : Map[String, Json] = match parse_json_obj(identity_json) {
    Some(o) => o
    None => Map([])
  }
  out["messageCount"] = Json::number(history_head_sequence)
  out["historyHeadSequence"] = Json::number(history_head_sequence)
  out["contentAuthority"] = Json::object(Map([
    ("protocolVersion", Json::number(1.0)),
    ("contentRevision", Json::number(content_revision)),
  ]))
  out["projectionCacheScopeId"] = Json::string(visibility_scope_id)
  match metadata_json {
    Some(raw) =>
      match parse_json_obj(raw) {
        Some(m) => out["metadata"] = Json::object(m)
        None => ()
      }
    None => ()
  }
  if mode == "closed" {
    let prefixed : Array[String] = []
    for i = 0; i < visible_human_ids.length(); i = i + 1 {
      prefixed.push("user:\{visible_human_ids[i]}")
    }
    let sorted = sort_strings_lex(prefixed)
    let arr : Array[Json] = []
    for i = 0; i < sorted.length(); i = i + 1 {
      arr.push(Json::string(sorted[i]))
    }
    out["visibleHumanMemberIds"] = Json::array(arr)
  }
  let presence = match parse_json_obj(member_presence_json) {
    Some(o) => o
    None => Map([])
  }
  out["memberPresence"] = Json::object(presence)
  out["memberReadSequences"] = Json::object(Map([]))
  match created_by_json {
    Some(raw) =>
      match parse_json_obj(raw) {
        Some(cb) => out["createdBy"] = Json::object(cb)
        None => ()
      }
    None => ()
  }
  out["createdAt"] = Json::string(created_at_iso)
  out["updatedAt"] = Json::string(updated_at_iso)
  {
    ok: true,
    json: Json::object(out).stringify(),
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
pub(all) struct CreateChannelChecksDecision {
  ok : Bool
  metadata_json : String
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
#export_name("decideCreateChannelChecks")
pub fn decide_create_channel_checks(
  has_check : Bool,
  has_space : Bool,
  channel_exists : Bool,
  role : String?,
  requested_metadata_json : String?,
  principal_id : String,
) -> CreateChannelChecksDecision {
  let err_d = fn(code : String, status : Int, msg : String) -> CreateChannelChecksDecision {
    { ok: false, metadata_json: "", error_code: Some(code), error_status: status, error_message: Some(msg) }
  }
  if !has_check {
    return err_d("forbidden", 403, "only a Space member may create a channel")
  }
  if !has_space {
    return err_d("space_not_found", 404, "Space not found")
  }
  if channel_exists {
    return err_d("channel_exists", 409, "channel id already exists")
  }
  let meta : Map[String, Json] = match requested_metadata_json {
    Some(raw) => match parse_json_obj(raw) { Some(o) => o; None => Map([]) }
    None => Map([])
  }
  meta.remove("intakeOf")
  meta["xmatrixCreatedByUserId"] = Json::string(principal_id)
  if role == Some("participant") {
    meta["intakeOf"] = Json::string(principal_id)
  }
  {
    ok: true,
    metadata_json: Json::object(meta).stringify(),
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("decideCrossSpaceTransferGate")
pub fn decide_cross_space_transfer_gate(
  has_proposal : Bool,
  proposal_status : String?,
  proposal_channel_id : String?,
  proposal_space_id : String?,
  proposal_target_space_id : String?,
  has_outbound : Bool,
  has_inbound : Bool,
  channel_id : String,
  root_space_id : String,
  target_space_id : String,
  actor_is_snapshot_admin : Bool,
  has_move_tree : Bool,
  move_tree_len : Int,
) -> ControlGateResult {
  if !has_proposal || proposal_status != Some("pending") ||
     proposal_channel_id != Some(channel_id) ||
     proposal_space_id != Some(root_space_id) ||
     proposal_target_space_id != Some(target_space_id) ||
     !has_outbound || !has_inbound {
    return gate_err("transfer_confirmation_required", 403, "Both human confirmations are required")
  }
  if !actor_is_snapshot_admin {
    return gate_err("transfer_admin_required", 403, "Current Space admin required")
  }
  if has_move_tree && (move_tree_len == 0 || move_tree_len > 10000) {
    return gate_err("invalid_command", 400, "cross-Space Channel move requires a bounded exact tree snapshot")
  }
  gate_ok()
}

///|
#export_name("projectJoinRequestsPageJson")
pub fn project_join_requests_page_json(
  rows_json : String,
  space_id : String,
  limit : Int,
) -> String {
  let rows = match parse_json_arr(rows_json) { Some(a) => a; None => [] }
  let pending : Array[Map[String, Json]] = []
  for i = 0; i < rows.length(); i = i + 1 {
    match rows[i] {
      Object(r) if json_has_non_null(r, "join_request_id") => pending.push(r)
      _ => ()
    }
  }
  let take = if pending.length() < limit { pending.length() } else { limit }
  let items : Array[Json] = []
  let mut last_id = ""
  for i = 0; i < take; i = i + 1 {
    let r = pending[i]
    let jid = match json_get_str(r, "join_request_id") { Some(s) => s; None => "" }
    last_id = jid
    let entry : Map[String, Json] = Map([
      ("id", Json::string(jid)),
      ("spaceId", Json::string(space_id)),
      ("userId", Json::string(match json_get_str(r, "user_id") { Some(s) => s; None => "" })),
      ("role", Json::string(match json_get_str(r, "role") { Some(s) => s; None => "" })),
      ("requestedAt", Json::string(match json_get_str(r, "requested_at") { Some(s) => s; None => "" })),
    ])
    match json_get_str(r, "email") {
      Some(s) if s.length() > 0 => entry["email"] = Json::string(s)
      _ => ()
    }
    match json_get_str(r, "display_name") {
      Some(s) if s.length() > 0 => entry["name"] = Json::string(s)
      _ => ()
    }
    match json_get_str(r, "avatar_url") {
      Some(s) if s.length() > 0 => entry["avatarUrl"] = Json::string(s)
      _ => ()
    }
    items.push(Json::object(entry))
  }
  let out : Map[String, Json] = Map([
    ("cursor", if pending.length() > limit { Json::string(last_id) } else { Json::null() }),
    ("joinRequests", Json::array(items)),
  ])
  Json::object(out).stringify()
}

///|
#export_name("projectSpaceFlowsJson")
pub fn project_space_flows_json(
  rows_json : String,
  include_null_summary : Bool,
) -> String {
  let rows = match parse_json_arr(rows_json) { Some(a) => a; None => [] }
  let out : Array[Json] = []
  for i = 0; i < rows.length(); i = i + 1 {
    match rows[i] {
      Object(r) => {
        let summary = match json_get_obj(r, "metadata_json") {
          Some(m) => json_get_nonempty_trimmed(m, "summary")
          None => None
        }
        let item : Map[String, Json] = Map([
          ("channelId", Json::string(match json_get_str(r, "channel_id") { Some(s) => s; None => "" })),
          ("name", Json::string(match json_get_str(r, "name") { Some(s) => s; None => "" })),
          ("updatedAt", Json::string(match json_get_str(r, "updated_at") { Some(s) => s; None => "" })),
        ])
        match summary {
          Some(s) => item["summary"] = Json::string(s)
          None => if include_null_summary { item["summary"] = Json::null() }
        }
        out.push(Json::object(item))
      }
      _ => ()
    }
  }
  Json::array(out).stringify()
}


