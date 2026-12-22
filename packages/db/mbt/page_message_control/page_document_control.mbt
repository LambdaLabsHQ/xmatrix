///|
pub(all) struct ConversationPagesPlan {
  page_ids : FixedArray[String]
  read_only_page_ids : FixedArray[String]
}

///|
pub(all) struct PageDocumentValidation {
  ok : Bool
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct CommitEditPlan {
  ok : Bool
  conversation_ids : FixedArray[String]
  blocks : FixedArray[String]
  is_suggestion : Bool
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct CommitStorageModePlan {
  target_storage_mode : String
  action : String
  fallback_reason : String?
  mirror_body : Bool
}

///|
pub(all) struct PromotePolicyPlan {
  ok : Bool
  kind : String
  assemble_blocks : Bool
  include_co_authors : Bool
  error_code : String?
  error_status : Int
}

///|
pub(all) struct PageUpdateValidation {
  ok : Bool
  reposition : Bool
  effective_access_mode : String
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct PagePublishPlan {
  ok : Bool
  next_published : Bool
  next_public_history : Bool
  write_slug : Bool
  lock_initial_slug : Bool
  error_code : String?
  error_status : Int
  error_message : String?
}

///|
pub(all) struct PageAccessQueryPlan {
  use_write_tx : Bool
  required_permission : String
}

///|
pub(all) struct HumanReadActorPlan {
  ok : Bool
  label : String
  error_code : String?
  error_status : Int
}

///|
pub(all) struct OpenBundlePrefetchPlan {
  use_prefetched : Bool
  kept_indices : FixedArray[Int]
}

///|
#export_name("planConversationPages")
pub fn plan_conversation_pages(
  accessible_page_ids : FixedArray[String],
  link_page_ids : FixedArray[String],
  link_sources : FixedArray[String],
  max_pages : Int,
) -> ConversationPagesPlan {
  let accessible = str_set_from_fixed(accessible_page_ids)
  let worked : Map[String, Bool] = Map([])
  let linked : Array[String] = []
  let seen : Map[String, Bool] = Map([])
  let n = if link_page_ids.length() < link_sources.length() {
    link_page_ids.length()
  } else {
    link_sources.length()
  }
  for i = 0; i < n; i = i + 1 {
    let pid = link_page_ids[i]
    if !accessible.contains(pid) {
      continue
    }
    if link_sources[i] != "read" {
      worked[pid] = true
    }
    if !seen.contains(pid) {
      seen[pid] = true
      linked.push(pid)
    }
  }
  let ordered : Array[String] = []
  for pid in linked {
    if worked.contains(pid) && ordered.length() < max_pages {
      ordered.push(pid)
    }
  }
  let read_only : Array[String] = []
  for pid in linked {
    if !worked.contains(pid) && ordered.length() < max_pages {
      ordered.push(pid)
      read_only.push(pid)
    }
  }
  {
    page_ids: fixed_from_array(ordered),
    read_only_page_ids: fixed_from_array(read_only),
  }
}

///|
#export_name("checkBracketedEditWindowMatch")
pub fn check_bracketed_edit_window_match(
  prev_revision : Double,
  prev_ids : FixedArray[String],
  next_revision : Double,
  next_ids : FixedArray[String],
) -> Bool {
  if prev_revision != next_revision || prev_ids.length() != next_ids.length() {
    return false
  }
  for i = 0; i < prev_ids.length(); i = i + 1 {
    if prev_ids[i] != next_ids[i] {
      return false
    }
  }
  true
}

///|
#export_name("planOpenBundlePrefetch")
pub fn plan_open_bundle_prefetch(
  edited_ids : FixedArray[String],
  accessible_tree_ids : FixedArray[String],
  prefetched_row_page_ids : FixedArray[String],
  max_edit_revisions : Int,
) -> OpenBundlePrefetchPlan {
  let tree_set = str_set_from_fixed(accessible_tree_ids)
  let accessible_edited : Map[String, Bool] = Map([])
  for i = 0; i < edited_ids.length(); i = i + 1 {
    let pid = edited_ids[i]
    if tree_set.contains(pid) {
      accessible_edited[pid] = true
    }
  }
  let over_cap = prefetched_row_page_ids.length() > max_edit_revisions
  let kept : Array[Int] = []
  for i = 0; i < prefetched_row_page_ids.length(); i = i + 1 {
    let pid = prefetched_row_page_ids[i]
    if accessible_edited.contains(pid) {
      if kept.length() < max_edit_revisions {
        kept.push(i)
      }
    } else if over_cap {
      return { use_prefetched: false, kept_indices: [] }
    }
  }
  { use_prefetched: true, kept_indices: fixed_int_from_array(kept) }
}

///|
#export_name("validateHumanReadActor")
pub fn validate_human_read_actor(
  principal_id : String,
  principal_label : String?,
  role : String?,
  channel_authorized : Bool,
) -> HumanReadActorPlan {
  let has_role = match role {
    Some(r) => r.length() > 0
    None => false
  }
  if !has_role {
    return {
      ok: false,
      label: "",
      error_code: Some("space_not_found"),
      error_status: 404,
    }
  }
  if !channel_authorized {
    return {
      ok: false,
      label: "",
      error_code: Some("channel_not_found"),
      error_status: 404,
    }
  }
  let base = match principal_label {
    Some(l) => l
    None => principal_id
  }
  {
    ok: true,
    label: slice_str(base, 0, 200),
    error_code: None,
    error_status: 200,
  }
}

///|
#export_name("decidePageAccessQuery")
pub fn decide_page_access_query(
  principal_kind : String,
  has_run_proof : Bool,
  write : Bool,
) -> PageAccessQueryPlan {
  {
    use_write_tx: write && principal_kind == "agent" && has_run_proof,
    required_permission: if write { "edit" } else { "read" },
  }
}

///|
#export_name("validatePageSearchQuery")
pub fn validate_page_search_query(raw : String) -> String? {
  let q = trim_js(raw)
  if q.length() == 0 || q.length() > 200 {
    None
  } else {
    Some(q)
  }
}

///|
#export_name("mergeSearchCandidatesJson")
pub fn merge_search_candidates_json(
  sql_rows_json : String,
  extra_rows_json : String,
  limit : Int,
) -> String {
  let combined : Array[(Bool, Double, Json)] = []
  for raw in [sql_rows_json, extra_rows_json] {
    for item in parse_json_arr(raw).unwrap_or([]) {
      match item {
        Object(m) => {
          let phrase = j_bool(m, "phrase")
          let updated_ms = j_num(m, "updatedAt").unwrap_or(0.0)
          combined.push((phrase, updated_ms, item))
        }
        _ => ()
      }
    }
  }
  combined.sort_by(fn(a, b) {
    if a.0 != b.0 {
      if b.0 { 1 } else { -1 }
    } else if b.1 > a.1 {
      1
    } else if b.1 < a.1 {
      -1
    } else {
      0
    }
  })
  let cap = if combined.length() < limit { combined.length() } else { limit }
  let out : Array[Json] = []
  for i = 0; i < cap; i = i + 1 {
    out.push(combined[i].2)
  }
  json_stringify_arr(out)
}

///|
#export_name("filterNornTaggedBlockBodiesJson")
pub fn filter_norn_tagged_block_bodies_json(
  sql_rows_json : String,
  extra_bodies_json : String,
  keyword : String,
) -> String {
  let merged : Array[(String, Json)] = []
  for item in parse_json_arr(sql_rows_json).unwrap_or([]) {
    match item {
      Object(m) => merged.push((j_str_or(m, "page_id", ""), item))
      _ => ()
    }
  }
  let mut added = false
  for item in parse_json_arr(extra_bodies_json).unwrap_or([]) {
    match item {
      Object(m) => {
        let body = j_str_or(m, "body", "")
        if str_contains(body, "norn") && str_contains(body, keyword) {
          merged.push((j_str_or(m, "page_id", ""), item))
          added = true
        }
      }
      _ => ()
    }
  }
  if added {
    merged.sort_by(fn(a, b) { a.0.compare(b.0) })
  }
  let out : Array[Json] = []
  for pair in merged {
    out.push(pair.1)
  }
  json_stringify_arr(out)
}

///|
#export_name("validatePageCreateAccess")
pub fn validate_page_create_access(
  access_mode : String,
  has_parent : Bool,
  actor_role : String,
  root_count : Int,
) -> PageDocumentValidation {
  if access_mode != "open" && access_mode != "restricted" {
    return {
      ok: false,
      error_code: Some("invalid_request"),
      error_status: 400,
      error_message: Some("accessMode is open or restricted"),
    }
  }
  if !has_parent &&
    actor_role != "owner" &&
    actor_role != "admin" &&
    root_count > 0 {
    return {
      ok: false,
      error_code: Some("page_root_admin_only"),
      error_status: 403,
      error_message: Some("Only Space owners and admins add top-level pages"),
    }
  }
  { ok: true, error_code: None, error_status: 200, error_message: None }
}

///|
#export_name("planCommitEdit")
pub fn plan_commit_edit(
  conversation_ids : FixedArray[String],
  block_ids : FixedArray[String],
  base_revision : Double,
  head_revision : Double,
  kind : String,
  is_agent : Bool,
  agent_suggest_only : Bool,
) -> CommitEditPlan {
  let dedup_convs = dedupe_strings(conversation_ids)
  if dedup_convs.length() > 64 {
    return {
      ok: false,
      conversation_ids: [],
      blocks: [],
      is_suggestion: false,
      error_code: Some("invalid_request"),
      error_status: 400,
      error_message: Some("too many conversations"),
    }
  }
  if !is_safe_int(base_revision) || base_revision < 1.0 {
    return {
      ok: false,
      conversation_ids: [],
      blocks: [],
      is_suggestion: false,
      error_code: Some("invalid_request"),
      error_status: 400,
      error_message: Some("baseRevision is invalid"),
    }
  }
  let dedup_blocks = dedupe_strings(block_ids)
  let block_cap = if dedup_blocks.length() < 50 {
    dedup_blocks.length()
  } else {
    50
  }
  let blocks_out : Array[String] = []
  for i = 0; i < block_cap; i = i + 1 {
    blocks_out.push(dedup_blocks[i])
  }
  let is_suggestion = kind == "edit" && is_agent && agent_suggest_only
  if !is_suggestion && base_revision != head_revision {
    return {
      ok: false,
      conversation_ids: [],
      blocks: [],
      is_suggestion: false,
      error_code: Some("page_revision_conflict"),
      error_status: 409,
      error_message: Some(
        "The page changed since you read it; merge your edit into the current revision and retry",
      ),
    }
  }
  {
    ok: true,
    conversation_ids: fixed_from_array(dedup_convs),
    blocks: fixed_from_array(blocks_out),
    is_suggestion,
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("planCommitStorageMode")
pub fn plan_commit_storage_mode(
  is_suggestion : Bool,
  blocks_enabled : Bool,
  current_storage_mode : String,
  head_check_ok : Bool,
  head_check_reason : String,
  next_check_ok : Bool,
  next_check_reason : String,
  mirror_revisions : Bool,
) -> CommitStorageModePlan {
  if is_suggestion {
    return {
      target_storage_mode: current_storage_mode,
      action: "suggestion",
      fallback_reason: None,
      mirror_body: true,
    }
  }
  if !blocks_enabled {
    return {
      target_storage_mode: "legacy",
      action: "legacy",
      fallback_reason: None,
      mirror_body: true,
    }
  }
  if current_storage_mode == "legacy" {
    if head_check_ok && next_check_ok {
      return {
        target_storage_mode: "blocks",
        action: "upgrade_and_diff",
        fallback_reason: None,
        mirror_body: mirror_revisions,
      }
    }
    let reason = if !head_check_ok {
      "head:" + head_check_reason
    } else {
      "next:" + next_check_reason
    }
    return {
      target_storage_mode: "legacy",
      action: "fallback_legacy",
      fallback_reason: Some(reason),
      mirror_body: true,
    }
  }
  if next_check_ok {
    return {
      target_storage_mode: "blocks",
      action: "diff_blocks",
      fallback_reason: None,
      mirror_body: mirror_revisions,
    }
  }
  {
    target_storage_mode: "legacy",
    action: "fallback_legacy",
    fallback_reason: Some(next_check_reason),
    mirror_body: true,
  }
}

///|
#export_name("planCommitEditTrailEntriesJson")
pub fn plan_commit_edit_trail_entries_json(
  space_id : String,
  page_id : String,
  conversation_ids : FixedArray[String],
  blocks : FixedArray[String],
  actor_kind : String,
  actor_id : String,
  actor_name : String,
  revision : Double,
  base_revision : Double,
  now : String,
) -> String {
  let out : Array[Json] = []
  let target_blocks : Array[String] = if blocks.length() > 0 {
    let a : Array[String] = []
    for i = 0; i < blocks.length(); i = i + 1 {
      a.push(blocks[i])
    }
    a
  } else {
    [""]
  }
  for i = 0; i < conversation_ids.length(); i = i + 1 {
    let cid = conversation_ids[i]
    for block in target_blocks {
      let entry : Map[String, Json] = Map([])
      entry["spaceId"] = Json::string(space_id)
      entry["conversationId"] = Json::string(cid)
      entry["pageId"] = Json::string(page_id)
      entry["blockId"] = Json::string(block)
      entry["actorKind"] = Json::string(actor_kind)
      entry["actorId"] = Json::string(actor_id)
      entry["actorName"] = Json::string(actor_name)
      entry["verb"] = Json::string("editing")
      entry["scope"] = Json::string(
        if block.length() > 0 { "section" } else { "full" },
      )
      entry["revision"] = Json::number(revision)
      entry["baseRevision"] = Json::number(base_revision)
      entry["createdAt"] = Json::string(now)
      out.push(Json::object(entry))
    }
  }
  json_stringify_arr(out)
}

///|
#export_name("planPromoteRevision")
pub fn plan_promote_revision(
  is_agent : Bool,
  agent_suggest_only : Bool,
  has_source : Bool,
  source_kind : String,
  storage_mode : String,
) -> PromotePolicyPlan {
  if is_agent && agent_suggest_only {
    return {
      ok: false,
      kind: "",
      assemble_blocks: false,
      include_co_authors: false,
      error_code: Some("page_suggest_only"),
      error_status: 403,
    }
  }
  if !has_source || source_kind == "purge" {
    return {
      ok: false,
      kind: "",
      assemble_blocks: false,
      include_co_authors: false,
      error_code: Some("page_revision_not_found"),
      error_status: 404,
    }
  }
  let is_suggestion = source_kind == "suggestion"
  {
    ok: true,
    kind: if is_suggestion { "accepted" } else { "restore" },
    assemble_blocks: storage_mode == "blocks" && !is_suggestion,
    include_co_authors: is_suggestion,
    error_code: None,
    error_status: 200,
  }
}

///|
#export_name("collectBlameNamedRevisions")
pub fn collect_blame_named_revisions(runs : FixedArray[Double]) -> FixedArray[String] {
  let seen : Map[String, Bool] = Map([])
  let out : Array[String] = []
  let mut i = 1
  while i < runs.length() {
    let key = runs[i].trunc().to_int().to_string()
    if !seen.contains(key) {
      seen[key] = true
      out.push(key)
    }
    i = i + 2
  }
  fixed_from_array(out)
}

///|
#export_name("collectBlameConversationIds")
pub fn collect_blame_conversation_ids(
  revisions_conv_ids_json : String,
  max_conversations : Int,
) -> FixedArray[String] {
  let arr = parse_json_arr(revisions_conv_ids_json).unwrap_or([])
  let seen : Map[String, Bool] = Map([])
  let out : Array[String] = []
  for i = arr.length() - 1; i >= 0 && out.length() < max_conversations; i = i - 1 {
    match arr[i] {
      Array(ids) =>
        for item in ids {
          if out.length() >= max_conversations {
            break
          }
          match item {
            String(id) =>
              if !seen.contains(id) {
                seen[id] = true
                out.push(id)
              }
            _ => ()
          }
        }
      _ => ()
    }
  }
  fixed_from_array(out)
}

///|
#export_name("validatePageUpdateInput")
pub fn validate_page_update_input(
  has_before : Bool,
  has_after : Bool,
  has_parent : Bool,
  parent_is_null : Bool,
  has_access_mode : Bool,
  has_access_list : Bool,
  access_list_len : Int,
  actor_role : String,
  effective_access_mode : String,
) -> PageUpdateValidation {
  if has_before && has_after {
    return {
      ok: false,
      reposition: false,
      effective_access_mode: "",
      error_code: Some("invalid_request"),
      error_status: 400,
      error_message: Some("a page is placed before or after one sibling"),
    }
  }
  let reposition = has_parent || has_after || has_before
  let admin = actor_role == "owner" || actor_role == "admin"
  if reposition && parent_is_null && !admin {
    return {
      ok: false,
      reposition: true,
      effective_access_mode: "",
      error_code: Some("page_root_admin_only"),
      error_status: 403,
      error_message: Some("Only Space owners and admins move top-level pages"),
    }
  }
  if (has_access_mode || has_access_list) && !admin {
    return {
      ok: false,
      reposition,
      effective_access_mode: "",
      error_code: Some("page_access_admin_only"),
      error_status: 403,
      error_message: Some("Only Space owners and admins change page access"),
    }
  }
  if effective_access_mode != "open" && effective_access_mode != "restricted" {
    return {
      ok: false,
      reposition,
      effective_access_mode: "",
      error_code: Some("invalid_request"),
      error_status: 400,
      error_message: Some("accessMode is open or restricted"),
    }
  }
  if has_access_list && access_list_len > 500 {
    return {
      ok: false,
      reposition,
      effective_access_mode: "",
      error_code: Some("invalid_request"),
      error_status: 400,
      error_message: Some("too many subjects"),
    }
  }
  {
    ok: true,
    reposition,
    effective_access_mode,
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}

///|
#export_name("checkPageMoveCycle")
pub fn check_page_move_cycle(
  ancestor_ids : FixedArray[String],
  page_id : String,
  max_depth : Int,
) -> PageDocumentValidation {
  if fixed_str_contains(ancestor_ids, page_id) {
    return {
      ok: false,
      error_code: Some("page_move_cycle"),
      error_status: 409,
      error_message: Some("A page cannot move under its own descendant"),
    }
  }
  if ancestor_ids.length() > max_depth {
    return {
      ok: false,
      error_code: Some("page_tree_too_deep"),
      error_status: 409,
      error_message: None,
    }
  }
  { ok: true, error_code: None, error_status: 200, error_message: None }
}

///|
#export_name("planPagePublishTransition")
pub fn plan_page_publish_transition(
  gate_status : Int,
  row_exists : Bool,
  currently_published : Bool,
  current_public_history : Bool,
  has_current_public_slug : Bool,
  has_requested_published : Bool,
  requested_published : Bool,
  has_requested_public_history : Bool,
  requested_public_history : Bool,
  has_slug_update : Bool,
) -> PagePublishPlan {
  if gate_status == 404 {
    return {
      ok: false,
      next_published: false,
      next_public_history: false,
      write_slug: false,
      lock_initial_slug: false,
      error_code: Some("page_not_found"),
      error_status: 404,
      error_message: None,
    }
  }
  if gate_status == 409 {
    return {
      ok: false,
      next_published: false,
      next_public_history: false,
      write_slug: false,
      lock_initial_slug: false,
      error_code: Some("page_not_publishable"),
      error_status: 409,
      error_message: Some(
        "Only a page every member may read can be public; it or a page above it is restricted",
      ),
    }
  }
  let next_published = if has_requested_published {
    requested_published
  } else {
    row_exists && currently_published
  }
  if has_requested_public_history && requested_public_history && !next_published {
    return {
      ok: false,
      next_published: false,
      next_public_history: false,
      write_slug: false,
      lock_initial_slug: false,
      error_code: Some("page_history_requires_publication"),
      error_status: 409,
      error_message: Some(
        "Publish the page before making its version history public",
      ),
    }
  }
  let next_public_history = if !next_published {
    false
  } else if has_requested_public_history {
    requested_public_history
  } else {
    current_public_history
  }
  let lock_initial_slug = row_exists &&
    !currently_published &&
    next_published &&
    !has_slug_update &&
    !has_current_public_slug
  {
    ok: true,
    next_published,
    next_public_history,
    write_slug: has_slug_update || lock_initial_slug,
    lock_initial_slug,
    error_code: None,
    error_status: 200,
    error_message: None,
  }
}
