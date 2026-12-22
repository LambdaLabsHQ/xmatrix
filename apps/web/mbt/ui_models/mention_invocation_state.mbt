///|
fn chip_tone_for(label : String) -> String {
  match label {
    "Starting" | "Working" | "Stopping" | "Switching" | "Interrupting" =>
      "active"
    "Started" | "Replied" | "Done" | "Switched" | "Interrupted" => "success"
    "Sent" | "Queued" | "Unconfirmed" | "Unsupported" => "waiting"
    "Failed" | "Not found" | "Blocked" | "Denied" => "error"
    _ => "neutral"
  }
}

///|
fn can_chip_animate(label : String) -> Bool {
  label == "Starting" ||
  label == "Stopping" ||
  label == "Interrupting" ||
  label == "Switching" ||
  label == "Working"
}

///|
#export_name("invocationChipStatusJson")
pub fn invocation_chip_status_json(
  label : String,
  detail : String,
  animate : Bool,
) -> String {
  let out : Map[String, Json] = Map([])
  out.set("label", Json::string(label))
  out.set("tone", Json::string(chip_tone_for(label)))
  out.set("detail", Json::string(detail))
  out.set("animate", Json::boolean(animate && can_chip_animate(label)))
  Json::object(out).stringify()
}

///|
#export_name("invocationWorkingFor")
pub fn invocation_working_for(started_at_ms : Double, now_ms : Double) -> String {
  let raw = js_round((now_ms - started_at_ms) / 1000.0)
  let seconds = if raw > 0.0 { raw.to_int() } else { 0 }
  if seconds < 60 {
    seconds.to_string() + "s"
  } else {
    (seconds / 60).to_string() + " min"
  }
}

///|
fn make_step_json(
  label : String,
  state : String,
  at : String?,
  status : String?,
) -> Json {
  let m : Map[String, Json] = Map([])
  m.set("label", Json::string(label))
  match at {
    Some(a) if a.length() > 0 => m.set("at", Json::string(a))
    _ => ()
  }
  match status {
    Some(s) if s.length() > 0 => m.set("status", Json::string(s))
    _ => ()
  }
  m.set("state", Json::string(state))
  Json::object(m)
}

///|
fn make_view_json(
  label : String,
  tone_override : String?,
  detail : String,
  animate : Bool,
  steps : Array[Json],
  terminal : Bool,
  execution_id : String?,
) -> Json {
  let m : Map[String, Json] = Map([])
  m.set("label", Json::string(label))
  m.set("tone", Json::string(tone_override.unwrap_or(chip_tone_for(label))))
  m.set("detail", Json::string(detail))
  m.set("animate", Json::boolean(animate && can_chip_animate(label)))
  m.set("steps", Json::array(steps))
  m.set("terminal", Json::boolean(terminal))
  match execution_id {
    Some(eid) if eid.length() > 0 => m.set("executionId", Json::string(eid))
    _ => ()
  }
  Json::object(m)
}

///|
#export_name("invocationInstanceCallViewJson")
pub fn invocation_instance_call_view_json(input_json : String) -> String {
  let obj = match parse_sentinel_root(input_json) {
    Some(v) => as_plain_obj(v).unwrap_or(Map([]))
    None => Map([])
  }
  let name = obj_get_str(obj, "name").unwrap_or("")
  let busy = obj_get_bool(obj, "busy").unwrap_or(false)
  let sent = obj_get_bool(obj, "sent").unwrap_or(false)
  let failure = obj_get_str(obj, "failure")
  let now_ms = obj_get_num(obj, "now").unwrap_or(0.0)
  let exec = obj_get_obj(obj, "execution")
  let sent_step = make_step_json("Message sent", "done", None, None)
  let taken_step : Json? = match exec {
    Some(e) =>
      Some(
        make_step_json(
          "Taken by the Instance",
          "done",
          obj_get_str(e, "startedAt"),
          None,
        ),
      )
    None => None
  }
  let exec_state = match exec {
    Some(e) => obj_get_str(e, "state").unwrap_or("")
    None => ""
  }
  let failed_msg : String? = match failure {
    Some(f) => Some(f)
    None =>
      if exec is Some(_) &&
        (exec_state == "failed" || exec_state == "interrupted") {
        Some("Its turn on this did not finish. Its conversation says why.")
      } else {
        None
      }
  }
  match failed_msg {
    Some(msg) => {
      let steps : Array[Json] = [
        make_step_json(
          "Message sent",
          if failure is Some(_) { "failed" } else { "done" },
          None,
          None,
        ),
      ]
      match taken_step {
        Some(ts) => steps.push(ts)
        None => ()
      }
      return make_view_json("Failed", None, msg, false, steps, true, None).stringify()
    }
    None => ()
  }
  match exec {
    Some(e) => {
      match obj_get_obj(e, "finalReply") {
        Some(fr) => {
          let steps : Array[Json] = [
            sent_step,
            taken_step.unwrap(),
            make_step_json("Replied", "done", obj_get_str(fr, "committedAt"), None),
          ]
          return make_view_json(
            "Replied",
            None,
            name + " replied in its conversation.",
            false,
            steps,
            true,
            None,
          ).stringify()
        }
        None => ()
      }
      if exec_state != "accepted" && exec_state != "running" {
        let ended_at = match obj_get_str(e, "finishedAt") {
          Some(a) => Some(a)
          None => obj_get_str(e, "updatedAt")
        }
        let steps : Array[Json] = [
          sent_step,
          taken_step.unwrap(),
          make_step_json("Turn ended", "done", ended_at, None),
        ]
        return make_view_json(
          "Done",
          None,
          name + " finished its turn on this without a reply.",
          false,
          steps,
          true,
          None,
        ).stringify()
      }
      let started_ms = obj_get_num(e, "startedAtMs").unwrap_or(now_ms)
      let elapsed = invocation_working_for(started_ms, now_ms)
      let steps : Array[Json] = [
        sent_step,
        taken_step.unwrap(),
        make_step_json("Reply", "current", None, Some("Working " + elapsed)),
      ]
      return make_view_json(
        "Working",
        None,
        name + " is working on it.",
        true,
        steps,
        false,
        None,
      ).stringify()
    }
    None => ()
  }
  if sent && busy {
    let steps : Array[Json] = [
      sent_step,
      make_step_json("Taken by the Instance", "current", None, Some("Queued")),
    ]
    return make_view_json(
      "Queued",
      None,
      name + " is finishing something else; it takes this next.",
      false,
      steps,
      false,
      None,
    ).stringify()
  }
  if sent {
    let steps : Array[Json] = [
      sent_step,
      make_step_json("Taken by the Instance", "current", None, Some("Sent")),
    ]
    return make_view_json(
      "Sent",
      None,
      "Sent to " + name + "; it has not taken it yet.",
      false,
      steps,
      false,
      None,
    ).stringify()
  }
  let steps : Array[Json] = [
    make_step_json("Message sent", "current", None, Some("Sending")),
  ]
  make_view_json(
    "Starting",
    None,
    "Telling " + name + " in its conversation.",
    true,
    steps,
    false,
    None,
  ).stringify()
}

///|
#export_name("invocationFailureStageLabel")
pub fn invocation_failure_stage_label(stage : String) -> String {
  match stage {
    "relay.await_confirmation" => "Waiting for connection confirmation"
    "relay.authenticate" => "Checking credentials"
    "relay.validate_binding" => "Checking Run binding"
    "relay.replace_connection" => "Replacing the connection"
    "relay.send_confirmation" => "Sending connection confirmation"
    "relay.bind_delivery" => "Binding message delivery"
    "relay.publish_presence" => "Publishing connection state"
    "authority.request" => "Authority request"
    "authority.access" => "Checking access"
    "request.validate" => "Checking the request"
    _ => "Runtime session"
  }
}

///|
#export_name("invocationFailureDescription")
pub fn invocation_failure_description(code : String) -> String {
  match code {
    "relay.registration_timeout" =>
      "Server confirmation did not arrive before the registration deadline. The server may already have accepted the connection."
    "agent_run_not_live" =>
      "This Run is no longer active. Its credentials cannot start another execution."
    "agent_instance_not_live" =>
      "This instance is no longer active. Check the original invocation before starting another."
    "agent_run_binding_mismatch" =>
      "The process credentials do not match the active Run. Check its Run and instance references."
    "agent_connection_superseded" =>
      "A newer connection replaced this one. Check the active connection before restarting."
    "postgres_runtime_unavailable" =>
      "The runtime service is temporarily unavailable."
    "transaction_conflict" =>
      "The runtime service was busy with a conflicting change."
    "runtime_transaction_retry_exhausted" =>
      "The runtime service could not acquire its required state after bounded retries."
    "runtime_sql_contract_error" =>
      "The runtime service encountered an internal error. Use the diagnostic reference to investigate."
    "agent_run_forbidden" =>
      "The operation was refused for this Run. Refresh its state before requesting recovery."
    "forbidden" =>
      "The operation was refused. Check current access before retrying."
    "channel_not_found" => "The channel context is unavailable to this Run."
    _ =>
      "The runtime reported a failure at this step. Use its diagnostic reference to investigate."
  }
}

///|
fn is_reasoning_phase(phase : String) -> Bool {
  phase == "turn_running" ||
  phase == "turn_retrying" ||
  phase == "turn_completed" ||
  phase == "turn_failed" ||
  phase == "turn_interrupted" ||
  phase == "turn_unknown" ||
  phase == "run_delivery_failed"
}

///|
fn startup_checkpoint(activity : Map[String, Json]?, phase : String) -> String? {
  let act = match activity {
    Some(a) => a
    None => return None
  }
  match obj_get_arr(act, "startupSteps") {
    Some(steps) => {
      for st in steps {
        match as_plain_obj(st) {
          Some(so) =>
            if obj_get_str(so, "phase").unwrap_or("") == phase {
              return obj_get_str(so, "at")
            }
          None => ()
        }
      }
      None
    }
    None => None
  }
}

///|
fn reasoning_reported(activity : Map[String, Json]?) -> Bool {
  match activity {
    Some(a) =>
      is_reasoning_phase(obj_get_str(a, "phase").unwrap_or("")) ||
      obj_get_str(a, "runStatus").unwrap_or("") == "completed"
    None => false
  }
}

///|
priv struct StartupStepSpec {
  label : String
  status : String
  at : String?
  began : String?
  waiting : String
}

///|
fn opt_non_empty(v : String?) -> String? {
  match v {
    Some(s) if s.length() > 0 => Some(s)
    _ => None
  }
}

///|
fn first_non_empty(a : String?, b : String?) -> String? {
  match opt_non_empty(a) {
    Some(s) => Some(s)
    None => opt_non_empty(b)
  }
}

///|
fn channel_startup_specs(
  activity : Map[String, Json]?,
  connected_at : String?,
) -> Array[StartupStepSpec] {
  let relay_reg = opt_non_empty(startup_checkpoint(activity, "relay_registered"))
  let wrapper_ready = match activity {
    Some(a) => opt_non_empty(obj_get_str(a, "wrapperReadyAt"))
    None => None
  }
  let joined_at = first_non_empty(
    wrapper_ready,
    startup_checkpoint(activity, "channel_joined"),
  )
  let joined_began = first_non_empty(relay_reg, connected_at)
  let joined_status = if relay_reg is Some(_) { "Joining" } else { "Connecting" }
  let joined_waiting = if relay_reg is Some(_) {
    "Joining this channel."
  } else if opt_non_empty(connected_at) is Some(_) {
    "Waiting for the client to confirm its connection."
  } else {
    "Connecting to the server."
  }
  [
    {
      label: "Joined channel",
      status: joined_status,
      at: joined_at,
      began: joined_began,
      waiting: joined_waiting,
    },
    {
      label: "Runtime ready",
      status: "Initializing",
      at: opt_non_empty(startup_checkpoint(activity, "runtime_ready")),
      began: None,
      waiting: "Initializing the runtime.",
    },
  ]
}

///|
fn compute_startup_view(
  lead : Json,
  startup_specs : Array[StartupStepSpec],
  activity : Map[String, Json]?,
  failure_detail : String?,
  reasoning_at : String?,
  reasoning : Bool,
  input_failed : Bool,
  input_stopped : Bool,
  failure_message : String?,
  queued : Bool,
  unavailable : Bool,
  execution_id : String?,
) -> Json {
  let states : Array[String] = []
  for _i = 0; _i < startup_specs.length(); _i = _i + 1 {
    states.push("unknown")
  }
  let mut later = reasoning
  for idx = startup_specs.length() - 1; idx >= 0; idx = idx - 1 {
    if startup_specs[idx].at is Some(_) || later {
      states[idx] = "done"
    }
    if startup_specs[idx].at is Some(_) || startup_specs[idx].began is Some(_) {
      later = true
    }
  }
  let mut pending_idx = -1
  for i = 0; i < states.length(); i = i + 1 {
    if states[i] != "done" {
      pending_idx = i
      break
    }
  }
  let act_phase = match activity {
    Some(a) => obj_get_str(a, "phase").unwrap_or("")
    None => ""
  }
  let act_run_status = match activity {
    Some(a) => obj_get_str(a, "runStatus").unwrap_or("")
    None => ""
  }
  let failed = !reasoning &&
    (
      input_failed ||
      act_phase == "wrapper_startup_failed" ||
      act_run_status == "failed" ||
      act_run_status == "exited"
    )
  let stopped = !reasoning &&
    !failed &&
    (input_stopped || act_run_status == "stopped")
  if pending_idx >= 0 {
    states[pending_idx] = if failed {
      "failed"
    } else if stopped {
      "unknown"
    } else {
      "current"
    }
  }
  let steps : Array[Json] = [lead]
  for i = 0; i < startup_specs.length(); i = i + 1 {
    let sp = startup_specs[i]
    steps.push(make_step_json(sp.label, states[i], sp.at, Some(sp.status)))
  }
  steps.push(
    make_step_json(
      "Reasoning started",
      if reasoning { "done" } else { "unknown" },
      reasoning_at,
      None,
    ),
  )
  let terminal = reasoning || failed || stopped
  let evidence_stale = match activity {
    Some(a) => obj_get_bool(a, "evidenceStale").unwrap_or(false)
    None => false
  }
  let note = if unavailable {
    " Status could not be refreshed; this is the last confirmed state."
  } else if !terminal && evidence_stale {
    " The machine has not reported fresh progress."
  } else {
    ""
  }
  let stale = unavailable || (!terminal && evidence_stale)

  if reasoning {
    return make_view_json(
      "Started",
      None,
      trim_js(note),
      false,
      steps,
      true,
      execution_id,
    )
  }
  if failed {
    let pending_label = if pending_idx >= 0 {
      startup_specs[pending_idx].label
    } else {
      "Startup"
    }
    let base_detail = match opt_non_empty(failure_detail) {
      Some(fd) => fd
      None =>
        match opt_non_empty(failure_message) {
          Some(fm) => fm
          None =>
            "Startup stopped at \u201C" +
            pending_label +
            "\u201D. The process exited before reasoning started."
        }
    }
    return make_view_json(
      "Failed",
      None,
      trim_js(base_detail + note),
      false,
      steps,
      true,
      execution_id,
    )
  }
  if stopped {
    return make_view_json(
      "Stopped",
      None,
      trim_js("Stopped before reasoning started." + note),
      false,
      steps,
      true,
      execution_id,
    )
  }
  let retrying = match activity {
    Some(a) =>
      match obj_get_obj(a, "connectionRetry") {
        Some(retry) => {
          let rk = obj_get_str(retry, "kind").unwrap_or("")
          let kind_label = if rk == "channel_join" {
            "Channel join"
          } else if rk == "credential_refresh" {
            "Credential refresh"
          } else {
            "Connection"
          }
          let attempt = obj_get_num(retry, "attempt").unwrap_or(0.0).to_int()
          " " + kind_label + " attempt " + attempt.to_string() + "."
        }
        None => ""
      }
    None => ""
  }
  let waiting_str = if pending_idx >= 0 {
    startup_specs[pending_idx].waiting
  } else {
    "Waiting for the first turn."
  }
  let fd_prefix = match opt_non_empty(failure_detail) {
    Some(fd) => fd + " "
    None => ""
  }
  make_view_json(
    "Starting",
    None,
    trim_js(fd_prefix + waiting_str + retrying + note),
    !queued && !stale,
    steps,
    false,
    execution_id,
  )
}

///|
#export_name("invocationSummonViewJson")
pub fn invocation_summon_view_json(
  launch_json : String,
  records_json : String,
  unavailable : Bool,
  failure_detail : String?,
) -> String {
  let launch = match parse_sentinel_root(launch_json) {
    Some(v) => as_plain_obj(v).unwrap_or(Map([]))
    None => Map([])
  }
  let activity = obj_get_obj(launch, "activity")
  let l_channel = obj_get_str(launch, "channelId").unwrap_or("")
  let l_source_msg = obj_get_str(launch, "sourceMessageId").unwrap_or("")
  let l_run = obj_get_str(launch, "runId").unwrap_or("")
  let l_inst = obj_get_str(launch, "instanceId").unwrap_or("")

  // Find newest matching execution record
  let mut best_exec_id : String? = None
  let mut best_exec_started_at : String? = None
  let mut best_exec_ms = -1.0e300
  let mut has_exec = false
  match parse_sentinel_root(records_json) {
    Some(Array(recs)) =>
      for r in recs {
        match as_plain_obj(r) {
          Some(ro) =>
            if obj_get_str(ro, "channelId").unwrap_or("") == l_channel &&
              obj_get_str(ro, "sourceMessageId").unwrap_or("") == l_source_msg &&
              obj_get_str(ro, "runId").unwrap_or("") == l_run &&
              obj_get_str(ro, "instanceId").unwrap_or("") == l_inst {
              let ms = obj_get_num(ro, "startedAtMs").unwrap_or(0.0)
              let eid = obj_get_str(ro, "executionId").unwrap_or("")
              let better = if !has_exec {
                true
              } else if ms != best_exec_ms {
                ms > best_exec_ms
              } else {
                compare_str_locale_like(eid, best_exec_id.unwrap_or("")) > 0
              }
              if better {
                has_exec = true
                best_exec_ms = ms
                best_exec_id = Some(eid)
                best_exec_started_at = obj_get_str(ro, "startedAt")
              }
            }
          None => ()
        }
      }
    _ => ()
  }

  let reasoning_at = first_non_empty(
    startup_checkpoint(activity, "turn_running"),
    first_non_empty(best_exec_started_at, obj_get_str(launch, "firstReplyAt")),
  )
  let eval_at = match obj_get_obj(launch, "routingDecision") {
    Some(rd) => obj_get_str(rd, "evaluatedAt")
    None => None
  }
  let lead = make_step_json("Environment selected", "done", eval_at, None)
  let machine_reconnecting = obj_get_bool(launch, "machineReconnecting").unwrap_or(
    false,
  )
  let daemon_offline = obj_get_bool(launch, "daemonOffline").unwrap_or(false)
  let cmd_durable = opt_non_empty(obj_get_str(launch, "commandDurableAt"))
  let spawned_at = opt_non_empty(obj_get_str(launch, "spawnedAt"))
  let connected_at = opt_non_empty(obj_get_str(launch, "connectedAt"))

  let specs : Array[StartupStepSpec] = [
    {
      label: "Machine accepted",
      status: if machine_reconnecting {
        "Reconnecting"
      } else if daemon_offline {
        "Queuing"
      } else {
        "Dispatching"
      },
      at: opt_non_empty(obj_get_str(launch, "admittedAt")),
      began: None,
      waiting: if machine_reconnecting {
        "Machine reconnecting \u2014 starts when it's back."
      } else if daemon_offline {
        "The command is queued until the selected machine reconnects."
      } else if cmd_durable is Some(_) {
        "Waiting for the machine to accept the command."
      } else {
        "Preparing the machine command."
      },
    },
    {
      label: "Process started",
      status: "Spawning",
      at: first_non_empty(startup_checkpoint(activity, "cwd_ready"), spawned_at),
      began: None,
      waiting: if spawned_at is Some(_) {
        "Preparing the working directory."
      } else {
        "Creating the process."
      },
    },
  ]
  for cs in channel_startup_specs(activity, connected_at) {
    specs.push(cs)
  }

  let launch_state = obj_get_str(launch, "state").unwrap_or("")
  let reasoning = reasoning_at is Some(_) ||
    has_exec ||
    reasoning_reported(activity)
  compute_startup_view(
    lead,
    specs,
    activity,
    failure_detail,
    reasoning_at,
    reasoning,
    launch_state == "failed",
    launch_state == "cancelled",
    obj_get_str(launch, "errorMessage"),
    daemon_offline && !machine_reconnecting,
    unavailable,
    best_exec_id,
  ).stringify()
}

///|
#export_name("invocationContinuationViewJson")
pub fn invocation_continuation_view_json(
  record_json : String,
  unavailable : Bool,
  failure_detail : String?,
  reborn_failure_message : String?,
) -> String {
  let rec = match parse_sentinel_root(record_json) {
    Some(v) => as_plain_obj(v).unwrap_or(Map([]))
    None => Map([])
  }
  let kind = obj_get_str(rec, "kind").unwrap_or("reborn")
  let activity = obj_get_obj(rec, "activity")
  let reborn = obj_get_obj(rec, "reborn")
  let reasoning_at = opt_non_empty(startup_checkpoint(activity, "turn_running"))
  let is_handoff = kind == "handoff"
  let handed_off = if is_handoff {
    opt_non_empty(obj_get_str(rec, "handoffFencedAt"))
  } else {
    opt_non_empty(obj_get_str(rec, "predecessorExitedAt"))
  }
  let created_at = opt_non_empty(obj_get_str(rec, "createdAt"))
  let lead = make_step_json(
    if is_handoff { "Handoff requested" } else { "Reborn requested" },
    "done",
    created_at,
    None,
  )
  let stop_required_false = match reborn {
    Some(rb) =>
      match obj_get_bool(rb, "stopRequired") {
        Some(false) => true
        _ => false
      }
    None => false
  }
  let run_created_at = match opt_non_empty(obj_get_str(rec, "runCreatedAt")) {
    Some(a) => Some(a)
    None => if reborn is Some(_) { None } else { created_at }
  }
  let specs : Array[StartupStepSpec] = [
    {
      label: if is_handoff {
        "Handoff recorded"
      } else {
        "Previous process stopped"
      },
      status: if is_handoff { "Handing off" } else { "Stopping" },
      at: handed_off,
      began: None,
      waiting: if stop_required_false {
        "Preparing to resume the original session."
      } else {
        "Stopping the previous process. The machine must confirm it before the session can resume."
      },
    },
    {
      label: "Successor Run created",
      status: "Creating",
      at: run_created_at,
      began: None,
      waiting: "Creating the successor Run.",
    },
  ]
  match reborn {
    Some(rb) => {
      let rb_state = obj_get_str(rb, "state").unwrap_or("")
      specs.push({
        label: "Machine accepted",
        status: "Dispatching",
        at: if rb_state == "spawned" {
          opt_non_empty(obj_get_str(rb, "updatedAt"))
        } else {
          None
        },
        began: opt_non_empty(startup_checkpoint(activity, "cwd_ready")),
        waiting: "Waiting for the machine to accept the resume command.",
      })
    }
    None => ()
  }
  specs.push({
    label: "Process started",
    status: "Spawning",
    at: opt_non_empty(startup_checkpoint(activity, "cwd_ready")),
    began: None,
    waiting: "Preparing the working directory.",
  })
  for cs in channel_startup_specs(activity, None) {
    specs.push(cs)
  }
  let reasoning = reasoning_at is Some(_) || reasoning_reported(activity)
  compute_startup_view(
    lead,
    specs,
    activity,
    failure_detail,
    reasoning_at,
    reasoning,
    opt_non_empty(reborn_failure_message) is Some(_),
    false,
    reborn_failure_message,
    false,
    unavailable,
    None,
  ).stringify()
}

///|
#export_name("invocationHandoffViewJson")
pub fn invocation_handoff_view_json(
  record_json : String?,
  auto : Bool,
  fresh : Bool,
  unavailable : Bool,
  failure_detail : String?,
  reborn_failure_message : String?,
) -> String {
  let rec_str = match record_json {
    Some(s) if s.length() > 0 => s
    _ => {
      let src : Map[String, Json] = Map([])
      let suc : Map[String, Json] = Map([])
      if fresh {
        src.set("label", Json::string("Handing off"))
        src.set("tone", Json::string("active"))
        suc.set("label", Json::string(if auto { "Picking" } else { "Starting" }))
        suc.set("tone", Json::string("active"))
      } else {
        src.set("label", Json::string(""))
        src.set("tone", Json::string("neutral"))
        suc.set("label", Json::string(""))
        suc.set("tone", Json::string("neutral"))
      }
      let out : Map[String, Json] = Map([])
      out.set("source", Json::object(src))
      out.set("successor", Json::object(suc))
      out.set("flowing", Json::boolean(fresh))
      return Json::object(out).stringify()
    }
  }
  let view_str = invocation_continuation_view_json(
    rec_str,
    unavailable,
    failure_detail,
    reborn_failure_message,
  )
  let view_json : Json = @json.parse(view_str) catch { _ => Json::null() }
  let view_obj : Map[String, Json] = match view_json {
    Object(m) => m
    _ => Map([])
  }
  let rec_obj = match parse_sentinel_root(rec_str) {
    Some(v) => as_plain_obj(v).unwrap_or(Map([]))
    None => Map([])
  }
  let v_label = obj_get_str(view_obj, "label").unwrap_or("")
  let v_tone = obj_get_str(view_obj, "tone").unwrap_or("neutral")
  let fenced = opt_non_empty(obj_get_str(rec_obj, "handoffFencedAt")) is Some(_)
  let suc_label = if v_label == "Started" { "Took over" } else { v_label }
  let (src_label, src_tone) = if fenced {
    ("Handed off", "neutral")
  } else if v_tone == "error" {
    ("Kept its work", "neutral")
  } else {
    ("Handing off", "active")
  }
  let src : Map[String, Json] = Map([])
  src.set("label", Json::string(src_label))
  src.set("tone", Json::string(src_tone))
  let suc : Map[String, Json] = Map([])
  suc.set("label", Json::string(suc_label))
  suc.set("tone", Json::string(v_tone))
  let out : Map[String, Json] = Map([])
  out.set("source", Json::object(src))
  out.set("successor", Json::object(suc))
  out.set("flowing", Json::boolean(v_tone == "active"))
  Json::object(out).stringify()
}

///|
#export_name("invocationHandoffSuccessorLaunchIndex")
pub fn invocation_handoff_successor_launch_index(
  source_mentions : FixedArray[String],
  created_ats : FixedArray[String],
  mention_text : String,
  head_text : String?,
) -> Int {
  let n = if source_mentions.length() < created_ats.length() {
    source_mentions.length()
  } else {
    created_ats.length()
  }
  let mut best_idx = -1
  let mut best_created = ""
  for i = 0; i < n; i = i + 1 {
    let sm = source_mentions[i]
    let matched = sm == mention_text ||
      (match head_text {
        Some(ht) => sm == ht
        None => false
      })
    if matched {
      let ca = created_ats[i]
      if best_idx < 0 || compare_str_locale_like(ca, best_created) > 0 {
        best_idx = i
        best_created = ca
      }
    }
  }
  best_idx
}

///|
#export_name("invocationStopViewJson")
pub fn invocation_stop_view_json(
  receipts_json : String,
  summary_phase : String,
  summary_accepted : Int,
  fresh : Bool,
  unavailable : Bool,
  notices_json : String?,
) -> String {
  let receipts = match parse_sentinel_root(receipts_json) {
    Some(Array(arr)) => arr
    _ => []
  }
  if receipts.length() == 0 {
    match notices_json {
      Some(nj) =>
        match parse_sentinel_root(nj) {
          Some(Array(notices)) =>
            for n in notices {
              match as_plain_obj(n) {
                Some(no) =>
                  match obj_get_str(no, "stopOutcome") {
                    Some(outcome) if outcome.length() > 0 => {
                      let stopped = outcome == "stopped"
                      let label = if stopped { "Stopped" } else { "Not stopped" }
                      let body = obj_get_str(no, "body").unwrap_or("")
                      let steps : Array[Json] = [
                        make_step_json("Stop requested", "done", None, None),
                        make_step_json(
                          if stopped { "Stopped" } else { "Nothing to stop" },
                          if stopped { "done" } else { "failed" },
                          None,
                          None,
                        ),
                      ]
                      return make_view_json(
                        label,
                        if stopped { Some("success") } else { None },
                        body,
                        false,
                        steps,
                        true,
                        None,
                      ).stringify()
                    }
                    _ => ()
                  }
                None => ()
              }
            }
          _ => ()
        }
      None => ()
    }
  }
  let count = receipts.length()
  let waiting = count == 0 && fresh && !unavailable
  let phase = if waiting { "accepted" } else { summary_phase }
  let detail = if unavailable && count == 0 {
    "Status could not be refreshed; this is the last confirmed state."
  } else if phase == "accepted" {
    if count > 1 {
      "Stop requested for " +
      count.to_string() +
      " agent instances. " +
      summary_accepted.to_string() +
      " still waiting for the Machine."
    } else {
      "Stop requested. Waiting for the Machine to confirm the process has terminated."
    }
  } else if phase == "confirmed" {
    if count > 1 {
      "Stopped " +
      count.to_string() +
      " agent instances. The Machine confirmed each process tree is terminated."
    } else {
      "The Machine confirmed the process tree is terminated."
    }
  } else if phase == "failed" {
    "The Machine reported the stop failed, so the process may still be running."
  } else {
    "The stop was not confirmed."
  }
  let label = if phase == "accepted" {
    "Stopping"
  } else if phase == "confirmed" {
    "Stopped"
  } else if phase == "failed" {
    "Failed"
  } else {
    "Unconfirmed"
  }
  let mut requested_at : String? = None
  let mut confirmed_at : String? = None
  for r in receipts {
    match as_plain_obj(r) {
      Some(ro) => {
        match opt_non_empty(obj_get_str(ro, "requestedAt")) {
          Some(ra) =>
            match requested_at {
              None => requested_at = Some(ra)
              Some(cur) =>
                if compare_str_code_units(ra, cur) < 0 {
                  requested_at = Some(ra)
                }
            }
          None => ()
        }
        match opt_non_empty(obj_get_str(ro, "confirmedAt")) {
          Some(ca) =>
            match confirmed_at {
              None => confirmed_at = Some(ca)
              Some(cur) =>
                if compare_str_code_units(ca, cur) > 0 {
                  confirmed_at = Some(ca)
                }
            }
          None => ()
        }
      }
      None => ()
    }
  }
  let step2_state = if phase == "confirmed" {
    "done"
  } else if phase == "failed" {
    "failed"
  } else if phase == "accepted" {
    "current"
  } else {
    "unknown"
  }
  let steps : Array[Json] = [
    make_step_json(
      "Stop requested",
      if count > 0 || waiting { "done" } else { "unknown" },
      requested_at,
      None,
    ),
    make_step_json(
      "Machine confirmed",
      step2_state,
      if phase == "confirmed" { confirmed_at } else { None },
      None,
    ),
  ]
  make_view_json(
    label,
    if phase == "confirmed" { Some("success") } else { None },
    detail,
    phase == "accepted",
    steps,
    true,
    None,
  ).stringify()
}

///|
#export_name("invocationTurnInterruptViewJson")
pub fn invocation_turn_interrupt_view_json(
  notices_json : String?,
  fresh : Bool,
) -> String {
  let mut receipt_with_outcomes : Map[String, Json]? = None
  let mut receipt_with_body : Map[String, Json]? = None
  match notices_json {
    Some(nj) =>
      match parse_sentinel_root(nj) {
        Some(Array(notices)) =>
          for n in notices {
            match as_plain_obj(n) {
              Some(no) => {
                if receipt_with_outcomes is None {
                  match obj_get_arr(no, "turnInterruptOutcomes") {
                    Some(arr) if arr.length() > 0 =>
                      receipt_with_outcomes = Some(no)
                    _ => ()
                  }
                }
                if receipt_with_body is None {
                  if opt_non_empty(obj_get_str(no, "body")) is Some(_) {
                    receipt_with_body = Some(no)
                  }
                }
              }
              None => ()
            }
          }
        _ => ()
      }
    None => ()
  }
  let receipt = match receipt_with_outcomes {
    Some(r) => Some(r)
    None => receipt_with_body
  }
  match receipt {
    Some(r) => {
      let body = obj_get_str(r, "body").unwrap_or("")
      let sent_at = opt_non_empty(obj_get_str(r, "sentAt"))
      match obj_get_arr(r, "turnInterruptOutcomes") {
        Some(outcomes) if outcomes.length() > 0 => {
          let mut has_interrupted = false
          let mut has_idle = false
          let mut has_unsupported = false
          let mut has_error = false
          for o in outcomes {
            match as_plain_obj(o) {
              Some(oo) =>
                match obj_get_str(oo, "status").unwrap_or("") {
                  "interrupted" => has_interrupted = true
                  "idle" => has_idle = true
                  "unsupported" => has_unsupported = true
                  "error" | "no_instance" => has_error = true
                  _ => ()
                }
              None => ()
            }
          }
          let label = if has_error && !has_interrupted {
            "Failed"
          } else if has_unsupported && !has_interrupted {
            "Unsupported"
          } else if has_interrupted {
            "Interrupted"
          } else if has_idle {
            "Idle"
          } else {
            "Failed"
          }
          let step_state = if label == "Failed" || label == "Unsupported" {
            "failed"
          } else {
            "done"
          }
          let steps : Array[Json] = [
            make_step_json("Interrupt requested", "done", None, None),
            make_step_json("Instance answered", step_state, sent_at, None),
          ]
          return make_view_json(label, None, body, false, steps, true, None).stringify()
        }
        _ => {
          let steps : Array[Json] = [
            make_step_json("Interrupt requested", "done", None, None),
            make_step_json("Instance answered", "done", sent_at, None),
          ]
          return make_view_json(
            "Interrupted",
            Some("neutral"),
            body,
            false,
            steps,
            true,
            None,
          ).stringify()
        }
      }
    }
    None => ()
  }
  if fresh {
    let steps : Array[Json] = [
      make_step_json("Interrupt requested", "done", None, None),
      make_step_json(
        "Waiting for Instance",
        "current",
        None,
        Some("Interrupting"),
      ),
    ]
    return make_view_json(
      "Interrupting",
      None,
      "Interrupting the current turn without stopping the Instance.",
      true,
      steps,
      false,
      None,
    ).stringify()
  }
  let steps : Array[Json] = [
    make_step_json("Interrupt requested", "done", None, None),
    make_step_json("Instance answered", "unknown", None, None),
  ]
  make_view_json(
    "Unconfirmed",
    None,
    "The Instance has not answered this interrupt.",
    false,
    steps,
    true,
    None,
  ).stringify()
}

///|
#export_name("invocationControlViewJson")
pub fn invocation_control_view_json(
  invocation_json : String,
  outcome_json : String?,
  notice_json : String?,
  fresh : Bool,
) -> String {
  let inv = match parse_sentinel_root(invocation_json) {
    Some(v) => as_plain_obj(v).unwrap_or(Map([]))
    None => Map([])
  }
  let outcome : Map[String, Json]? = match outcome_json {
    Some(oj) =>
      match parse_sentinel_root(oj) {
        Some(v) => as_plain_obj(v)
        None => None
      }
    None => None
  }
  let notice : Map[String, Json]? = match notice_json {
    Some(nj) =>
      match parse_sentinel_root(nj) {
        Some(v) => as_plain_obj(v)
        None => None
      }
    None => None
  }
  let noun = obj_get_str(inv, "kind").unwrap_or("model")
  let inv_val = opt_non_empty(obj_get_str(inv, "value"))
  let notice_sent_at = match notice {
    Some(n) => opt_non_empty(obj_get_str(n, "sentAt"))
    None => None
  }
  let answered_by = match outcome {
    Some(o) => {
      let st = obj_get_str(o, "status").unwrap_or("")
      if st == "switched" && obj_get_bool(o, "onWake").unwrap_or(false) {
        "Recorded for its next wake"
      } else if st == "switched" && obj_get_bool(o, "nextTurn").unwrap_or(false) {
        "Queued for next turn"
      } else if st != "error" {
        "Instance answered"
      } else if obj_get_bool(o, "starting").unwrap_or(false) {
        "Instance not connected"
      } else {
        let has_resets = match obj_get_obj(o, "quotaExhausted") {
          Some(qe) => opt_non_empty(obj_get_str(qe, "resetsAt")) is Some(_)
          None => false
        }
        if has_resets {
          "Refused by xMatrix on the provider's quota reading"
        } else {
          "Instance answered"
        }
      }
    }
    None => "Instance answered"
  }
  let step1_label = match inv_val {
    Some(v) => "Switch to " + v + " requested"
    None =>
      if noun == "model" {
        "Models requested"
      } else {
        "Efforts requested"
      }
  }
  let build = fn(
    label : String,
    detail : String,
    animate : Bool,
    pending : Bool,
  ) -> String {
    let answered = label != "Switching" && label != "Unconfirmed" && !pending
    let s2_state = if label == "Not found" || label == "Failed" {
      "failed"
    } else if answered {
      "done"
    } else if label == "Switching" || pending {
      "current"
    } else {
      "unknown"
    }
    let steps : Array[Json] = [
      make_step_json(step1_label, "done", None, None),
      make_step_json(
        answered_by,
        s2_state,
        if answered { notice_sent_at } else { None },
        if pending { Some(label) } else { None },
      ),
    ]
    make_view_json(label, None, detail, animate, steps, answered, None).stringify()
  }

  match outcome {
    Some(o) => {
      let st = obj_get_str(o, "status").unwrap_or("")
      let target = obj_get_str(o, "target").unwrap_or("")
      if st == "switched" {
        let selected = obj_get_str(o, "selected").unwrap_or("")
        if obj_get_bool(o, "onWake").unwrap_or(false) {
          let prep = if noun == "model" { "on" } else { "at effort" }
          return build(
            "Queued",
            "@" + target + " is asleep. It starts " + prep + " " + selected + " when it wakes.",
            false,
            false,
          )
        }
        if obj_get_bool(o, "nextTurn").unwrap_or(false) {
          let detail = match opt_non_empty(obj_get_str(o, "summary")) {
            Some(s) => s
            None => "\u4E0B\u4E00\u8F6E\u8D77\u7528 " + selected
          }
          return build("Queued", detail, false, true)
        }
        let detail = match opt_non_empty(obj_get_str(o, "summary")) {
          Some(s) => s
          None =>
            "Now on " +
            selected +
            ". A turn that was running was interrupted and continues on it."
        }
        return build("Switched", detail, false, false)
      }
      if st == "catalog" {
        let opts_len = match obj_get_arr(o, "options") {
          Some(arr) => arr.length()
          None => 0
        }
        let plural = if noun == "model" { "models" } else { "effort levels" }
        if opts_len > 0 {
          let cur_part = match opt_non_empty(obj_get_str(o, "current")) {
            Some(c) => "; current: " + c
            None => ""
          }
          let used_up_len = match obj_get_arr(o, "usedUp") {
            Some(arr) => arr.length()
            None => 0
          }
          let used_part = if used_up_len > 0 {
            "; " + used_up_len.to_string() + " used up"
          } else {
            ""
          }
          return build(
            "Options",
            opts_len.to_string() + " " + plural + " available" + cur_part + used_part + ".",
            false,
            false,
          )
        }
        return build(
          "Options",
          "This Instance has not reported its " + plural + ".",
          false,
          false,
        )
      }
      if st == "no_instance" {
        return build(
          "Not found",
          "No live Instance answers to @" + target + ". Address one as @<agent>:<number>.",
          false,
          false,
        )
      }
      // status == "error"
      let settlement = obj_get_str(o, "settlement").unwrap_or("")
      let summary_str = opt_non_empty(obj_get_str(o, "summary"))
      let msg = obj_get_str(o, "message").unwrap_or("")
      if settlement == "cancelled" || settlement == "superseded" {
        return build("Cancelled", summary_str.unwrap_or(msg), false, false)
      }
      let detail = match summary_str {
        Some(s) => s
        None => "Could not switch the " + noun + ": " + msg
      }
      return build("Failed", detail, false, false)
    }
    None => ()
  }
  match notice {
    Some(n) => {
      let body = obj_get_str(n, "body").unwrap_or("")
      let lower_body = to_ascii_lower(body)
      let is_fail = str_starts_with(lower_body, "could not") ||
        str_starts_with(lower_body, "xmatrix could not find")
      return build(if is_fail { "Failed" } else { "Switched" }, body, false, false)
    }
    None => ()
  }
  if fresh {
    build("Switching", "Waiting for the Instance to answer.", true, false)
  } else {
    build("Unconfirmed", "The Instance has not answered this switch.", false, false)
  }
}

///|
#export_name("invocationControlNextStepJson")
pub fn invocation_control_next_step_json(
  target : String,
  text : String,
  outcome_json : String?,
  handoff_body : String?,
) -> String? {
  let o = match outcome_json {
    Some(oj) =>
      match parse_sentinel_root(oj) {
        Some(v) =>
          match as_plain_obj(v) {
            Some(m) => m
            None => return None
          }
        None => return None
      }
    None => return None
  }
  if obj_get_str(o, "status").unwrap_or("") != "error" {
    return None
  }
  if obj_get_bool(o, "starting").unwrap_or(false) {
    let out : Map[String, Json] = Map([])
    out.set("label", Json::string("Send again"))
    out.set("body", Json::string(text))
    return Some(Json::object(out).stringify())
  }
  let qe = match obj_get_obj(o, "quotaExhausted") {
    Some(q) => q
    None => return None
  }
  let machine = match obj_get_arr(qe, "elsewhere") {
    Some(arr) if arr.length() > 0 =>
      match as_plain_obj(arr[0]) {
        Some(m) => m
        None => return None
      }
    _ => return None
  }
  let model = obj_get_str(qe, "model").unwrap_or("")
  let machine_name = obj_get_str(machine, "machineName").unwrap_or("")
  let harness = obj_get_str(machine, "harness").unwrap_or("")
  let body = match handoff_body {
    Some(b) => b
    None => return None
  }
  let out : Map[String, Json] = Map([])
  out.set("label", Json::string("Continue on " + machine_name + " with " + model))
  out.set(
    "explanation",
    Json::string(
      "Stops @" +
      target +
      " and starts a new @" +
      harness +
      " on " +
      machine_name +
      " that continues its work on " +
      model +
      ". That machine's account still has quota for it.",
    ),
  )
  out.set("body", Json::string(body))
  Some(Json::object(out).stringify())
}

///|
#export_name("invocationLifecycleRefusalViewJson")
pub fn invocation_lifecycle_refusal_view_json(
  bodies : FixedArray[String],
  first_sent_at : String?,
  kind : String,
) -> String {
  let buf = StringBuilder()
  for i = 0; i < bodies.length(); i = i + 1 {
    if i > 0 {
      buf.write_string("\n\n")
    }
    buf.write_string(bodies[i])
  }
  let steps : Array[Json] = [
    make_step_json(
      if kind == "reborn" { "Reborn requested" } else { "Handoff requested" },
      "done",
      None,
      None,
    ),
    make_step_json("Refused", "failed", opt_non_empty(first_sent_at), None),
  ]
  make_view_json("Failed", None, buf.to_string(), false, steps, true, None).stringify()
}

///|
#export_name("invocationStartupDuration")
pub fn invocation_startup_duration(times_ms : FixedArray[Double]) -> String? {
  let mut count = 0
  let mut min_ms = 0.0
  let mut max_ms = 0.0
  for t in times_ms {
    if is_finite_double(t) {
      if count == 0 {
        min_ms = t
        max_ms = t
      } else {
        if t < min_ms {
          min_ms = t
        }
        if t > max_ms {
          max_ms = t
        }
      }
      count = count + 1
    }
  }
  if count < 2 {
    return None
  }
  let elapsed = max_ms - min_ms
  if elapsed < 100.0 || elapsed > 3600000.0 {
    return None
  }
  let seconds = elapsed / 1000.0
  if seconds < 10.0 {
    let tenths = js_round(seconds * 10.0).to_int()
    let whole = tenths / 10
    let frac = tenths % 10
    return Some(whole.to_string() + "." + frac.to_string() + "s")
  }
  if seconds < 60.0 {
    return Some(js_round(seconds).to_int().to_string() + "s")
  }
  let mins = (seconds / 60.0).floor().to_int()
  let rem = js_round(seconds - mins.to_double() * 60.0).to_int()
  if rem > 0 {
    Some(mins.to_string() + "m" + rem.to_string() + "s")
  } else {
    Some(mins.to_string() + "m")
  }
}

///|
#export_name("invocationLaunchInstanceOrdinal")
pub fn invocation_launch_instance_ordinal(instance_id : String?) -> Int {
  let raw = match instance_id {
    Some(s) => trim_js(s)
    None => return -1
  }
  let len = raw.length()
  let mut colon = -1
  for i = len - 1; i >= 0; i = i - 1 {
    if raw.code_unit_at(i).to_int() == 0x3A {
      colon = i
      break
    }
  }
  if colon < 0 || colon + 1 >= len {
    return -1
  }
  match parse_positive_int_digits(raw, colon + 1, len) {
    Some(n) => n
    None => -1
  }
}

///|
#export_name("invocationMatchMessageLaunchesJson")
pub fn invocation_match_message_launches_json(input_json : String) -> String {
  let root = match parse_sentinel_root(input_json) {
    Some(v) => as_plain_obj(v).unwrap_or(Map([]))
    None => return "{\"launchByStart\":{},\"rejectionByStart\":{},\"boundLaunchIds\":[]}"
  }
  let claimed : Array[(Int, Int)] = []
  match obj_get_arr(root, "claimedSpans") {
    Some(arr) =>
      for sp in arr {
        match as_plain_obj(sp) {
          Some(o) =>
            claimed.push(
              (
                obj_get_num(o, "start").unwrap_or(0.0).to_int(),
                obj_get_num(o, "end").unwrap_or(0.0).to_int(),
              ),
            )
          None => ()
        }
      }
    None => ()
  }
  let overlaps_claimed = fn(start : Int, end : Int) -> Bool {
    for c in claimed {
      if start < c.1 && end > c.0 {
        return true
      }
    }
    false
  }

  // Launches: (idx, launchId, sourceMention, targetHarness, createdAt, ordinal)
  let launches : Array[(Int, String, String, String, String, Int)] = []
  match obj_get_arr(root, "launches") {
    Some(arr) =>
      for i = 0; i < arr.length(); i = i + 1 {
        match as_plain_obj(arr[i]) {
          Some(o) => {
            let iid = obj_get_str(o, "instanceId")
            launches.push(
              (
                i,
                obj_get_str(o, "launchId").unwrap_or(""),
                obj_get_str(o, "sourceMention").unwrap_or(""),
                to_ascii_lower(obj_get_str(o, "targetHarness").unwrap_or("")),
                obj_get_str(o, "createdAt").unwrap_or(""),
                invocation_launch_instance_ordinal(iid),
              ),
            )
          }
          None => ()
        }
      }
    None => ()
  }

  let bound_ids : Map[String, Bool] = Map([])
  let bound_ids_order : Array[String] = []
  if launches.length() > 0 {
    match obj_get_arr(root, "boundDecls") {
      Some(decls) =>
        for d in decls {
          match as_plain_obj(d) {
            Some(o) => {
              let start = obj_get_num(o, "start").unwrap_or(0.0).to_int()
              let end = obj_get_num(o, "end").unwrap_or(0.0).to_int()
              let ord = obj_get_num(o, "ordinal").unwrap_or(-1.0).to_int()
              if overlaps_claimed(start, end) {
                continue
              }
              let mut best_lid = ""
              let mut best_ca = ""
              let mut found = false
              for l in launches {
                if l.5 == ord {
                  if !found || compare_str_locale_like(l.4, best_ca) > 0 {
                    found = true
                    best_lid = l.1
                    best_ca = l.4
                  }
                }
              }
              if found {
                if !bound_ids.contains(best_lid) {
                  bound_ids.set(best_lid, true)
                  bound_ids_order.push(best_lid)
                }
                claimed.push((start, end))
              }
            }
            None => ()
          }
        }
      None => ()
    }
  }

  // Unbound mentions: (start, text, harness_lower)
  let unbound : Array[(Int, String, String)] = []
  match obj_get_arr(root, "autoMentions") {
    Some(arr) =>
      for m in arr {
        match as_plain_obj(m) {
          Some(o) => {
            let start = obj_get_num(o, "start").unwrap_or(0.0).to_int()
            let end = obj_get_num(o, "end").unwrap_or(0.0).to_int()
            if overlaps_claimed(start, end) {
              continue
            }
            unbound.push(
              (
                start,
                obj_get_str(o, "text").unwrap_or(""),
                to_ascii_lower(obj_get_str(o, "harness").unwrap_or("")),
              ),
            )
          }
          None => ()
        }
      }
    None => ()
  }

  let launch_by_start : Map[String, Json] = Map([])
  let rejection_by_start : Map[String, Json] = Map([])

  if unbound.length() > 0 {
    let mention_counts : Map[String, Int] = Map([])
    for m in unbound {
      mention_counts.set(m.1, mention_counts.get(m.1).unwrap_or(0) + 1)
    }
    let avail : Array[(Int, String, String, String, String, Int)] = []
    for l in launches {
      if !bound_ids.contains(l.1) {
        avail.push(l)
      }
    }
    let used_lids : Map[String, Bool] = Map([])
    let unmatched_order : Array[String] = []
    let unmatched_by_text : Map[String, Array[Int]] = Map([])

    for m in unbound {
      let remaining : Array[(Int, String, String, String, String, Int)] = []
      for l in avail {
        if !used_lids.contains(l.1) {
          remaining.push(l)
        }
      }
      let exact : Array[(Int, String, String, String, String, Int)] = []
      for l in remaining {
        if l.2 == m.1 {
          exact.push(l)
        }
      }
      let matched : Array[(Int, String, String, String, String, Int)] = if exact.length() >
        0 {
        exact
      } else {
        let fb : Array[(Int, String, String, String, String, Int)] = []
        for l in remaining {
          if (m.2.length() > 0 && l.3 == m.2) ||
            (unbound.length() == 1 && remaining.length() == 1) {
            fb.push(l)
          }
        }
        fb
      }
      if matched.length() > 0 {
        let is_dup = mention_counts.get(m.1).unwrap_or(0) > 1
        let mut best = matched[0]
        for k = 1; k < matched.length(); k = k + 1 {
          let cur = matched[k]
          let cmp = compare_str_locale_like(cur.4, best.4)
          if (is_dup && cmp < 0) || (!is_dup && cmp > 0) {
            best = cur
          }
        }
        used_lids.set(best.1, true)
        launch_by_start.set(m.0.to_string(), Json::number(best.0.to_double()))
      } else {
        match unmatched_by_text.get(m.1) {
          Some(bucket) => bucket.push(m.0)
          None => {
            unmatched_order.push(m.1)
            unmatched_by_text.set(m.1, [m.0])
          }
        }
      }
    }

    match obj_get_arr(root, "rejections") {
      Some(rejs) if rejs.length() > 0 && unmatched_order.length() > 0 => {
        let rej_by_text : Map[String, Array[Int]] = Map([])
        for i = 0; i < rejs.length(); i = i + 1 {
          match as_plain_obj(rejs[i]) {
            Some(ro) => {
              let sm = obj_get_str(ro, "sourceMention").unwrap_or("")
              match rej_by_text.get(sm) {
                Some(b) => b.push(i)
                None => rej_by_text.set(sm, [i])
              }
            }
            None => ()
          }
        }
        for txt in unmatched_order {
          let mentions_starts = unmatched_by_text.get(txt).unwrap_or([])
          let matching_rejs = rej_by_text.get(txt).unwrap_or([])
          if matching_rejs.length() == 0 {
            continue
          }
          let diff = mentions_starts.length() - matching_rejs.length()
          let start_index = if diff > 0 { diff } else { 0 }
          let mut i = 0
          while i < matching_rejs.length() &&
                start_index + i < mentions_starts.length() {
            rejection_by_start.set(
              mentions_starts[start_index + i].to_string(),
              Json::number(matching_rejs[i].to_double()),
            )
            i = i + 1
          }
        }
      }
      _ => ()
    }
  }

  let bound_json : Array[Json] = []
  for id in bound_ids_order {
    bound_json.push(Json::string(id))
  }
  let out : Map[String, Json] = Map([])
  out.set("launchByStart", Json::object(launch_by_start))
  out.set("rejectionByStart", Json::object(rejection_by_start))
  out.set("boundLaunchIds", Json::array(bound_json))
  Json::object(out).stringify()
}
