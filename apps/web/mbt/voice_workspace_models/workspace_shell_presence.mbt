///| Pure presence display status/label derivation, trace event matching,
/// descending work-event sorting, instance display-status resolution, and
/// per-channel observability event partitioning.

///|
let machine_offline_status : String = "machine offline"

///|
#export_name("wspIsOlderThan")
pub fn wsp_is_older_than(parsed_time_ms : Double, now_ms : Double, max_age_ms : Double) -> Bool {
  if !vw_is_finite(parsed_time_ms) {
    return false
  }
  now_ms - parsed_time_ms > max_age_ms
}

///|
#export_name("wspIsMachineOffline")
pub fn wsp_is_machine_offline(status : String, offline_reason : String) -> Bool {
  status == "offline" && offline_reason == "machine_offline"
}

///|
#export_name("wspPresenceDisplayStatus")
pub fn wsp_presence_display_status(
  status : String,
  rest : String,
  offline_reason : String,
) -> String {
  if wsp_is_machine_offline(status, offline_reason) {
    return machine_offline_status
  }
  if status == "offline" && rest.length() > 0 {
    return rest
  }
  if status.length() > 0 { status } else { "offline" }
}

///|
#export_name("wspPresenceStatusLabel")
pub fn wsp_presence_status_label(
  status : String,
  rest : String,
  activity : String,
  offline_reason : String,
) -> String {
  let display = wsp_presence_display_status(status, rest, offline_reason)
  if display == machine_offline_status {
    return "Machine offline"
  }
  if display == "waking" {
    return "Starting"
  }
  if display == "wake_failed" {
    return "Wake failed"
  }
  if display == "sleeping" {
    return "Sleeping"
  }
  if display == "interrupted" {
    return "Interrupted"
  }
  if activity.length() > 0 {
    return activity
  }
  if display == "busy" {
    return "Busy"
  }
  if display == "waiting" {
    return "Waiting"
  }
  display
}

///|
#export_name("wspAgentInstancePresenceLabel")
pub fn wsp_agent_instance_presence_label(
  status : String,
  rest : String,
  activity : String,
  offline_reason : String,
  usage_limit_severity : String,
) -> String {
  if usage_limit_severity == "limit" {
    return "Limit"
  }
  wsp_presence_status_label(status, rest, activity, offline_reason)
}

///|
#export_name("wspIsTraceDeltaPhase")
pub fn wsp_is_trace_delta_phase(phase : String) -> Bool {
  phase == "assistant_delta" || phase == "output_delta"
}

///|
fn fixed_contains(arr : FixedArray[String], needle : String) -> Bool {
  for i = 0; i < arr.length(); i = i + 1 {
    if arr[i] == needle {
      return true
    }
  }
  false
}

///|
#export_name("wspIsAgentTraceEvent")
pub fn wsp_is_agent_trace_event(
  event_channel_id : String,
  event_instance_id : String,
  event_agent_id : String,
  event_target_agent_id : String,
  event_agent_name : String,
  target_channel_id : String,
  target_instance_scoped : Bool,
  target_instance_ids : FixedArray[String],
  target_exact_instance_ids : FixedArray[String],
  target_id : String,
  target_name : String,
  ignore_instance_scope : Bool,
) -> Bool {
  if target_channel_id.length() > 0 &&
    event_channel_id.length() > 0 &&
    event_channel_id != target_channel_id {
    return false
  }
  if target_instance_scoped && !ignore_instance_scope {
    if target_instance_ids.length() == 0 {
      return false
    }
    if event_instance_id.length() == 0 || !fixed_contains(target_instance_ids, event_instance_id) {
      return false
    }
    if fixed_contains(target_exact_instance_ids, event_instance_id) {
      return true
    }
  }
  let norm_target_name = vw_lower_ascii(vw_trim(target_name))
  if target_id.length() > 0 && (event_agent_id == target_id || event_target_agent_id == target_id) {
    return true
  }
  if event_agent_name.length() > 0 && vw_lower_ascii(vw_trim(event_agent_name)) == norm_target_name {
    return true
  }
  false
}

///|
#export_name("wspSortWorkEventIndices")
pub fn wsp_sort_work_event_indices(
  is_work_flags : FixedArray[Bool],
  timestamps : FixedArray[Double],
) -> FixedArray[Int] {
  let pairs : Array[(Int, Double)] = []
  let n = is_work_flags.length()
  for i = 0; i < n; i = i + 1 {
    if is_work_flags[i] {
      let ts = if vw_is_finite(timestamps[i]) { timestamps[i] } else { 0.0 }
      pairs.push((i, ts))
    }
  }
  // Stable descending sort by timestamp (preserve original index on ties).
  pairs.sort_by(fn(a, b) {
    if b.1 > a.1 {
      1
    } else if b.1 < a.1 {
      -1
    } else {
      a.0 - b.0
    }
  })
  FixedArray::makei(pairs.length(), fn(i) { pairs[i].0 })
}

///|
#export_name("wspAgentInstanceDisplayStatus")
pub fn wsp_agent_instance_display_status(
  has_instance : Bool,
  inst_status : String,
  inst_rest : String,
  inst_offline_reason : String,
  is_live_status : Bool,
  runtime_waiting : Bool,
  runtime_retrying : Bool,
  fallback_status : String,
  has_agent_id : Bool,
  latest_phase : String,
) -> String {
  if has_instance && inst_status == "offline" {
    return wsp_presence_display_status(inst_status, inst_rest, inst_offline_reason)
  }
  if has_instance && is_live_status && (runtime_waiting || runtime_retrying) {
    return "waiting"
  }
  if (has_instance && inst_status == "busy") || fallback_status == "busy" {
    return "busy"
  }
  if !has_instance || !has_agent_id {
    return if fallback_status.length() > 0 {
      fallback_status
    } else if has_instance && inst_status.length() > 0 {
      inst_status
    } else {
      "offline"
    }
  }
  if latest_phase == "turn_started" || wsp_is_trace_delta_phase(latest_phase) {
    return "busy"
  }
  if inst_status.length() > 0 {
    inst_status
  } else if fallback_status.length() > 0 {
    fallback_status
  } else {
    "offline"
  }
}

///|
#export_name("wspPartitionChannelEventIndicesJson")
pub fn wsp_partition_channel_event_indices_json(
  event_channel_ids : FixedArray[String],
  wanted_channel_ids : FixedArray[String],
) -> String {
  let wanted_set : Map[String, Bool] = Map([])
  let unique_wanted : Array[String] = []
  for i = 0; i < wanted_channel_ids.length(); i = i + 1 {
    let cid = wanted_channel_ids[i]
    if !wanted_set.contains(cid) {
      wanted_set[cid] = true
      unique_wanted.push(cid)
    }
  }
  let own : Map[String, Array[Int]] = Map([])
  let unscoped : Array[Int] = []
  for i = 0; i < event_channel_ids.length(); i = i + 1 {
    let cid = event_channel_ids[i]
    if cid.length() == 0 {
      unscoped.push(i)
    } else if wanted_set.contains(cid) {
      match own.get(cid) {
        Some(list) => list.push(i)
        None => own[cid] = [i]
      }
    }
  }
  let out : Map[String, Json] = Map([])
  let unscoped_json : Array[Json] = []
  for idx in unscoped {
    unscoped_json.push(Json::number(idx.to_double()))
  }
  for cid in unique_wanted {
    match own.get(cid) {
      Some(list) => {
        let combined : Array[Json] = []
        for idx in list {
          combined.push(Json::number(idx.to_double()))
        }
        for idx in unscoped {
          combined.push(Json::number(idx.to_double()))
        }
        out[cid] = Json::array(combined)
      }
      None => out[cid] = Json::array(unscoped_json)
    }
  }
  Json::object(out).stringify()
}
