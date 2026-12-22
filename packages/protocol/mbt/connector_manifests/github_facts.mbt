///|
pub(all) struct MbtGitHubPullRequestFactCheck {
  name : String
  url : String?
}

///|
pub(all) struct MbtGitHubPullRequestPendingReview {
  actor : String
  summary : String
  path : String?
  line : Double
  url : String?
}

///|
pub(all) struct MbtGitHubPullRequestLatestCi {
  sha : String
  state : String
  failed : FixedArray[MbtGitHubPullRequestFactCheck]?
  more : Double
}

///|
pub(all) struct MbtGitHubPullRequestStatusFact {
  repository : String
  number : Double
  url : String
  state : String
  title : String?
  reviewState : String?
  latestCi : MbtGitHubPullRequestLatestCi?
  releaseLabel : String?
  actor : String?
  pendingReviews : FixedArray[MbtGitHubPullRequestPendingReview]?
}

///|
let github_pr_fact_metadata_key : String = "xmatrixGitHubPullRequest"

///|
let github_wf_run_fact_metadata_key : String = "xmatrixGitHubWorkflowRun"

///|
let max_pending_reviews : Int = 20

///|
fn is_valid_pr_block_state(s : String) -> Bool {
  s == "open" ||
  s == "ci_running" ||
  s == "ci_failed" ||
  s == "ci_passed" ||
  s == "merged" ||
  s == "closed" ||
  s == "released"
}

///|
fn is_valid_pr_review_state(s : String) -> Bool {
  s == "pending_review" || s == "approved" || s == "changes_requested"
}

///|
fn is_valid_wf_group_state(s : String) -> Bool {
  s == "running" || s == "passed" || s == "failed" || s == "cancelled"
}

///|
fn is_valid_wf_entry_status(s : String) -> Bool {
  s == "running" ||
  s == "passed" ||
  s == "failed" ||
  s == "cancelled" ||
  s == "handed_off"
}

///|
#export_name("githubPullRequestBlockMessageId")
pub fn github_pull_request_block_message_id(
  repository : String,
  number : Double,
  channelId : String,
) -> String {
  bounded_github_fact_message_id(
    "app:github:pr:",
    repository,
    "#" + format_safe_int_double(number) + ":" + trim_js(channelId),
  )
}

///|
#export_name("githubPullRequestStatusLabel")
pub fn github_pull_request_status_label(
  state : String,
  reviewState : String?,
  releaseLabel : String?,
  pendingCount : Int,
) -> String {
  let pending_suffix = if pendingCount > 0 {
    " · " + pendingCount.to_string() + " 项待定"
  } else {
    ""
  }
  if state == "open" {
    "已开启" + pending_suffix
  } else if state == "ci_running" {
    "CI 运行中" + pending_suffix
  } else if state == "ci_failed" {
    "CI 失败" + pending_suffix
  } else if state == "ci_passed" {
    if pendingCount > 0 {
      "CI 通过 · 待修改 (" + pendingCount.to_string() + " 项待定)"
    } else {
      match reviewState {
        Some("approved") => "CI 通过 · 已批准"
        Some("changes_requested") => "CI 通过 · 待修改"
        _ => "CI 通过 · 待评审"
      }
    }
  } else if state == "merged" {
    "已合并"
  } else if state == "closed" {
    "已关闭"
  } else {
    match releaseLabel {
      Some(rl) => if rl.length() > 0 { "已发布 " + rl } else { "已发布" }
      None => "已发布"
    }
  }
}

///|
fn format_pending_review_bullet(item : MbtGitHubPullRequestPendingReview) -> String {
  let location = match item.path {
    Some(p) =>
      if p.length() > 0 {
        let line_part = if !item.line.is_nan() && item.line != 0.0 {
          ":" + format_safe_int_double(item.line)
        } else {
          ""
        }
        " (" + p + line_part + ")"
      } else {
        ""
      }
    None => ""
  }
  let link = match item.url {
    Some(u) => if u.length() > 0 { " ([查看](" + u + "))" } else { "" }
    None => ""
  }
  "- [待定] " + item.actor + location + ": " + item.summary + link
}

///|
#export_name("formatGitHubPullRequestStatusBody")
pub fn format_github_pull_request_status_body(
  fact : MbtGitHubPullRequestStatusFact,
) -> String {
  let ref_str = fact.repository + "#" + format_safe_int_double(fact.number)
  let link = "[" + ref_str + "](" + fact.url + ")"
  let title_part = match fact.title {
    Some(t) => {
      let tr = trim_js(t)
      if tr.length() > 0 {
        " " + tr
      } else {
        ""
      }
    }
    None => ""
  }
  let pending_count = match fact.pendingReviews {
    Some(arr) => arr.length()
    None => 0
  }
  let state_label = github_pull_request_status_label(
    fact.state,
    fact.reviewState,
    fact.releaseLabel,
    pending_count,
  )
  let actor_note = if fact.state == "merged" || fact.state == "closed" {
    match fact.actor {
      Some(a) => if a.length() > 0 { " (" + a + ")" } else { "" }
      None => ""
    }
  } else {
    ""
  }
  let buf = StringBuilder()
  buf.write_string(link + title_part + " · " + state_label + actor_note)
  match fact.latestCi {
    Some(ci) => {
      let sha = slice_str(ci.sha, 0, 7)
      buf.write_char('\n')
      if ci.state == "running" {
        buf.write_string("CI (" + sha + "): 运行中")
      } else if ci.state == "passed" {
        buf.write_string("CI (" + sha + "): 通过")
      } else {
        let failed_buf = StringBuilder()
        match ci.failed {
          Some(checks) => {
            let limit = if checks.length() < 10 { checks.length() } else { 10 }
            for i = 0; i < limit; i = i + 1 {
              if i > 0 {
                failed_buf.write_string(", ")
              }
              let chk = checks[i]
              match chk.url {
                Some(u) =>
                  if u.length() > 0 {
                    failed_buf.write_string("[" + chk.name + "](" + u + ")")
                  } else {
                    failed_buf.write_string(chk.name)
                  }
                None => failed_buf.write_string(chk.name)
              }
            }
          }
          None => ()
        }
        let failed_text = failed_buf.to_string()
        let more_text = if !ci.more.is_nan() && ci.more > 0.0 {
          "，另有 " + format_safe_int_double(ci.more) + " 项"
        } else {
          ""
        }
        let detail = if failed_text.length() > 0 {
          ": " + failed_text + more_text
        } else {
          ""
        }
        buf.write_string("CI (" + sha + "): 失败" + detail)
      }
    }
    None => ()
  }
  let settled = fact.state == "merged" ||
    fact.state == "closed" ||
    fact.state == "released"
  if !settled {
    match fact.pendingReviews {
      Some(items) =>
        for item in items {
          buf.write_char('\n')
          buf.write_string(format_pending_review_bullet(item))
        }
      None => ()
    }
  }
  buf.to_string()
}

///|
fn parse_pr_checks_json(raw : Json?) -> Array[Json] {
  let out : Array[Json] = []
  match raw {
    Some(Array(items)) =>
      for entry in items {
        match j_record(entry) {
          Some(chk) =>
            match non_empty_fact_string_json(j_prop(chk, "name")) {
              Some(name) => {
                let m : Map[String, Json] = Map([])
                m["name"] = Json::string(name)
                match non_empty_fact_string_json(j_prop(chk, "url")) {
                  Some(u) => if is_https_url(u) { m["url"] = Json::string(u) }
                  None => ()
                }
                out.push(Json::object(m))
              }
              None => ()
            }
          None => ()
        }
      }
    _ => ()
  }
  out
}

///|
fn parse_pr_latest_ci_json(raw : Json?) -> Json? {
  let entry = match raw {
    Some(v) =>
      match j_record(v) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  let sha = match non_empty_fact_string_json(j_prop(entry, "sha")) {
    Some(s) => s
    None => return None
  }
  let state = match raw_string_json(j_prop(entry, "state")) {
    Some(s) =>
      if s == "running" || s == "passed" || s == "failed" {
        s
      } else {
        return None
      }
    None => return None
  }
  let out : Map[String, Json] = Map([])
  out["sha"] = Json::string(sha)
  out["state"] = Json::string(state)
  let failed = parse_pr_checks_json(j_prop(entry, "failed"))
  if failed.length() > 0 {
    out["failed"] = Json::array(failed)
  }
  match json_positive_safe_int_double(j_prop(entry, "more")) {
    Some(more) => out["more"] = Json::number(more)
    None => ()
  }
  match iso_fact_timestamp_json(j_prop(entry, "startedAt")) {
    Some(sa) => out["startedAt"] = Json::string(sa)
    None => ()
  }
  match non_empty_fact_string_json(j_prop(entry, "settledAt")) {
    Some(se) => out["settledAt"] = Json::string(se)
    None => ()
  }
  Some(Json::object(out))
}

///|
fn parse_pr_pending_reviews_json(raw : Json?) -> Array[Json] {
  let out : Array[Json] = []
  match raw {
    Some(Array(entries)) =>
      for entry in entries {
        if out.length() >= max_pending_reviews {
          break
        }
        match j_record(entry) {
          Some(item) => {
            let id = non_empty_fact_string_json(j_prop(item, "id"))
            let kind = match raw_string_json(j_prop(item, "kind")) {
              Some(k) =>
                if k == "changes_requested" || k == "review_comment" {
                  Some(k)
                } else {
                  None
                }
              None => None
            }
            let actor = non_empty_fact_string_json(j_prop(item, "actor"))
            let summary = non_empty_fact_string_json(j_prop(item, "summary"))
            match (id, kind, actor, summary) {
              (Some(id_v), Some(kind_v), Some(actor_v), Some(sum_v)) => {
                let m : Map[String, Json] = Map([])
                m["id"] = Json::string(id_v)
                m["kind"] = Json::string(kind_v)
                m["actor"] = Json::string(actor_v)
                m["summary"] = Json::string(sum_v)
                match non_empty_fact_string_json(j_prop(item, "path")) {
                  Some(p) => m["path"] = Json::string(p)
                  None => ()
                }
                match json_positive_safe_int_double(j_prop(item, "line")) {
                  Some(ln) => m["line"] = Json::number(ln)
                  None => ()
                }
                match non_empty_fact_string_json(j_prop(item, "url")) {
                  Some(u) =>
                    if is_github_https_url(u) {
                      m["url"] = Json::string(u)
                    }
                  None => ()
                }
                match json_positive_safe_int_double(j_prop(item, "reviewId")) {
                  Some(rid) => m["reviewId"] = Json::number(rid)
                  None => ()
                }
                match json_positive_safe_int_double(j_prop(item, "commentId")) {
                  Some(cid) => m["commentId"] = Json::number(cid)
                  None => ()
                }
                match non_empty_fact_string_json(j_prop(item, "threadId")) {
                  Some(tid) => m["threadId"] = Json::string(tid)
                  None => ()
                }
                match non_empty_fact_string_json(j_prop(item, "createdAt")) {
                  Some(ca) => m["createdAt"] = Json::string(ca)
                  None => ()
                }
                out.push(Json::object(m))
              }
              _ => ()
            }
          }
          None => ()
        }
      }
    _ => ()
  }
  out
}

///|
#export_name("githubPullRequestFactOfJson")
pub fn github_pull_request_fact_of_json(metadataJson : String) -> String? {
  let root = match parse_wrapped_json(metadataJson) {
    Some(v) =>
      match j_record(v) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  let fact = match j_prop(root, github_pr_fact_metadata_key) {
    Some(v) =>
      match j_record(v) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  let repository = match raw_string_json(j_prop(fact, "repository")) {
    Some(r) => if r.length() > 0 { r } else { return None }
    None => return None
  }
  let url = match raw_string_json(j_prop(fact, "url")) {
    Some(u) => if is_github_https_url(u) { u } else { return None }
    None => return None
  }
  let number = match json_safe_int_double(j_prop(fact, "number")) {
    Some(n) => n
    None => return None
  }
  let event = match raw_string_json(j_prop(fact, "event")) {
    Some(e) => e
    None => return None
  }
  let out : Map[String, Json] = Map([])
  out["repository"] = Json::string(repository)
  out["number"] = Json::number(number)
  out["url"] = Json::string(url)
  out["event"] = Json::string(event)
  if event == "status" {
    let state = match raw_string_json(j_prop(fact, "state")) {
      Some(s) => if is_valid_pr_block_state(s) { s } else { return None }
      None => return None
    }
    out["state"] = Json::string(state)
    match non_empty_fact_string_json(j_prop(fact, "title")) {
      Some(t) => out["title"] = Json::string(t)
      None => ()
    }
    match raw_string_json(j_prop(fact, "reviewState")) {
      Some(rs) =>
        if is_valid_pr_review_state(rs) {
          out["reviewState"] = Json::string(rs)
        }
      None => ()
    }
    match parse_pr_latest_ci_json(j_prop(fact, "latestCi")) {
      Some(ci) => out["latestCi"] = ci
      None => ()
    }
    match non_empty_fact_string_json(j_prop(fact, "mergeCommitSha")) {
      Some(mcs) =>
        if is_hex_sha_7_to_40(mcs) {
          out["mergeCommitSha"] = Json::string(mcs)
        }
      None => ()
    }
    match non_empty_fact_string_json(j_prop(fact, "releaseLabel")) {
      Some(rl) => out["releaseLabel"] = Json::string(rl)
      None => ()
    }
    match non_empty_fact_string_json(j_prop(fact, "lastAlertedCiSha")) {
      Some(las) =>
        if is_hex_sha_7_to_40(las) {
          out["lastAlertedCiSha"] = Json::string(las)
        }
      None => ()
    }
    match raw_string_json(j_prop(fact, "lastCiState")) {
      Some(lcs) =>
        if lcs == "passed" || lcs == "failed" {
          out["lastCiState"] = Json::string(lcs)
        }
      None => ()
    }
    match non_empty_fact_string_json(j_prop(fact, "actor")) {
      Some(act) => out["actor"] = Json::string(act)
      None => ()
    }
    let pending = parse_pr_pending_reviews_json(j_prop(fact, "pendingReviews"))
    if pending.length() > 0 {
      out["pendingReviews"] = Json::array(pending)
    }
    match json_positive_safe_int_double(j_prop(fact, "resolvedReviewCount")) {
      Some(rrc) => out["resolvedReviewCount"] = Json::number(rrc)
      None => ()
    }
    return Some(Json::object(out).stringify())
  }
  let sha = match raw_string_json(j_prop(fact, "sha")) {
    Some(s) => s
    None => ""
  }
  if event == "subscribed" {
    match raw_string_json(j_prop(fact, "title")) {
      Some(t) => if t.length() > 0 { out["title"] = Json::string(t) }
      None => ()
    }
    return Some(Json::object(out).stringify())
  }
  if event == "ci_passed" {
    out["sha"] = Json::string(sha)
    return Some(Json::object(out).stringify())
  }
  if event == "ci_failed" {
    out["sha"] = Json::string(sha)
    out["failed"] = Json::array(parse_pr_checks_json(j_prop(fact, "failed")))
    let more = match json_positive_safe_int_double(j_prop(fact, "more")) {
      Some(m) => m
      None => 0.0
    }
    out["more"] = Json::number(more)
    return Some(Json::object(out).stringify())
  }
  let actor_opt = raw_string_json(j_prop(fact, "actor"))
  if event == "merged" || event == "closed" {
    let title = match raw_string_json(j_prop(fact, "title")) {
      Some(t) => t
      None => ""
    }
    out["title"] = Json::string(title)
    match actor_opt {
      Some(a) => if a.length() > 0 { out["actor"] = Json::string(a) }
      None => ()
    }
    return Some(Json::object(out).stringify())
  }
  let words = match raw_string_json(j_prop(fact, "words")) {
    Some(w) => w
    None => ""
  }
  let actor = match actor_opt {
    Some(a) => if a.length() > 0 { a } else { return None }
    None => return None
  }
  if event == "reviewed" {
    out["actor"] = Json::string(actor)
    let verdict = match raw_string_json(j_prop(fact, "verdict")) {
      Some(v) => if v.length() > 0 { v } else { "reviewed" }
      None => "reviewed"
    }
    out["verdict"] = Json::string(verdict)
    out["words"] = Json::string(words)
    return Some(Json::object(out).stringify())
  }
  if event == "commented" {
    out["actor"] = Json::string(actor)
    out["words"] = Json::string(words)
    match raw_string_json(j_prop(fact, "path")) {
      Some(p) => if p.length() > 0 { out["path"] = Json::string(p) }
      None => ()
    }
    match raw_string_json(j_prop(fact, "commentUrl")) {
      Some(cu) =>
        if is_github_https_url(cu) {
          out["commentUrl"] = Json::string(cu)
        }
      None => ()
    }
    return Some(Json::object(out).stringify())
  }
  None
}

///|
#export_name("normalizeGitHubWorkflowRunName")
pub fn normalize_github_workflow_run_name(name : String) -> String {
  let trimmed = trim_js(name)
  let base = if trimmed.length() > 0 { trimmed } else { "Workflow run" }
  let len = base.length()
  if len < 40 {
    return base
  }
  let buf = StringBuilder()
  let mut i = 0
  while i < len {
    if i + 40 <= len &&
      (i == 0 || !is_word_char(base.code_unit_at(i - 1).to_int())) &&
      (i + 40 == len || !is_word_char(base.code_unit_at(i + 40).to_int())) {
      let mut all_hex = true
      for j = 0; j < 40; j = j + 1 {
        if !is_lower_hex_char(base.code_unit_at(i + j).to_int()) {
          all_hex = false
          break
        }
      }
      if all_hex {
        buf.write_string(slice_str(base, i, i + 7))
        i = i + 40
        continue
      }
    }
    buf.write_string(slice_str(base, i, i + 1))
    i = i + 1
  }
  buf.to_string()
}

///|
#export_name("githubCommitRunBlockMessageId")
pub fn github_commit_run_block_message_id(
  repository : String,
  commitSha : String,
  channelId : String,
) -> String {
  let sha = slice_str(trim_js(commitSha).to_lower(), 0, 7)
  bounded_github_fact_message_id(
    "app:github:commit:",
    repository,
    "@" + sha + ":" + trim_js(channelId),
  )
}

///|
#export_name("githubStandaloneRunBlockMessageId")
pub fn github_standalone_run_block_message_id(
  runId : Double,
  channelId : String,
) -> String {
  slice_str(
    "app:github:run:" + format_safe_int_double(runId) + ":" + trim_js(channelId),
    0,
    200,
  )
}

///|
#export_name("githubWorkflowRunGroupStateLabel")
pub fn github_workflow_run_group_state_label(state : String) -> String {
  if state == "running" {
    "运行中"
  } else if state == "passed" {
    "已通过"
  } else if state == "failed" {
    "失败"
  } else {
    "已取消"
  }
}

///|
fn workflow_run_failure_verdict_label(verdict : String?) -> String {
  let v = match verdict {
    Some(s) => s
    None => return "失败"
  }
  if v.length() == 0 || v == "failed" {
    "失败"
  } else if v == "timed_out" {
    "失败（超时）"
  } else if v == "action_required" {
    "失败（需要处理）"
  } else if v == "startup_failure" {
    "启动失败"
  } else if v == "stale" {
    "失败（已过期）"
  } else {
    "失败（" + v + "）"
  }
}

///|
#export_name("githubWorkflowRunEntryStatusLabel")
pub fn github_workflow_run_entry_status_label(
  status : String,
  verdict : String?,
  replacedByRunId : Double,
) -> String {
  if status == "running" {
    "运行中"
  } else if status == "passed" {
    "通过"
  } else if status == "failed" {
    workflow_run_failure_verdict_label(verdict)
  } else if status == "cancelled" {
    "已取消"
  } else if replacedByRunId != 0.0 && !replacedByRunId.is_nan() {
    "已取消（由 #" + format_safe_int_double(replacedByRunId) + " 接替）"
  } else {
    "已取消（已接替）"
  }
}

///|
fn format_run_ref_label(
  name : String,
  number_opt : Double?,
  url : String,
) -> String {
  let norm_name = normalize_github_workflow_run_name(name)
  let num_part = match number_opt {
    Some(n) =>
      if n != 0.0 && !n.is_nan() {
        " #" + format_safe_int_double(n)
      } else {
        ""
      }
    None => ""
  }
  "[" + norm_name + num_part + "](" + url + ")"
}

///|
fn extract_run_ref_fields(m : Map[String, Json]) -> (String, Double?, String)? {
  let name = match raw_string_json(j_prop(m, "name")) {
    Some(s) => s
    None => return None
  }
  let url = match raw_string_json(j_prop(m, "url")) {
    Some(s) => s
    None => return None
  }
  let num = json_safe_int_double(j_prop(m, "number"))
  Some((name, num, url))
}

///|
#export_name("formatGitHubWorkflowRunFactJson")
pub fn format_github_workflow_run_fact_json(factJson : String) -> String? {
  let fact = match parse_wrapped_json(factJson) {
    Some(v) =>
      match j_record(v) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  let kind = match raw_string_json(j_prop(fact, "kind")) {
    Some(k) => k
    None => return None
  }
  let repository = match raw_string_json(j_prop(fact, "repository")) {
    Some(r) => r
    None => return None
  }
  if kind == "group" {
    let state = match raw_string_json(j_prop(fact, "state")) {
      Some(s) => s
      None => return None
    }
    let state_label = github_workflow_run_group_state_label(state)
    let runs_arr : Array[Map[String, Json]] = []
    match j_prop(fact, "runs") {
      Some(Array(items)) =>
        for item in items {
          match j_record(item) {
            Some(rm) => runs_arr.push(rm)
            None => ()
          }
        }
      _ => ()
    }
    let format_entry_line = (entry : Map[String, Json]) => {
      let (ename, enum_opt, eurl) = match extract_run_ref_fields(entry) {
        Some(t) => t
        None => ("Workflow run", None, "")
      }
      let status = match raw_string_json(j_prop(entry, "status")) {
        Some(st) => st
        None => "cancelled"
      }
      let verdict = raw_string_json(j_prop(entry, "verdict"))
      let replaced_id = match json_safe_int_double(j_prop(entry, "replacedByRunId")) {
        Some(id) => id
        None => 0.0
      }
      "- " +
      format_run_ref_label(ename, enum_opt, eurl) +
      " · " +
      github_workflow_run_entry_status_label(status, verdict, replaced_id)
    }
    match raw_string_json(j_prop(fact, "commitSha")) {
      Some(cs) =>
        if cs.length() > 0 {
          let head = "Commit `" +
            slice_str(cs, 0, 7) +
            "`（" +
            repository +
            "）· " +
            state_label
          if runs_arr.length() == 0 {
            return Some(head)
          }
          let buf = StringBuilder()
          buf.write_string(head)
          for entry in runs_arr {
            buf.write_char('\n')
            buf.write_string(format_entry_line(entry))
          }
          return Some(buf.to_string())
        }
      None => ()
    }
    let head = if runs_arr.length() > 0 {
      let primary = runs_arr[runs_arr.length() - 1]
      let (pname, pnum_opt, purl) = match extract_run_ref_fields(primary) {
        Some(t) => t
        None => ("Workflow run", None, "")
      }
      format_run_ref_label(pname, pnum_opt, purl) +
      "（" +
      repository +
      "）· " +
      state_label
    } else {
      "工作流（" + repository + "）· " + state_label
    }
    if runs_arr.length() <= 1 {
      return Some(head)
    }
    let buf = StringBuilder()
    buf.write_string(head)
    for entry in runs_arr {
      buf.write_char('\n')
      buf.write_string(format_entry_line(entry))
    }
    return Some(buf.to_string())
  }
  let run_obj = match j_prop(fact, "run") {
    Some(v) =>
      match j_record(v) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  let (rname, rnum_opt, rurl) = match extract_run_ref_fields(run_obj) {
    Some(t) => t
    None => return None
  }
  let lead = "Workflow run " +
    format_run_ref_label(rname, rnum_opt, rurl) +
    " in " +
    repository
  if kind == "completed" {
    let verdict = match raw_string_json(j_prop(fact, "verdict")) {
      Some(v) => v
      None => return None
    }
    return Some(lead + " " + verdict + ".")
  }
  if kind == "handed_off" || kind == "replaced_and_completed" {
    let rep_obj = match j_prop(fact, "replacedBy") {
      Some(v) =>
        match j_record(v) {
          Some(m) => m
          None => return None
        }
      None => return None
    }
    let (rep_name, rep_num, rep_url) = match extract_run_ref_fields(rep_obj) {
      Some(t) => t
      None => return None
    }
    let rep_label = format_run_ref_label(rep_name, rep_num, rep_url)
    if kind == "handed_off" {
      return Some(
        lead +
        " was cancelled; " +
        rep_label +
        " took its place, and this conversation follows it now.",
      )
    }
    let verdict = match raw_string_json(j_prop(fact, "verdict")) {
      Some(v) => v
      None => return None
    }
    return Some(
      lead +
      " was cancelled; " +
      rep_label +
      " took its place and " +
      verdict +
      ".",
    )
  }
  None
}

///|
fn parse_wf_run_ref_record(record : Map[String, Json]) -> (String, Double?, String)? {
  let name = match non_empty_fact_string_json(j_prop(record, "name")) {
    Some(n) => normalize_github_workflow_run_name(n)
    None => return None
  }
  let url = match non_empty_fact_string_json(j_prop(record, "url")) {
    Some(u) => if is_github_https_url(u) { u } else { return None }
    None => return None
  }
  let num_prop = j_prop(record, "number")
  let num_opt = match num_prop {
    Some(_) =>
      match json_positive_safe_int_double(num_prop) {
        Some(n) => Some(n)
        None => return None
      }
    None => None
  }
  Some((name, num_opt, url))
}

///|
fn wf_run_ref_to_json(name : String, num_opt : Double?, url : String) -> Json {
  let m : Map[String, Json] = Map([])
  m["name"] = Json::string(name)
  match num_opt {
    Some(n) => m["number"] = Json::number(n)
    None => ()
  }
  m["url"] = Json::string(url)
  Json::object(m)
}

///|
fn parse_wf_group_entry_json(value : Json) -> Json? {
  let record = match j_record(value) {
    Some(m) => m
    None => return None
  }
  let run_id = match json_positive_safe_int_double(j_prop(record, "runId")) {
    Some(id) => id
    None => return None
  }
  let (name, num_opt, url) = match parse_wf_run_ref_record(record) {
    Some(t) => t
    None => return None
  }
  let status = match raw_string_json(j_prop(record, "status")) {
    Some(st) => if is_valid_wf_entry_status(st) { st } else { return None }
    None => return None
  }
  let out : Map[String, Json] = Map([])
  out["runId"] = Json::number(run_id)
  match json_positive_safe_int_double(j_prop(record, "attempt")) {
    Some(att) => out["attempt"] = Json::number(att)
    None => ()
  }
  out["name"] = Json::string(name)
  match num_opt {
    Some(n) => out["number"] = Json::number(n)
    None => ()
  }
  out["url"] = Json::string(url)
  out["status"] = Json::string(status)
  match non_empty_fact_string_json(j_prop(record, "verdict")) {
    Some(v) => out["verdict"] = Json::string(v)
    None => ()
  }
  match json_positive_safe_int_double(j_prop(record, "replacedByRunId")) {
    Some(rid) => out["replacedByRunId"] = Json::number(rid)
    None => ()
  }
  match iso_fact_timestamp_json(j_prop(record, "startedAt")) {
    Some(sa) => out["startedAt"] = Json::string(sa)
    None => ()
  }
  Some(Json::object(out))
}

///|
#export_name("githubWorkflowRunFactOfJson")
pub fn github_workflow_run_fact_of_json(metadataJson : String) -> String? {
  let root = match parse_wrapped_json(metadataJson) {
    Some(v) =>
      match j_record(v) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  let fact = match j_prop(root, github_wf_run_fact_metadata_key) {
    Some(v) =>
      match j_record(v) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  let repository = match non_empty_fact_string_json(j_prop(fact, "repository")) {
    Some(r) => r
    None => return None
  }
  let kind = match raw_string_json(j_prop(fact, "kind")) {
    Some(k) => k
    None => return None
  }
  if kind == "group" {
    let state = match raw_string_json(j_prop(fact, "state")) {
      Some(s) => if is_valid_wf_group_state(s) { s } else { return None }
      None => return None
    }
    let runs : Array[Json] = []
    match j_prop(fact, "runs") {
      Some(Array(items)) =>
        for item in items {
          match parse_wf_group_entry_json(item) {
            Some(parsed) => runs.push(parsed)
            None => ()
          }
        }
      _ => ()
    }
    if runs.length() == 0 {
      return None
    }
    let out : Map[String, Json] = Map([])
    out["kind"] = Json::string("group")
    out["repository"] = Json::string(repository)
    match non_empty_fact_string_json(j_prop(fact, "commitSha")) {
      Some(cs) =>
        if is_hex_sha_7_to_40(cs) {
          out["commitSha"] = Json::string(slice_str(cs.to_lower(), 0, 7))
        }
      None => ()
    }
    out["state"] = Json::string(state)
    out["runs"] = Json::array(runs)
    match non_empty_fact_string_json(j_prop(fact, "lastAlertedFailureKey")) {
      Some(k) => out["lastAlertedFailureKey"] = Json::string(k)
      None => ()
    }
    return Some(Json::object(out).stringify())
  }
  let run_rec = match j_prop(fact, "run") {
    Some(v) =>
      match j_record(v) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  let (rname, rnum, rurl) = match parse_wf_run_ref_record(run_rec) {
    Some(t) => t
    None => return None
  }
  let run_json = wf_run_ref_to_json(rname, rnum, rurl)
  if kind == "completed" {
    let verdict = match non_empty_fact_string_json(j_prop(fact, "verdict")) {
      Some(v) => v
      None => return None
    }
    let out : Map[String, Json] = Map([])
    out["kind"] = Json::string("completed")
    out["repository"] = Json::string(repository)
    out["run"] = run_json
    out["verdict"] = Json::string(verdict)
    return Some(Json::object(out).stringify())
  }
  let rep_rec = match j_prop(fact, "replacedBy") {
    Some(v) =>
      match j_record(v) {
        Some(m) => m
        None => return None
      }
    None => return None
  }
  let (rep_name, rep_num, rep_url) = match parse_wf_run_ref_record(rep_rec) {
    Some(t) => t
    None => return None
  }
  let rep_json = wf_run_ref_to_json(rep_name, rep_num, rep_url)
  if kind == "handed_off" {
    let out : Map[String, Json] = Map([])
    out["kind"] = Json::string("handed_off")
    out["repository"] = Json::string(repository)
    out["run"] = run_json
    out["replacedBy"] = rep_json
    return Some(Json::object(out).stringify())
  }
  if kind == "replaced_and_completed" {
    let verdict = match non_empty_fact_string_json(j_prop(fact, "verdict")) {
      Some(v) => v
      None => return None
    }
    let out : Map[String, Json] = Map([])
    out["kind"] = Json::string("replaced_and_completed")
    out["repository"] = Json::string(repository)
    out["run"] = run_json
    out["replacedBy"] = rep_json
    out["verdict"] = Json::string(verdict)
    return Some(Json::object(out).stringify())
  }
  None
}

///|
fn parse_positive_safe_int_digits(digits : String) -> Double? {
  let len = digits.length()
  if len == 0 || len > 16 {
    return None
  }
  let mut acc = 0.0
  for i = 0; i < len; i = i + 1 {
    let c = digits.code_unit_at(i).to_int()
    if c < 0x30 || c > 0x39 {
      return None
    }
    acc = acc * 10.0 + (c - 0x30).to_double()
  }
  if acc > 0.0 && is_safe_integer_double(acc) {
    Some(acc)
  } else {
    None
  }
}

///|
fn is_verdict_token(s : String) -> Bool {
  let len = s.length()
  if len == 0 {
    return false
  }
  for i = 0; i < len; i = i + 1 {
    let c = s.code_unit_at(i).to_int()
    if !is_word_char(c) && c != 0x2D {
      return false
    }
  }
  true
}

///|
fn parse_legacy_run_link_from(
  s : String,
  pos : Int,
  min_search : Int,
) -> (Json, Int, Int)? {
  if pos >= s.length() || s.code_unit_at(pos).to_int() != 0x5B {
    return None
  }
  let marker = "](https://github.com/"
  let mut search_from = if min_search > pos + 2 { min_search } else { pos + 2 }
  while search_from < s.length() {
    let close_idx = str_index_of_from(s, marker, search_from)
    if close_idx < 0 {
      return None
    }
    for k = pos + 1; k < close_idx; k = k + 1 {
      if is_line_terminator(s.code_unit_at(k).to_int()) {
        return None
      }
    }
    let url_start = close_idx + 2
    let url_tail_start = close_idx + marker.length()
    let mut url_end = url_tail_start
    while url_end < s.length() {
      let ch = s.code_unit_at(url_end).to_int()
      if ch == 0x29 || is_js_ws(ch) {
        break
      }
      url_end = url_end + 1
    }
    if url_end > url_tail_start &&
      url_end < s.length() &&
      s.code_unit_at(url_end).to_int() == 0x29 {
      let inside = slice_str(s, pos + 1, close_idx)
      let url = slice_str(s, url_start, url_end)
      let mut digits_start = inside.length()
      while digits_start > 0 {
        let ch = inside.code_unit_at(digits_start - 1).to_int()
        if ch >= 0x30 && ch <= 0x39 {
          digits_start = digits_start - 1
        } else {
          break
        }
      }
      let (raw_name, num_opt) = if digits_start < inside.length() &&
        digits_start >= 3 &&
        inside.code_unit_at(digits_start - 1).to_int() == 0x23 &&
        inside.code_unit_at(digits_start - 2).to_int() == 0x20 {
        (
          slice_str(inside, 0, digits_start - 2),
          parse_positive_safe_int_digits(
            slice_str(inside, digits_start, inside.length()),
          ),
        )
      } else {
        (inside, None)
      }
      let ref_json = wf_run_ref_to_json(
        normalize_github_workflow_run_name(raw_name),
        num_opt,
        url,
      )
      return Some((ref_json, url_end + 1, close_idx + 1))
    }
    search_from = close_idx + 1
  }
  None
}

///|
#export_name("parseLegacyGitHubWorkflowRunBodyJson")
pub fn parse_legacy_github_workflow_run_body_json(body : String) -> String? {
  let trimmed = trim_js(body)
  let lead = "Workflow run "
  if !str_starts_with(trimmed, lead) || !str_ends_with(trimmed, ".") {
    return None
  }
  let mut min_search1 = lead.length() + 2
  while min_search1 < trimmed.length() {
    let (run_json, after_link1, next_search1) = match
      parse_legacy_run_link_from(trimmed, lead.length(), min_search1) {
      Some(t) => t
      None => return None
    }
    let tail1 = slice_str(trimmed, after_link1, trimmed.length())
    if str_starts_with(tail1, " in ") {
      let repo_start = after_link1 + 4
      let mut repo_end = repo_start
      while repo_end < trimmed.length() &&
            !is_js_ws(trimmed.code_unit_at(repo_end).to_int()) {
        repo_end = repo_end + 1
      }
      if repo_end > repo_start &&
        repo_end < trimmed.length() &&
        trimmed.code_unit_at(repo_end).to_int() == 0x20 {
        let repository = slice_str(trimmed, repo_start, repo_end)
        let after_repo = slice_str(trimmed, repo_end, trimmed.length())
        let maybe_verdict = slice_str(after_repo, 1, after_repo.length() - 1)
        if is_verdict_token(maybe_verdict) {
          let out : Map[String, Json] = Map([])
          out["kind"] = Json::string("completed")
          out["repository"] = Json::string(repository)
          out["run"] = run_json
          out["verdict"] = Json::string(maybe_verdict)
          return Some(Json::object(out).stringify())
        }
        let cancelled_sep = " was cancelled; "
        if str_starts_with(after_repo, cancelled_sep) {
          let link2_pos = repo_end + cancelled_sep.length()
          let mut min_search2 = link2_pos + 2
          while min_search2 < trimmed.length() {
            let (rep_json, after_link2, next_search2) = match
              parse_legacy_run_link_from(trimmed, link2_pos, min_search2) {
              Some(t2) => t2
              None => break
            }
            let tail2 = slice_str(trimmed, after_link2, trimmed.length())
            let took_prefix = " took its place"
            if str_starts_with(tail2, took_prefix) {
              let ending = slice_str(tail2, took_prefix.length(), tail2.length())
              if ending == ", and this conversation follows it now." {
                let out : Map[String, Json] = Map([])
                out["kind"] = Json::string("handed_off")
                out["repository"] = Json::string(repository)
                out["run"] = run_json
                out["replacedBy"] = rep_json
                return Some(Json::object(out).stringify())
              }
              if str_starts_with(ending, " and ") && str_ends_with(ending, ".") {
                let v2 = slice_str(ending, 5, ending.length() - 1)
                if is_verdict_token(v2) {
                  let out : Map[String, Json] = Map([])
                  out["kind"] = Json::string("replaced_and_completed")
                  out["repository"] = Json::string(repository)
                  out["run"] = run_json
                  out["replacedBy"] = rep_json
                  out["verdict"] = Json::string(v2)
                  return Some(Json::object(out).stringify())
                }
              }
            }
            min_search2 = next_search2
          }
        }
      }
    }
    min_search1 = next_search1
  }
  None
}
