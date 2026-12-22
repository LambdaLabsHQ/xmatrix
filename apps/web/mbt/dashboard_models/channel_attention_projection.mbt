///| Channel collaborative cursor attention projection, host block indexing,
/// hosted comment thread filtering/aliasing, evaluation trace superseding,
/// Exact-1 cursor placement finalization, and per-block cursor assignment for `@xmatrix/web`.

///|
pub(all) struct MbtHostedThreadReplyInput {
  id : String
  messageId : String
}

///|
pub(all) struct MbtHostedThreadInput {
  legacy : Bool
  id : String
  blockId : String
  rootId : String
  rootMessageId : String
  replies : FixedArray[MbtHostedThreadReplyInput]
}

///|
pub(all) struct MbtTimelineFilterItem {
  index : Int
  id : String
  messageId : String
  filteredOut : Bool
}

///|
pub(all) struct MbtStringPair {
  key : String
  value : String
}

///|
pub(all) struct MbtCommentTargetEntry {
  blockKey : String
  threadId : String
  blockId : String
  entryId : String?
}

///|
pub(all) struct MbtFilterTimelineResult {
  visibleIndices : FixedArray[Int]
  loadedMessageIds : FixedArray[String]
  blockAliases : FixedArray[MbtStringPair]
  commentTargets : FixedArray[MbtCommentTargetEntry]
}

///|
pub(all) struct MbtLiveWorkTraceMeta {
  senderInstanceId : String
  isInProgress : Bool
  updatedAtMs : Double
  traceMessageId : String
  sourceKind : String
  rowIndex : Int
  subIndex : Int
}

///|
pub(all) struct MbtHostIndexRowInput {
  rowIndex : Int
  id : String
  messageId : String
  isRenderableHost : Bool
  memberKeys : FixedArray[String]
  authoredAgentInstanceId : String
  editedAgentInstanceId : String
  nonHostExtraIds : FixedArray[String]
  workTraces : FixedArray[MbtLiveWorkTraceMeta]
}

///|
pub(all) struct MbtStringIntPair {
  key : String
  value : Int
}

///|
pub(all) struct MbtPersistedWorkRef {
  instanceId : String
  updatedAtMs : Double
  sourceKind : String
  rowIndex : Int
  subIndex : Int
  traceMessageId : String
}

///|
pub(all) struct MbtHostIndexResult {
  hostBlockIds : FixedArray[String]
  hostRowIdByBlockKey : FixedArray[MbtStringPair]
  hostBlockOrderById : FixedArray[MbtStringIntPair]
  memberToHostBlock : FixedArray[MbtStringPair]
  aliasToHostBlock : FixedArray[MbtStringPair]
  knownNonHostIds : FixedArray[String]
  lastHostBlockId : String?
  lastAuthoredHostBlockByInstance : FixedArray[MbtStringPair]
  persistedWork : FixedArray[MbtPersistedWorkRef]
}

///|
pub(all) struct MbtEvalTraceInput {
  traceIndex : Int
  actorInstanceId : String
  isRunning : Bool
  traceTsMs : Double
  hasActiveTurn : Bool
  activeTurnIndex : Int
  resolvedSubjectBlock : String
  surfaceMode : String
  evaluationId : String
}

///|
pub(all) struct MbtRunningEvalWorkOverride {
  instanceId : String
  traceIndex : Int
  turnIndex : Int
  evaluationId : String
}

///|
pub(all) struct MbtLedgerTraceBinding {
  hostBlockKey : String
  traceIndices : FixedArray[Int]
}

///|
pub(all) struct MbtEvalTraceAggregationResult {
  keptLegacyInstances : FixedArray[String]
  runningOverrides : FixedArray[MbtRunningEvalWorkOverride]
  ledgerBindings : FixedArray[MbtLedgerTraceBinding]
}

///|
pub(all) struct MbtVisibleRowInput {
  rowIndex : Int
  hostKey : String
  hasFoldedWork : Bool
  foldedExcluded : FixedArray[Bool]
  standaloneExcluded : Bool
  hasAttachedWork : Bool
  attachedExcluded : FixedArray[Bool]
  hasLedgerTraces : Bool
}

///|
pub(all) struct MbtVisibleRowAction {
  action : String
  rowIndex : Int
  keptIndices : FixedArray[Int]
  attachLedger : Bool
}

///|
pub(all) struct MbtBlockCursorSlotInput {
  index : Int
  resting : Bool
  actorId : String
  isReading : Bool
}

///|
pub(all) struct MbtBlockCursorAssignmentPlan {
  hasWorkingCursor : Bool
  hasPrimary : Bool
  primaryIsAgent : Bool
  primaryIndex : Int
  extraActiveIsAgent : FixedArray[Bool]
  extraActiveIndices : FixedArray[Int]
  parkedAgentIndices : FixedArray[Int]
  hasReading : Bool
  readingIsAgent : Bool
  readingIndex : Int
}

///|
#export_name("capFilterTimelineForAttention")
pub fn cap_filter_timeline_for_attention(
  items : FixedArray[MbtTimelineFilterItem],
  hosted_threads : FixedArray[MbtHostedThreadInput],
  hosted_message_ids : FixedArray[String],
) -> MbtFilterTimelineResult {
  let hosted_set : Map[String, Bool] = Map([])
  for id in hosted_message_ids {
    hosted_set[id] = true
  }
  let alias_map : Map[String, String] = Map([])
  let alias_order : Array[String] = []
  let target_map : Map[String, MbtCommentTargetEntry] = Map([])
  let target_order : Array[String] = []

  fn set_alias(k : String, v : String) {
    if !alias_map.contains(k) {
      alias_order.push(k)
    }
    alias_map[k] = v
  }

  fn set_target(entry : MbtCommentTargetEntry) {
    if !target_map.contains(entry.blockKey) {
      target_order.push(entry.blockKey)
    }
    target_map[entry.blockKey] = entry
  }

  for thread in hosted_threads {
    let root_hosted = !thread.legacy ||
      hosted_set.contains(thread.id) ||
      (thread.rootId.length() > 0 && hosted_set.contains(thread.rootId)) ||
      (
        thread.rootMessageId.length() > 0 &&
        hosted_set.contains(thread.rootMessageId)
      )
    if !root_hosted {
      continue
    }
    set_alias(thread.id, thread.blockId)
    set_target({
      blockKey: thread.id,
      threadId: thread.id,
      blockId: thread.blockId,
      entryId: None,
    })
    if thread.rootId.length() > 0 {
      set_alias(thread.rootId, thread.blockId)
      set_target({
        blockKey: thread.rootId,
        threadId: thread.id,
        blockId: thread.blockId,
        entryId: None,
      })
    }
    if thread.rootMessageId.length() > 0 {
      set_alias(thread.rootMessageId, thread.blockId)
      set_target({
        blockKey: thread.rootMessageId,
        threadId: thread.id,
        blockId: thread.blockId,
        entryId: None,
      })
    }
    for reply in thread.replies {
      let entry_id : String? = if reply.messageId.length() > 0 {
        Some(reply.messageId)
      } else if reply.id.length() > 0 {
        Some(reply.id)
      } else {
        None
      }
      if reply.messageId.length() > 0 {
        set_alias(reply.messageId, thread.blockId)
        set_target({
          blockKey: reply.messageId,
          threadId: thread.id,
          blockId: thread.blockId,
          entryId: entry_id,
        })
      }
      if reply.id.length() > 0 {
        set_alias(reply.id, thread.blockId)
        set_target({
          blockKey: reply.id,
          threadId: thread.id,
          blockId: thread.blockId,
          entryId: entry_id,
        })
      }
    }
  }

  let loaded_set : Map[String, Bool] = Map([])
  let loaded_list : Array[String] = []
  let visible_indices : Array[Int] = []
  let mut last_visible_key = ""

  for item in items {
    if item.id.length() > 0 && !loaded_set.contains(item.id) {
      loaded_set[item.id] = true
      loaded_list.push(item.id)
    }
    if item.messageId.length() > 0 && !loaded_set.contains(item.messageId) {
      loaded_set[item.messageId] = true
      loaded_list.push(item.messageId)
    }
    if item.filteredOut {
      if last_visible_key.length() > 0 {
        if item.messageId.length() > 0 && !alias_map.contains(item.messageId) {
          set_alias(item.messageId, last_visible_key)
        }
        if item.id.length() > 0 && !alias_map.contains(item.id) {
          set_alias(item.id, last_visible_key)
        }
      }
      continue
    }
    last_visible_key = if item.messageId.length() > 0 {
      item.messageId
    } else {
      item.id
    }
    visible_indices.push(item.index)
  }

  let aliases_out : Array[MbtStringPair] = []
  for k in alias_order {
    match alias_map.get(k) {
      Some(v) => aliases_out.push({ key: k, value: v })
      None => ()
    }
  }
  let targets_out : Array[MbtCommentTargetEntry] = []
  for k in target_order {
    match target_map.get(k) {
      Some(e) => targets_out.push(e)
      None => ()
    }
  }
  {
    visibleIndices: FixedArray::from_array(visible_indices),
    loadedMessageIds: FixedArray::from_array(loaded_list),
    blockAliases: FixedArray::from_array(aliases_out),
    commentTargets: FixedArray::from_array(targets_out),
  }
}

///|
#export_name("capIndexTimelineHosts")
pub fn cap_index_timeline_hosts(
  rows : FixedArray[MbtHostIndexRowInput],
) -> MbtHostIndexResult {
  let host_ids_set : Map[String, Bool] = Map([])
  let host_ids : Array[String] = []
  let host_row_id_map : Map[String, String] = Map([])
  let host_row_id_order : Array[String] = []
  let host_order_map : Map[String, Int] = Map([])
  let host_order_keys : Array[String] = []
  let member_map : Map[String, String] = Map([])
  let member_order : Array[String] = []
  let alias_map : Map[String, String] = Map([])
  let alias_order : Array[String] = []
  let non_host_set : Map[String, Bool] = Map([])
  let non_host_list : Array[String] = []
  let last_authored_map : Map[String, String] = Map([])
  let last_authored_order : Array[String] = []
  let persisted_work_map : Map[String, MbtPersistedWorkRef] = Map([])
  let persisted_work_order : Array[String] = []

  let mut last_host_block_id : String? = None
  let mut host_block_order = 0

  fn set_str_map(
    m : Map[String, String],
    ord : Array[String],
    k : String,
    v : String,
  ) {
    if !m.contains(k) {
      ord.push(k)
    }
    m[k] = v
  }

  fn add_non_host(k : String) {
    if k.length() > 0 && !non_host_set.contains(k) {
      non_host_set[k] = true
      non_host_list.push(k)
    }
  }

  fn record_live_work(trace : MbtLiveWorkTraceMeta) {
    if trace.senderInstanceId.length() == 0 {
      return
    }
    if trace.isInProgress {
      if !persisted_work_map.contains(trace.senderInstanceId) {
        persisted_work_order.push(trace.senderInstanceId)
      }
      persisted_work_map[trace.senderInstanceId] = {
        instanceId: trace.senderInstanceId,
        updatedAtMs: trace.updatedAtMs,
        sourceKind: trace.sourceKind,
        rowIndex: trace.rowIndex,
        subIndex: trace.subIndex,
        traceMessageId: trace.traceMessageId,
      }
    } else {
      persisted_work_map.remove(trace.senderInstanceId)
    }
  }

  for row in rows {
    let key = if row.messageId.length() > 0 { row.messageId } else { row.id }
    if row.isRenderableHost {
      if !host_ids_set.contains(key) {
        host_ids_set[key] = true
        host_ids.push(key)
      }
      set_str_map(host_row_id_map, host_row_id_order, key, row.id)
      if !host_order_map.contains(key) {
        host_order_keys.push(key)
      }
      host_order_map[key] = host_block_order
      host_block_order += 1
      set_str_map(member_map, member_order, key, key)
      set_str_map(alias_map, alias_order, key, key)
      for mk in row.memberKeys {
        set_str_map(member_map, member_order, mk, key)
        set_str_map(alias_map, alias_order, mk, key)
      }
      if row.authoredAgentInstanceId.length() > 0 {
        set_str_map(
          last_authored_map,
          last_authored_order,
          row.authoredAgentInstanceId,
          key,
        )
      }
      if row.editedAgentInstanceId.length() > 0 {
        set_str_map(
          last_authored_map,
          last_authored_order,
          row.editedAgentInstanceId,
          key,
        )
      }
      for trace in row.workTraces {
        record_live_work(trace)
      }
      last_host_block_id = Some(key)
      continue
    }
    add_non_host(key)
    if row.id != key {
      add_non_host(row.id)
    }
    for extra_id in row.nonHostExtraIds {
      add_non_host(extra_id)
    }
    for trace in row.workTraces {
      record_live_work(trace)
    }
    match last_host_block_id {
      Some(lh) => {
        set_str_map(alias_map, alias_order, key, lh)
        if row.id != key {
          set_str_map(alias_map, alias_order, row.id, lh)
        }
      }
      None => ()
    }
  }

  match last_host_block_id {
    Some(lh) =>
      for id in non_host_list {
        if !alias_map.contains(id) {
          set_str_map(alias_map, alias_order, id, lh)
        }
      }
    None => ()
  }

  let host_row_pairs : Array[MbtStringPair] = []
  for k in host_row_id_order {
    match host_row_id_map.get(k) {
      Some(v) => host_row_pairs.push({ key: k, value: v })
      None => ()
    }
  }
  let host_order_pairs : Array[MbtStringIntPair] = []
  for k in host_order_keys {
    match host_order_map.get(k) {
      Some(v) => host_order_pairs.push({ key: k, value: v })
      None => ()
    }
  }
  let member_pairs : Array[MbtStringPair] = []
  for k in member_order {
    match member_map.get(k) {
      Some(v) => member_pairs.push({ key: k, value: v })
      None => ()
    }
  }
  let alias_pairs : Array[MbtStringPair] = []
  for k in alias_order {
    match alias_map.get(k) {
      Some(v) => alias_pairs.push({ key: k, value: v })
      None => ()
    }
  }
  let last_authored_pairs : Array[MbtStringPair] = []
  for k in last_authored_order {
    match last_authored_map.get(k) {
      Some(v) => last_authored_pairs.push({ key: k, value: v })
      None => ()
    }
  }
  let persisted_out : Array[MbtPersistedWorkRef] = []
  for k in persisted_work_order {
    match persisted_work_map.get(k) {
      Some(v) => persisted_out.push(v)
      None => ()
    }
  }

  {
    hostBlockIds: FixedArray::from_array(host_ids),
    hostRowIdByBlockKey: FixedArray::from_array(host_row_pairs),
    hostBlockOrderById: FixedArray::from_array(host_order_pairs),
    memberToHostBlock: FixedArray::from_array(member_pairs),
    aliasToHostBlock: FixedArray::from_array(alias_pairs),
    knownNonHostIds: FixedArray::from_array(non_host_list),
    lastHostBlockId: last_host_block_id,
    lastAuthoredHostBlockByInstance: FixedArray::from_array(last_authored_pairs),
    persistedWork: FixedArray::from_array(persisted_out),
  }
}

///|
#export_name("capAggregateEvalTraces")
pub fn cap_aggregate_eval_traces(
  traces : FixedArray[MbtEvalTraceInput],
  legacy_work : FixedArray[MbtPersistedWorkRef],
) -> MbtEvalTraceAggregationResult {
  let newest_running : Map[String, (Double, Int, Int, String)] = Map([])
  let running_order : Array[String] = []
  let newest_settled : Map[String, Double] = Map([])
  let ledger_map : Map[String, Array[Int]] = Map([])
  let ledger_order : Array[String] = []

  for trace in traces {
    if trace.actorInstanceId.length() > 0 {
      if trace.isRunning {
        if trace.hasActiveTurn {
          match newest_running.get(trace.actorInstanceId) {
            Some((prev_ts, _, _, _)) =>
              if trace.traceTsMs > prev_ts {
                newest_running[trace.actorInstanceId] = (
                  trace.traceTsMs,
                  trace.traceIndex,
                  trace.activeTurnIndex,
                  trace.evaluationId,
                )
              }
            None => {
              running_order.push(trace.actorInstanceId)
              newest_running[trace.actorInstanceId] = (
                trace.traceTsMs,
                trace.traceIndex,
                trace.activeTurnIndex,
                trace.evaluationId,
              )
            }
          }
        }
      } else {
        match newest_settled.get(trace.actorInstanceId) {
          Some(prev_ts) =>
            if trace.traceTsMs > prev_ts {
              newest_settled[trace.actorInstanceId] = trace.traceTsMs
            }
          None => newest_settled[trace.actorInstanceId] = trace.traceTsMs
        }
      }
    }
    if trace.surfaceMode == "block_provenance_badge" &&
      trace.resolvedSubjectBlock.length() > 0 {
      match ledger_map.get(trace.resolvedSubjectBlock) {
        Some(list) => list.push(trace.traceIndex)
        None => {
          ledger_order.push(trace.resolvedSubjectBlock)
          ledger_map[trace.resolvedSubjectBlock] = [trace.traceIndex]
        }
      }
    }
  }

  let kept_legacy : Array[String] = []
  for lw in legacy_work {
    match newest_settled.get(lw.instanceId) {
      Some(settled_ms) =>
        if settled_ms > lw.updatedAtMs {
          continue
        }
      None => ()
    }
    kept_legacy.push(lw.instanceId)
  }

  let overrides : Array[MbtRunningEvalWorkOverride] = []
  for inst_id in running_order {
    match newest_running.get(inst_id) {
      Some((cand_ts, trace_idx, turn_idx, eval_id)) => {
        match newest_settled.get(inst_id) {
          Some(settled_ms) => if settled_ms > cand_ts { continue }
          None => ()
        }
        overrides.push({
          instanceId: inst_id,
          traceIndex: trace_idx,
          turnIndex: turn_idx,
          evaluationId: eval_id,
        })
      }
      None => ()
    }
  }

  let bindings : Array[MbtLedgerTraceBinding] = []
  for host_key in ledger_order {
    match ledger_map.get(host_key) {
      Some(list) =>
        bindings.push({
          hostBlockKey: host_key,
          traceIndices: FixedArray::from_array(list),
        })
      None => ()
    }
  }
  {
    keptLegacyInstances: FixedArray::from_array(kept_legacy),
    runningOverrides: FixedArray::from_array(overrides),
    ledgerBindings: FixedArray::from_array(bindings),
  }
}

///|
#export_name("capResolveAgentDisplayLabel")
pub fn cap_resolve_agent_display_label(
  directory_name : String,
  online_agent_name : String,
  online_channel_instance_id : String,
  online_label : String,
  record_actor_name : String,
) -> String {
  match wc_clean_actor_name(directory_name) {
    Some(s) => return s
    None => ()
  }
  let online_name = if online_channel_instance_id.length() > 0 {
    online_agent_name + ":" + online_channel_instance_id
  } else if online_label.length() > 0 {
    online_label
  } else {
    online_agent_name
  }
  match wc_clean_actor_name(online_name) {
    Some(s) => return s
    None => ()
  }
  match wc_clean_actor_name(record_actor_name) {
    Some(s) => return s
    None => ()
  }
  "Agent"
}

///|
#export_name("capAgentVerbText")
pub fn cap_agent_verb_text(
  active : Bool,
  verb : String,
  object_text : String,
  waiting_kind : String,
  waiting_id : String,
  current_user_id : String,
  is_comment_thread : Bool,
) -> String {
  if !active {
    return ""
  }
  if verb == "writing" {
    return "正在写"
  }
  if verb == "editing" {
    return "正在改"
  }
  let eff_obj = if is_comment_thread && trim_str(object_text) == "评论" {
    ""
  } else {
    object_text
  }
  wc_format_action(verb, eff_obj, waiting_kind, waiting_id, current_user_id)
}

///|
#export_name("capPlanVisibleRows")
pub fn cap_plan_visible_rows(
  rows : FixedArray[MbtVisibleRowInput],
) -> FixedArray[MbtVisibleRowAction] {
  let out : Array[MbtVisibleRowAction] = []
  for row in rows {
    if row.hasFoldedWork {
      let kept : Array[Int] = []
      for i in 0..<row.foldedExcluded.length() {
        if !row.foldedExcluded[i] {
          kept.push(i)
        }
      }
      if kept.length() == 0 {
        continue
      }
      if kept.length() == row.foldedExcluded.length() {
        out.push({
          action: "keep",
          rowIndex: row.rowIndex,
          keptIndices: FixedArray::from_array([]),
          attachLedger: false,
        })
      } else if kept.length() == 1 {
        out.push({
          action: "folded_single",
          rowIndex: row.rowIndex,
          keptIndices: FixedArray::from_array(kept),
          attachLedger: false,
        })
      } else {
        out.push({
          action: "folded_shrink",
          rowIndex: row.rowIndex,
          keptIndices: FixedArray::from_array(kept),
          attachLedger: false,
        })
      }
      continue
    }
    if row.standaloneExcluded {
      continue
    }
    let kept_attached : Array[Int] = []
    if row.hasAttachedWork {
      for i in 0..<row.attachedExcluded.length() {
        if !row.attachedExcluded[i] {
          kept_attached.push(i)
        }
      }
    }
    let traces_changed = row.hasAttachedWork &&
      kept_attached.length() != row.attachedExcluded.length()
    if !traces_changed && !row.hasLedgerTraces {
      out.push({
        action: "keep",
        rowIndex: row.rowIndex,
        keptIndices: FixedArray::from_array([]),
        attachLedger: false,
      })
    } else {
      out.push({
        action: if traces_changed { "update_traces" } else { "attach_ledger" },
        rowIndex: row.rowIndex,
        keptIndices: FixedArray::from_array(kept_attached),
        attachLedger: row.hasLedgerTraces,
      })
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("capSelectProjectedRowCursors")
pub fn cap_select_projected_row_cursors(
  row_id : String,
  host_row_id : String,
  inside_fold : Bool,
) -> Bool {
  !inside_fold && host_row_id == row_id
}

///|
#export_name("capResolveBlockCursorAssignment")
pub fn cap_resolve_block_cursor_assignment(
  agent_slots : FixedArray[MbtBlockCursorSlotInput],
  human_reading_flags : FixedArray[Bool],
  row_writing : Bool,
  row_sender_instance_id : String,
) -> MbtBlockCursorAssignmentPlan {
  let active_agents : Array[MbtBlockCursorSlotInput] = []
  let resting_agents : Array[Int] = []
  for slot in agent_slots {
    if slot.resting {
      resting_agents.push(slot.index)
    } else {
      active_agents.push(slot)
    }
  }
  let mut has_reading = false
  let mut reading_is_agent = false
  let mut reading_index = -1
  for slot in active_agents {
    if slot.isReading {
      has_reading = true
      reading_is_agent = true
      reading_index = slot.index
      break
    }
  }
  if !has_reading {
    for i in 0..<human_reading_flags.length() {
      if human_reading_flags[i] {
        has_reading = true
        reading_is_agent = false
        reading_index = i
        break
      }
    }
  }

  // Build ordered active descriptors: active agents first, then remote humans.
  // If streaming (`row_writing && row_sender_instance_id`), prefer that agent first.
  let ordered_is_agent : Array[Bool] = []
  let ordered_indices : Array[Int] = []
  if row_writing && row_sender_instance_id.length() > 0 {
    for slot in active_agents {
      if slot.actorId == row_sender_instance_id {
        ordered_is_agent.push(true)
        ordered_indices.push(slot.index)
      }
    }
    for slot in active_agents {
      if slot.actorId != row_sender_instance_id {
        ordered_is_agent.push(true)
        ordered_indices.push(slot.index)
      }
    }
    for i in 0..<human_reading_flags.length() {
      ordered_is_agent.push(false)
      ordered_indices.push(i)
    }
  } else {
    for slot in active_agents {
      ordered_is_agent.push(true)
      ordered_indices.push(slot.index)
    }
    for i in 0..<human_reading_flags.length() {
      ordered_is_agent.push(false)
      ordered_indices.push(i)
    }
  }

  let has_active = ordered_indices.length() > 0
  let (has_primary, primary_is_agent, primary_index) = if has_active {
    (true, ordered_is_agent[0], ordered_indices[0])
  } else if resting_agents.length() > 0 {
    (true, true, resting_agents[0])
  } else {
    (false, false, -1)
  }

  let extra_is_agent : Array[Bool] = []
  let extra_indices : Array[Int] = []
  if has_active {
    for i in 1..<ordered_indices.length() {
      extra_is_agent.push(ordered_is_agent[i])
      extra_indices.push(ordered_indices[i])
    }
  }
  let parked : Array[Int] = []
  let rest_start = if has_active { 0 } else { 1 }
  for i in rest_start..<resting_agents.length() {
    parked.push(resting_agents[i])
  }

  {
    hasWorkingCursor: has_active,
    hasPrimary: has_primary,
    primaryIsAgent: primary_is_agent,
    primaryIndex: primary_index,
    extraActiveIsAgent: FixedArray::from_array(extra_is_agent),
    extraActiveIndices: FixedArray::from_array(extra_indices),
    parkedAgentIndices: FixedArray::from_array(parked),
    hasReading: has_reading,
    readingIsAgent: reading_is_agent,
    readingIndex: reading_index,
  }
}
