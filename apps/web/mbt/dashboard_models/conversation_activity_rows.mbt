///| Conversation timeline activity folding, GitHub PR/workflow slip grouping,
/// legacy GitHub failure alert parsing & absorption, connector receipt / Norn
/// card absorption, trace attachment planning, contiguous app-fact coalescing,
/// and declarative prose inline absorption for `@xmatrix/web`.

///|
pub(all) struct MbtGitHubAlertCheck {
  name : String
  url : String?
}

///|
pub(all) struct MbtGitHubCiAlertFact {
  repository : String
  number : Int
  url : String
  sha : String
  failed : FixedArray[MbtGitHubAlertCheck]
  more : Int
}

///|
pub(all) struct MbtTurnCompatItem {
  isEvent : Bool
  extClientId : String
  extName : String
  isFailedOrUnconfirmed : Bool
  hasChromeBreaker : Bool
  actorKey : String
}

///|
pub(all) struct MbtReceiptPrepassItem {
  index : Int
  messageId : String
  id : String
  isApp : Bool
  isSystemFact : Bool
  isRecalled : Bool
  isEdited : Bool
  hasParsedInvocation : Bool
  hasParsedReceipt : Bool
  replyTo : String
  hasReceiptFixes : Bool
  ownedReceiptIds : FixedArray[String]
  ownedReceiptHasFixes : FixedArray[Bool]
}

///|
pub(all) struct MbtCommandReceiptEntry {
  commandMessageId : String
  isOwned : Bool
  itemIndex : Int
  ownedIndex : Int
}

///|
pub(all) struct MbtConnectorReceiptPlan {
  entries : FixedArray[MbtCommandReceiptEntry]
  absorbedIndices : FixedArray[Int]
  commandsWithFix : FixedArray[String]
}

///|
pub(all) struct MbtAnchorScanItem {
  index : Int
  messageId : String
  parentMessageId : String
  replyTo : String
  isRecalled : Bool
}

///|
pub(all) struct MbtNornCardScanItem {
  index : Int
  messageId : String
  replyTo : String
  isRecalled : Bool
  isNornRunSource : Bool
  isNornCard : Bool
}

///|
pub(all) struct MbtNornCardLink {
  sourceMessageId : String
  cardIndex : Int
}

///|
pub(all) struct MbtOwnedNornCardPlan {
  links : FixedArray[MbtNornCardLink]
  absorbedIndices : FixedArray[Int]
}

///|
pub(all) struct MbtAlertScanItem {
  index : Int
  messageId : String
  replyTo : String
  body : String
  isApp : Bool
  isRecalled : Bool
  isEvent : Bool
  hasReactionsOrThread : Bool
  hasNonInteractivePrFact : Bool
  prFactKey : String
  workflowRunIds : FixedArray[Int]
  hasLegacyRunFact : Bool
}

///|
pub(all) struct MbtOrphanCiAlert {
  index : Int
  fact : MbtGitHubCiAlertFact
}

///|
pub(all) struct MbtFailureAlertPlan {
  absorbedIndices : FixedArray[Int]
  orphanCiAlerts : FixedArray[MbtOrphanCiAlert]
  orphanRunIndices : FixedArray[Int]
}

///|
pub(all) struct MbtPass1Item {
  index : Int
  id : String
  messageId : String
  isRetired : Bool
  isWork : Bool
  isReadOnlyConnector : Bool
  stalledKey : String
  isFoldableConnector : Bool
  isWorkflowRun : Bool
  isGitHubSaid : Bool
  hasPr : Bool
  prKey : String
  prTitle : String
  turn : MbtTurnCompatItem
}

///|
pub(all) struct MbtPass1SlipEntry {
  isPullRequest : Bool
  prKey : String
  prTitle : String?
  itemIndices : FixedArray[Int]
}

///|
pub(all) struct MbtPass1Row {
  kind : String
  itemIndices : FixedArray[Int]
  slipEntries : FixedArray[MbtPass1SlipEntry]
  continuation : Bool
}

///|
pub(all) struct MbtPendingTraceRef {
  kind : String
  hostIndex : Int
  itemIndex : Int
}

///|
pub(all) struct MbtPass1Plan {
  rows : FixedArray[MbtPass1Row]
  pendingTraces : FixedArray[MbtPendingTraceRef]
}

///|
pub(all) struct MbtTraceDecisionInput {
  kind : String
  hostIndex : Int
  itemIndex : Int
  slot : String
  explicitHostIdx : Int
  turn : MbtTurnCompatItem
}

///|
pub(all) struct MbtPass2OutputSlot {
  kind : String
  rowIndex : Int
  itemIndices : FixedArray[Int]
  attachedWorkIndices : FixedArray[Int]
  attachedConnectorIndices : FixedArray[Int]
}

///|
pub(all) struct MbtAppFactRowInput {
  index : Int
  hasIdentity : Bool
  factKey : String
  hasRank : Bool
  rank : Double
}

///|
pub(all) struct MbtCoalescedRowGroup {
  winnerIndex : Int
  foldedIndices : FixedArray[Int]
}

///|
pub(all) struct MbtAbsorptionSlipEntryInput {
  matchKeys : FixedArray[String]
}

///|
pub(all) struct MbtAbsorptionRowInput {
  index : Int
  isProseCandidate : Bool
  actorKey : String
  proseGitHubKeys : FixedArray[String]
  proseConnectorProviders : FixedArray[String]
  proseUrls : FixedArray[String]
  isGitHubSlip : Bool
  isAnchored : Bool
  slipEntries : FixedArray[MbtAbsorptionSlipEntryInput]
  isConnectorGroup : Bool
  isLoneWriteCall : Bool
  connectorProviders : FixedArray[String]
  isSettledConnector : Bool
  connectorReceiptUrls : FixedArray[String]
}

///|
pub(all) struct MbtOwnedGitHubLink {
  hostIndex : Int
  sourceRowIndex : Int
  entryIndex : Int
}

///|
pub(all) struct MbtOwnedConnectorLink {
  hostIndex : Int
  sourceRowIndex : Int
  isGroupRow : Bool
}

///|
pub(all) struct MbtRemainingSlipRow {
  rowIndex : Int
  entryIndices : FixedArray[Int]
}

///|
pub(all) struct MbtTransferTraceLink {
  fromRowIndex : Int
  toHostIndex : Int
}

///|
pub(all) struct MbtAbsorptionPlan {
  hasChanges : Bool
  droppedRowIndices : FixedArray[Int]
  remainingSlips : FixedArray[MbtRemainingSlipRow]
  ownedGitHub : FixedArray[MbtOwnedGitHubLink]
  ownedConnectors : FixedArray[MbtOwnedConnectorLink]
  transfers : FixedArray[MbtTransferTraceLink]
}

///|
let github_failure_alert_prefix : String = "app:github:alert:"

///|
let github_pr_block_prefix : String = "app:github:pr:"

///|
let github_run_block_prefix : String = "app:github:run:"

///|
let github_commit_block_prefix : String = "app:github:commit:"

///|
let github_https_prefix : String = "https://github.com/"

///|
fn is_positive_int_str(s : String) -> Bool {
  let len = s.length()
  if len == 0 {
    return false
  }
  let first = s.code_unit_at(0)
  if first < 49 || first > 57 {
    return false
  }
  for i in 1..<len {
    let c = s.code_unit_at(i)
    if c < 48 || c > 57 {
      return false
    }
  }
  true
}

///|
fn parse_positive_int(s : String) -> Int {
  let mut acc = 0
  for i in 0..<s.length() {
    acc = acc * 10 + (s.code_unit_at(i).to_int() - 48)
  }
  acc
}

///|
fn is_alert_hex_sha(s : String) -> Bool {
  let len = s.length()
  if len < 7 || len > 40 {
    return false
  }
  for i in 0..<len {
    if !is_hex_digit_cu(s.code_unit_at(i)) {
      return false
    }
  }
  true
}

///|
fn has_any_ws(s : String) -> Bool {
  for i in 0..<s.length() {
    if is_js_whitespace_cu(s.code_unit_at(i)) {
      return true
    }
  }
  false
}

///|
fn str_last_index_of(haystack : String, needle : String) -> Int {
  let nlen = needle.length()
  let hlen = haystack.length()
  if nlen == 0 {
    return hlen
  }
  if nlen > hlen {
    return -1
  }
  let mut i = hlen - nlen
  while i >= 0 {
    let mut matched = true
    for j in 0..<nlen {
      if haystack.code_unit_at(i + j) != needle.code_unit_at(j) {
        matched = false
        break
      }
    }
    if matched {
      return i
    }
    i -= 1
  }
  -1
}

///|
fn strip_trailing_dot(s : String) -> String {
  let len = s.length()
  if len > 0 && s.code_unit_at(len - 1) == 46 {
    s.unsafe_substring(start=0, end=len - 1)
  } else {
    s
  }
}

///|
fn split_alert_check_items(raw : String) -> Array[String] {
  let parts : Array[String] = []
  let len = raw.length()
  let mut start = 0
  let mut brackets = 0
  let mut parens = 0
  let mut i = 0
  while i < len {
    let ch = raw.code_unit_at(i)
    if ch == 91 {
      brackets += 1
    } else if ch == 93 && brackets > 0 {
      brackets -= 1
    } else if ch == 40 {
      parens += 1
    } else if ch == 41 && parens > 0 {
      parens -= 1
    } else if ch == 44 &&
      i + 1 < len &&
      raw.code_unit_at(i + 1) == 32 &&
      brackets == 0 &&
      parens == 0 {
      let piece = trim_str(raw.unsafe_substring(start~, end=i))
      if piece.length() > 0 {
        parts.push(piece)
      }
      i += 1
      start = i + 1
    }
    i += 1
  }
  let tail = trim_str(raw.unsafe_substring(start~, end=len))
  if tail.length() > 0 {
    parts.push(tail)
  }
  parts
}

///|
#export_name("carParseLegacyGitHubCiAlertBody")
pub fn car_parse_legacy_github_ci_alert_body(
  body : String,
) -> MbtGitHubCiAlertFact? {
  let prefix = "CI failed on ["
  let trimmed = trim_str(body)
  if !str_starts_with(trimmed, prefix) {
    return None
  }
  let label_end = str_index_of(trimmed, "](", prefix.length())
  if label_end < 0 {
    return None
  }
  let label = trimmed.unsafe_substring(start=prefix.length(), end=label_end)
  let hash_idx = str_last_index_of(label, "#")
  if hash_idx <= 0 {
    return None
  }
  let repository = trim_str(label.unsafe_substring(start=0, end=hash_idx))
  let raw_number = trim_str(
    label.unsafe_substring(start=hash_idx + 1, end=label.length()),
  )
  if !str_contains(repository, "/") || !is_positive_int_str(raw_number) {
    return None
  }
  let url_start = label_end + 2
  let url_end = str_index_of(trimmed, ") at ", url_start)
  if url_end < 0 {
    return None
  }
  let url = trim_str(trimmed.unsafe_substring(start=url_start, end=url_end))
  if !str_starts_with(url, github_https_prefix) || has_any_ws(url) {
    return None
  }
  let after_at = trimmed.unsafe_substring(
    start=url_end + 5,
    end=trimmed.length(),
  )
  let colon_idx = str_index_of(after_at, ": ", 0)
  let sha_raw = trim_str(
    if colon_idx >= 0 {
      after_at.unsafe_substring(start=0, end=colon_idx)
    } else {
      strip_trailing_dot(after_at)
    },
  )
  if !is_alert_hex_sha(sha_raw) {
    return None
  }
  let failed : Array[MbtGitHubAlertCheck] = []
  let mut more = 0
  if colon_idx >= 0 {
    let detail = trim_str(
      strip_trailing_dot(
        after_at.unsafe_substring(start=colon_idx + 2, end=after_at.length()),
      ),
    )
    let tokens = if detail.length() > 0 {
      split_alert_check_items(detail)
    } else {
      []
    }
    for idx in 0..<tokens.length() {
      let token = tokens[idx]
      if idx == tokens.length() - 1 &&
        str_starts_with(token, "and ") &&
        token.length() > 9 {
        let suffix_start = token.length() - 5
        if token.unsafe_substring(start=suffix_start, end=token.length()) ==
          " more" {
          let num_part = token.unsafe_substring(start=4, end=suffix_start)
          if is_positive_int_str(num_part) {
            more = parse_positive_int(num_part)
            continue
          }
        }
      }
      if token.length() > 4 &&
        token.code_unit_at(0) == 91 &&
        token.code_unit_at(token.length() - 1) == 41 {
        let sep = str_last_index_of(token, "](")
        if sep > 1 {
          let name = trim_str(token.unsafe_substring(start=1, end=sep))
          let check_url = trim_str(
            token.unsafe_substring(start=sep + 2, end=token.length() - 1),
          )
          if name.length() > 0 &&
            str_starts_with(check_url, github_https_prefix) &&
            !has_any_ws(check_url) {
            failed.push({ name, url: Some(check_url) })
            continue
          }
        }
      }
      failed.push({ name: token, url: None })
    }
  }
  let sha_lower = to_lower_ascii(sha_raw)
  let sha_short = if sha_lower.length() >= 7 {
    sha_lower.unsafe_substring(start=0, end=7)
  } else {
    sha_lower
  }
  Some({
    repository,
    number: parse_positive_int(raw_number),
    url,
    sha: sha_short,
    failed: FixedArray::from_array(failed),
    more,
  })
}

///|
/// String-based run ID extractor so 64-bit GitHub Actions run IDs (> 2^31) never overflow 32-bit Int!
#export_name("carWorkflowRunIdKeyFromUrl")
pub fn car_workflow_run_id_key_from_url(url : String) -> String {
  let marker = "/actions/runs/"
  let idx = str_index_of(url, marker, 0)
  if idx < 0 {
    return ""
  }
  let rest_start = idx + marker.length()
  let len = url.length()
  let mut end = rest_start
  while end < len &&
    url.code_unit_at(end) >= 48 &&
    url.code_unit_at(end) <= 57 {
    end += 1
  }
  if end == rest_start {
    return ""
  }
  let digits = url.unsafe_substring(start=rest_start, end~)
  if is_positive_int_str(digits) { digits } else { "" }
}

///|
fn parse_failure_alert_internal(
  message_id : String,
  body : String,
  reply_to : String,
) -> (String, Int, String, String, MbtGitHubCiAlertFact?) {
  if !str_starts_with(message_id, github_failure_alert_prefix) {
    return ("", 0, "", "", None)
  }
  let rest = message_id.unsafe_substring(
    start=github_failure_alert_prefix.length(),
    end=message_id.length(),
  )
  if str_starts_with(rest, "ci:") {
    let after_ci = rest.unsafe_substring(start=3, end=rest.length())
    let sep1 = str_index_of(after_ci, ":", 0)
    if sep1 < 0 {
      return ("", 0, "", "", None)
    }
    let sha = after_ci.unsafe_substring(start=0, end=sep1)
    let after_sha = after_ci.unsafe_substring(
      start=sep1 + 1,
      end=after_ci.length(),
    )
    let sep2 = str_index_of(after_sha, ":", 0)
    let raw_number = if sep2 >= 0 {
      after_sha.unsafe_substring(start=0, end=sep2)
    } else {
      after_sha
    }
    if !is_alert_hex_sha(sha) || !is_positive_int_str(raw_number) {
      return ("", 0, "", "", None)
    }
    let ci_fact = car_parse_legacy_github_ci_alert_body(body)
    let mut repo = match ci_fact {
      Some(f) => f.repository
      None => ""
    }
    if repo.length() == 0 && str_starts_with(reply_to, github_pr_block_prefix) {
      let inner = reply_to.unsafe_substring(
        start=github_pr_block_prefix.length(),
        end=reply_to.length(),
      )
      let hash_idx = str_last_index_of(inner, "#")
      if hash_idx > 0 {
        repo = inner.unsafe_substring(start=0, end=hash_idx)
      }
    }
    return ("ci", parse_positive_int(raw_number), "", repo, ci_fact)
  }
  if str_starts_with(rest, "run:") {
    let after_run = rest.unsafe_substring(start=4, end=rest.length())
    let sep = str_index_of(after_run, ":", 0)
    let raw_run_id = if sep >= 0 {
      after_run.unsafe_substring(start=0, end=sep)
    } else {
      after_run
    }
    if !is_positive_int_str(raw_run_id) {
      return ("", 0, "", "", None)
    }
    return ("run", 0, raw_run_id, "", None)
  }
  ("", 0, "", "", None)
}

///|
#export_name("carActorKey")
pub fn car_actor_key(
  sender_id : String,
  sender_kind : String,
  sender_instance_id : String,
) -> String {
  if sender_id.length() == 0 {
    return ""
  }
  if sender_kind == "agent" {
    sender_id + "#" + sender_instance_id
  } else {
    let kind = if sender_kind.length() > 0 { sender_kind } else { "user" }
    kind + ":" + sender_id
  }
}

///|
#export_name("carSameTurn")
pub fn car_same_turn(
  previous : MbtTurnCompatItem,
  item : MbtTurnCompatItem,
) -> Bool {
  if previous.isEvent || item.isEvent {
    return false
  }
  if previous.extClientId != item.extClientId ||
    previous.extName != item.extName {
    return false
  }
  if item.isFailedOrUnconfirmed {
    return false
  }
  if item.hasChromeBreaker || previous.hasChromeBreaker {
    return false
  }
  item.actorKey.length() > 0 && item.actorKey == previous.actorKey
}

///|
#export_name("carCollectConnectorReceipts")
pub fn car_collect_connector_receipts(
  items : FixedArray[MbtReceiptPrepassItem],
) -> MbtConnectorReceiptPlan {
  let commands : Map[String, Bool] = Map([])
  let seen_by_cmd : Map[String, Map[String, Bool]] = Map([])
  let entries : Array[MbtCommandReceiptEntry] = []
  let absorbed : Array[Int] = []
  let commands_with_fix_map : Map[String, Bool] = Map([])
  let commands_with_fix : Array[String] = []

  fn push_result(
    cmd_id : String,
    dedup_key : String,
    is_owned : Bool,
    item_index : Int,
    owned_index : Int,
  ) {
    let seen = match seen_by_cmd.get(cmd_id) {
      Some(s) => s
      None => {
        let s : Map[String, Bool] = Map([])
        seen_by_cmd[cmd_id] = s
        s
      }
    }
    if seen.contains(dedup_key) {
      return
    }
    seen[dedup_key] = true
    entries.push({
      commandMessageId: cmd_id,
      isOwned: is_owned,
      itemIndex: item_index,
      ownedIndex: owned_index,
    })
  }

  for item in items {
    if item.messageId.length() > 0 && !item.isApp && !item.isRecalled {
      for o_idx in 0..<item.ownedReceiptIds.length() {
        let rid = item.ownedReceiptIds[o_idx]
        if item.ownedReceiptHasFixes[o_idx] &&
          !commands_with_fix_map.contains(item.messageId) {
          commands_with_fix_map[item.messageId] = true
          commands_with_fix.push(item.messageId)
        }
        push_result(item.messageId, rid, true, item.index, o_idx)
      }
      if !item.isEdited && item.hasParsedInvocation {
        commands[item.messageId] = true
      }
    }
    let cmd_id = if item.isApp &&
      item.isSystemFact &&
      !item.isRecalled &&
      item.replyTo.length() > 0 &&
      item.hasParsedReceipt {
      item.replyTo
    } else {
      ""
    }
    if cmd_id.length() == 0 || !commands.contains(cmd_id) {
      continue
    }
    if item.hasReceiptFixes {
      if !commands_with_fix_map.contains(cmd_id) {
        commands_with_fix_map[cmd_id] = true
        commands_with_fix.push(cmd_id)
      }
      continue
    }
    absorbed.push(item.index)
    let dedup = if item.messageId.length() > 0 { item.messageId } else { item.id }
    push_result(cmd_id, dedup, false, item.index, -1)
  }

  {
    entries: FixedArray::from_array(entries),
    absorbedIndices: FixedArray::from_array(absorbed),
    commandsWithFix: FixedArray::from_array(commands_with_fix),
  }
}

///|
#export_name("carCollectAnchoredReplyTargets")
pub fn car_collect_anchored_reply_targets(
  items : FixedArray[MbtAnchorScanItem],
  ignored_indices : FixedArray[Int],
) -> FixedArray[String] {
  let ignored : Map[Int, Bool] = Map([])
  for idx in ignored_indices {
    ignored[idx] = true
  }
  let anchored : Map[String, Bool] = Map([])
  let out : Array[String] = []
  for item in items {
    if item.isRecalled || ignored.contains(item.index) {
      continue
    }
    if item.parentMessageId.length() > 0 &&
      !anchored.contains(item.parentMessageId) {
      anchored[item.parentMessageId] = true
      out.push(item.parentMessageId)
    }
    if item.replyTo.length() > 0 &&
      !str_starts_with(item.messageId, "norn:") &&
      !str_starts_with(item.messageId, "norn-end:") &&
      !str_starts_with(item.messageId, github_failure_alert_prefix) {
      if !anchored.contains(item.replyTo) {
        anchored[item.replyTo] = true
        out.push(item.replyTo)
      }
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("carCollectOwnedNornCards")
pub fn car_collect_owned_norn_cards(
  items : FixedArray[MbtNornCardScanItem],
  anchored_ids : FixedArray[String],
) -> MbtOwnedNornCardPlan {
  let anchored : Map[String, Bool] = Map([])
  for id in anchored_ids {
    anchored[id] = true
  }
  let sources : Map[String, Bool] = Map([])
  let mut source_count = 0
  for item in items {
    if !item.isRecalled && item.isNornRunSource && item.messageId.length() > 0 {
      sources[item.messageId] = true
      source_count += 1
    }
  }
  if source_count == 0 {
    return {
      links: FixedArray::from_array([]),
      absorbedIndices: FixedArray::from_array([]),
    }
  }
  let links : Array[MbtNornCardLink] = []
  let absorbed : Array[Int] = []
  for item in items {
    if item.isRecalled || !item.isNornCard {
      continue
    }
    if anchored.contains(item.messageId) {
      continue
    }
    if item.replyTo.length() == 0 || !sources.contains(item.replyTo) {
      continue
    }
    absorbed.push(item.index)
    links.push({ sourceMessageId: item.replyTo, cardIndex: item.index })
  }
  {
    links: FixedArray::from_array(links),
    absorbedIndices: FixedArray::from_array(absorbed),
  }
}

///|
#export_name("carCollectAbsorbedFailureAlerts")
pub fn car_collect_absorbed_failure_alerts(
  items : FixedArray[MbtAlertScanItem],
  anchored_ids : FixedArray[String],
  run_id_keys_per_item : FixedArray[FixedArray[String]],
) -> MbtFailureAlertPlan {
  let anchored : Map[String, Bool] = Map([])
  for id in anchored_ids {
    anchored[id] = true
  }
  let fact_block_ids : Map[String, Bool] = Map([])
  let pr_fact_keys : Map[String, Bool] = Map([])
  let run_fact_ids : Map[String, Bool] = Map([])

  for i in 0..<items.length() {
    let item = items[i]
    if item.isRecalled || item.isEvent {
      continue
    }
    let id = item.messageId
    if id.length() > 0 &&
      (
        str_starts_with(id, github_pr_block_prefix) ||
        str_starts_with(id, github_run_block_prefix) ||
        str_starts_with(id, github_commit_block_prefix)
      ) {
      fact_block_ids[id] = true
    }
    if item.hasNonInteractivePrFact {
      if id.length() > 0 {
        fact_block_ids[id] = true
      }
      if item.prFactKey.length() > 0 {
        pr_fact_keys[item.prFactKey] = true
      }
    }
    let run_keys = run_id_keys_per_item[i]
    if run_keys.length() > 0 {
      if id.length() > 0 {
        fact_block_ids[id] = true
      }
      for rk in run_keys {
        if rk.length() > 0 {
          run_fact_ids[rk] = true
        }
      }
    }
    if str_starts_with(id, github_run_block_prefix) {
      let rest = id.unsafe_substring(
        start=github_run_block_prefix.length(),
        end=id.length(),
      )
      let sep = str_index_of(rest, ":", 0)
      let raw_run = if sep >= 0 {
        rest.unsafe_substring(start=0, end=sep)
      } else {
        rest
      }
      if is_positive_int_str(raw_run) {
        run_fact_ids[raw_run] = true
      }
    }
  }

  let absorbed_map : Map[Int, Bool] = Map([])
  let orphan_ci_map : Map[Int, MbtGitHubCiAlertFact] = Map([])
  let orphan_run_map : Map[Int, Bool] = Map([])
  let orphan_latest_by_key : Map[String, Int] = Map([])

  for item in items {
    let is_alert = item.isApp &&
      !item.isRecalled &&
      !item.isEvent &&
      str_starts_with(item.messageId, github_failure_alert_prefix)
    if !is_alert {
      continue
    }
    if item.hasReactionsOrThread ||
      (item.messageId.length() > 0 && anchored.contains(item.messageId)) {
      continue
    }
    let (kind, pr_num, run_id_key, repo, ci_fact) = parse_failure_alert_internal(
      item.messageId,
      item.body,
      item.replyTo,
    )
    let matches_fact_block = item.replyTo.length() > 0 &&
      fact_block_ids.contains(item.replyTo)
    let matches_pr_fact = kind == "ci" &&
      repo.length() > 0 &&
      pr_fact_keys.contains(to_lower_ascii(repo) + "#" + pr_num.to_string())
    let matches_run_fact = kind == "run" &&
      run_id_key.length() > 0 &&
      run_fact_ids.contains(run_id_key)
    if matches_fact_block || matches_pr_fact || matches_run_fact {
      absorbed_map[item.index] = true
      continue
    }
    let orphan_key = if kind == "ci" {
      if repo.length() > 0 {
        "ci:" + to_lower_ascii(repo) + "#" + pr_num.to_string()
      } else {
        "ci:#" + pr_num.to_string()
      }
    } else if kind == "run" {
      "run:" + run_id_key
    } else if item.replyTo.length() > 0 {
      "reply:" + item.replyTo
    } else {
      ""
    }
    if orphan_key.length() > 0 {
      match orphan_latest_by_key.get(orphan_key) {
        Some(prev_idx) => {
          absorbed_map[prev_idx] = true
          orphan_ci_map.remove(prev_idx)
          orphan_run_map.remove(prev_idx)
        }
        None => ()
      }
      orphan_latest_by_key[orphan_key] = item.index
    }
    if kind == "ci" {
      match ci_fact {
        Some(f) => orphan_ci_map[item.index] = f
        None => ()
      }
    } else if kind == "run" && item.hasLegacyRunFact {
      orphan_run_map[item.index] = true
    }
  }

  let absorbed_out : Array[Int] = []
  let orphan_ci_out : Array[MbtOrphanCiAlert] = []
  let orphan_run_out : Array[Int] = []
  for item in items {
    if absorbed_map.contains(item.index) {
      absorbed_out.push(item.index)
    }
    match orphan_ci_map.get(item.index) {
      Some(f) => orphan_ci_out.push({ index: item.index, fact: f })
      None => ()
    }
    if orphan_run_map.contains(item.index) {
      orphan_run_out.push(item.index)
    }
  }
  {
    absorbedIndices: FixedArray::from_array(absorbed_out),
    orphanCiAlerts: FixedArray::from_array(orphan_ci_out),
    orphanRunIndices: FixedArray::from_array(orphan_run_out),
  }
}

///|
priv struct MutableSlipEntry {
  key : String
  isPullRequest : Bool
  prKey : String
  itemIndices : Array[Int]
}

///|
#export_name("carPlanConversationPass1")
pub fn car_plan_conversation_pass1(
  items : FixedArray[MbtPass1Item],
) -> MbtPass1Plan {
  let rows : Array[MbtPass1Row] = []
  let row_turns : Array[MbtTurnCompatItem] = []
  let row_is_work : Array[Bool] = []
  let pending_traces : Array[MbtPendingTraceRef] = []

  fn push_row(
    kind : String,
    item_indices : Array[Int],
    slip_entries : Array[MbtPass1SlipEntry],
    turn : MbtTurnCompatItem,
    is_work : Bool,
  ) {
    let cont = if is_work {
      true
    } else if rows.length() > 0 && !row_is_work[rows.length() - 1] {
      car_same_turn(row_turns[rows.length() - 1], turn)
    } else {
      false
    }
    rows.push({
      kind,
      itemIndices: FixedArray::from_array(item_indices),
      slipEntries: FixedArray::from_array(slip_entries),
      continuation: cont,
    })
    row_turns.push(turn)
    row_is_work.push(is_work)
  }

  let mut slip_entries : Array[MutableSlipEntry] = []
  let mut slip_items : Array[Int] = []
  let mut slip_said_turn : MbtTurnCompatItem? = None
  let mut slip_last_turn : MbtTurnCompatItem? = None
  let mut slip_last_work = false
  let mut connector_items : Array[Int] = []
  let mut connector_turns : Array[MbtTurnCompatItem] = []
  let mut stalled_items : Array[Int] = []
  let mut stalled_turns : Array[MbtTurnCompatItem] = []
  let mut stalled_key_val = ""
  let titles : Map[String, String] = Map([])

  fn flush_slip() {
    if slip_entries.length() > 0 {
      let built : Array[MbtPass1SlipEntry] = []
      for e in slip_entries {
        let title = if e.isPullRequest { titles.get(e.prKey) } else { None }
        built.push({
          isPullRequest: e.isPullRequest,
          prKey: e.prKey,
          prTitle: title,
          itemIndices: FixedArray::from_array(e.itemIndices),
        })
      }
      let eff_turn = match slip_said_turn {
        Some(t) => Some(t)
        None => slip_last_turn
      }
      match eff_turn {
        Some(t) => push_row("github_slip", slip_items, built, t, slip_last_work)
        None => ()
      }
    }
    slip_entries = []
    slip_items = []
    slip_said_turn = None
    slip_last_turn = None
    slip_last_work = false
  }

  fn flush_connector_calls() {
    if connector_items.length() == 1 {
      push_row("item", [connector_items[0]], [], connector_turns[0], false)
    } else if connector_items.length() > 1 {
      push_row(
        "connector_calls",
        connector_items,
        [],
        connector_turns[0],
        false,
      )
    }
    connector_items = []
    connector_turns = []
  }

  fn flush_stalled_notices() {
    if stalled_items.length() == 1 {
      push_row("item", [stalled_items[0]], [], stalled_turns[0], false)
    } else if stalled_items.length() > 1 {
      push_row(
        "stalled_stretch",
        stalled_items,
        [],
        stalled_turns[stalled_turns.length() - 1],
        false,
      )
    }
    stalled_items = []
    stalled_turns = []
    stalled_key_val = ""
  }

  for item in items {
    if item.isRetired {
      continue
    }
    if item.isWork {
      pending_traces.push({
        kind: "work",
        hostIndex: rows.length(),
        itemIndex: item.index,
      })
      continue
    }
    if item.isReadOnlyConnector {
      pending_traces.push({
        kind: "connector",
        hostIndex: rows.length(),
        itemIndex: item.index,
      })
      continue
    }
    if item.stalledKey.length() > 0 {
      flush_slip()
      flush_connector_calls()
      if stalled_key_val.length() > 0 && stalled_key_val != item.stalledKey {
        flush_stalled_notices()
      }
      stalled_key_val = item.stalledKey
      stalled_items.push(item.index)
      stalled_turns.push(item.turn)
      continue
    }
    flush_stalled_notices()
    if item.isFoldableConnector {
      flush_slip()
      if connector_turns.length() > 0 &&
        !car_same_turn(connector_turns[connector_turns.length() - 1], item.turn) {
        flush_connector_calls()
      }
      connector_items.push(item.index)
      connector_turns.push(item.turn)
      continue
    }
    flush_connector_calls()
    if item.isWorkflowRun {
      let run_key = "run:" + slip_items.length().to_string() + ":" + item.id
      slip_entries.push({
        key: run_key,
        isPullRequest: false,
        prKey: "",
        itemIndices: [item.index],
      })
      slip_items.push(item.index)
      if item.isGitHubSaid {
        slip_said_turn = Some(item.turn)
      }
      slip_last_turn = Some(item.turn)
      slip_last_work = false
      continue
    }
    if item.hasPr {
      if item.prTitle.length() > 0 {
        titles[item.prKey] = item.prTitle
      }
      let entry_key = "pr:" + item.prKey
      let mut found_idx = -1
      for idx in 0..<slip_entries.length() {
        if slip_entries[idx].key == entry_key {
          found_idx = idx
          break
        }
      }
      if found_idx >= 0 {
        let existing = slip_entries[found_idx]
        existing.itemIndices.push(item.index)
        // Move to end (chronological by latest event)
        let next : Array[MutableSlipEntry] = []
        for idx in 0..<slip_entries.length() {
          if idx != found_idx {
            next.push(slip_entries[idx])
          }
        }
        next.push(existing)
        slip_entries = next
      } else {
        slip_entries.push({
          key: entry_key,
          isPullRequest: true,
          prKey: item.prKey,
          itemIndices: [item.index],
        })
      }
      slip_items.push(item.index)
      if item.isGitHubSaid {
        slip_said_turn = Some(item.turn)
      }
      slip_last_turn = Some(item.turn)
      slip_last_work = false
      continue
    }
    flush_slip()
    push_row("item", [item.index], [], item.turn, false)
  }

  flush_stalled_notices()
  flush_slip()
  flush_connector_calls()

  {
    rows: FixedArray::from_array(rows),
    pendingTraces: FixedArray::from_array(pending_traces),
  }
}

///|
#export_name("carPlanPass2Assembly")
pub fn car_plan_pass2_assembly(
  row_count : Int,
  decisions : FixedArray[MbtTraceDecisionInput],
) -> FixedArray[MbtPass2OutputSlot] {
  let work_by_host : Map[Int, Array[Int]] = Map([])
  let conn_by_host : Map[Int, Array[Int]] = Map([])
  let unanchored_by_slot : Map[Int, Array[MbtTraceDecisionInput]] = Map([])

  for d in decisions {
    if d.slot == "unanchored" {
      match unanchored_by_slot.get(d.hostIndex) {
        Some(list) => list.push(d)
        None => unanchored_by_slot[d.hostIndex] = [d]
      }
      continue
    }
    let target_idx = if d.slot == "attach_explicit_subject" {
      d.explicitHostIdx
    } else if d.slot == "attach_prev_same_actor" || d.slot == "attach_prev_fact" {
      d.hostIndex - 1
    } else {
      d.hostIndex
    }
    if d.kind == "work" {
      match work_by_host.get(target_idx) {
        Some(list) => list.push(d.itemIndex)
        None => work_by_host[target_idx] = [d.itemIndex]
      }
    } else {
      match conn_by_host.get(target_idx) {
        Some(list) => list.push(d.itemIndex)
        None => conn_by_host[target_idx] = [d.itemIndex]
      }
    }
  }

  let out : Array[MbtPass2OutputSlot] = []

  fn emit_unanchored(traces : Array[MbtTraceDecisionInput]) {
    let conn_buckets : Array[Array[Int]] = []
    let conn_last_turn : Array[MbtTurnCompatItem] = []
    let work_buckets : Array[(String, Array[Int])] = []
    let order : Array[(Bool, Int)] = [] // (isConnector, bucketIdx)

    for trace in traces {
      if trace.kind == "connector" {
        let mut found = -1
        for b_idx in 0..<conn_buckets.length() {
          if car_same_turn(conn_last_turn[b_idx], trace.turn) {
            found = b_idx
            break
          }
        }
        if found >= 0 {
          conn_buckets[found].push(trace.itemIndex)
          conn_last_turn[found] = trace.turn
        } else {
          order.push((true, conn_buckets.length()))
          conn_buckets.push([trace.itemIndex])
          conn_last_turn.push(trace.turn)
        }
      } else {
        let actor = trace.turn.actorKey
        let mut found = -1
        if actor.length() > 0 {
          for b_idx in 0..<work_buckets.length() {
            if work_buckets[b_idx].0 == actor {
              found = b_idx
              break
            }
          }
        }
        if found >= 0 {
          work_buckets[found].1.push(trace.itemIndex)
        } else {
          order.push((false, work_buckets.length()))
          work_buckets.push((actor, [trace.itemIndex]))
        }
      }
    }

    for entry in order {
      let (is_conn, b_idx) = entry
      if is_conn {
        out.push({
          kind: "unanchored_connector",
          rowIndex: -1,
          itemIndices: FixedArray::from_array(conn_buckets[b_idx]),
          attachedWorkIndices: FixedArray::from_array([]),
          attachedConnectorIndices: FixedArray::from_array([]),
        })
      } else {
        let batch = work_buckets[b_idx].1
        out.push({
          kind: if batch.length() == 1 {
            "unanchored_work_single"
          } else {
            "unanchored_work_fold"
          },
          rowIndex: -1,
          itemIndices: FixedArray::from_array(batch),
          attachedWorkIndices: FixedArray::from_array([]),
          attachedConnectorIndices: FixedArray::from_array([]),
        })
      }
    }
  }

  if row_count == 0 {
    match unanchored_by_slot.get(0) {
      Some(traces) => emit_unanchored(traces)
      None => ()
    }
    return FixedArray::from_array(out)
  }

  for idx in 0..<=row_count {
    match unanchored_by_slot.get(idx) {
      Some(traces) => if traces.length() > 0 { emit_unanchored(traces) }
      None => ()
    }
    if idx == row_count {
      break
    }
    let att_w = match work_by_host.get(idx) {
      Some(list) => FixedArray::from_array(list)
      None => FixedArray::from_array([])
    }
    let att_c = match conn_by_host.get(idx) {
      Some(list) => FixedArray::from_array(list)
      None => FixedArray::from_array([])
    }
    out.push({
      kind: "host_row",
      rowIndex: idx,
      itemIndices: FixedArray::from_array([]),
      attachedWorkIndices: att_w,
      attachedConnectorIndices: att_c,
    })
  }
  FixedArray::from_array(out)
}

///|
#export_name("carCoalesceContiguousAppFacts")
pub fn car_coalesce_contiguous_app_facts(
  items : FixedArray[MbtAppFactRowInput],
) -> FixedArray[MbtCoalescedRowGroup] {
  let out : Array[MbtCoalescedRowGroup] = []
  let mut run : Array[MbtAppFactRowInput] = []

  fn flush_run() {
    if run.length() == 0 {
      return
    }
    let by_key : Map[String, Array[MbtAppFactRowInput]] = Map([])
    let order : Array[String] = []
    for entry in run {
      match by_key.get(entry.factKey) {
        Some(bucket) => bucket.push(entry)
        None => {
          by_key[entry.factKey] = [entry]
          order.push(entry.factKey)
        }
      }
    }
    for key in order {
      let bucket = by_key.get(key).unwrap()
      if bucket.length() == 1 {
        out.push({
          winnerIndex: bucket[0].index,
          foldedIndices: FixedArray::from_array([]),
        })
        continue
      }
      let mut winner = bucket[0]
      for idx in 1..<bucket.length() {
        let cand = bucket[idx]
        if winner.hasRank && cand.hasRank {
          if cand.rank >= winner.rank {
            winner = cand
          }
        } else if cand.hasRank {
          winner = cand
        } else if !winner.hasRank {
          winner = cand
        }
      }
      let folded : Array[Int] = []
      for e in bucket {
        folded.push(e.index)
      }
      out.push({
        winnerIndex: winner.index,
        foldedIndices: FixedArray::from_array(folded),
      })
    }
    run = []
  }

  for row in items {
    if row.hasIdentity {
      run.push(row)
    } else {
      flush_run()
      out.push({
        winnerIndex: row.index,
        foldedIndices: FixedArray::from_array([]),
      })
    }
  }
  flush_run()
  FixedArray::from_array(out)
}

///|
#export_name("carPlanProseAbsorption")
pub fn car_plan_prose_absorption(
  rows : FixedArray[MbtAbsorptionRowInput],
) -> MbtAbsorptionPlan {
  if rows.length() < 2 {
    return {
      hasChanges: false,
      droppedRowIndices: FixedArray::from_array([]),
      remainingSlips: FixedArray::from_array([]),
      ownedGitHub: FixedArray::from_array([]),
      ownedConnectors: FixedArray::from_array([]),
      transfers: FixedArray::from_array([]),
    }
  }
  let latest_gh : Map[String, Int] = Map([])
  let latest_conn : Map[String, Int] = Map([])
  let latest_conn_actor : Map[String, Int] = Map([])
  let latest_url_actor : Map[String, Int] = Map([])
  let mut has_any_ref = false

  for i in 0..<rows.length() {
    let row = rows[i]
    if !row.isProseCandidate {
      continue
    }
    for k in row.proseGitHubKeys {
      latest_gh[k] = i
      has_any_ref = true
    }
    for p in row.proseConnectorProviders {
      latest_conn[p] = i
      has_any_ref = true
      if row.actorKey.length() > 0 {
        latest_conn_actor[row.actorKey + "\u{0}" + p] = i
      }
    }
    if row.actorKey.length() > 0 {
      for u in row.proseUrls {
        latest_url_actor[row.actorKey + "\u{0}" + u] = i
        has_any_ref = true
      }
    }
  }

  if !has_any_ref {
    return {
      hasChanges: false,
      droppedRowIndices: FixedArray::from_array([]),
      remainingSlips: FixedArray::from_array([]),
      ownedGitHub: FixedArray::from_array([]),
      ownedConnectors: FixedArray::from_array([]),
      transfers: FixedArray::from_array([]),
    }
  }

  let dropped : Array[Int] = []
  let remaining_slips : Array[MbtRemainingSlipRow] = []
  let owned_gh : Array[MbtOwnedGitHubLink] = []
  let owned_conn : Array[MbtOwnedConnectorLink] = []
  let transfers : Array[MbtTransferTraceLink] = []

  for i in 0..<rows.length() {
    let row = rows[i]
    if row.isGitHubSlip {
      if row.isAnchored {
        continue
      }
      let remaining : Array[Int] = []
      let mut first_host = -1
      for e_idx in 0..<row.slipEntries.length() {
        let entry = row.slipEntries[e_idx]
        let mut matched_host = -1
        for k in entry.matchKeys {
          match latest_gh.get(k) {
            Some(cand) =>
              if cand != i && (matched_host < 0 || cand > matched_host) {
                matched_host = cand
              }
            None => ()
          }
        }
        if matched_host >= 0 {
          owned_gh.push({
            hostIndex: matched_host,
            sourceRowIndex: i,
            entryIndex: e_idx,
          })
          if first_host < 0 {
            first_host = matched_host
          }
        } else {
          remaining.push(e_idx)
        }
      }
      if remaining.length() == 0 && first_host >= 0 {
        dropped.push(i)
        transfers.push({ fromRowIndex: i, toHostIndex: first_host })
      } else if remaining.length() < row.slipEntries.length() {
        remaining_slips.push({
          rowIndex: i,
          entryIndices: FixedArray::from_array(remaining),
        })
      }
      continue
    }

    if !row.isConnectorGroup && !row.isLoneWriteCall {
      continue
    }
    if row.isAnchored {
      continue
    }

    let mut matched_host = -1
    for provider in row.connectorProviders {
      let same_actor = if row.actorKey.length() > 0 {
        latest_conn_actor.get(row.actorKey + "\u{0}" + provider)
      } else {
        None
      }
      let cand_opt = match same_actor {
        Some(v) => Some(v)
        None => latest_conn.get(provider)
      }
      match cand_opt {
        Some(cand) =>
          if cand != i && (matched_host < 0 || cand > matched_host) {
            matched_host = cand
          }
        None => ()
      }
    }
    if matched_host < 0 && row.actorKey.length() > 0 && row.isSettledConnector {
      for url in row.connectorReceiptUrls {
        match latest_url_actor.get(row.actorKey + "\u{0}" + url) {
          Some(cand) =>
            if cand != i && (matched_host < 0 || cand > matched_host) {
              matched_host = cand
            }
          None => ()
        }
      }
    }
    if matched_host >= 0 {
      owned_conn.push({
        hostIndex: matched_host,
        sourceRowIndex: i,
        isGroupRow: row.isConnectorGroup,
      })
      dropped.push(i)
      transfers.push({ fromRowIndex: i, toHostIndex: matched_host })
    }
  }

  let has_changes = dropped.length() > 0 || remaining_slips.length() > 0
  {
    hasChanges: has_changes,
    droppedRowIndices: FixedArray::from_array(dropped),
    remainingSlips: FixedArray::from_array(remaining_slips),
    ownedGitHub: FixedArray::from_array(owned_gh),
    ownedConnectors: FixedArray::from_array(owned_conn),
    transfers: FixedArray::from_array(transfers),
  }
}
