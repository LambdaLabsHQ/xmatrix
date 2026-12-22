///|
pub(all) struct MbtPrTransitionPrep {
  kind : String
  priorState : String
  priorReviewState : String?
  isFailure : Bool
  sameSha : Bool
  merged : Bool
  pendingCount : Int
  explicitReviewState : String?
  hasPendingReviewsUpdate : Bool
  sha : String
  draftFactJson : String
}

///|
pub(all) struct MbtWorkflowGroupPrep {
  accepted : Bool
  activeCount : Int
  runningCount : Int
  failedCount : Int
  passedCount : Int
  effectiveStatus : String
  failureKey : String
  sameKey : Bool
  draftFactJson : String
}

///|
fn is_hex_sha_7_to_40(s : String) -> Bool {
  let len = s.length()
  if len < 7 || len > 40 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    if !is_hex_char(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn find_word_hex_sha(s : String) -> String? {
  let len = s.length()
  let mut i = 0
  while i < len {
    if is_hex_char(s.code_unit_at(i).to_int()) && gh_is_word_boundary(s, i) {
      let start = i
      while i < len && is_hex_char(s.code_unit_at(i).to_int()) {
        i = i + 1
      }
      let run_len = i - start
      if run_len >= 7 && run_len <= 40 && gh_is_word_boundary(s, i) {
        return Some(slice_str(s, start, start + 7).to_lower())
      }
    } else {
      i = i + 1
    }
  }
  None
}

///|
fn has_release_tag_ref(s : String) -> Bool {
  let len = s.length()
  for i = 0; i < len; i = i + 1 {
    let ok_prefix = if i == 0 {
      true
    } else {
      let prev = s.code_unit_at(i - 1).to_int()
      prev == 0x2D || prev == 0x2F
    }
    if !ok_prefix {
      continue
    }
    let mut p = i
    if p < len {
      let c = s.code_unit_at(p).to_int()
      if c == 0x76 || c == 0x56 {
        p = p + 1
      }
    }
    let d1 = p
    while p < len && is_ascii_digit(s.code_unit_at(p).to_int()) {
      p = p + 1
    }
    if p == d1 || p >= len || s.code_unit_at(p).to_int() != 0x2E {
      continue
    }
    p = p + 1
    let d2 = p
    while p < len && is_ascii_digit(s.code_unit_at(p).to_int()) {
      p = p + 1
    }
    if p == d2 || p >= len || s.code_unit_at(p).to_int() != 0x2E {
      continue
    }
    p = p + 1
    let d3 = p
    while p < len && is_ascii_digit(s.code_unit_at(p).to_int()) {
      p = p + 1
    }
    if p > d3 {
      return true
    }
  }
  false
}

///|
#export_name("commitGroupShaForWorkflowRun")
pub fn commit_group_sha_for_workflow_run(
  headSha : String?,
  headBranch : String?,
  defaultBranch : String?,
  displayTitle : String?,
  event : String?,
  hasPullRequests : Bool,
) -> String? {
  if hasPullRequests {
    return None
  }
  let raw_sha = match headSha {
    Some(s) => trim_js(s).to_lower()
    None => ""
  }
  if !is_hex_sha_7_to_40(raw_sha) {
    return None
  }
  let valid_sha = slice_str(raw_sha, 0, 7)
  let ev = match event {
    Some(e) => trim_js(e).to_lower()
    None => ""
  }
  if ev == "push" || ev == "release" || ev == "deployment" || ev == "merge_group" {
    return Some(valid_sha)
  }
  if ev == "workflow_dispatch" {
    let title = match displayTitle {
      Some(t) => trim_js(t)
      None => ""
    }
    match find_word_hex_sha(title) {
      Some(tsha) => return Some(tsha)
      None => ()
    }
    let branch = match headBranch {
      Some(b) => trim_js(b)
      None => ""
    }
    let def_branch = match defaultBranch {
      Some(d) => trim_js(d)
      None => "main"
    }
    if branch.length() > 0 && branch != def_branch && has_release_tag_ref(branch) {
      return Some(valid_sha)
    }
  }
  None
}

///|
#export_name("githubSubscriptionBlockToken")
pub fn github_subscription_block_token(messageId : String?) -> String? {
  match messageId {
    None => None
    Some(raw) => {
      let t = trim_js(raw)
      if t.length() == 0 || t.length() > 200 { None } else { Some("block:" + t) }
    }
  }
}

///|
#export_name("githubSubscriptionBlockMessageId")
pub fn github_subscription_block_message_id(
  stored : FixedArray[String],
) -> String? {
  for i = 0; i < stored.length(); i = i + 1 {
    let val = stored[i]
    if str_starts_with(val, "block:") {
      let id = trim_js(slice_str(val, 6, val.length()))
      if id.length() > 0 && id.length() <= 200 {
        return Some(id)
      }
    }
  }
  None
}

///|
#export_name("workflowRunConclusionStatus")
pub fn workflow_run_conclusion_status(conclusion : String) -> String {
  let norm = trim_js(conclusion).to_lower()
  if norm == "success" || norm == "skipped" || norm == "neutral" {
    "passed"
  } else if norm == "cancelled" {
    "cancelled"
  } else {
    "failed"
  }
}

///|
fn earliest_iso_ts(a : String?, b : String?) -> String? {
  let a_ms = match a {
    Some(s) => parse_iso_timestamp_ms(s)
    None => 0.0 / 0.0
  }
  let b_ms = match b {
    Some(s) => parse_iso_timestamp_ms(s)
    None => 0.0 / 0.0
  }
  let a_ok = is_finite_double(a_ms)
  let b_ok = is_finite_double(b_ms)
  if a_ok && b_ok {
    if a_ms <= b_ms { a } else { b }
  } else if a_ok {
    a
  } else if b_ok {
    b
  } else {
    None
  }
}

///|
fn json_str_opt(obj : Map[String, Json], key : String) -> String? {
  match obj.get(key) {
    Some(String(s)) => if s.length() > 0 { Some(s) } else { None }
    _ => None
  }
}

///|
fn json_str_raw(obj : Map[String, Json], key : String) -> String {
  match obj.get(key) {
    Some(String(s)) => s
    _ => ""
  }
}

///|
fn json_num_opt(obj : Map[String, Json], key : String) -> (Bool, Double) {
  match obj.get(key) {
    Some(Number(n, ..)) => (true, n)
    _ => (false, 0.0)
  }
}

///|
fn json_bool_val(obj : Map[String, Json], key : String) -> Bool {
  match obj.get(key) {
    Some(True) => true
    _ => false
  }
}

///|
fn same_actor_ci(a : String, b : String) -> Bool {
  trim_js(a).to_lower() == trim_js(b).to_lower()
}

///|
fn clone_json_obj(m : Map[String, Json]) -> Map[String, Json] {
  let out : Map[String, Json] = Map([])
  for k, v in m {
    out[k] = v
  }
  out
}

///|
fn upsert_pending_review_json(
  existing : Array[Map[String, Json]],
  entry : Map[String, Json],
) -> Array[Map[String, Json]] {
  let e_id = json_str_raw(entry, "id")
  let e_kind = json_str_raw(entry, "kind")
  let e_actor = json_str_raw(entry, "actor")
  let (has_cid, e_cid) = json_num_opt(entry, "commentId")
  let e_tid = json_str_opt(entry, "threadId")
  let mut match_idx = -1
  for i = 0; i < existing.length(); i = i + 1 {
    let item = existing[i]
    let (ihas_cid, icid) = json_num_opt(item, "commentId")
    let itid = json_str_opt(item, "threadId")
    let matched = json_str_raw(item, "id") == e_id ||
      (has_cid && ihas_cid && icid == e_cid) ||
      (match (e_tid, itid) { (Some(a), Some(b)) => a == b; _ => false }) ||
      (e_kind == "changes_requested" && json_str_raw(item, "kind") == "changes_requested" &&
       same_actor_ci(json_str_raw(item, "actor"), e_actor))
    if matched {
      match_idx = i
      break
    }
  }
  let out : Array[Map[String, Json]] = []
  if match_idx >= 0 {
    for i = 0; i < existing.length(); i = i + 1 {
      if i == match_idx {
        let merged = clone_json_obj(existing[i])
        for k, v in entry {
          merged[k] = v
        }
        out.push(merged)
      } else {
        out.push(existing[i])
      }
    }
    return out
  }
  for i = 0; i < existing.length(); i = i + 1 {
    out.push(existing[i])
  }
  out.push(entry)
  if out.length() > 20 {
    let trimmed : Array[Map[String, Json]] = []
    for i = out.length() - 20; i < out.length(); i = i + 1 {
      trimmed.push(out[i])
    }
    trimmed
  } else {
    out
  }
}

///|
fn build_review_comment_entry(
  id : String,
  upd : Map[String, Json],
  comment_id_key : String,
) -> Map[String, Json] {
  let m : Map[String, Json] = Map([])
  m["id"] = Json::string(id)
  m["kind"] = Json::string("review_comment")
  m["actor"] = Json::string(trim_js(json_str_raw(upd, "actor")))
  let summ = trim_js(json_str_raw(upd, "summary"))
  m["summary"] = Json::string(if summ.length() > 0 { summ } else { "行内审查意见" })
  let (has_cid, cid) = json_num_opt(upd, comment_id_key)
  if has_cid { m["commentId"] = Json::number(cid) }
  let (has_rid, rid) = json_num_opt(upd, "reviewId")
  if has_rid { m["reviewId"] = Json::number(rid) }
  match json_str_opt(upd, "threadId") {
    Some(v) => m["threadId"] = Json::string(v)
    None => ()
  }
  match json_str_opt(upd, "path") {
    Some(v) => m["path"] = Json::string(v)
    None => ()
  }
  let (has_ln, ln) = json_num_opt(upd, "line")
  if has_ln { m["line"] = Json::number(ln) }
  match json_str_opt(upd, "commentUrl") {
    Some(v) => m["url"] = Json::string(v)
    None => ()
  }
  match json_str_opt(upd, "createdAt") {
    Some(v) => m["createdAt"] = Json::string(v)
    None => ()
  }
  m
}

///|
fn pending_array_to_json(items : Array[Map[String, Json]]) -> Json {
  let arr : Array[Json] = []
  for i = 0; i < items.length(); i = i + 1 {
    arr.push(Json::object(items[i]))
  }
  Json::array(arr)
}

///|
#export_name("preparePrStatusTransition")
pub fn prepare_pr_status_transition(
  priorJson : String?,
  updateJson : String,
) -> MbtPrTransitionPrep {
  let prior = match priorJson {
    Some(raw) => parse_json_obj_or_empty(raw)
    None => Map([])
  }
  let upd = parse_json_obj_or_empty(updateJson)
  let kind = json_str_raw(upd, "kind")
  let prior_state = gh_first_non_empty(json_str_raw(prior, "state"), "open")
  let prior_review = json_str_opt(prior, "reviewState")
  let upd_title = trim_js(json_str_raw(upd, "title"))
  let title = if upd_title.length() > 0 { Some(upd_title) } else { json_str_opt(prior, "title") }

  let base : Map[String, Json] = Map([])
  base["repository"] = Json::string(json_str_raw(upd, "repository"))
  let (_, num_val) = json_num_opt(upd, "number")
  base["number"] = Json::number(num_val)
  base["url"] = Json::string(json_str_raw(upd, "url"))
  base["event"] = Json::string("status")
  base["state"] = Json::string(prior_state)
  match title {
    Some(t) => base["title"] = Json::string(t)
    None => ()
  }
  match prior_review {
    Some(r) => base["reviewState"] = Json::string(r)
    None => ()
  }
  match prior.get("latestCi") {
    Some(Object(ci)) => base["latestCi"] = Json::object(ci)
    _ => ()
  }
  match json_str_opt(prior, "mergeCommitSha") {
    Some(v) => base["mergeCommitSha"] = Json::string(v)
    None => ()
  }
  match json_str_opt(prior, "releaseLabel") {
    Some(v) => base["releaseLabel"] = Json::string(v)
    None => ()
  }
  match json_str_opt(prior, "lastAlertedCiSha") {
    Some(v) => base["lastAlertedCiSha"] = Json::string(v)
    None => ()
  }
  match json_str_opt(prior, "lastCiState") {
    Some(v) => base["lastCiState"] = Json::string(v)
    None => ()
  }
  match json_str_opt(prior, "actor") {
    Some(v) => base["actor"] = Json::string(v)
    None => ()
  }
  let prior_pending : Array[Map[String, Json]] = []
  match prior.get("pendingReviews") {
    Some(Array(arr)) =>
      for i = 0; i < arr.length(); i = i + 1 {
        match arr[i] {
          Object(m) => prior_pending.push(m)
          _ => ()
        }
      }
    _ => ()
  }
  if prior_pending.length() > 0 {
    base["pendingReviews"] = pending_array_to_json(prior_pending)
  }
  let (has_res, res_d) = json_num_opt(prior, "resolvedReviewCount")
  let prior_resolved = if has_res && res_d > 0.0 { res_d.to_int() } else { 0 }
  if prior_resolved > 0 {
    base["resolvedReviewCount"] = Json::number(prior_resolved.to_double())
  }

  let mut is_failure = false
  let mut same_sha = false
  let mut merged = false
  let mut pending_count = prior_pending.length()
  let mut explicit_review : String? = None
  let mut has_pending_update = false
  let mut sha_out = ""

  match kind {
    "subscribed" => ()
    "ci_running" => {
      let sha = slice_str(trim_js(json_str_raw(upd, "sha")), 0, 7)
      sha_out = sha
      let prior_ci = json_as_obj(base.get("latestCi"))
      let prior_started = if json_str_raw(prior_ci, "sha") == sha &&
        json_str_raw(prior_ci, "state") == "running" {
        json_str_opt(prior_ci, "startedAt")
      } else {
        None
      }
      let started_at = earliest_iso_ts(prior_started, json_str_opt(upd, "startedAt"))
      let ci : Map[String, Json] = Map([])
      ci["sha"] = Json::string(sha)
      ci["state"] = Json::string("running")
      match started_at {
        Some(ts) => ci["startedAt"] = Json::string(ts)
        None => ()
      }
      base["latestCi"] = Json::object(ci)
    }
    "ci_settled" => {
      let sha = slice_str(trim_js(json_str_raw(upd, "sha")), 0, 7)
      sha_out = sha
      let verdict = json_str_raw(upd, "verdict")
      is_failure = verdict == "failed"
      same_sha = match json_str_opt(base, "lastAlertedCiSha") {
        Some(prev) => prev == sha
        None => false
      }
      let prior_ci = json_as_obj(base.get("latestCi"))
      let started_at = if json_str_raw(prior_ci, "sha") == sha {
        json_str_opt(prior_ci, "startedAt")
      } else {
        None
      }
      let ci : Map[String, Json] = Map([])
      ci["sha"] = Json::string(sha)
      ci["state"] = Json::string(verdict)
      match upd.get("failed") {
        Some(Array(arr)) =>
          if arr.length() > 0 {
            let lim = if arr.length() < 10 { arr.length() } else { 10 }
            let clipped : Array[Json] = []
            for k = 0; k < lim; k = k + 1 {
              clipped.push(arr[k])
            }
            ci["failed"] = Json::array(clipped)
          }
        _ => ()
      }
      let (has_more, more_d) = json_num_opt(upd, "more")
      if has_more && more_d > 0.0 {
        ci["more"] = Json::number(more_d)
      }
      match started_at {
        Some(ts) => ci["startedAt"] = Json::string(ts)
        None => ()
      }
      match json_str_opt(upd, "settledAt") {
        Some(ts) => ci["settledAt"] = Json::string(ts)
        None => ()
      }
      base["latestCi"] = Json::object(ci)
      base["lastCiState"] = Json::string(verdict)
    }
    "review" => {
      has_pending_update = true
      explicit_review = json_str_opt(upd, "reviewState")
    }
    "review_changes_requested" => {
      let actor = trim_js(json_str_raw(upd, "actor"))
      let entry : Map[String, Json] = Map([])
      entry["id"] = Json::string("review:" + actor.to_lower())
      entry["kind"] = Json::string("changes_requested")
      entry["actor"] = Json::string(actor)
      let summ = trim_js(json_str_raw(upd, "summary"))
      entry["summary"] = Json::string(if summ.length() > 0 { summ } else { "请求修改" })
      let (has_rid, rid) = json_num_opt(upd, "reviewId")
      if has_rid { entry["reviewId"] = Json::number(rid) }
      match json_str_opt(upd, "reviewUrl") {
        Some(u) => entry["url"] = Json::string(u)
        None => ()
      }
      match json_str_opt(upd, "createdAt") {
        Some(ts) => entry["createdAt"] = Json::string(ts)
        None => ()
      }
      let updated = upsert_pending_review_json(prior_pending, entry)
      base["pendingReviews"] = pending_array_to_json(updated)
      pending_count = updated.length()
      explicit_review = Some("changes_requested")
      has_pending_update = true
    }
    "review_approved" => {
      let actor = json_str_raw(upd, "actor")
      let remaining : Array[Map[String, Json]] = []
      for i = 0; i < prior_pending.length(); i = i + 1 {
        if !same_actor_ci(json_str_raw(prior_pending[i], "actor"), actor) {
          remaining.push(prior_pending[i])
        }
      }
      let cleared = prior_pending.length() - remaining.length()
      base["pendingReviews"] = pending_array_to_json(remaining)
      base["resolvedReviewCount"] = Json::number((prior_resolved + cleared).to_double())
      pending_count = remaining.length()
      explicit_review = Some("approved")
      has_pending_update = true
    }
    "review_dismissed" => {
      let actor = json_str_raw(upd, "actor")
      let (has_rid, rid) = json_num_opt(upd, "reviewId")
      let remaining : Array[Map[String, Json]] = []
      for i = 0; i < prior_pending.length(); i = i + 1 {
        let item = prior_pending[i]
        let (ihas_rid, irid) = json_num_opt(item, "reviewId")
        if has_rid && ihas_rid && irid == rid {
          continue
        }
        if json_str_raw(item, "kind") == "changes_requested" &&
          same_actor_ci(json_str_raw(item, "actor"), actor) {
          continue
        }
        remaining.push(item)
      }
      let cleared = prior_pending.length() - remaining.length()
      base["pendingReviews"] = pending_array_to_json(remaining)
      base["resolvedReviewCount"] = Json::number((prior_resolved + cleared).to_double())
      pending_count = remaining.length()
      has_pending_update = true
    }
    "review_comment_opened" => {
      let tid = json_str_opt(upd, "threadId")
      let (_, cid) = json_num_opt(upd, "commentId")
      let id = match tid {
        Some(t) => "thread:" + t
        None => "comment:" + cid.to_int().to_string()
      }
      let entry = build_review_comment_entry(id, upd, "commentId")
      let updated = upsert_pending_review_json(prior_pending, entry)
      base["pendingReviews"] = pending_array_to_json(updated)
      pending_count = updated.length()
      has_pending_update = true
    }
    "review_comment_edited" => {
      let (_, cid) = json_num_opt(upd, "commentId")
      let new_summ = trim_js(json_str_raw(upd, "summary"))
      let updated : Array[Map[String, Json]] = []
      for i = 0; i < prior_pending.length(); i = i + 1 {
        let item = prior_pending[i]
        let (ihas_cid, icid) = json_num_opt(item, "commentId")
        if ihas_cid && icid == cid {
          let copy = clone_json_obj(item)
          if new_summ.length() > 0 {
            copy["summary"] = Json::string(new_summ)
          }
          updated.push(copy)
        } else {
          updated.push(item)
        }
      }
      base["pendingReviews"] = pending_array_to_json(updated)
      pending_count = updated.length()
      has_pending_update = true
    }
    "review_comment_deleted" => {
      let (_, cid) = json_num_opt(upd, "commentId")
      let remaining : Array[Map[String, Json]] = []
      for i = 0; i < prior_pending.length(); i = i + 1 {
        let (ihas_cid, icid) = json_num_opt(prior_pending[i], "commentId")
        if !(ihas_cid && icid == cid) {
          remaining.push(prior_pending[i])
        }
      }
      let cleared = prior_pending.length() - remaining.length()
      base["pendingReviews"] = pending_array_to_json(remaining)
      base["resolvedReviewCount"] = Json::number((prior_resolved + cleared).to_double())
      pending_count = remaining.length()
      has_pending_update = true
    }
    "review_thread_resolved" => {
      let tid = json_str_opt(upd, "threadId")
      let (has_rcid, rcid) = json_num_opt(upd, "rootCommentId")
      let remaining : Array[Map[String, Json]] = []
      for i = 0; i < prior_pending.length(); i = i + 1 {
        let item = prior_pending[i]
        let iid = json_str_raw(item, "id")
        let itid = json_str_opt(item, "threadId")
        let (ihas_cid, icid) = json_num_opt(item, "commentId")
        let drop_by_tid = match tid {
          Some(t) =>
            (match itid { Some(it) => it == t; None => false }) ||
            iid == "thread:" + t
          None => false
        }
        let drop_by_rcid = has_rcid &&
          ((ihas_cid && icid == rcid) || iid == "comment:" + rcid.to_int().to_string())
        if !drop_by_tid && !drop_by_rcid {
          remaining.push(item)
        }
      }
      let cleared = prior_pending.length() - remaining.length()
      base["pendingReviews"] = pending_array_to_json(remaining)
      base["resolvedReviewCount"] = Json::number((prior_resolved + cleared).to_double())
      pending_count = remaining.length()
      has_pending_update = true
    }
    "review_thread_unresolved" => {
      let tid = json_str_opt(upd, "threadId")
      let (has_rcid, rcid) = json_num_opt(upd, "rootCommentId")
      let actor = trim_js(json_str_raw(upd, "actor"))
      let id = match tid {
        Some(t) => "thread:" + t
        None =>
          if has_rcid {
            "comment:" + rcid.to_int().to_string()
          } else {
            "review:" + actor.to_lower()
          }
      }
      let entry = build_review_comment_entry(id, upd, "rootCommentId")
      let updated = upsert_pending_review_json(prior_pending, entry)
      base["pendingReviews"] = pending_array_to_json(updated)
      pending_count = updated.length()
      has_pending_update = true
    }
    "closed" => {
      merged = json_bool_val(upd, "merged")
      base.remove("pendingReviews")
      match json_str_opt(upd, "actor") {
        Some(a) => base["actor"] = Json::string(a)
        None => ()
      }
      match json_str_opt(upd, "mergeCommitSha") {
        Some(s) => base["mergeCommitSha"] = Json::string(trim_js(s).to_lower())
        None => ()
      }
    }
    "released" => {
      let label = json_str_raw(upd, "releaseLabel")
      let combined = match json_str_opt(base, "releaseLabel") {
        Some(prev) => if !str_contains(prev, label) { prev + ", " + label } else { label }
        None => label
      }
      base.remove("pendingReviews")
      base["state"] = Json::string("released")
      base["releaseLabel"] = Json::string(combined)
    }
    _ => ()
  }

  {
    kind,
    priorState: prior_state,
    priorReviewState: prior_review,
    isFailure: is_failure,
    sameSha: same_sha,
    merged,
    pendingCount: pending_count,
    explicitReviewState: explicit_review,
    hasPendingReviewsUpdate: has_pending_update,
    sha: sha_out,
    draftFactJson: Json::object(base).stringify(),
  }
}

///|
#export_name("finalizePrStatusTransition")
pub fn finalize_pr_status_transition(
  draftFactJson : String,
  nextState : String,
  hasPendingReviewsUpdate : Bool,
  effectivePendingCount : Int,
  nextReviewState : String?,
  shouldAlertFailure : Bool,
  alertSha : String,
) -> String {
  let fact = parse_json_obj_or_empty(draftFactJson)
  if nextState.length() > 0 {
    fact["state"] = Json::string(nextState)
  }
  if shouldAlertFailure && alertSha.length() > 0 {
    fact["lastAlertedCiSha"] = Json::string(alertSha)
  }
  if hasPendingReviewsUpdate {
    fact.remove("reviewState")
    match nextReviewState {
      Some(rs) => if rs.length() > 0 { fact["reviewState"] = Json::string(rs) }
      None => ()
    }
    if effectivePendingCount <= 0 {
      fact.remove("pendingReviews")
    }
    let (has_res, res_d) = json_num_opt(fact, "resolvedReviewCount")
    if !has_res || res_d <= 0.0 {
      fact.remove("resolvedReviewCount")
    }
  }
  Json::object(fact).stringify()
}

///|
fn upsert_workflow_run_json(
  runs : Array[Map[String, Json]],
  entry : Map[String, Json],
) -> Array[Map[String, Json]]? {
  let (_, entry_id) = json_num_opt(entry, "runId")
  let mut idx = -1
  for i = 0; i < runs.length(); i = i + 1 {
    let (_, cid) = json_num_opt(runs[i], "runId")
    if cid == entry_id {
      idx = i
      break
    }
  }
  let (has_att, att_d) = json_num_opt(entry, "attempt")
  let attempt = if has_att { att_d.to_int() } else { 1 }
  let (prior_attempt, prior_status, prior_started) = if idx >= 0 {
    let p = runs[idx]
    let (ph, pa) = json_num_opt(p, "attempt")
    (if ph { pa.to_int() } else { 1 }, json_str_raw(p, "status"), json_str_opt(p, "startedAt"))
  } else {
    (1, "", None)
  }
  let same_attempt = idx >= 0 && prior_attempt == attempt
  let entry_status = json_str_raw(entry, "status")
  if prior_attempt > attempt || (same_attempt && prior_status != "running" && entry_status == "running") {
    return None
  }
  let started_at : String? = match json_str_opt(entry, "startedAt") {
    Some(s) =>
      if is_finite_double(parse_iso_timestamp_ms(s)) {
        Some(s)
      } else if same_attempt {
        prior_started
      } else {
        None
      }
    None => if same_attempt { prior_started } else { None }
  }
  let normalized : Map[String, Json] = Map([])
  normalized["runId"] = Json::number(entry_id)
  if attempt > 1 {
    normalized["attempt"] = Json::number(attempt.to_double())
  }
  normalized["name"] = Json::string(json_str_raw(entry, "name"))
  let (has_num, num_d) = json_num_opt(entry, "number")
  if has_num && num_d > 0.0 {
    normalized["number"] = Json::number(num_d)
  }
  normalized["url"] = Json::string(json_str_raw(entry, "url"))
  normalized["status"] = Json::string(entry_status)
  match json_str_opt(entry, "verdict") {
    Some(v) => normalized["verdict"] = Json::string(v)
    None => ()
  }
  let (has_rep, rep_d) = json_num_opt(entry, "replacedByRunId")
  if has_rep && rep_d != 0.0 {
    normalized["replacedByRunId"] = Json::number(rep_d)
  }
  match started_at {
    Some(ts) => normalized["startedAt"] = Json::string(ts)
    None => ()
  }
  let out : Array[Map[String, Json]] = []
  if idx >= 0 {
    for i = 0; i < runs.length(); i = i + 1 {
      out.push(if i == idx { normalized } else { runs[i] })
    }
  } else {
    for i = 0; i < runs.length(); i = i + 1 {
      out.push(runs[i])
    }
    out.push(normalized)
  }
  Some(out)
}

///|
#export_name("prepareWorkflowRunGroupTransition")
pub fn prepare_workflow_run_group_transition(
  priorJson : String?,
  updateJson : String,
) -> MbtWorkflowGroupPrep {
  let prior = match priorJson {
    Some(raw) => parse_json_obj_or_empty(raw)
    None => Map([])
  }
  let upd = parse_json_obj_or_empty(updateJson)
  let commit_sha = match json_str_opt(upd, "commitSha") {
    Some(s) => Some(s)
    None => json_str_opt(prior, "commitSha")
  }
  let prev_runs : Array[Map[String, Json]] = []
  match prior.get("runs") {
    Some(Array(arr)) =>
      for i = 0; i < arr.length(); i = i + 1 {
        match arr[i] {
          Object(m) => prev_runs.push(m)
          _ => ()
        }
      }
    _ => ()
  }
  let run_obj = json_as_obj(upd.get("run"))
  let has_succ = match upd.get("successor") {
    Some(Object(_)) => true
    _ => false
  }
  let succ_obj = json_as_obj(upd.get("successor"))
  let main_res = upsert_workflow_run_json(prev_runs, run_obj)
  let accepted_res = if has_succ {
    let base_runs = match main_res { Some(r) => r; None => prev_runs }
    upsert_workflow_run_json(base_runs, succ_obj)
  } else {
    main_res
  }
  let (has_ext, ext_id) = if main_res is Some(_) && !has_succ {
    let (hr, rv) = json_num_opt(run_obj, "replacedByRunId")
    (hr && rv != 0.0, rv)
  } else {
    (false, 0.0)
  }
  let updated_runs = match accepted_res {
    Some(r) => r
    None => match main_res { Some(r) => r; None => prev_runs }
  }
  let final_runs : Array[Map[String, Json]] = []
  for i = 0; i < updated_runs.length(); i = i + 1 {
    let (_, cid) = json_num_opt(updated_runs[i], "runId")
    if has_ext && cid == ext_id {
      continue
    }
    final_runs.push(updated_runs[i])
  }
  let mut active_count = 0
  let mut running_count = 0
  let mut failed_count = 0
  let mut passed_count = 0
  for i = 0; i < final_runs.length(); i = i + 1 {
    let st = json_str_raw(final_runs[i], "status")
    if st == "handed_off" {
      continue
    }
    active_count = active_count + 1
    if st == "running" {
      running_count = running_count + 1
    } else if st == "failed" {
      failed_count = failed_count + 1
    } else if st == "passed" {
      passed_count = passed_count + 1
    }
  }
  let eff = if has_succ { succ_obj } else { run_obj }
  let (_, eff_id) = json_num_opt(eff, "runId")
  let (has_eff_att, eff_att_d) = json_num_opt(eff, "attempt")
  let eff_att = if has_eff_att { eff_att_d.to_int() } else { 1 }
  let failure_key = eff_id.to_int64().to_string() + ":" + eff_att.to_string()
  let same_key = match json_str_opt(prior, "lastAlertedFailureKey") {
    Some(prev_k) => prev_k == failure_key
    None => false
  }
  let draft : Map[String, Json] = Map([])
  draft["kind"] = Json::string("group")
  draft["repository"] = Json::string(json_str_raw(upd, "repository"))
  match commit_sha {
    Some(s) => draft["commitSha"] = Json::string(slice_str(s.to_lower(), 0, 7))
    None => ()
  }
  draft["state"] = Json::string("running")
  draft["runs"] = pending_array_to_json(final_runs)
  match json_str_opt(prior, "lastAlertedFailureKey") {
    Some(prev_k) => draft["lastAlertedFailureKey"] = Json::string(prev_k)
    None => ()
  }
  {
    accepted: accepted_res is Some(_),
    activeCount: active_count,
    runningCount: running_count,
    failedCount: failed_count,
    passedCount: passed_count,
    effectiveStatus: json_str_raw(eff, "status"),
    failureKey: failure_key,
    sameKey: same_key,
    draftFactJson: Json::object(draft).stringify(),
  }
}

///|
#export_name("finalizeWorkflowRunGroupTransition")
pub fn finalize_workflow_run_group_transition(
  draftFactJson : String,
  groupState : String,
  shouldAlertFailure : Bool,
  failureKey : String,
) -> String {
  let fact = parse_json_obj_or_empty(draftFactJson)
  fact["state"] = Json::string(groupState)
  if shouldAlertFailure {
    fact["lastAlertedFailureKey"] = Json::string(failureKey)
  }
  Json::object(fact).stringify()
}
