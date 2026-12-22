///|
pub(all) struct MbtGitHubRepoIdentity {
  owner : String
  repo : String
  sourceRef : String
  url : String
}

///|
pub(all) struct MbtGitHubSubscriptionSelection {
  features : FixedArray[String]
  exceptions : FixedArray[String]
}

///|
pub(all) struct MbtGitHubSubscriptionAnchor {
  underMessageId : String?
  afterMessageId : String?
}

///|
pub(all) struct MbtGitHubWebhookEventSpec {
  body : String
  providerLabel : String
  feature : String?
  title : String
  url : String
  details : FixedArray[String]
  excerpt : String?
  factKey : String?
  hasFactRank : Bool
  factRank : Int
}

///|
fn gh_all_repository_features() -> Array[String] {
  [
    "issues", "pulls", "comments", "reviews", "commits", "checks", "status",
    "releases", "code-scanning",
  ]
}

///|
fn gh_is_repository_feature(s : String) -> Bool {
  match s {
    "issues" | "pulls" | "comments" | "reviews" | "commits" | "checks" |
    "status" | "releases" | "code-scanning" => true
    _ => false
  }
}

///|
fn gh_is_repo_name_char(c : Int) -> Bool {
  is_ascii_alnum(c) || c == 0x5F || c == 0x2E || c == 0x2D
}

///|
fn gh_is_word_char(c : Int) -> Bool {
  is_ascii_alnum(c) || c == 0x5F
}

///|
fn gh_is_word_boundary(s : String, pos : Int) -> Bool {
  let left_word = pos > 0 && gh_is_word_char(s.code_unit_at(pos - 1).to_int())
  let right_word = pos < s.length() && gh_is_word_char(s.code_unit_at(pos).to_int())
  left_word != right_word
}

///|
fn gh_is_zero_width_mention_char(c : Int) -> Bool {
  c == 0x200B || c == 0x200C || c == 0x200D || c == 0xFEFF
}

///|
fn gh_is_valid_login(login : String) -> Bool {
  let base = if str_ends_with(login, "[bot]") {
    slice_str(login, 0, login.length() - 5)
  } else {
    login
  }
  let len = base.length()
  if len < 1 || len > 39 {
    return false
  }
  let c0 = base.code_unit_at(0).to_int()
  if !is_ascii_lower(c0) && !is_ascii_digit(c0) {
    return false
  }
  for i = 1; i < len; i = i + 1 {
    let c = base.code_unit_at(i).to_int()
    if !is_ascii_lower(c) && !is_ascii_digit(c) && c != 0x2D {
      return false
    }
  }
  true
}

///|
fn gh_parse_exception_token(token : String) -> String? {
  let t = trim_js(token).to_lower()
  if !str_starts_with(t, "except:") {
    return None
  }
  let mut rest = slice_str(t, 7, t.length())
  if str_starts_with(rest, "@") {
    rest = slice_str(rest, 1, rest.length())
  }
  if gh_is_valid_login(rest) { Some(rest) } else { None }
}

///|
fn gh_split_ws_or_comma(s : String) -> Array[String] {
  let out : Array[String] = []
  let len = s.length()
  let mut i = 0
  while i < len {
    while i < len {
      let c = s.code_unit_at(i).to_int()
      if is_js_ws(c) || c == 0x2C {
        i = i + 1
      } else {
        break
      }
    }
    let start = i
    while i < len {
      let c = s.code_unit_at(i).to_int()
      if is_js_ws(c) || c == 0x2C {
        break
      }
      i = i + 1
    }
    if i > start {
      out.push(slice_str(s, start, i))
    }
  }
  out
}

///|
#export_name("githubIssueSourceRef")
pub fn github_issue_source_ref(repository : String, number : Int) -> String {
  ("github:issue:" + repository + "#" + number.to_string()).to_lower()
}

///|
#export_name("githubRepositoryIsPublic")
pub fn github_repository_is_public(
  hasPrivate : Bool,
  isPrivate : Bool,
  visibility : String,
) -> Bool {
  let vis = trim_js(visibility).to_lower()
  hasPrivate && !isPrivate && (vis.length() == 0 || vis == "public")
}

///|
#export_name("githubWebhookRepositoryIdentity")
pub fn github_webhook_repository_identity(
  ownerLogin : String,
  ownerName : String,
  repoName : String,
  htmlUrl : String,
) -> MbtGitHubRepoIdentity? {
  let ol = trim_js(ownerLogin)
  let owner = if ol.length() > 0 { ol } else { trim_js(ownerName) }
  let repo = trim_js(repoName)
  if owner.length() == 0 || repo.length() == 0 {
    return None
  }
  let u = trim_js(htmlUrl)
  let url = if u.length() > 0 { u } else { "https://github.com/" + owner + "/" + repo }
  Some({
    owner,
    repo,
    sourceRef: ("github:repo:" + owner + "/" + repo).to_lower(),
    url,
  })
}

///|
fn gh_find_repo_command_tail(body : String) -> String {
  let lower = body.to_lower()
  let len = lower.length()
  for i = 0; i < len; i = i + 1 {
    let c = lower.code_unit_at(i).to_int()
    if c != 0x40 && c != 0xFF20 {
      continue
    }
    if i > 0 && !is_js_ws(lower.code_unit_at(i - 1).to_int()) {
      continue
    }
    let mut p = i + 1
    while p < len && gh_is_zero_width_mention_char(lower.code_unit_at(p).to_int()) {
      p = p + 1
    }
    let sub_prefix = "github:subscribe:"
    let unsub_prefix = "github:unsubscribe:"
    if str_starts_with(slice_str(lower, p, len), sub_prefix) {
      p = p + sub_prefix.length()
    } else if str_starts_with(slice_str(lower, p, len), unsub_prefix) {
      p = p + unsub_prefix.length()
    } else {
      continue
    }
    let owner_start = p
    while p < len && gh_is_repo_name_char(lower.code_unit_at(p).to_int()) {
      p = p + 1
    }
    if p == owner_start || p >= len || lower.code_unit_at(p).to_int() != 0x2F {
      continue
    }
    p = p + 1
    let repo_start = p
    while p < len && gh_is_repo_name_char(lower.code_unit_at(p).to_int()) {
      p = p + 1
    }
    // Backtrack for \b if needed
    let mut repo_end = p
    while repo_end > repo_start && !gh_is_word_boundary(lower, repo_end) {
      repo_end = repo_end - 1
    }
    if repo_end > repo_start {
      return slice_str(body, repo_end, len)
    }
  }
  ""
}

///|
#export_name("githubSubscriptionSelectionFromCommand")
pub fn github_subscription_selection_from_command(
  body : String,
) -> MbtGitHubSubscriptionSelection {
  let tail = gh_find_repo_command_tail(body)
  let tokens = gh_split_ws_or_comma(tail)
  let features : Array[String] = []
  let feat_seen : Map[String, Bool] = Map([])
  let exceptions : Array[String] = []
  let exc_seen : Map[String, Bool] = Map([])
  for i = 0; i < tokens.length(); i = i + 1 {
    let norm = trim_js(tokens[i]).to_lower()
    if norm.length() == 0 {
      continue
    }
    if norm == "all" {
      let all = gh_all_repository_features()
      for k = 0; k < all.length(); k = k + 1 {
        let f = all[k]
        if !feat_seen.contains(f) {
          feat_seen[f] = true
          features.push(f)
        }
      }
      continue
    }
    match gh_parse_exception_token(norm) {
      Some(login) => {
        if !exc_seen.contains(login) {
          exc_seen[login] = true
          exceptions.push(login)
        }
        continue
      }
      None => ()
    }
    if !gh_is_repository_feature(norm) {
      break
    }
    if !feat_seen.contains(norm) {
      feat_seen[norm] = true
      features.push(norm)
    }
  }
  sort_strings_lex(exceptions)
  let final_features = if features.length() > 0 {
    features
  } else if exceptions.length() > 0 {
    []
  } else {
    ["issues", "comments"]
  }
  {
    features: to_fixed_array(final_features),
    exceptions: to_fixed_array(exceptions),
  }
}

///|
fn gh_match_positive_int_at(s : String, start : Int) -> Int {
  let len = s.length()
  if start >= len {
    return -1
  }
  let c0 = s.code_unit_at(start).to_int()
  if c0 < 0x31 || c0 > 0x39 {
    return -1
  }
  let mut p = start + 1
  while p < len && is_ascii_digit(s.code_unit_at(p).to_int()) {
    p = p + 1
  }
  if gh_is_word_boundary(s, p) { p } else { -1 }
}

///|
fn gh_find_issue_unsubscribe_tail(body : String) -> String {
  let lower = body.to_lower()
  let len = lower.length()
  // Pattern 1: (?:^|\s)[@＠][\u200B-\u200D\uFEFF]*github:unsubscribe:[^:\s]+:#?[1-9][0-9]*\b([\s\S]*)$
  for i = 0; i < len; i = i + 1 {
    let c = lower.code_unit_at(i).to_int()
    if c != 0x40 && c != 0xFF20 {
      continue
    }
    if i > 0 && !is_js_ws(lower.code_unit_at(i - 1).to_int()) {
      continue
    }
    let mut p = i + 1
    while p < len && gh_is_zero_width_mention_char(lower.code_unit_at(p).to_int()) {
      p = p + 1
    }
    let prefix = "github:unsubscribe:"
    if !str_starts_with(slice_str(lower, p, len), prefix) {
      continue
    }
    p = p + prefix.length()
    let repo_start = p
    while p < len {
      let ch = lower.code_unit_at(p).to_int()
      if ch == 0x3A || is_js_ws(ch) {
        break
      }
      p = p + 1
    }
    if p == repo_start || p >= len || lower.code_unit_at(p).to_int() != 0x3A {
      continue
    }
    p = p + 1
    if p < len && lower.code_unit_at(p).to_int() == 0x23 {
      p = p + 1
    }
    let num_end = gh_match_positive_int_at(lower, p)
    if num_end > 0 {
      return slice_str(body, num_end, len)
    }
  }
  // Pattern 2: https://github.com/<owner>/<repo>/(issues|pull)/<num>\b
  let gh_url = "https://github.com/"
  let mut search = 0
  while search < len {
    let idx = str_index_of_from(lower, gh_url, search)
    if idx < 0 {
      break
    }
    let mut p = idx + gh_url.length()
    let o_start = p
    while p < len && gh_is_repo_name_char(lower.code_unit_at(p).to_int()) {
      p = p + 1
    }
    if p > o_start && p < len && lower.code_unit_at(p).to_int() == 0x2F {
      p = p + 1
      let r_start = p
      while p < len && gh_is_repo_name_char(lower.code_unit_at(p).to_int()) {
        p = p + 1
      }
      if p > r_start {
        let rest = slice_str(lower, p, len)
        let kind_len = if str_starts_with(rest, "/issues/") {
          8
        } else if str_starts_with(rest, "/pull/") {
          6
        } else {
          0
        }
        if kind_len > 0 {
          let num_end = gh_match_positive_int_at(lower, p + kind_len)
          if num_end > 0 {
            return slice_str(body, num_end, len)
          }
        }
      }
    }
    search = idx + 1
  }
  // Pattern 3: \b<owner>/<repo>#<num>\b
  for i = 0; i < len; i = i + 1 {
    if !gh_is_repo_name_char(lower.code_unit_at(i).to_int()) || !gh_is_word_boundary(lower, i) {
      continue
    }
    let mut p = i
    while p < len && gh_is_repo_name_char(lower.code_unit_at(p).to_int()) {
      p = p + 1
    }
    if p > i && p < len && lower.code_unit_at(p).to_int() == 0x2F {
      p = p + 1
      let r_start = p
      while p < len && gh_is_repo_name_char(lower.code_unit_at(p).to_int()) {
        p = p + 1
      }
      if p > r_start && p < len && lower.code_unit_at(p).to_int() == 0x23 {
        let num_end = gh_match_positive_int_at(lower, p + 1)
        if num_end > 0 {
          return slice_str(body, num_end, len)
        }
      }
    }
  }
  ""
}

///|
#export_name("githubIssueUnsubscribeFeaturesFromCommand")
pub fn github_issue_unsubscribe_features_from_command(
  body : String,
) -> FixedArray[String] {
  let after_target = gh_find_issue_unsubscribe_tail(body)
  let tokens = gh_split_ws_or_comma(after_target)
  let features : Array[String] = []
  let seen : Map[String, Bool] = Map([])
  for i = 0; i < tokens.length(); i = i + 1 {
    let norm = trim_js(tokens[i]).to_lower()
    if norm.length() == 0 {
      continue
    }
    if norm == "all" {
      return to_fixed_array(gh_all_repository_features())
    }
    if !gh_is_repository_feature(norm) {
      break
    }
    if !seen.contains(norm) {
      seen[norm] = true
      features.push(norm)
    }
  }
  if features.length() > 0 {
    to_fixed_array(features)
  } else {
    to_fixed_array(gh_all_repository_features())
  }
}

///|
#export_name("githubSubscriptionExceptions")
pub fn github_subscription_exceptions(
  stored : FixedArray[String],
) -> FixedArray[String] {
  let out : Array[String] = []
  for i = 0; i < stored.length(); i = i + 1 {
    match gh_parse_exception_token(stored[i]) {
      Some(login) => out.push(login)
      None => ()
    }
  }
  to_fixed_array(out)
}

///|
#export_name("githubSubscriptionSubscriberToken")
pub fn github_subscription_subscriber_token(instanceId : String?) -> String? {
  match instanceId {
    None => None
    Some(raw) => {
      let t = trim_js(raw)
      if t.length() == 0 || t.length() > 200 { None } else { Some("subscriber:" + t) }
    }
  }
}

///|
#export_name("githubSubscriptionSubscribers")
pub fn github_subscription_subscribers(
  stored : FixedArray[String],
) -> FixedArray[String] {
  let seen : Map[String, Bool] = Map([])
  let out : Array[String] = []
  for i = 0; i < stored.length(); i = i + 1 {
    let val = stored[i]
    if !str_starts_with(val, "subscriber:") {
      continue
    }
    let id = trim_js(slice_str(val, 11, val.length()))
    if id.length() > 0 && id.length() <= 200 && !seen.contains(id) {
      seen[id] = true
      out.push(id)
    }
  }
  to_fixed_array(out)
}

///|
#export_name("withGitHubSubscriptionSubscribers")
pub fn with_github_subscription_subscribers(
  features : FixedArray[String],
  instanceIds : FixedArray[String],
) -> FixedArray[String] {
  let tokens : Array[String] = []
  for i = 0; i < instanceIds.length(); i = i + 1 {
    match github_subscription_subscriber_token(Some(instanceIds[i])) {
      Some(tok) => tokens.push(tok)
      None => ()
    }
  }
  if tokens.length() == 0 {
    return features
  }
  let seen : Map[String, Bool] = Map([])
  let out : Array[String] = []
  for i = 0; i < features.length(); i = i + 1 {
    let f = features[i]
    if !seen.contains(f) {
      seen[f] = true
      out.push(f)
    }
  }
  for i = 0; i < tokens.length(); i = i + 1 {
    let t = tokens[i]
    if !seen.contains(t) {
      seen[t] = true
      out.push(t)
    }
  }
  to_fixed_array(out)
}

///|
#export_name("githubSubscriptionAnchorToken")
pub fn github_subscription_anchor_token(
  underMessageId : String?,
  afterMessageId : String?,
) -> String? {
  match underMessageId {
    Some(u) => {
      let t = trim_js(u)
      if t.length() > 0 && t.length() <= 300 {
        return Some("anchor:under:" + t)
      }
    }
    None => ()
  }
  match afterMessageId {
    Some(a) => {
      let t = trim_js(a)
      if t.length() > 0 && t.length() <= 300 {
        return Some("anchor:after:" + t)
      }
    }
    None => ()
  }
  None
}

///|
#export_name("githubSubscriptionAnchor")
pub fn github_subscription_anchor(
  stored : FixedArray[String],
) -> MbtGitHubSubscriptionAnchor? {
  for i = 0; i < stored.length(); i = i + 1 {
    let val = stored[i]
    if str_starts_with(val, "anchor:under:") {
      let id = trim_js(slice_str(val, 13, val.length()))
      if id.length() > 0 && id.length() <= 300 {
        return Some({ underMessageId: Some(id), afterMessageId: None })
      }
    } else if str_starts_with(val, "anchor:after:") {
      let id = trim_js(slice_str(val, 13, val.length()))
      if id.length() > 0 && id.length() <= 300 {
        return Some({ underMessageId: None, afterMessageId: Some(id) })
      }
    }
  }
  None
}

///|
#export_name("withGitHubSubscriptionAnchor")
pub fn with_github_subscription_anchor(
  features : FixedArray[String],
  underMessageId : String?,
  afterMessageId : String?,
) -> FixedArray[String] {
  let tok = match github_subscription_anchor_token(underMessageId, afterMessageId) {
    Some(t) => t
    None => return features
  }
  let seen : Map[String, Bool] = Map([])
  let out : Array[String] = []
  for i = 0; i < features.length(); i = i + 1 {
    let item = features[i]
    if str_starts_with(item, "anchor:under:") || str_starts_with(item, "anchor:after:") {
      continue
    }
    if !seen.contains(item) {
      seen[item] = true
      out.push(item)
    }
  }
  if !seen.contains(tok) {
    out.push(tok)
  }
  to_fixed_array(out)
}

///|
#export_name("nextGitHubRepositoryFeatures")
pub fn next_github_repository_features(
  current : FixedArray[String],
  requested : FixedArray[String],
  action : String,
  requestedExceptions : FixedArray[String],
) -> FixedArray[String] {
  let existing : Map[String, Bool] = Map([])
  let exceptions : Map[String, Bool] = Map([])
  for i = 0; i < current.length(); i = i + 1 {
    let v = current[i]
    if gh_is_repository_feature(v) {
      existing[v] = true
    } else {
      match gh_parse_exception_token(v) {
        Some(login) => exceptions[login] = true
        None => ()
      }
    }
  }
  let is_sub = action == "subscribe"
  for i = 0; i < requested.length(); i = i + 1 {
    let f = requested[i]
    if is_sub { existing[f] = true } else { existing.remove(f) }
  }
  for i = 0; i < requestedExceptions.length(); i = i + 1 {
    let login = requestedExceptions[i]
    if is_sub { exceptions[login] = true } else { exceptions.remove(login) }
  }
  let out : Array[String] = []
  let ordered_all = gh_all_repository_features()
  for i = 0; i < ordered_all.length(); i = i + 1 {
    let f = ordered_all[i]
    if existing.contains(f) {
      out.push(f)
    }
  }
  if out.length() == 0 {
    return []
  }
  let sorted_exc : Array[String] = []
  for k, _ in exceptions {
    sorted_exc.push(k)
  }
  sort_strings_lex(sorted_exc)
  for i = 0; i < sorted_exc.length(); i = i + 1 {
    out.push("except:" + sorted_exc[i])
  }
  to_fixed_array(out)
}

///|
fn json_obj_field(obj : Map[String, Json], key : String) -> Json? {
  obj.get(key)
}

///|
fn json_as_obj(j : Json?) -> Map[String, Json] {
  match j {
    Some(Object(m)) => m
    _ => Map([])
  }
}

///|
fn json_text(j : Json?) -> String {
  match j {
    Some(String(s)) => trim_js(s)
    Some(Number(n, ..)) => {
      if is_safe_nonneg_int_double(n) && n <= 2147483647.0 {
        n.to_int().to_string()
      } else {
        n.to_string()
      }
    }
    _ => ""
  }
}

///|
fn json_safe_nonneg_int(j : Json?) -> Int {
  match j {
    Some(Number(n, ..)) =>
      if is_safe_nonneg_int_double(n) && n <= 2147483647.0 { n.to_int() } else { -1 }
    _ => -1
  }
}

///|
fn parse_json_obj_or_empty(raw : String) -> Map[String, Json] {
  try {
    match @json.parse(raw) {
      Object(m) => m
      _ => Map([])
    }
  } catch {
    _ => Map([])
  }
}

///|
#export_name("githubDeliveryExcepted")
pub fn github_delivery_excepted(
  payloadJson : String,
  exceptions : FixedArray[String],
) -> Bool {
  if exceptions.length() == 0 {
    return false
  }
  let payload = parse_json_obj_or_empty(payloadJson)
  let pull = json_as_obj(json_obj_field(payload, "pull_request"))
  let subject = if !pull.is_empty() { pull } else { json_as_obj(json_obj_field(payload, "issue")) }
  let actor = if !subject.is_empty() {
    json_text(json_obj_field(json_as_obj(json_obj_field(subject, "user")), "login"))
  } else {
    json_text(json_obj_field(json_as_obj(json_obj_field(payload, "sender")), "login"))
  }
  if actor.length() == 0 {
    return false
  }
  let lower = actor.to_lower()
  for i = 0; i < exceptions.length(); i = i + 1 {
    if exceptions[i] == lower {
      return true
    }
  }
  false
}

///|
#export_name("githubFeatureForWebhookEvent")
pub fn github_feature_for_webhook_event(
  event : String,
  refType : String,
) -> String? {
  match event {
    "push" => Some("commits")
    "issues" => Some("issues")
    "pull_request" => Some("pulls")
    "issue_comment" | "pull_request_review_comment" => Some("comments")
    "pull_request_review" | "pull_request_review_thread" => Some("reviews")
    "check_run" | "check_suite" => Some("checks")
    "release" => Some("releases")
    "code_scanning_alert" => Some("code-scanning")
    "status" | "workflow_run" | "deployment" | "deployment_status" => Some("status")
    "create" | "delete" => if trim_js(refType) == "repository" { None } else { Some("commits") }
    _ => None
  }
}

///|
fn gh_is_issue_like_event(event : String) -> Bool {
  match event {
    "issues" | "pull_request" | "issue_comment" | "pull_request_review" |
    "pull_request_review_comment" | "pull_request_review_thread" => true
    _ => false
  }
}

///|
fn gh_operational_obj(event : String, payload : Map[String, Json]) -> Map[String, Json] {
  match event {
    "check_run" => json_as_obj(json_obj_field(payload, "check_run"))
    "check_suite" => json_as_obj(json_obj_field(payload, "check_suite"))
    "workflow_run" => json_as_obj(json_obj_field(payload, "workflow_run"))
    "deployment_status" => json_as_obj(json_obj_field(payload, "deployment_status"))
    "deployment" => json_as_obj(json_obj_field(payload, "deployment"))
    "release" => json_as_obj(json_obj_field(payload, "release"))
    _ => payload
  }
}

///|
fn gh_strip_ref_prefix(raw : String) -> String {
  if str_starts_with(raw, "refs/heads/") {
    slice_str(raw, 11, raw.length())
  } else if str_starts_with(raw, "refs/tags/") {
    slice_str(raw, 10, raw.length())
  } else {
    raw
  }
}

///|
fn gh_first_non_empty(a : String, b : String) -> String {
  if a.length() > 0 { a } else { b }
}

///|
fn gh_code_scanning_rank(action : String) -> Int {
  match action {
    "created" | "appeared_in_branch" => 10
    "reopened" | "reopened_by_user" => 20
    "fixed" | "closed_by_user" => 30
    _ => -1
  }
}

///|
fn gh_release_action_rank(action : String) -> Int {
  match action {
    "created" => 10
    "prereleased" => 20
    "published" | "released" => 30
    "edited" => 35
    "unpublished" => 40
    "deleted" => 50
    _ => -1
  }
}

///|
fn gh_operational_status_rank(state : String) -> Int {
  match state {
    "created" | "requested" | "rerequested" | "queued" | "pending" | "waiting" => 10
    "in_progress" => 20
    "completed" | "success" | "failure" | "error" | "cancelled" | "canceled" |
    "timed_out" | "skipped" | "neutral" | "inactive" | "action_required" => 30
    _ => -1
  }
}

///|
fn gh_webhook_body_from_obj(
  event : String,
  payload : Map[String, Json],
  owner : String,
  repo : String,
  repo_url : String,
) -> String {
  let repo_full = owner + "/" + repo
  if event == "code_scanning_alert" {
    let alert = json_as_obj(json_obj_field(payload, "alert"))
    let num = json_safe_nonneg_int(json_obj_field(alert, "number"))
    let action = json_text(json_obj_field(payload, "action"))
    if num < 1 || gh_code_scanning_rank(action) < 0 {
      return ""
    }
    let url = repo_url + "/security/code-scanning/" + num.to_string()
    return "GitHub code scanning alert [" + repo_full + "#" + num.to_string() + "](" + url + "): " + action + "."
  }
  if event == "push" {
    let sender = gh_first_non_empty(
      json_text(json_obj_field(json_as_obj(json_obj_field(payload, "pusher")), "name")),
      gh_first_non_empty(
        json_text(json_obj_field(json_as_obj(json_obj_field(payload, "sender")), "login")),
        owner,
      ),
    )
    let stripped_ref = gh_strip_ref_prefix(json_text(json_obj_field(payload, "ref")))
    let ref_name = if stripped_ref.length() > 0 { stripped_ref } else { "repository" }
    let commits : Array[Map[String, Json]] = []
    match json_obj_field(payload, "commits") {
      Some(Array(arr)) => {
        let lim = if arr.length() < 8 { arr.length() } else { 8 }
        for i = 0; i < lim; i = i + 1 {
          commits.push(json_as_obj(Some(arr[i])))
        }
      }
      _ => ()
    }
    let count_field = match json_obj_field(payload, "distinct_size") {
      Some(Null) | None => json_obj_field(payload, "size")
      other => other
    }
    let count = json_safe_nonneg_int(count_field)
    let total = if count >= 0 { count } else { commits.length() }
    let compare = json_text(json_obj_field(payload, "compare"))
    let ref_link = if compare.length() > 0 { "[" + ref_name + "](" + compare + ")" } else { ref_name }
    let noun = if total == 1 { "commit" } else { "commits" }
    let lines : Array[String] = [
      sender + " pushed " + total.to_string() + " " + noun + " to " + ref_link +
      " in [" + repo_full + "](" + repo_url + ")",
    ]
    for i = 0; i < commits.length(); i = i + 1 {
      let c = commits[i]
      let id = gh_first_non_empty(
        json_text(json_obj_field(c, "id")),
        gh_first_non_empty(json_text(json_obj_field(c, "sha")), "unknown"),
      )
      let msg_raw = gh_first_non_empty(json_text(json_obj_field(c, "message")), "Commit")
      let msg = slice_str(first_line_of(msg_raw), 0, 300)
      let curl = json_text(json_obj_field(c, "url"))
      let short_id = slice_str(id, 0, 7)
      let id_part = if curl.length() > 0 { "[" + short_id + "](" + curl + ")" } else { short_id }
      lines.push("- " + id_part + " " + msg)
    }
    if total > commits.length() {
      lines.push("- ... " + (total - commits.length()).to_string() + " more commits omitted")
    }
    return join_strs(lines, "\n")
  }
  if gh_is_issue_like_event(event) {
    let issue = json_as_obj(json_obj_field(payload, "issue"))
    let pull = json_as_obj(json_obj_field(payload, "pull_request"))
    let is_pr = !pull.is_empty()
    let subject = if is_pr { pull } else { issue }
    let num = json_text(json_obj_field(subject, "number"))
    let num_suffix = if num.length() > 0 { "#" + num } else { "" }
    let title = gh_first_non_empty(json_text(json_obj_field(subject, "title")), repo_full + num_suffix)
    let url = gh_first_non_empty(json_text(json_obj_field(subject, "html_url")), "https://github.com/" + repo_full)
    let action = gh_first_non_empty(json_text(json_obj_field(payload, "action")), "updated")
    let sender = gh_first_non_empty(
      json_text(json_obj_field(json_as_obj(json_obj_field(payload, "sender")), "login")),
      "GitHub",
    )
    let comment_body = gh_first_non_empty(
      json_text(json_obj_field(json_as_obj(json_obj_field(payload, "comment")), "body")),
      json_text(json_obj_field(json_as_obj(json_obj_field(payload, "review")), "body")),
    )
    let kind = if is_pr || str_starts_with(event, "pull_request") { "pull request" } else { "issue" }
    let head = sender + " " + action + " " + kind + " [" + repo_full + num_suffix + "](" + url + "): " + title
    return if comment_body.length() > 0 { head + "\n\n" + comment_body } else { head }
  }
  let ev_obj = gh_operational_obj(event, payload)
  let ev_spaced = replace_underscores_with_spaces(event)
  let name = gh_first_non_empty(
    json_text(json_obj_field(ev_obj, "name")),
    gh_first_non_empty(
      json_text(json_obj_field(ev_obj, "context")),
      gh_first_non_empty(json_text(json_obj_field(ev_obj, "tag_name")), ev_spaced),
    ),
  )
  let state = gh_first_non_empty(
    json_text(json_obj_field(ev_obj, "conclusion")),
    gh_first_non_empty(
      json_text(json_obj_field(ev_obj, "state")),
      gh_first_non_empty(
        json_text(json_obj_field(ev_obj, "status")),
        gh_first_non_empty(json_text(json_obj_field(payload, "action")), "updated"),
      ),
    ),
  )
  let url = gh_first_non_empty(
    json_text(json_obj_field(ev_obj, "html_url")),
    gh_first_non_empty(
      json_text(json_obj_field(ev_obj, "target_url")),
      json_text(json_obj_field(ev_obj, "environment_url")),
    ),
  )
  let tail = if url.length() > 0 { " ([details](" + url + "))" } else { "" }
  "GitHub " + ev_spaced + " " + name + " in [" + repo_full + "](" + repo_url + "): " + state + tail + "."
}

///|
#export_name("githubWebhookMessageBody")
pub fn github_webhook_message_body(
  event : String,
  payloadJson : String,
  owner : String,
  repo : String,
  repoUrl : String,
) -> String {
  let payload = parse_json_obj_or_empty(payloadJson)
  gh_webhook_body_from_obj(event, payload, owner, repo, repoUrl)
}

///|
#export_name("githubRepositoryWebhookEventSpec")
pub fn github_repository_webhook_event_spec(
  event : String,
  payloadJson : String,
  owner : String,
  repo : String,
  repoUrl : String,
) -> MbtGitHubWebhookEventSpec? {
  let payload = parse_json_obj_or_empty(payloadJson)
  let body = gh_webhook_body_from_obj(event, payload, owner, repo, repoUrl)
  if body.length() == 0 {
    return None
  }
  let repo_full = owner + "/" + repo
  let repo_key = repo_full.to_lower()
  let provider_label = "GitHub · " + repo_full
  let feature = github_feature_for_webhook_event(event, json_text(json_obj_field(payload, "ref_type")))

  if event == "code_scanning_alert" {
    let alert = json_as_obj(json_obj_field(payload, "alert"))
    let num = json_safe_nonneg_int(json_obj_field(alert, "number"))
    let action = json_text(json_obj_field(payload, "action"))
    let url = repoUrl + "/security/code-scanning/" + num.to_string()
    let resolved = action == "fixed" || action == "closed_by_user"
    let rank = gh_code_scanning_rank(action)
    return Some({
      body,
      providerLabel: provider_label,
      feature: Some(if resolved { "resolved" } else { "alert" }),
      title: "Code scanning alert #" + num.to_string() + " · " + replace_underscores_with_spaces(action),
      url,
      details: [],
      excerpt: None,
      factKey: Some("code_scanning_alert:" + repo_key + ":" + num.to_string()),
      hasFactRank: rank >= 0,
      factRank: if rank >= 0 { rank } else { 0 },
    })
  }
  if event == "release" {
    let rel = json_as_obj(json_obj_field(payload, "release"))
    let rel_id = json_text(json_obj_field(rel, "id"))
    let tag = json_text(json_obj_field(rel, "tag_name"))
    let name = gh_first_non_empty(json_text(json_obj_field(rel, "name")), gh_first_non_empty(tag, "release"))
    let action = gh_first_non_empty(json_text(json_obj_field(payload, "action")), "updated")
    let url = gh_first_non_empty(json_text(json_obj_field(rel, "html_url")), repoUrl)
    let stable_id = if rel_id.length() > 0 {
      rel_id
    } else if tag.length() > 0 && !str_starts_with(tag, "untagged-") {
      tag.to_lower()
    } else {
      name.to_lower()
    }
    let details : Array[String] = if tag.length() > 0 && !str_starts_with(tag, "untagged-") && tag != name {
      ["Tag: " + tag]
    } else {
      []
    }
    let rank = gh_release_action_rank(action.to_lower())
    return Some({
      body,
      providerLabel: provider_label,
      feature,
      title: "Release " + name + " · " + replace_underscores_with_spaces(action),
      url,
      details: to_fixed_array(details),
      excerpt: None,
      factKey: if stable_id.length() > 0 { Some("release:" + repo_key + ":" + stable_id) } else { None },
      hasFactRank: rank >= 0,
      factRank: if rank >= 0 { rank } else { 0 },
    })
  }
  if event == "push" {
    let sender = gh_first_non_empty(
      json_text(json_obj_field(json_as_obj(json_obj_field(payload, "pusher")), "name")),
      gh_first_non_empty(
        json_text(json_obj_field(json_as_obj(json_obj_field(payload, "sender")), "login")),
        owner,
      ),
    )
    let stripped_ref = gh_strip_ref_prefix(json_text(json_obj_field(payload, "ref")))
    let ref_name = if stripped_ref.length() > 0 { stripped_ref } else { "repository" }
    let commits : Array[Map[String, Json]] = []
    match json_obj_field(payload, "commits") {
      Some(Array(arr)) => {
        let lim = if arr.length() < 8 { arr.length() } else { 8 }
        for i = 0; i < lim; i = i + 1 {
          commits.push(json_as_obj(Some(arr[i])))
        }
      }
      _ => ()
    }
    let count_field = match json_obj_field(payload, "distinct_size") {
      Some(Null) | None => json_obj_field(payload, "size")
      other => other
    }
    let count = json_safe_nonneg_int(count_field)
    let total = if count >= 0 { count } else { commits.length() }
    let compare = json_text(json_obj_field(payload, "compare"))
    let details : Array[String] = []
    for i = 0; i < commits.length(); i = i + 1 {
      let c = commits[i]
      let id = gh_first_non_empty(
        json_text(json_obj_field(c, "id")),
        gh_first_non_empty(json_text(json_obj_field(c, "sha")), "unknown"),
      )
      let msg_raw = gh_first_non_empty(json_text(json_obj_field(c, "message")), "Commit")
      let msg = slice_str(first_line_of(msg_raw), 0, 200)
      details.push("- " + slice_str(id, 0, 7) + " " + msg)
    }
    if total > commits.length() {
      details.push("- ... " + (total - commits.length()).to_string() + " more commits omitted")
    }
    let noun = if total == 1 { "commit" } else { "commits" }
    return Some({
      body,
      providerLabel: provider_label,
      feature,
      title: sender + " pushed " + total.to_string() + " " + noun + " to " + ref_name,
      url: if compare.length() > 0 { compare } else { repoUrl },
      details: to_fixed_array(details),
      excerpt: None,
      factKey: None,
      hasFactRank: false,
      factRank: 0,
    })
  }
  if gh_is_issue_like_event(event) {
    let issue = json_as_obj(json_obj_field(payload, "issue"))
    let pull = json_as_obj(json_obj_field(payload, "pull_request"))
    let is_pr = !pull.is_empty()
    let subject = if is_pr { pull } else { issue }
    let num = json_text(json_obj_field(subject, "number"))
    let num_suffix = if num.length() > 0 { "#" + num } else { "" }
    let title = gh_first_non_empty(json_text(json_obj_field(subject, "title")), repo_full + num_suffix)
    let url = gh_first_non_empty(json_text(json_obj_field(subject, "html_url")), repoUrl)
    let action = gh_first_non_empty(json_text(json_obj_field(payload, "action")), "updated")
    let sender = gh_first_non_empty(
      json_text(json_obj_field(json_as_obj(json_obj_field(payload, "sender")), "login")),
      "GitHub",
    )
    let comment_body = gh_first_non_empty(
      json_text(json_obj_field(json_as_obj(json_obj_field(payload, "comment")), "body")),
      json_text(json_obj_field(json_as_obj(json_obj_field(payload, "review")), "body")),
    )
    let kind = if is_pr || str_starts_with(event, "pull_request") { "pull request" } else { "issue" }
    let plabel = if num.length() > 0 { "GitHub · " + repo_full + "#" + num } else { provider_label }
    return Some({
      body,
      providerLabel: plabel,
      feature,
      title: sender + " " + action + " " + kind + " — " + title,
      url,
      details: [],
      excerpt: if comment_body.length() > 0 { Some(slice_str(comment_body, 0, 600)) } else { None },
      factKey: None,
      hasFactRank: false,
      factRank: 0,
    })
  }
  let ev_obj = gh_operational_obj(event, payload)
  let ev_spaced = replace_underscores_with_spaces(event)
  let name = gh_first_non_empty(
    json_text(json_obj_field(ev_obj, "name")),
    gh_first_non_empty(
      json_text(json_obj_field(ev_obj, "context")),
      gh_first_non_empty(json_text(json_obj_field(ev_obj, "tag_name")), ev_spaced),
    ),
  )
  let state = gh_first_non_empty(
    json_text(json_obj_field(ev_obj, "conclusion")),
    gh_first_non_empty(
      json_text(json_obj_field(ev_obj, "state")),
      gh_first_non_empty(
        json_text(json_obj_field(ev_obj, "status")),
        gh_first_non_empty(json_text(json_obj_field(payload, "action")), "updated"),
      ),
    ),
  )
  let url = gh_first_non_empty(
    json_text(json_obj_field(ev_obj, "html_url")),
    gh_first_non_empty(
      json_text(json_obj_field(ev_obj, "target_url")),
      gh_first_non_empty(json_text(json_obj_field(ev_obj, "environment_url")), repoUrl),
    ),
  )
  let stateful_id = if event == "deployment_status" {
    gh_first_non_empty(
      json_text(json_obj_field(json_as_obj(json_obj_field(payload, "deployment")), "id")),
      json_text(json_obj_field(ev_obj, "id")),
    )
  } else if event == "workflow_run" || event == "check_run" || event == "check_suite" || event == "deployment" {
    json_text(json_obj_field(ev_obj, "id"))
  } else {
    ""
  }
  let fact_entity = if event == "deployment_status" { "deployment" } else { event }
  let fact_key : String? = if stateful_id.length() > 0 {
    Some(fact_entity + ":" + repo_key + ":" + stateful_id)
  } else {
    None
  }
  let rank = if fact_key is Some(_) { gh_operational_status_rank(state.to_lower()) } else { -1 }
  Some({
    body,
    providerLabel: provider_label,
    feature,
    title: ev_spaced + " " + name + " · " + replace_underscores_with_spaces(state),
    url,
    details: [],
    excerpt: None,
    factKey: fact_key,
    hasFactRank: rank >= 0,
    factRank: if rank >= 0 { rank } else { 0 },
  })
}
