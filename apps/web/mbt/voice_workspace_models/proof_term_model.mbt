///| Proof-term duration formatting, actor key derivation, subject-block
/// resolution, trace-record upsert planning, per-actor turn deduplication &
/// bucketing, and compact/full proof summary formatting.

///|
pub(all) struct MbtMergeTracePlan {
  replaceIndex : Int
  capLength : Int
}

///|
pub(all) struct MbtProofSummaryLabels {
  compactLabel : String
  fullLabel : String
}

///|
#export_name("ptmFormatDuration")
pub fn ptm_format_duration(total_ms : Double) -> String {
  let rounded = vw_round(total_ms / 1000.0).to_int()
  let seconds = if rounded < 0 { 0 } else { rounded }
  if seconds < 60 {
    return seconds.to_string() + "s"
  }
  let minutes = seconds / 60
  let rem_sec = seconds % 60
  if minutes < 60 {
    return if rem_sec > 0 {
      minutes.to_string() + "m " + rem_sec.to_string() + "s"
    } else {
      minutes.to_string() + "m"
    }
  }
  let hours = minutes / 60
  let rem_min = minutes % 60
  if rem_min > 0 {
    hours.to_string() + "h " + rem_min.to_string() + "m"
  } else {
    hours.to_string() + "h"
  }
}

///|
#export_name("ptmActorKey")
pub fn ptm_actor_key(
  sender_instance_id : String,
  sender_kind : String,
  sender_id : String,
  author : String,
) -> String {
  if sender_instance_id.length() > 0 {
    return "instance:" + sender_instance_id
  }
  if sender_id.length() > 0 {
    let kind = if sender_kind.length() > 0 { sender_kind } else { "agent" }
    return kind + ":" + sender_id
  }
  let label = if author.length() > 0 { author } else { "agent" }
  "author:" + label
}

///|
#export_name("ptmResolveExplicitSubjectBlockId")
pub fn ptm_resolve_explicit_subject_block_id(
  activity_subject : String,
  meta_subject : String,
  parent_message_id : String,
  after_message_id : String,
) -> String? {
  let a = vw_trim(activity_subject)
  if a.length() > 0 {
    return Some(a)
  }
  let m = vw_trim(meta_subject)
  if m.length() > 0 {
    return Some(m)
  }
  let p = vw_trim(parent_message_id)
  if p.length() > 0 {
    return Some(p)
  }
  let af = vw_trim(after_message_id)
  if af.length() > 0 {
    return Some(af)
  }
  None
}

///|
#export_name("ptmPlanMergeTrace")
pub fn ptm_plan_merge_trace(
  existing_ids : FixedArray[String],
  incoming_id : String,
) -> MbtMergeTracePlan {
  let n = existing_ids.length()
  for i = 0; i < n; i = i + 1 {
    if existing_ids[i] == incoming_id {
      return { replaceIndex: i, capLength: if n > 500 { 500 } else { n } }
    }
  }
  let next_len = n + 1
  { replaceIndex: -1, capLength: if next_len > 500 { 500 } else { next_len } }
}

///|
priv struct ActorBucketPlan {
  actor_key : String
  actor_label : String
  actor_instance_id : String?
  seen_turn_ids : Map[String, Bool]
  turns : Array[Json]
  connector_read_indices : Array[Int]
}

///|
fn ensure_actor_bucket(
  order : Array[String],
  buckets : Map[String, ActorBucketPlan],
  actor_key : String,
  actor_label : String,
  actor_instance_id : String?,
) -> ActorBucketPlan {
  match buckets.get(actor_key) {
    Some(b) => b
    None => {
      let b : ActorBucketPlan = {
        actor_key,
        actor_label: if actor_label.length() > 0 { actor_label } else { "Agent" },
        actor_instance_id,
        seen_turn_ids: Map([]),
        turns: [],
        connector_read_indices: [],
      }
      order.push(actor_key)
      buckets[actor_key] = b
      b
    }
  }
}

///|
#export_name("ptmPlanActorGroupsJson")
pub fn ptm_plan_actor_groups_json(input_json : String) -> String {
  let root = match vw_parse_sentinel(input_json) {
    Some(v) =>
      match vw_as_obj(v) {
        Some(o) => o
        None => return "[]"
      }
    None => return "[]"
  }
  let order : Array[String] = []
  let buckets : Map[String, ActorBucketPlan] = Map([])

  match vw_get_arr(root, "ledgerTurns") {
    Some(arr) =>
      for item in arr {
        match vw_as_obj(item) {
          Some(m) => {
            let inst = vw_get_str(m, "actorInstanceId").unwrap_or("")
            let name = vw_get_str(m, "actorName").unwrap_or("")
            let key = if inst.length() > 0 { "instance:" + inst } else { "author:" + name }
            let inst_opt : String? = if inst.length() > 0 { Some(inst) } else { None }
            let bucket = ensure_actor_bucket(order, buckets, key, name, inst_opt)
            let turn_id = vw_get_str(m, "turnId").unwrap_or("")
            if bucket.seen_turn_ids.contains(turn_id) {
              continue
            }
            bucket.seen_turn_ids[turn_id] = true
            let entry : Map[String, Json] = Map([])
            entry["source"] = Json::string("ledger")
            entry["recordIndex"] = Json::number(vw_get_num(m, "recordIndex").unwrap_or(0.0))
            entry["turnIndex"] = Json::number(vw_get_num(m, "turnIndex").unwrap_or(0.0))
            bucket.turns.push(Json::object(entry))
          }
          None => ()
        }
      }
    None => ()
  }

  match vw_get_arr(root, "workItems") {
    Some(arr) =>
      for item in arr {
        match vw_as_obj(item) {
          Some(m) => {
            let inst = vw_get_str(m, "senderInstanceId").unwrap_or("")
            let skind = vw_get_str(m, "senderKind").unwrap_or("")
            let sid = vw_get_str(m, "senderId").unwrap_or("")
            let author = vw_get_str(m, "author").unwrap_or("")
            let key = ptm_actor_key(inst, skind, sid, author)
            let inst_opt : String? = if inst.length() > 0 { Some(inst) } else { None }
            let bucket = ensure_actor_bucket(order, buckets, key, author, inst_opt)
            let turn_id = vw_get_str(m, "turnId").unwrap_or("")
            if bucket.seen_turn_ids.contains(turn_id) {
              continue
            }
            bucket.seen_turn_ids[turn_id] = true
            let entry : Map[String, Json] = Map([])
            entry["source"] = Json::string("work")
            entry["itemIndex"] = Json::number(vw_get_num(m, "itemIndex").unwrap_or(0.0))
            bucket.turns.push(Json::object(entry))
          }
          None => ()
        }
      }
    None => ()
  }

  match vw_get_arr(root, "connectorItems") {
    Some(arr) =>
      for item in arr {
        match vw_as_obj(item) {
          Some(m) => {
            let inst = vw_get_str(m, "senderInstanceId").unwrap_or("")
            let skind = vw_get_str(m, "senderKind").unwrap_or("")
            let sid = vw_get_str(m, "senderId").unwrap_or("")
            let author = vw_get_str(m, "author").unwrap_or("")
            let key = ptm_actor_key(inst, skind, sid, author)
            let inst_opt : String? = if inst.length() > 0 { Some(inst) } else { None }
            let bucket = ensure_actor_bucket(order, buckets, key, author, inst_opt)
            bucket.connector_read_indices.push(vw_get_num(m, "itemIndex").unwrap_or(0.0).to_int())
          }
          None => ()
        }
      }
    None => ()
  }

  let out : Array[Json] = []
  for key in order {
    match buckets.get(key) {
      Some(b) => {
        let obj : Map[String, Json] = Map([])
        obj["actorKey"] = Json::string(b.actor_key)
        obj["actorLabel"] = Json::string(b.actor_label)
        match b.actor_instance_id {
          Some(id) => obj["actorInstanceId"] = Json::string(id)
          None => ()
        }
        obj["turns"] = Json::array(b.turns)
        let reads : Array[Json] = []
        for idx in b.connector_read_indices {
          reads.push(Json::number(idx.to_double()))
        }
        obj["connectorReadIndices"] = Json::array(reads)
        out.push(Json::object(obj))
      }
      None => ()
    }
  }
  Json::array(out).stringify()
}

///|
#export_name("ptmFormatActorProofLine")
pub fn ptm_format_actor_proof_line(
  turn_count : Int,
  duration_ms : Double,
  action_count : Int,
  reads_total : Int,
  reads_detail_label : String,
) -> String {
  let parts : Array[String] = []
  if turn_count > 1 {
    parts.push(turn_count.to_string() + " turns")
  }
  if turn_count > 0 {
    parts.push(ptm_format_duration(duration_ms))
    if action_count > 0 {
      let unit = if action_count == 1 { "action" } else { "actions" }
      parts.push(action_count.to_string() + " " + unit)
    }
  }
  if reads_total > 0 {
    let unit = if reads_total == 1 { "read" } else { "reads" }
    parts.push(reads_total.to_string() + " " + unit + " (" + reads_detail_label + ")")
  }
  vw_join(parts, " · ")
}

///|
#export_name("ptmBuildSummaryLabels")
pub fn ptm_build_summary_labels(
  total_turns : Int,
  total_duration_ms : Double,
  total_actions : Int,
  total_reads : Int,
  actor_labels : FixedArray[String],
  actor_lines : FixedArray[String],
) -> MbtProofSummaryLabels {
  let compact_parts : Array[String] = []
  if total_turns > 0 {
    compact_parts.push(ptm_format_duration(total_duration_ms))
    if total_actions > 0 {
      compact_parts.push(total_actions.to_string())
    }
  } else if total_reads > 0 {
    let unit = if total_reads == 1 { "read" } else { "reads" }
    compact_parts.push(total_reads.to_string() + " " + unit)
  }
  let compact_joined = vw_join(compact_parts, " · ")
  let compact_label = if compact_joined.length() > 0 { compact_joined } else { "proof" }

  let n = actor_labels.length()
  let full_label = if n == 1 {
    actor_labels[0] + " · " + actor_lines[0]
  } else {
    let segs : Array[String] = []
    for i = 0; i < n; i = i + 1 {
      segs.push(actor_labels[i] + " (" + actor_lines[i] + ")")
    }
    vw_join(segs, "; ")
  }
  { compactLabel: compact_label, fullLabel: full_label }
}
