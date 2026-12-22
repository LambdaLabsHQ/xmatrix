///|
pub(all) struct ExposureWideningResult {
  widens : Bool
  reason : String?
}

///|
pub(all) struct ExposureProfileResult {
  level : String
  is_restricted : Bool
  is_published : Bool
  has_guests : Bool
  grantee_keys : FixedArray[String]
}

///|
pub(all) struct PageRestrictionChainResult {
  found : Bool
  open_chain : FixedArray[String]
  nearest_restricted_id : String?
}

///|
pub(all) struct BlockActorDecision {
  ok : Bool
  actor_kind : String
  actor_id : String
  label : String?
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct TransferAccessDecision {
  ok : Bool
  noop : Bool
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct EditBlockPolicyDecision {
  ok : Bool
  mode : String
  error_code : String?
  error_status : Int
  error_message : String?
  detail_json : String?
}

///|
pub(all) struct ContainerPositionDecision {
  ok : Bool
  position : String
  parent_block_id : String?
  local_sequence : Double
  target_kind : String?
  target_block_id : String?
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
#export_name("validateBlockBoundedText")
pub fn validate_block_bounded_text(value : String, max_len : Int) -> String? {
  let trimmed = trim_js(value)
  if trimmed.length() == 0 || value.length() > max_len {
    None
  } else {
    Some(trimmed)
  }
}

///|
#export_name("normalizeBlockRole")
pub fn normalize_block_role(
  has_role : Bool,
  role : String?,
  container_kind : String,
) -> String? {
  if !has_role {
    return Some(if container_kind == "page" { "body" } else { "stream" })
  }
  match role {
    Some("body") => Some("body")
    Some("stream") => Some("stream")
    Some("pinned") => Some("pinned")
    _ => None
  }
}

///|
#export_name("normalizeBlockContainerKind")
pub fn normalize_block_container_kind(value : String?) -> String {
  match value {
    Some("page") => "page"
    _ => "channel"
  }
}

///|
#export_name("normalizeUnifiedBlockKind")
pub fn normalize_unified_block_kind(
  value : String?,
  container_kind : String,
) -> String {
  match value {
    Some("prose") => "prose"
    Some("heading") => "heading"
    Some("turn") => "turn"
    Some("fact") => "fact"
    Some("ask") => "ask"
    Some("command") => "command"
    Some("program") => "program"
    _ => if container_kind == "page" { "prose" } else { "turn" }
  }
}

///|
#export_name("normalizeBlockAuthorKind")
pub fn normalize_block_author_kind(value : String?) -> String {
  match value {
    Some("agent") => "agent"
    Some("app") => "app"
    Some("system") => "system"
    _ => "user"
  }
}

///|
#export_name("normalizeBlockHeadingSlug")
pub fn normalize_block_heading_slug(value : String?) -> String? {
  match value {
    Some(raw) => {
      let t = trim_js(raw)
      if t.length() == 0 {
        None
      } else {
        Some(slice_str(t, 0, 200))
      }
    }
    None => None
  }
}

///|
#export_name("extractBlockBodyText")
pub fn extract_block_body_text(
  head_revision_body : String?,
  preview_body : String?,
  preview_body_preview : String?,
) -> String {
  match head_revision_body {
    Some(body) => body
    None =>
      match preview_body {
        Some(body) => body
        None =>
          match preview_body_preview {
            Some(preview) => preview
            None => ""
          }
      }
  }
}

///|
#export_name("decideBlockActorRef")
pub fn decide_block_actor_ref(
  principal_kind : String,
  principal_id : String?,
  principal_label : String?,
) -> BlockActorDecision {
  if principal_kind != "user" && principal_kind != "agent" {
    return {
      ok: false,
      actor_kind: "",
      actor_id: "",
      label: None,
      error_code: Some("forbidden"),
      error_status: 403,
      error_message: Some("Authenticated user or agent required"),
    }
  }
  let id = match principal_id {
    Some(s) => s
    None => ""
  }
  let label = match principal_label {
    Some(s) if s.length() > 0 => Some(slice_str(s, 0, 200))
    _ => None
  }
  {
    ok: true,
    actor_kind: principal_kind,
    actor_id: id,
    label,
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("clampBlockQueryLimit")
pub fn clamp_block_query_limit(
  has_limit : Bool,
  limit : Double,
  default_limit : Int,
  max_limit : Int,
) -> Int {
  let raw = if has_limit && is_finite(limit) {
    limit.trunc().to_int()
  } else {
    default_limit
  }
  if raw < 1 {
    1
  } else if raw > max_limit {
    max_limit
  } else {
    raw
  }
}

///|
#export_name("parseBlockSearchTerms")
pub fn parse_block_search_terms(
  query : String,
  max_terms : Int,
) -> FixedArray[String] {
  let lower = ascii_to_lower(trim_js(query))
  let len = lower.length()
  let out : Array[String] = []
  let mut i = 0
  while i < len && out.length() < max_terms {
    while i < len && is_js_ws(lower.code_unit_at(i).to_int()) {
      i = i + 1
    }
    let start = i
    while i < len && !is_js_ws(lower.code_unit_at(i).to_int()) {
      i = i + 1
    }
    if i > start {
      out.push(slice_str(lower, start, i))
    }
  }
  FixedArray::from_array(out)
}



///|
#export_name("filterBlockSearchIndices")
pub fn filter_block_search_indices(
  bodies : FixedArray[String],
  terms : FixedArray[String],
  limit : Int,
) -> FixedArray[Int] {
  let out : Array[Int] = []
  for i = 0; i < bodies.length() && out.length() < limit; i = i + 1 {
    let hay = ascii_to_lower(bodies[i])
    let mut matched = true
    for j = 0; j < terms.length(); j = j + 1 {
      if !str_contains(hay, terms[j]) {
        matched = false
        break
      }
    }
    if matched {
      out.push(i)
    }
  }
  FixedArray::from_array(out)
}



///|
fn exposure_level_rank(level : String) -> Int {
  match level {
    "restricted" => 0
    "open" => 1
    "guest_shared" => 2
    "public" => 3
    _ => 3
  }
}

///|
#export_name("evaluateTransferExposureWidening")
pub fn evaluate_transfer_exposure_widening(
  from_level : String,
  from_kind : String,
  to_level : String,
  to_kind : String,
  to_published : Bool,
  to_has_guests : Bool,
  from_grantees : FixedArray[String],
  to_grantees : FixedArray[String],
) -> ExposureWideningResult {
  if exposure_level_rank(to_level) > exposure_level_rank(from_level) {
    return { widens: true, reason: Some("\{from_level}_to_\{to_level}") }
  }
  if from_level == "restricted" && to_level == "restricted" {
    if from_kind != to_kind {
      return {
        widens: true,
        reason: Some("restricted_cross_kind_model_change"),
      }
    }
    if to_published || to_has_guests {
      return {
        widens: true,
        reason: Some("restricted_to_external_audience"),
      }
    }
    let from_set : Map[String, Bool] = Map([])
    for i = 0; i < from_grantees.length(); i = i + 1 {
      from_set[from_grantees[i]] = true
    }
    for i = 0; i < to_grantees.length(); i = i + 1 {
      if !from_set.contains(to_grantees[i]) {
        return {
          widens: true,
          reason: Some("restricted_grantee_set_widened"),
        }
      }
    }
    return { widens: false, reason: None }
  }
  if from_level == "guest_shared" && to_level == "guest_shared" {
    let from_guests : Map[String, Bool] = Map([])
    for i = 0; i < from_grantees.length(); i = i + 1 {
      from_guests[from_grantees[i]] = true
    }
    for i = 0; i < to_grantees.length(); i = i + 1 {
      if !from_guests.contains(to_grantees[i]) {
        return { widens: true, reason: Some("guest_audience_widened") }
      }
    }
  }
  { widens: false, reason: None }
}

///|
#export_name("classifyPageExposureProfile")
pub fn classify_page_exposure_profile(
  is_open : Bool,
  is_published : Bool,
  has_nearest_restricted : Bool,
  grant_keys : FixedArray[String],
  guest_emails : FixedArray[String],
) -> ExposureProfileResult {
  let has_guests = guest_emails.length() > 0
  if !is_open && has_nearest_restricted {
    let keys : Array[String] = []
    for i = 0; i < grant_keys.length(); i = i + 1 {
      keys.push(grant_keys[i])
    }
    for i = 0; i < guest_emails.length(); i = i + 1 {
      keys.push("guest:\{guest_emails[i]}")
    }
    return {
      level: "restricted",
      is_restricted: true,
      is_published: false,
      has_guests,
      grantee_keys: FixedArray::from_array(keys),
    }
  }
  let guests : Array[String] = []
  for i = 0; i < guest_emails.length(); i = i + 1 {
    guests.push("guest:\{guest_emails[i]}")
  }
  let level = if is_published {
    "public"
  } else if has_guests {
    "guest_shared"
  } else {
    "open"
  }
  {
    level,
    is_restricted: false,
    is_published,
    has_guests,
    grantee_keys: FixedArray::from_array(guests),
  }
}

///|
#export_name("resolvePageRestrictionChain")
pub fn resolve_page_restriction_chain(
  page_ids : FixedArray[String],
  parent_page_ids : FixedArray[String],
  access_modes : FixedArray[String],
  target_page_id : String,
) -> PageRestrictionChainResult {
  let idx_by_id : Map[String, Int] = Map([])
  for i = 0; i < page_ids.length(); i = i + 1 {
    idx_by_id[page_ids[i]] = i
  }
  if !idx_by_id.contains(target_page_id) {
    return {
      found: false,
      open_chain: FixedArray::from_array([]),
      nearest_restricted_id: None,
    }
  }
  let chain : Array[String] = []
  let mut nearest : String? = None
  let mut cur : String? = Some(target_page_id)
  let mut depth = 0
  while depth <= 64 {
    match cur {
      None => break
      Some(pid) =>
        match idx_by_id.get(pid) {
          None => break
          Some(idx) => {
            chain.push(pid)
            if access_modes[idx] == "restricted" {
              nearest = Some(pid)
              break
            }
            let parent = parent_page_ids[idx]
            cur = if parent.length() > 0 { Some(parent) } else { None }
          }
        }
    }
    depth = depth + 1
  }
  {
    found: true,
    open_chain: FixedArray::from_array(chain),
    nearest_restricted_id: nearest,
  }
}

///|
#export_name("decidePlaceBlockPolicy")
pub fn decide_place_block_policy(
  home_can_read : Bool,
  target_can_read : Bool,
  target_can_write : Bool,
  is_same_as_home : Bool,
  already_active : Bool,
  active_count : Int,
  max_cross_placements : Int,
) -> ControlGateResult {
  if !home_can_read {
    return gate_err("block_not_found", 404, "Block not found")
  }
  if !target_can_read {
    return gate_err("container_not_found", 404, "Target container not found")
  }
  if !target_can_write {
    return gate_err(
      "container_write_forbidden",
      403,
      "Write permission on target container is required",
    )
  }
  if !is_same_as_home && !already_active && active_count >= max_cross_placements {
    let detail : Map[String, Json] = Map([
      ("limit", Json::number(max_cross_placements.to_double())),
    ])
    return gate_err(
      "block_placement_limit_exceeded",
      409,
      "A block can be placed in at most \{max_cross_placements} non-home containers",
      detail_json=Some(Json::object(detail).stringify()),
    )
  }
  gate_ok()
}

///|
#export_name("decideTransferHomeAccess")
pub fn decide_transfer_home_access(
  old_can_read : Bool,
  old_can_write : Bool,
  new_can_read : Bool,
  new_can_write : Bool,
  is_same_container : Bool,
) -> TransferAccessDecision {
  if !old_can_read {
    return {
      ok: false,
      noop: false,
      error_code: Some("block_not_found"),
      error_status: 404,
      error_message: Some("Block not found"),
    }
  }
  if !old_can_write {
    return {
      ok: false,
      noop: false,
      error_code: Some("home_write_forbidden"),
      error_status: 403,
      error_message: Some("Write permission on current home container is required"),
    }
  }
  if !new_can_read {
    return {
      ok: false,
      noop: false,
      error_code: Some("container_not_found"),
      error_status: 404,
      error_message: Some("Target home container not found"),
    }
  }
  if !new_can_write {
    return {
      ok: false,
      noop: false,
      error_code: Some("target_write_forbidden"),
      error_status: 403,
      error_message: Some("Write permission on target home container is required"),
    }
  }
  {
    ok: true,
    noop: is_same_container,
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("decideTransferHomeWideningAndCap")
pub fn decide_transfer_home_widening_and_cap(
  widens : Bool,
  reason : String?,
  from_level : String,
  to_level : String,
  old_is_admin : Bool,
  confirmed : Bool,
  keep_in_old_home : Bool,
  active_count : Int,
  old_has_row : Bool,
  max_cross_placements : Int,
) -> ControlGateResult {
  if widens {
    let detail : Map[String, Json] = Map([
      ("widensExposure", Json::boolean(true)),
      ("reason", match reason { Some(r) => Json::string(r); None => Json::null() }),
      ("fromLevel", Json::string(from_level)),
      ("toLevel", Json::string(to_level)),
    ])
    let detail_str = Some(Json::object(detail).stringify())
    if !old_is_admin {
      return gate_err(
        "transfer_home_admin_required",
        403,
        "Transferring this block to a wider-access container requires confirmation by a home container admin",
        detail_json=detail_str,
      )
    }
    if !confirmed {
      return gate_err(
        "transfer_home_confirmation_required",
        409,
        "Transferring this block widens its access surface; pass confirmExposureWidening: true to confirm",
        detail_json=detail_str,
      )
    }
  }
  if keep_in_old_home {
    let projected = active_count + (if old_has_row { 0 } else { 1 })
    if projected > max_cross_placements {
      let detail : Map[String, Json] = Map([
        ("limit", Json::number(max_cross_placements.to_double())),
      ])
      return gate_err(
        "block_placement_limit_exceeded",
        409,
        "Transferring home while keeping old placement exceeds the \{max_cross_placements}-placement cap",
        detail_json=Some(Json::object(detail).stringify()),
      )
    }
  }
  gate_ok()
}

///|
#export_name("decideEditBlockContentPolicy")
pub fn decide_edit_block_content_policy(
  view_can_read : Bool,
  home_can_read : Bool,
  is_home_container : Bool,
  is_placed_in_view : Bool,
  home_can_write : Bool,
  home_container_id : String,
  home_container_kind : String,
  block_kind : String,
  author_kind : String,
  author_id : String,
  actor_kind : String,
  actor_id : String,
  has_expected_version : Bool,
  expected_version : Double,
  current_version : Double,
  principal_kind : String,
  agent_suggest_only : Bool,
) -> EditBlockPolicyDecision {
  if !view_can_read {
    return {
      ok: false,
      mode: "",
      error_code: Some("container_not_found"),
      error_status: 404,
      error_message: Some("Container not found"),
      detail_json: None,
    }
  }
  if !home_can_read {
    return {
      ok: false,
      mode: "",
      error_code: Some("block_not_found"),
      error_status: 404,
      error_message: Some("Block not found"),
      detail_json: None,
    }
  }
  if !is_home_container && !is_placed_in_view {
    return {
      ok: false,
      mode: "",
      error_code: Some("block_placement_not_found"),
      error_status: 404,
      error_message: Some("Block is not placed in this container"),
      detail_json: None,
    }
  }
  if !home_can_write {
    let detail : Map[String, Json] = Map([
      ("homeContainerId", Json::string(home_container_id)),
      ("homeContainerKind", Json::string(home_container_kind)),
    ])
    return {
      ok: false,
      mode: "",
      error_code: Some("block_home_write_forbidden"),
      error_status: 403,
      error_message: Some("Block content is read-only in this container; write permission on home container is required"),
      detail_json: Some(Json::object(detail).stringify()),
    }
  }
  if block_kind == "turn" && (author_kind != actor_kind || author_id != actor_id) {
    return {
      ok: false,
      mode: "",
      error_code: Some("block_turn_author_only"),
      error_status: 403,
      error_message: Some("Only the original author may edit a dialogue turn block"),
      detail_json: None,
    }
  }
  if has_expected_version && expected_version != current_version {
    let detail : Map[String, Json] = Map([
      ("currentVersion", Json::number(current_version)),
    ])
    return {
      ok: false,
      mode: "",
      error_code: Some("block_version_conflict"),
      error_status: 409,
      error_message: Some("Block version changed since you read it"),
      detail_json: Some(Json::object(detail).stringify()),
    }
  }
  let mode = if principal_kind == "agent" && home_container_kind == "page" && agent_suggest_only {
    "suggestion"
  } else {
    "edit"
  }
  {
    ok: true,
    mode,
    error_code: None,
    error_status: 200,
    error_message: None,
    detail_json: None,
  }
}

///|
#export_name("decideContainerPosition")
pub fn decide_container_position(
  after_block_id : String?,
  under_block_id : String?,
  local_sequence : Double,
  max_pos : String?,
  tail_pos : String,
  target_found : Bool,
  target_pos : String?,
  target_parent_id : String?,
  target_block_id_row : String?,
  between_pos : String?,
) -> ContainerPositionDecision {
  match (after_block_id, under_block_id) {
    (Some(_), Some(_)) =>
      return {
        ok: false,
        position: "",
        parent_block_id: None,
        local_sequence,
        target_kind: None,
        target_block_id: None,
        error_code: Some("invalid_request"),
        error_status: 400,
        error_message: Some("Specify at most one of afterBlockId or underBlockId"),
      }
    (None, None) => {
      let position = match max_pos {
        Some(mp) if str_compare_lex(mp, tail_pos) >= 0 => "\{mp}.5"
        _ => tail_pos
      }
      return {
        ok: true,
        position,
        parent_block_id: None,
        local_sequence,
        target_kind: None,
        target_block_id: None,
        error_code: None,
        error_status: 200,
        error_message: None,
      }
    }
    _ => ()
  }
  let mode = match under_block_id {
    Some(_) => "under"
    None => "after"
  }
  let target_id = match under_block_id {
    Some(id) => id
    None =>
      match after_block_id {
        Some(id) => id
        None => ""
      }
  }
  if !target_found {
    return {
      ok: false,
      position: "",
      parent_block_id: None,
      local_sequence,
      target_kind: None,
      target_block_id: None,
      error_code: Some("invalid_position_target"),
      error_status: 400,
      error_message: Some("Position target block is not active in container"),
    }
  }
  let tpos = match target_pos {
    Some(p) => p
    None => ""
  }
  let parent_block_id = if mode == "under" {
    match target_parent_id {
      Some(p) => Some(p)
      None => target_block_id_row
    }
  } else {
    target_parent_id
  }
  let position = match between_pos {
    Some(bp) => bp
    None =>
      if str_compare_lex(tail_pos, tpos) > 0 {
        tail_pos
      } else {
        "\{tpos}.5"
      }
  }
  {
    ok: true,
    position,
    parent_block_id,
    local_sequence,
    target_kind: Some(mode),
    target_block_id: Some(target_id),
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
fn can_edit_placed_block_content(
  home_can_write : Bool,
  block_kind : String,
  principal_kind : String,
  principal_id : String?,
  author_kind : String,
  author_id : String,
) -> Bool {
  if !home_can_write {
    return false
  }
  if block_kind != "turn" {
    return true
  }
  match principal_id {
    Some(pid) =>
      (principal_kind == "user" || principal_kind == "agent") &&
      author_kind == principal_kind &&
      author_id == pid
    None => false
  }
}

///|
#export_name("intersectUserIds")
pub fn intersect_user_ids(
  left : FixedArray[String],
  right : FixedArray[String],
) -> FixedArray[String] {
  let right_set : Map[String, Bool] = Map([])
  for i = 0; i < right.length(); i = i + 1 {
    right_set[right[i]] = true
  }
  let out : Array[String] = []
  for i = 0; i < left.length(); i = i + 1 {
    if right_set.contains(left[i]) {
      out.push(left[i])
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("projectPlacementRowJson")
pub fn project_placement_row_json(
  row_json : String,
  placed_at_iso : String,
  updated_at_iso : String,
  removed_at_iso : String?,
) -> String {
  let row = match parse_json_obj(row_json) {
    Some(o) => o
    None => return "{}"
  }
  let out : Map[String, Json] = Map([
    ("spaceId", Json::string(match json_get_str(row, "space_id") { Some(s) => s; None => "" })),
    ("containerId", Json::string(match json_get_str(row, "container_id") { Some(s) => s; None => "" })),
    ("containerKind", Json::string(normalize_block_container_kind(json_get_str(row, "container_kind")))),
    ("blockId", Json::string(match json_get_str(row, "block_id") { Some(s) => s; None => "" })),
    ("homeContainerId", Json::string(match json_get_str(row, "home_container_id") { Some(s) => s; None => "" })),
    ("position", Json::string(match json_get_str(row, "position") { Some(s) => s; None => "" })),
    ("parentBlockId", match json_get_str(row, "parent_block_id") { Some(s) => Json::string(s); None => Json::null() }),
    ("role", Json::string(match json_get_str(row, "role") { Some(s) => s; None => "stream" })),
    ("localSequence", Json::number(match json_get_num(row, "local_sequence") { Some(n) => n; None => 0.0 })),
    ("headingSlug", match json_get_str(row, "heading_slug") { Some(s) => Json::string(s); None => Json::null() }),
    ("placedAt", Json::string(placed_at_iso)),
    ("updatedAt", Json::string(updated_at_iso)),
    ("removedAt", match removed_at_iso { Some(s) => Json::string(s); None => Json::null() }),
  ])
  Json::object(out).stringify()
}

///|
#export_name("projectEventRowJson")
pub fn project_event_row_json(
  row_json : String,
  occurred_at_iso : String,
) -> String {
  let row = match parse_json_obj(row_json) {
    Some(o) => o
    None => return "{}"
  }
  let str_or_null = fn(k : String) -> Json {
    match json_get_str(row, k) { Some(s) => Json::string(s); None => Json::null() }
  }
  let out : Map[String, Json] = Map([
    ("spaceId", Json::string(match json_get_str(row, "space_id") { Some(s) => s; None => "" })),
    ("eventId", Json::string(match json_get_str(row, "event_id") { Some(s) => s; None => "" })),
    ("containerId", Json::string(match json_get_str(row, "container_id") { Some(s) => s; None => "" })),
    ("containerKind", Json::string(normalize_block_container_kind(json_get_str(row, "container_kind")))),
    ("blockId", Json::string(match json_get_str(row, "block_id") { Some(s) => s; None => "" })),
    ("eventKind", Json::string(match json_get_str(row, "event_kind") { Some(s) => s; None => "" })),
    ("actorKind", Json::string(match json_get_str(row, "actor_kind") { Some(s) => s; None => "" })),
    ("actorId", Json::string(match json_get_str(row, "actor_id") { Some(s) => s; None => "" })),
    ("fromPosition", str_or_null("from_position")),
    ("fromParentBlockId", str_or_null("from_parent_block_id")),
    ("toPosition", str_or_null("to_position")),
    ("toParentBlockId", str_or_null("to_parent_block_id")),
    ("targetKind", str_or_null("target_kind")),
    ("targetBlockId", str_or_null("target_block_id")),
    ("revertedEventId", str_or_null("reverted_event_id")),
    ("movedChildren", match json_get_arr(row, "moved_children_json") { Some(a) => Json::array(a); None => Json::null() }),
    ("occurredAt", Json::string(occurred_at_iso)),
  ])
  Json::object(out).stringify()
}

///|
#export_name("projectAuthorizedBlocksJson")
pub fn project_authorized_blocks_json(
  rows_json : String,
  container_can_write : Bool,
  home_access_json : String,
  principal_kind : String,
  principal_id : String?,
) -> String {
  let rows = match parse_json_arr(rows_json) { Some(a) => a; None => return "[]" }
  let access_map = match parse_json_obj(home_access_json) { Some(o) => o; None => Map([]) }
  let out : Array[Json] = []
  for i = 0; i < rows.length(); i = i + 1 {
    match rows[i] {
      Object(row) => {
        let home_id = match json_get_str(row, "home_container_id") { Some(s) => s; None => "" }
        let ha = match json_get_obj(access_map, home_id) { Some(o) => o; None => continue }
        if !json_get_bool(ha, "canRead") {
          continue
        }
        let home_kind_raw = match json_get_str(row, "block_container_kind") {
          Some(s) => Some(s)
          None => json_get_str(ha, "containerKind")
        }
        let home_kind = normalize_block_container_kind(home_kind_raw)
        let block_kind = normalize_unified_block_kind(json_get_str(row, "block_kind"), home_kind)
        let author_kind_raw = match json_get_str(row, "author_kind") { Some(s) => s; None => "" }
        let author_id = match json_get_str(row, "author_id") { Some(s) => s; None => "" }
        let container_id = match json_get_str(row, "container_id") { Some(s) => s; None => "" }
        let preview = json_get_obj(row, "preview_json")
        let body = extract_block_body_text(
          json_get_str(row, "head_revision_body"),
          match preview { Some(p) => json_get_str(p, "body"); None => None },
          match preview { Some(p) => json_get_str(p, "bodyPreview"); None => None },
        )
        let str_or_null = fn(k : String) -> Json {
          match json_get_str(row, k) { Some(s) => Json::string(s); None => Json::null() }
        }
        let view : Map[String, Json] = Map([
          ("blockId", Json::string(match json_get_str(row, "block_id") { Some(s) => s; None => "" })),
          ("containerId", Json::string(container_id)),
          ("containerKind", Json::string(normalize_block_container_kind(json_get_str(row, "container_kind")))),
          ("homeContainerId", Json::string(home_id)),
          ("homeContainerKind", Json::string(home_kind)),
          ("isExternalPlacement", Json::boolean(home_id != container_id)),
          ("blockKind", Json::string(block_kind)),
          ("entityVersion", Json::number(match json_get_num(row, "entity_version") { Some(n) => n; None => 0.0 })),
          ("contentHash", Json::string(match json_get_str(row, "content_hash") { Some(s) => s; None => "" })),
          ("body", Json::string(body)),
          ("payloadBundleBase64", str_or_null("payload_bundle_base64")),
          ("authorKind", Json::string(normalize_block_author_kind(Some(author_kind_raw)))),
          ("authorId", Json::string(author_id)),
          ("position", Json::string(match json_get_str(row, "position") { Some(s) => s; None => "" })),
          ("parentBlockId", str_or_null("parent_block_id")),
          ("role", Json::string(match json_get_str(row, "role") { Some(s) => s; None => "stream" })),
          ("localSequence", Json::number(match json_get_num(row, "local_sequence") { Some(n) => n; None => 0.0 })),
          ("headingSlug", str_or_null("heading_slug")),
          ("placedAt", Json::string(match json_get_str(row, "placed_at") { Some(s) => s; None => "" })),
          ("updatedAt", Json::string(match json_get_str(row, "updated_at") { Some(s) => s; None => "" })),
          ("editedAt", str_or_null("edited_at")),
          ("recalledAt", str_or_null("recalled_at")),
          ("canEditContent", Json::boolean(can_edit_placed_block_content(json_get_bool(ha, "canWrite"), block_kind, principal_kind, principal_id, author_kind_raw, author_id))),
          ("canMoveOrUnplace", Json::boolean(container_can_write)),
        ])
        out.push(Json::object(view))
      }
      _ => ()
    }
  }
  Json::array(out).stringify()
}

