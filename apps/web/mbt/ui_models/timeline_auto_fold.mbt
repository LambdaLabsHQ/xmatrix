///|
#export_name("timelinePrFactKey")
pub fn timeline_pr_fact_key(repository : String, number : Int) -> String {
  to_ascii_lower(repository) + "#" + number.to_string()
}

///|
#export_name("timelinePrReviewBadgeCopyJson")
pub fn timeline_pr_review_badge_copy_json(
  badge_kind : String,
  pending_count : Int,
) -> String? {
  let (label, tone) = match badge_kind {
    "changes_with_count" =>
      (
        "\u5F85\u4FEE\u6539 \u00B7 " +
        pending_count.to_string() +
        " \u9879\u5F85\u5B9A",
        "attention",
      )
    "pending_review" => ("\u5F85\u8BC4\u5BA1", "attention")
    "changes_requested" => ("\u5F85\u4FEE\u6539", "attention")
    "approved" => ("\u5DF2\u6279\u51C6", "settled")
    _ => return None
  }
  let out : Map[String, Json] = Map([])
  out.set("label", Json::string(label))
  out.set("tone", Json::string(tone))
  Some(Json::object(out).stringify())
}

///|
fn is_word_char(c : Int) -> Bool {
  is_ascii_alpha(c) || is_ascii_digit(c) || c == 0x5F
}

///|
fn is_repo_char(c : Int) -> Bool {
  is_word_char(c) || c == 0x2E || c == 0x2D
}

///|
fn is_hex_sha_str(s : String) -> Bool {
  let len = s.length()
  if len < 7 || len > 40 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    if !is_ascii_hex(s.code_unit_at(i).to_int()) {
      return false
    }
  }
  true
}

///|
fn scan_commit_sha_in_text(text : String) -> String? {
  let lower = to_ascii_lower(text)
  let len = lower.length()
  let keywords : FixedArray[String] = ["from", "at", "commit"]
  let mut best_pos = len + 1
  let mut best_sha : String? = None
  for kw in keywords {
    let kw_len = kw.length()
    let mut search_from = 0
    while search_from < len {
      let idx = str_index_of(lower, kw, search_from)
      if idx < 0 {
        break
      }
      search_from = idx + 1
      let prev_word = idx > 0 && is_word_char(lower.code_unit_at(idx - 1).to_int())
      if prev_word {
        continue
      }
      let mut pos = idx + kw_len
      if pos >= len || !is_js_ws(lower.code_unit_at(pos).to_int()) {
        continue
      }
      while pos < len && is_js_ws(lower.code_unit_at(pos).to_int()) {
        pos = pos + 1
      }
      let hex_start = pos
      while pos < len && is_ascii_hex(lower.code_unit_at(pos).to_int()) {
        pos = pos + 1
      }
      let hex_len = pos - hex_start
      let next_word = pos < len && is_word_char(lower.code_unit_at(pos).to_int())
      if hex_len >= 7 && hex_len <= 40 && !next_word && idx < best_pos {
        best_pos = idx
        best_sha = Some(slice_str(lower, hex_start, hex_start + 7))
      }
    }
  }
  best_sha
}

///|
#export_name("timelineExtractCommitSha")
pub fn timeline_extract_commit_sha(
  candidates : FixedArray[String],
  body : String,
) -> String? {
  for raw in candidates {
    let trimmed = trim_js(raw)
    if is_hex_sha_str(trimmed) {
      return Some(slice_str(to_ascii_lower(trimmed), 0, 7))
    }
  }
  scan_commit_sha_in_text(body)
}

///|
fn scan_repo_hash_pr_ref(text : String) -> (String, Int)? {
  let len = text.length()
  let mut pos = 0
  while pos < len {
    let hash_idx = str_index_of(text, "#", pos)
    if hash_idx < 0 {
      return None
    }
    pos = hash_idx + 1
    // Scan digits after '#'
    let mut d_end = hash_idx + 1
    while d_end < len && is_ascii_digit(text.code_unit_at(d_end).to_int()) {
      d_end = d_end + 1
    }
    let next_word = d_end < len && is_word_char(text.code_unit_at(d_end).to_int())
    if next_word || d_end - (hash_idx + 1) > 8 {
      continue
    }
    let pr_num = match parse_positive_int_digits(text, hash_idx + 1, d_end) {
      Some(n) => n
      None => continue
    }
    // Scan repo segment before '#'
    let mut r_start = hash_idx
    let mut slash_idx = -1
    let mut slashes = 0
    while r_start > 0 {
      let c = text.code_unit_at(r_start - 1).to_int()
      if is_repo_char(c) {
        r_start = r_start - 1
      } else if c == 0x2F && slashes == 0 {
        slashes = 1
        slash_idx = r_start - 1
        r_start = r_start - 1
      } else {
        break
      }
    }
    if slashes != 1 || slash_idx <= r_start || slash_idx >= hash_idx - 1 {
      continue
    }
    // Check word boundary at r_start
    if r_start > 0 && is_word_char(text.code_unit_at(r_start - 1).to_int()) {
      continue
    }
    if !is_word_char(text.code_unit_at(r_start).to_int()) {
      continue
    }
    return Some((slice_str(text, r_start, hash_idx), pr_num))
  }
  None
}

///|
fn scan_github_pull_url_ref(text : String) -> (String, Int)? {
  let prefix = "https://github.com/"
  let plen = prefix.length()
  let len = text.length()
  let mut pos = 0
  while pos < len {
    let idx = str_index_of(text, prefix, pos)
    if idx < 0 {
      return None
    }
    pos = idx + plen
    let owner_start = pos
    let mut cur = owner_start
    while cur < len && is_repo_char(text.code_unit_at(cur).to_int()) {
      cur = cur + 1
    }
    if cur == owner_start || cur >= len || text.code_unit_at(cur).to_int() != 0x2F {
      continue
    }
    cur = cur + 1
    let repo_start = cur
    while cur < len && is_repo_char(text.code_unit_at(cur).to_int()) {
      cur = cur + 1
    }
    if cur == repo_start {
      continue
    }
    let repo_end = cur
    if !str_starts_with(slice_str(text, cur, len), "/pull/") {
      continue
    }
    cur = cur + 6
    let d_start = cur
    while cur < len && is_ascii_digit(text.code_unit_at(cur).to_int()) {
      cur = cur + 1
    }
    let next_word = cur < len && is_word_char(text.code_unit_at(cur).to_int())
    if next_word || cur - d_start > 8 {
      continue
    }
    match parse_positive_int_digits(text, d_start, cur) {
      Some(n) => return Some((slice_str(text, owner_start, repo_end), n))
      None => ()
    }
  }
  None
}

///|
fn scan_short_pr_number(text : String) -> Int? {
  let len = text.length()
  let mut pos = 0
  while pos < len {
    let idx = str_index_of(text, "#", pos)
    if idx < 0 {
      return None
    }
    pos = idx + 1
    let mut cur = pos
    while cur < len && is_ascii_digit(text.code_unit_at(cur).to_int()) {
      cur = cur + 1
    }
    let next_word = cur < len && is_word_char(text.code_unit_at(cur).to_int())
    if !next_word && cur - pos <= 8 {
      match parse_positive_int_digits(text, pos, cur) {
        Some(n) => return Some(n)
        None => ()
      }
    }
  }
  None
}

///|
fn scan_release_tag(text : String) -> String? {
  let lower = to_ascii_lower(text)
  let len = text.length()
  for i = 0; i < len; i = i + 1 {
    if i > 0 && is_word_char(lower.code_unit_at(i - 1).to_int()) {
      continue
    }
    // Option A: beta.\d+
    if str_starts_with(slice_str(lower, i, len), "beta.") {
      let mut p = i + 5
      let d_start = p
      while p < len && is_ascii_digit(lower.code_unit_at(p).to_int()) {
        p = p + 1
      }
      if p > d_start && (p >= len || !is_word_char(lower.code_unit_at(p).to_int())) {
        return Some(slice_str(text, i, p))
      }
    }
    // Option B: v?\d+\.\d+\.\d+(?:-beta\.\d+)?
    let mut p = i
    if p < len && lower.code_unit_at(p).to_int() == 0x76 {
      p = p + 1
    }
    let m0 = p
    while p < len && is_ascii_digit(lower.code_unit_at(p).to_int()) {
      p = p + 1
    }
    if p == m0 || p >= len || lower.code_unit_at(p).to_int() != 0x2E {
      continue
    }
    p = p + 1
    let m1 = p
    while p < len && is_ascii_digit(lower.code_unit_at(p).to_int()) {
      p = p + 1
    }
    if p == m1 || p >= len || lower.code_unit_at(p).to_int() != 0x2E {
      continue
    }
    p = p + 1
    let m2 = p
    while p < len && is_ascii_digit(lower.code_unit_at(p).to_int()) {
      p = p + 1
    }
    if p == m2 {
      continue
    }
    if str_starts_with(slice_str(lower, p, len), "-beta.") {
      let bp = p + 6
      let mut b_end = bp
      while b_end < len && is_ascii_digit(lower.code_unit_at(b_end).to_int()) {
        b_end = b_end + 1
      }
      if b_end > bp {
        p = b_end
      }
    }
    if p >= len || !is_word_char(lower.code_unit_at(p).to_int()) {
      return Some(slice_str(text, i, p))
    }
  }
  None
}

///|
#export_name("timelineParsePrRefFromTextJson")
pub fn timeline_parse_pr_ref_from_text_json(text : String) -> String? {
  let found = match scan_repo_hash_pr_ref(text) {
    Some(r) => Some(r)
    None => scan_github_pull_url_ref(text)
  }
  match found {
    Some((repo, num)) => {
      let out : Map[String, Json] = Map([])
      out.set("repository", Json::string(repo))
      out.set("number", Json::number(num.to_double()))
      out.set(
        "url",
        Json::string("https://github.com/" + repo + "/pull/" + num.to_string()),
      )
      Some(Json::object(out).stringify())
    }
    None => None
  }
}

///|
fn verdict_is_failure(verdict : String) -> Bool {
  let lower = to_ascii_lower(verdict)
  str_index_of(lower, "fail", 0) >= 0 ||
  str_index_of(lower, "error", 0) >= 0 ||
  str_index_of(lower, "timeout", 0) >= 0 ||
  str_index_of(lower, "timed_out", 0) >= 0 ||
  str_index_of(lower, "cancel", 0) >= 0
}

///|
#export_name("timelineParseWorkflowPrEventJson")
pub fn timeline_parse_workflow_pr_event_json(
  run_names : String,
  body : String,
  run_commit_sha : String?,
  fallback_sha : String?,
  is_running_or_handed_off : Bool,
  verdict : String?,
  known_by_num_json : String,
  known_by_sha_json : String,
) -> String? {
  let searchable = run_names + " " + body
  let full_match = match scan_repo_hash_pr_ref(searchable) {
    Some(r) => Some(r)
    None => scan_github_pull_url_ref(searchable)
  }
  let resolved_ref : (String, Int, String)? = match full_match {
    Some((repo, num)) =>
      Some((repo, num, "https://github.com/" + repo + "/pull/" + num.to_string()))
    None => {
      let by_num = match parse_sentinel_root(known_by_num_json) {
        Some(v) => as_plain_obj(v).unwrap_or(Map([]))
        None => Map([])
      }
      let from_short : (String, Int, String)? = match scan_short_pr_number(searchable) {
        Some(n) =>
          match obj_get_obj(by_num, n.to_string()) {
            Some(ro) =>
              Some(
                (
                  obj_get_str(ro, "repository").unwrap_or(""),
                  obj_get_num(ro, "number").unwrap_or(0.0).to_int(),
                  obj_get_str(ro, "url").unwrap_or(""),
                ),
              )
            None => None
          }
        None => None
      }
      match from_short {
        Some(r) => Some(r)
        None => {
          let sha = match run_commit_sha {
            Some(s) if s.length() > 0 => Some(s)
            _ =>
              match fallback_sha {
                Some(s) if s.length() > 0 => Some(s)
                _ => scan_commit_sha_in_text(run_names)
              }
          }
          match sha {
            Some(s) => {
              let by_sha = match parse_sentinel_root(known_by_sha_json) {
                Some(v) => as_plain_obj(v).unwrap_or(Map([]))
                None => Map([])
              }
              match obj_get_obj(by_sha, s) {
                Some(ro) =>
                  Some(
                    (
                      obj_get_str(ro, "repository").unwrap_or(""),
                      obj_get_num(ro, "number").unwrap_or(0.0).to_int(),
                      obj_get_str(ro, "url").unwrap_or(""),
                    ),
                  )
                None => None
              }
            }
            None => None
          }
        }
      }
    }
  }
  let (repo, num, url) = match resolved_ref {
    Some(r) => r
    None => return None
  }
  let is_release = str_index_of(to_ascii_lower(searchable), "release", 0) >= 0
  let tag = if is_release { scan_release_tag(searchable) } else { None }
  let failed = match verdict {
    Some(v) => verdict_is_failure(v)
    None => false
  }
  let status = if is_running_or_handed_off {
    "opened"
  } else if failed {
    "ci_failed"
  } else if is_release {
    "released"
  } else {
    "ci_passed"
  }
  let ref_obj : Map[String, Json] = Map([])
  ref_obj.set("repository", Json::string(repo))
  ref_obj.set("number", Json::number(num.to_double()))
  ref_obj.set("url", Json::string(url))
  let out : Map[String, Json] = Map([])
  out.set("ref", Json::object(ref_obj))
  out.set("status", Json::string(status))
  match tag {
    Some(t) => out.set("releaseLabel", Json::string(t))
    None => ()
  }
  Some(Json::object(out).stringify())
}

///|
#export_name("timelineFormatPrStatusLabel")
pub fn timeline_format_pr_status_label(
  status : String,
  release_label : String?,
) -> String {
  if status == "released" {
    match release_label {
      Some(lbl) if lbl.length() > 0 => return "\u5DF2\u53D1\u5E03 " + lbl
      _ => ()
    }
  }
  match status {
    "opened" => "\u5DF2\u5F00\u542F"
    "ci_passed" => "CI \u901A\u8FC7"
    "ci_failed" => "CI \u5931\u8D25"
    "merged" => "\u5DF2\u5408\u5E76"
    "closed" => "\u5DF2\u5173\u95ED"
    "released" => "\u5DF2\u53D1\u5E03"
    _ => status
  }
}

///|
priv struct PrFoldAcc {
  key : String
  repository : String
  number : Int
  url : String
  mut title : String?
  mut status : String
  mut status_rank : Int
  mut is_terminal : Bool
  mut release_label : String?
  mut pending_reviews_event_idx : Int
  mut resolved_review_count : Int
  indices : Array[Int]
  event_ids : Array[Int]
  mut unread : Bool
}

///|
#export_name("timelineFoldPlanJson")
pub fn timeline_fold_plan_json(input_json : String) -> String {
  let root = match parse_sentinel_root(input_json) {
    Some(v) => as_plain_obj(v).unwrap_or(Map([]))
    None => return "[]"
  }
  let item_count = obj_get_num(root, "itemCount").unwrap_or(0.0).to_int()
  if item_count <= 0 {
    return "[]"
  }
  let multi_event_mode = obj_get_str(root, "prCollapseMode").unwrap_or("all") ==
    "multi_event"
  let expanded_set : Map[String, Bool] = Map([])
  match obj_get_arr(root, "expandedGroupIds") {
    Some(arr) =>
      for v in arr {
        match v {
          String(s) => expanded_set.set(s, true)
          _ => ()
        }
      }
    None => ()
  }
  let review_states : Map[String, String] = Map([])
  match obj_get_obj(root, "reviewStates") {
    Some(m) =>
      for k, v in m {
        match v {
          String(s) => review_states.set(k, s)
          _ => ()
        }
      }
    None => ()
  }
  let multi_slip_indices : Map[Int, Bool] = Map([])
  match obj_get_arr(root, "multiSlipIndices") {
    Some(arr) =>
      for v in arr {
        match v {
          Number(n, ..) => multi_slip_indices.set(n.to_int(), true)
          _ => ()
        }
      }
    None => ()
  }

  let pr_order : Array[String] = []
  let pr_by_key : Map[String, PrFoldAcc] = Map([])
  let pr_index_owner : Map[Int, String] = Map([])

  match obj_get_arr(root, "events") {
    Some(events) =>
      for ev in events {
        match as_plain_obj(ev) {
          Some(eo) => {
            let item_index = obj_get_num(eo, "itemIndex").unwrap_or(0.0).to_int()
            let event_id = obj_get_num(eo, "eventId").unwrap_or(0.0).to_int()
            let key = obj_get_str(eo, "key").unwrap_or("")
            let from_multi = obj_get_bool(eo, "fromMultiSlip").unwrap_or(false)
            let repo = obj_get_str(eo, "repository").unwrap_or("")
            let number = obj_get_num(eo, "number").unwrap_or(0.0).to_int()
            let url = obj_get_str(eo, "url").unwrap_or("")
            let status = obj_get_str(eo, "status").unwrap_or("opened")
            let status_rank = obj_get_num(eo, "statusRank").unwrap_or(0.0).to_int()
            let is_terminal = obj_get_bool(eo, "isTerminal").unwrap_or(false)
            let title = obj_get_str(eo, "title")
            let release_label = obj_get_str(eo, "releaseLabel")
            let has_pending = obj_get_bool(eo, "hasPendingReviews").unwrap_or(false)
            let has_resolved = obj_get_bool(eo, "hasResolvedReviewCount").unwrap_or(false)
            let resolved_cnt = obj_get_num(eo, "resolvedReviewCount").unwrap_or(0.0).to_int()
            let unread = obj_get_bool(eo, "unread").unwrap_or(false)

            if !from_multi {
              pr_index_owner.set(item_index, key)
            }
            match pr_by_key.get(key) {
              Some(acc) => {
                let mut seen_idx = false
                for idx in acc.indices {
                  if idx == item_index {
                    seen_idx = true
                    break
                  }
                }
                if !seen_idx {
                  acc.indices.push(item_index)
                }
                acc.event_ids.push(event_id)
                if status_rank >= acc.status_rank {
                  acc.status = status
                  acc.status_rank = status_rank
                  acc.is_terminal = is_terminal
                }
                match title {
                  Some(t) if t.length() > 0 => acc.title = Some(t)
                  _ => ()
                }
                match release_label {
                  Some(rl) if rl.length() > 0 => acc.release_label = Some(rl)
                  _ => ()
                }
                if acc.is_terminal {
                  acc.pending_reviews_event_idx = -1
                } else if has_pending {
                  acc.pending_reviews_event_idx = event_id
                }
                if has_resolved {
                  acc.resolved_review_count = resolved_cnt
                }
                if unread {
                  acc.unread = true
                }
              }
              None => {
                pr_order.push(key)
                pr_by_key.set(key, {
                  key,
                  repository: repo,
                  number,
                  url,
                  title,
                  status,
                  status_rank,
                  is_terminal,
                  release_label,
                  pending_reviews_event_idx: if !is_terminal && has_pending {
                    event_id
                  } else {
                    -1
                  },
                  resolved_review_count: if has_resolved { resolved_cnt } else { 0 },
                  indices: [item_index],
                  event_ids: [event_id],
                  unread,
                })
              }
            }
          }
          None => ()
        }
      }
    None => ()
  }

  let active_keys : Map[String, Bool] = Map([])
  for key in pr_order {
    match pr_by_key.get(key) {
      Some(acc) => {
        if multi_event_mode && acc.indices.length() < 2 {
          for idx in acc.indices {
            match pr_index_owner.get(idx) {
              Some(owner) if owner == key => pr_index_owner.remove(idx)
              _ => ()
            }
          }
        } else {
          active_keys.set(key, true)
        }
      }
      None => ()
    }
  }

  let anchors_by_index : Map[Int, Array[PrFoldAcc]] = Map([])
  for key in pr_order {
    if !active_keys.contains(key) {
      continue
    }
    match pr_by_key.get(key) {
      Some(acc) => {
        let first_idx = acc.indices[0]
        match anchors_by_index.get(first_idx) {
          Some(list) => list.push(acc)
          None => anchors_by_index.set(first_idx, [acc])
        }
      }
      None => ()
    }
  }

  let out_entries : Array[Json] = []
  let active_keys_json : Array[Json] = []
  for key in pr_order {
    if active_keys.contains(key) {
      active_keys_json.push(Json::string(key))
    }
  }

  for index = 0; index < item_count; index = index + 1 {
    if multi_slip_indices.contains(index) {
      let ms : Map[String, Json] = Map([])
      ms.set("kind", Json::string("multi_slip"))
      ms.set("itemIndex", Json::number(index.to_double()))
      out_entries.push(Json::object(ms))
    }
    match anchors_by_index.get(index) {
      Some(anchors) => {
        for acc in anchors {
          let id = "fold-pr:" + acc.key
          let has_pending = !acc.is_terminal && acc.pending_reviews_event_idx >= 0
          let review_state = if has_pending {
            "changes_requested"
          } else if acc.is_terminal {
            "settled"
          } else {
            review_states.get(acc.key).unwrap_or("pending_review")
          }
          let pending_review = review_state == "pending_review" ||
            review_state == "changes_requested" ||
            has_pending
          let needs_attention = acc.status == "ci_failed" ||
            acc.unread ||
            has_pending
          let expanded = expanded_set.contains(id)
          let collapsed = !expanded && !needs_attention
          let ev_ids_json : Array[Json] = []
          for eid in acc.event_ids {
            ev_ids_json.push(Json::number(eid.to_double()))
          }
          let ref_obj : Map[String, Json] = Map([])
          ref_obj.set("repository", Json::string(acc.repository))
          ref_obj.set("number", Json::number(acc.number.to_double()))
          ref_obj.set("url", Json::string(acc.url))
          match acc.title {
            Some(t) if t.length() > 0 => ref_obj.set("title", Json::string(t))
            _ => ()
          }
          let pe : Map[String, Json] = Map([])
          pe.set("kind", Json::string("pr_lifecycle"))
          pe.set("id", Json::string(id))
          pe.set("collapsed", Json::boolean(collapsed))
          pe.set("needsAttention", Json::boolean(needs_attention))
          pe.set("reviewState", Json::string(review_state))
          pe.set("pendingReview", Json::boolean(pending_review))
          pe.set("ref", Json::object(ref_obj))
          pe.set("status", Json::string(acc.status))
          pe.set(
            "statusLabel",
            Json::string(
              timeline_format_pr_status_label(acc.status, acc.release_label),
            ),
          )
          pe.set("eventIds", Json::array(ev_ids_json))
          match acc.release_label {
            Some(rl) if rl.length() > 0 =>
              pe.set("releaseLabel", Json::string(rl))
            _ => ()
          }
          if has_pending {
            pe.set(
              "pendingReviewsEventId",
              Json::number(acc.pending_reviews_event_idx.to_double()),
            )
          }
          if acc.resolved_review_count > 0 {
            pe.set(
              "resolvedReviewCount",
              Json::number(acc.resolved_review_count.to_double()),
            )
          }
          out_entries.push(Json::object(pe))
        }
        continue
      }
      None => ()
    }
    if pr_index_owner.contains(index) || multi_slip_indices.contains(index) {
      continue
    }
    let ie : Map[String, Json] = Map([])
    ie.set("kind", Json::string("item"))
    ie.set("itemIndex", Json::number(index.to_double()))
    out_entries.push(Json::object(ie))
  }

  let res : Map[String, Json] = Map([])
  res.set("activeKeys", Json::array(active_keys_json))
  res.set("entries", Json::array(out_entries))
  Json::object(res).stringify()
}
