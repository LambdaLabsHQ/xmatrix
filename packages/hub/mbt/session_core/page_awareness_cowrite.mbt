///|
/// Page Session: Co-writer read-fingerprint LRU, resting Agent awareness & renewal,
/// presence projection, disconnect ink checks, and acknowledged output-receipt routing.

///|
/// Update the `seenCoWriters` LRU table after a co-writer reads `markdown`.
/// Input JSON: `{ key, markdown, nowMs, entries: [{ key, bodyHash, at }] }`
/// Output JSON: `{ entries: [{ key, bodyHash, at }] }`
#export_name("updateSeenCoWritersJson")
pub fn update_seen_co_writers_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{\"entries\":[]}"
  }
  let key = j_get_str(root, "key").unwrap_or("")
  if key.length() == 0 {
    return "{\"entries\":[]}"
  }
  let markdown = j_get_str(root, "markdown").unwrap_or("")
  let now_ms = j_get_i64(root, "nowMs").unwrap_or(0L)
  let rest_ms = AGENT_REST_MS.to_int64()
  let kept : Array[Json] = []
  match j_get_arr(root, "entries") {
    Some(entries) =>
      for raw_e in entries {
        let e = match j_obj(raw_e) {
          Some(m) => m
          None => continue
        }
        let ek = j_get_str(e, "key").unwrap_or("")
        let at = j_get_i64(e, "at").unwrap_or(0L)
        if ek != key && now_ms - at < rest_ms {
          kept.push(raw_e)
        }
      }
    None => ()
  }
  let fresh : Map[String, Json] = Map([])
  fresh["key"] = Json::string(key)
  fresh["bodyHash"] = Json::string(page_markdown_fingerprint(markdown))
  fresh["at"] = j_i64_val(now_ms)
  kept.push(Json::object(fresh))
  let start = if kept.length() > MAX_SEEN_CO_WRITERS {
    kept.length() - MAX_SEEN_CO_WRITERS
  } else {
    0
  }
  let trimmed : Array[Json] = []
  for i = start; i < kept.length(); i = i + 1 {
    trimmed.push(kept[i])
  }
  let res : Map[String, Json] = Map([])
  res["entries"] = Json::array(trimmed)
  Json::object(res).stringify()
}

///|
/// Check whether a reconnecting co-writer Run already observed the exact current markdown.
#export_name("isCoWriterUnchangedReconnect")
pub fn is_cowriter_unchanged_reconnect(
  has_seen : Bool,
  seen_at_ms : Double,
  seen_body_hash : String,
  now_ms : Double,
  current_markdown : String,
) -> Bool {
  if !has_seen {
    return false
  }
  if now_ms - seen_at_ms >= AGENT_REST_MS.to_double() {
    return false
  }
  seen_body_hash == page_markdown_fingerprint(current_markdown)
}

///|
/// Compute monotonic awareness clock for an Agent (`max(prev + 1, now)`).
#export_name("nextAgentAwarenessClock")
pub fn next_agent_awareness_clock(prev_clock : Double, now_ms : Double) -> Double {
  let next_from_prev = prev_clock + 1.0
  if next_from_prev > now_ms { next_from_prev } else { now_ms }
}

///|
/// Effect-as-Data planner for `renewAgents(staleMs)`.
/// Input JSON: `{ nowMs, staleMs, resting: [{ clientId, at, inAwareness, hasMeta, lastUpdated }] }`
/// Output JSON: `{ expiredClientIds: [...], renewClientIds: [...] }`
#export_name("planRenewAgentsJson")
pub fn plan_renew_agents_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{\"expiredClientIds\":[],\"renewClientIds\":[]}"
  }
  let now_ms = j_get_i64(root, "nowMs").unwrap_or(0L)
  let stale_ms = j_get_i64(root, "staleMs").unwrap_or(0L)
  let rest_ms = AGENT_REST_MS.to_int64()
  let expired : Array[Int64] = []
  let renew : Array[Int64] = []
  match j_get_arr(root, "resting") {
    Some(items) =>
      for raw in items {
        let r = match j_obj(raw) {
          Some(m) => m
          None => continue
        }
        let cid = j_get_i64(r, "clientId").unwrap_or(0L)
        let at = j_get_i64(r, "at").unwrap_or(0L)
        if now_ms - at >= rest_ms {
          expired.push(cid)
          continue
        }
        let in_awareness = j_get_bool(r, "inAwareness").unwrap_or(false)
        let has_meta = j_get_bool(r, "hasMeta").unwrap_or(false)
        let last_updated = j_get_i64(r, "lastUpdated").unwrap_or(0L)
        if in_awareness && has_meta && now_ms - last_updated < stale_ms {
          continue
        }
        renew.push(cid)
      }
    None => ()
  }
  let res : Map[String, Json] = Map([])
  res["expiredClientIds"] = j_i64_array(expired)
  res["renewClientIds"] = j_i64_array(renew)
  Json::object(res).stringify()
}

///|
/// Effect-as-Data planner for `dropOutdated()` awareness expiration.
/// Input JSON: `{ nowMs, outdatedTimeoutMs, entries: [{ clientId, inStates, lastUpdated }] }`
/// Output JSON: `{ outdatedClientIds: [...] }`
#export_name("planDropOutdatedAwarenessJson")
pub fn plan_drop_outdated_awareness_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{\"outdatedClientIds\":[]}"
  }
  let now_ms = j_get_i64(root, "nowMs").unwrap_or(0L)
  let timeout_ms = j_get_i64(root, "outdatedTimeoutMs").unwrap_or(30000L)
  let outdated : Array[Int64] = []
  match j_get_arr(root, "entries") {
    Some(items) =>
      for raw in items {
        let e = match j_obj(raw) {
          Some(m) => m
          None => continue
        }
        let in_states = j_get_bool(e, "inStates").unwrap_or(false)
        let last_updated = j_get_i64(e, "lastUpdated").unwrap_or(0L)
        if in_states && now_ms - last_updated >= timeout_ms {
          outdated.push(j_get_i64(e, "clientId").unwrap_or(0L))
        }
      }
    None => ()
  }
  let res : Map[String, Json] = Map([])
  res["outdatedClientIds"] = j_i64_array(outdated)
  Json::object(res).stringify()
}

///|
/// Merge incoming agent awareness state with preserved resting `cursor` / `wrote` fields.
/// Input JSON: `{ state, restingState, nowMs }`
/// Output JSON: merged state object (or `"null"` when clearing).
#export_name("mergeAgentAwarenessStateJson")
pub fn merge_agent_awareness_state_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "null"
  }
  let state = match j_get_obj(root, "state") {
    Some(m) => m
    None => return "null"
  }
  let out = j_copy_obj(state)
  let now_ms = j_get_i64(root, "nowMs").unwrap_or(0L)
  out["updatedAt"] = j_i64_val(now_ms)
  match j_get_obj(root, "restingState") {
    Some(resting) => {
      if !j_has_key(out, "cursor") {
        match resting.get("cursor") {
          Some(Null) | None => ()
          Some(c) => out["cursor"] = c
        }
      }
      if !j_has_key(out, "wrote") {
        match resting.get("wrote") {
          Some(Null) | None => ()
          Some(w) => out["wrote"] = w
        }
      }
    }
    None => ()
  }
  Json::object(out).stringify()
}

///|
/// Plan a co-writer disconnect awareness transition: if its `wrote` ink is still fresh
/// (`< inkMs`), strip `undo` and `say` and set `activity: "watching"`; otherwise clear (`null`).
/// Input JSON: `{ restingState, nowMs, inkMs }`
/// Output JSON: `{ keepWatching: bool, nextState: object | null }`
#export_name("planCoWriterDisconnectAwarenessJson")
pub fn plan_cowriter_disconnect_awareness_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{\"keepWatching\":false,\"nextState\":null}"
  }
  let resting = match j_get_obj(root, "restingState") {
    Some(m) => m
    None => return "{\"keepWatching\":false,\"nextState\":null}"
  }
  let now_ms = j_get_i64(root, "nowMs").unwrap_or(0L)
  let ink_ms = j_get_i64(root, "inkMs").unwrap_or(30000L)
  let mut fresh = false
  match j_get_arr(resting, "wrote") {
    Some(wrote) =>
      for raw in wrote {
        match j_obj(raw) {
          Some(item) =>
            match j_get_i64(item, "at") {
              Some(at) =>
                if now_ms - at < ink_ms {
                  fresh = true
                  break
                }
              None => ()
            }
          None => ()
        }
      }
    None => ()
  }
  if !fresh {
    return "{\"keepWatching\":false,\"nextState\":null}"
  }
  let next : Map[String, Json] = Map([])
  for k, v in resting {
    if k != "undo" && k != "say" {
      next[k] = v
    }
  }
  next["activity"] = Json::string("watching")
  let res : Map[String, Json] = Map([])
  res["keepWatching"] = Json::boolean(true)
  res["nextState"] = Json::object(next)
  Json::object(res).stringify()
}

///|
/// Build Agent awareness user/activity payload for `agentViewing`, `coWriterHost.present`, or `submitEdit`.
/// Input JSON: `{ id, label, color, kind, harness, conversationId, activity, block, since, stalled, cursorAt, wroteFrom, wroteTo, wroteAt, wrote, say, undoable, commentId }`
#export_name("buildAgentAwarenessPayloadJson")
pub fn build_agent_awareness_payload_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{}"
  }
  let user : Map[String, Json] = Map([])
  user["id"] = Json::string(j_get_str(root, "id").unwrap_or(""))
  user["name"] = Json::string(j_get_str(root, "label").unwrap_or(""))
  user["color"] = Json::string(j_get_str(root, "color").unwrap_or(""))
  user["kind"] = Json::string(j_get_str(root, "kind").unwrap_or("agent"))
  match j_get_str(root, "harness") {
    Some(h) => if h.length() > 0 { user["harness"] = Json::string(h) }
    None => ()
  }
  user["conversationId"] = match j_get_str(root, "conversationId") {
    Some(c) => if c.length() > 0 { Json::string(c) } else { Json::null() }
    None => Json::null()
  }

  let out : Map[String, Json] = Map([])
  out["user"] = Json::object(user)
  let raw_act = j_get_str(root, "activity").unwrap_or("viewing")
  out["activity"] = Json::string(raw_act)
  match j_get_str(root, "block") {
    Some(b) => out["block"] = Json::string(b)
    None => ()
  }
  match root.get("since") {
    Some(Null) | None => ()
    Some(s) => out["since"] = s
  }
  if j_get_bool(root, "stalled").unwrap_or(false) {
    out["stalled"] = Json::boolean(true)
  }
  match root.get("cursorAt") {
    Some(Null) | None => ()
    Some(at) => {
      let cur : Map[String, Json] = Map([])
      cur["anchor"] = at
      cur["head"] = at
      out["cursor"] = Json::object(cur)
    }
  }
  match j_get_str(root, "say") {
    Some(s) => if s.length() > 0 { out["say"] = Json::string(s) }
    None => ()
  }
  if j_get_bool(root, "undoable").unwrap_or(false) {
    out["undo"] = Json::boolean(true)
  }
  match j_get_str(root, "commentId") {
    Some(cid) => {
      let t = js_trim(cid)
      if t.length() > 0 {
        out["commentId"] = Json::string(t)
      }
    }
    None => ()
  }
  match j_get_arr(root, "wrote") {
    Some(w) => out["wrote"] = Json::array(w)
    None =>
      match (root.get("wroteFrom"), root.get("wroteTo"), j_get_i64(root, "wroteAt")) {
        (Some(wf), Some(wt), Some(wat)) =>
          match (wf, wt) {
            (Null, _) | (_, Null) => ()
            _ => {
              let item : Map[String, Json] = Map([])
              item["from"] = wf
              item["to"] = wt
              item["at"] = j_i64_val(wat)
              out["wrote"] = Json::array([Json::object(item)])
            }
          }
        _ => ()
      }
  }
  Json::object(out).stringify()
}

///|
/// Compute the deduplicated `PageSessionPresent[]` list from current awareness states and resting timestamps.
/// Input JSON: `{ nowMs, states: [{ clientId, state, hasResting, restingAt }] }`
/// Output JSON: array of `{ name, color, kind, activity, blockId, conversationId }`
#export_name("computePagePresentJson")
pub fn compute_page_present_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "[]"
  }
  let now_ms = j_get_i64(root, "nowMs").unwrap_or(0L)
  let present_ms = AGENT_PRESENT_MS.to_int64()
  let seen : Map[String, Bool] = Map([])
  let out : Array[Json] = []
  match j_get_arr(root, "states") {
    Some(items) =>
      for raw in items {
        let entry = match j_obj(raw) {
          Some(m) => m
          None => continue
        }
        let state = match j_get_obj(entry, "state") {
          Some(m) => m
          None => continue
        }
        let user = match j_get_obj(state, "user") {
          Some(m) => m
          None => continue
        }
        let name = match j_get_str(user, "name") {
          Some(s) => s
          None => continue
        }
        let color = match j_get_str(user, "color") {
          Some(s) => s
          None => continue
        }
        let kind = if j_get_str(user, "kind") == Some("agent") {
          "agent"
        } else {
          "user"
        }
        let has_rest = j_get_bool(entry, "hasResting").unwrap_or(false)
        let rest_at = j_get_i64(entry, "restingAt").unwrap_or(0L)
        if has_rest && now_ms - rest_at > present_ms {
          continue
        }
        let conv_id_opt = j_get_str(user, "conversationId")
        let who = if kind == "agent" {
          match conv_id_opt {
            Some(cid) => "agent:" + name + ":" + cid
            None => "agent:" + name
          }
        } else {
          "user:" + name
        }
        if seen.contains(who) {
          continue
        }
        seen[who] = true
        let row : Map[String, Json] = Map([])
        row["name"] = Json::string(name)
        row["color"] = Json::string(color)
        row["kind"] = Json::string(kind)
        row["activity"] = match j_get_str(state, "activity") {
          Some(a) => Json::string(a)
          None => Json::null()
        }
        row["blockId"] = match j_get_str(state, "block") {
          Some(b) => Json::string(b)
          None => Json::null()
        }
        row["conversationId"] = if kind == "agent" {
          match conv_id_opt {
            Some(cid) => Json::string(cid)
            None => Json::null()
          }
        } else {
          Json::null()
        }
        out.push(Json::object(row))
      }
    None => ()
  }
  Json::array(out).stringify()
}

///|
/// Effect-as-Data planner for `PageSession.output` authorization, expiry pruning,
/// native run-proof validation, and first-turn routing.
/// Input JSON: `{ ended, loaded, principalKind, hasRunProof, principalId, runId, instanceId, executionKey, agentSuggestOnly, nowMs, outputConnections: [{ id, expiresAt, source, virtual }] }`
/// Output JSON: `{ authorized, expired: [{ id, source, virtual }] }`
#export_name("planPageOutputPrecheckJson")
pub fn plan_page_output_precheck_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "{\"authorized\":false,\"expired\":[]}"
  }
  let ended = j_get_bool(root, "ended").unwrap_or(true)
  let loaded = j_get_bool(root, "loaded").unwrap_or(false)
  let kind = j_get_str(root, "principalKind").unwrap_or("")
  let has_proof = j_get_bool(root, "hasRunProof").unwrap_or(false)
  let suggest_only = j_get_bool(root, "agentSuggestOnly").unwrap_or(true)
  if ended || !loaded || kind != "agent" || !has_proof || suggest_only {
    return "{\"authorized\":false,\"expired\":[]}"
  }
  let now_ms = j_get_i64(root, "nowMs").unwrap_or(0L)
  let expired : Array[Json] = []
  match j_get_arr(root, "outputConnections") {
    Some(conns) =>
      for raw in conns {
        let c = match j_obj(raw) {
          Some(m) => m
          None => continue
        }
        let exp_at = j_get_i64(c, "expiresAt").unwrap_or(0L)
        if exp_at <= now_ms {
          expired.push(raw)
        }
      }
    None => ()
  }
  let res : Map[String, Json] = Map([])
  res["authorized"] = Json::boolean(true)
  res["expired"] = Json::array(expired)
  Json::object(res).stringify()
}

///|
/// Validate whether an acknowledged HTTP output write matches a live native co-writer session.
/// Input JSON: `{ hasWriteSession, connExists, connAcknowledged, connStreams, connPrincipalId, connPrincipalKind, connCanCoWrite, connRunId, connInstanceId, connExecutionKey, principalId, runId, instanceId, executionKey }`
#export_name("isNativeOutputConnectionJson")
pub fn is_native_output_connection_json(input_json : String) -> Bool {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return false
  }
  if !j_get_bool(root, "hasWriteSession").unwrap_or(false) {
    return false
  }
  if !j_get_bool(root, "connExists").unwrap_or(false) {
    return false
  }
  if !j_get_bool(root, "connAcknowledged").unwrap_or(false) {
    return false
  }
  if j_get_bool(root, "connStreams").unwrap_or(true) {
    return false
  }
  if !j_get_bool(root, "connCanCoWrite").unwrap_or(false) {
    return false
  }
  if j_get_str(root, "connPrincipalKind").unwrap_or("") != "agent" {
    return false
  }
  if j_get_str(root, "connPrincipalId").unwrap_or("") !=
    j_get_str(root, "principalId").unwrap_or("") {
    return false
  }
  if j_get_str(root, "connRunId").unwrap_or("") !=
    j_get_str(root, "runId").unwrap_or("") {
    return false
  }
  if j_get_str(root, "connInstanceId").unwrap_or("") !=
    j_get_str(root, "instanceId").unwrap_or("") {
    return false
  }
  j_get_str(root, "connExecutionKey").unwrap_or("") ==
  j_get_str(root, "executionKey").unwrap_or("")
}

///|
/// Effect-as-Data planner for `coWriterHost.send(request)`.
/// Input JSON: `{ request, hasOutput, outputTurn, outputVirtual, outputNoticesLen, connectionId, acknowledged, hasInitialInput, initialInput }`
/// Output JSON: `{ bufferNotice, sendSocket, clearInitialInput, outboundRequest }`
#export_name("planCoWriterSendJson")
pub fn plan_cowriter_send_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None =>
      return "{\"bufferNotice\":false,\"sendSocket\":false,\"clearInitialInput\":false,\"outboundRequest\":null}"
  }
  let req = match j_get_obj(root, "request") {
    Some(m) => m
    None =>
      return "{\"bufferNotice\":false,\"sendSocket\":false,\"clearInitialInput\":false,\"outboundRequest\":null}"
  }
  let req_type = j_get_str(req, "type").unwrap_or("")
  let req_turn = j_get_int(req, "turn").unwrap_or(-1)
  let has_output = j_get_bool(root, "hasOutput").unwrap_or(false)
  let output_turn = j_get_int(root, "outputTurn").unwrap_or(-2)
  let output_virtual = j_get_bool(root, "outputVirtual").unwrap_or(false)
  let notices_len = j_get_int(root, "outputNoticesLen").unwrap_or(0)
  let buffer_notice = has_output &&
    req_type != "turn" &&
    req_turn == output_turn &&
    notices_len < 32
  let send_socket = !(has_output && output_virtual)
  let mut clear_initial = false
  let outbound = j_copy_obj(req)
  if send_socket &&
    req_type == "turn" &&
    j_get_bool(root, "acknowledged").unwrap_or(false) {
    outbound["outputSession"] = Json::string(
      j_get_str(root, "connectionId").unwrap_or(""),
    )
    if j_get_bool(root, "hasInitialInput").unwrap_or(false) {
      let init_text = j_get_str(root, "initialInput").unwrap_or("")
      let req_text = j_get_str(req, "text").unwrap_or("")
      outbound["initial"] = Json::boolean(true)
      outbound["text"] = Json::string(init_text + "\n\n" + req_text)
      clear_initial = true
    }
  }
  let res : Map[String, Json] = Map([])
  res["bufferNotice"] = Json::boolean(buffer_notice)
  res["sendSocket"] = Json::boolean(send_socket)
  res["clearInitialInput"] = Json::boolean(clear_initial)
  res["outboundRequest"] = Json::object(outbound)
  Json::object(res).stringify()
}

///|
/// Decide whether an incoming `PAGE_MESSAGE_CO_WRITE` reply on a co-writer socket should be dispatched.
#export_name("shouldDispatchCoWriterSocketReply")
pub fn should_dispatch_cowriter_socket_reply(
  acknowledged : Bool,
  reply_type : String,
) -> Bool {
  if acknowledged { reply_type == "started" } else { true }
}

///|
/// Filter awareness entries into live human `people` entries (excluding agents & resting clients).
/// Input JSON: `{ states: [{ clientId, isResting, state }] }`
/// Output JSON: array of `{ name: string, cursorHead: json | null }`
#export_name("filterPagePeopleJson")
pub fn filter_page_people_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None => return "[]"
  }
  let out : Array[Json] = []
  match j_get_arr(root, "states") {
    Some(items) =>
      for raw in items {
        let entry = match j_obj(raw) {
          Some(m) => m
          None => continue
        }
        if j_get_bool(entry, "isResting").unwrap_or(false) {
          continue
        }
        let state = match j_get_obj(entry, "state") {
          Some(m) => m
          None => continue
        }
        let user = match j_get_obj(state, "user") {
          Some(m) => m
          None => continue
        }
        let name = match j_get_str(user, "name") {
          Some(s) => s
          None => continue
        }
        if j_get_str(user, "kind") == Some("agent") {
          continue
        }
        let head = match j_get_obj(state, "cursor") {
          Some(cur) => cur.get("head").unwrap_or(Json::null())
          None => Json::null()
        }
        let row : Map[String, Json] = Map([])
        row["name"] = Json::string(name)
        row["cursorHead"] = head
        out.push(Json::object(row))
      }
    None => ()
  }
  Json::array(out).stringify()
}

///|
/// Plan the `apply(first)` callback of `PageSession.output`.
/// Input JSON: `{ first, hasWriteSession, native, outputVirtual, replyType, replyTurn, writerAcceptsTurn, hasLinkedOutput, linkedOutputTurn }`
/// Output JSON: `{ action: "cancel"|"interrupt_immediate"|"register_and_dispatch"|"dispatch", shouldCancelWriter, registerVirtual }`
#export_name("planPageOutputApplyPreJson")
pub fn plan_page_output_apply_pre_json(input_json : String) -> String {
  let root = match parse_json_obj_opt(input_json) {
    Some(m) => m
    None =>
      return "{\"action\":\"dispatch\",\"shouldCancelWriter\":false,\"registerVirtual\":false}"
  }
  let reply_type = j_get_str(root, "replyType").unwrap_or("")
  let native = j_get_bool(root, "native").unwrap_or(false)
  let output_virtual = j_get_bool(root, "outputVirtual").unwrap_or(false)
  if reply_type == "cancel" {
    let res : Map[String, Json] = Map([])
    res["action"] = Json::string("cancel")
    res["shouldCancelWriter"] = Json::boolean(native || output_virtual)
    res["registerVirtual"] = Json::boolean(false)
    return Json::object(res).stringify()
  }
  let first = j_get_bool(root, "first").unwrap_or(false)
  let has_session = j_get_bool(root, "hasWriteSession").unwrap_or(false)
  if first {
    let accepts_turn = j_get_bool(root, "writerAcceptsTurn").unwrap_or(false)
    let has_linked = j_get_bool(root, "hasLinkedOutput").unwrap_or(false)
    let linked_turn = j_get_int(root, "linkedOutputTurn").unwrap_or(-1)
    let reply_turn = j_get_int(root, "replyTurn").unwrap_or(-2)
    if has_session &&
      (
        !native ||
        reply_type != "answer" ||
        !accepts_turn ||
        (has_linked && linked_turn == reply_turn)
      ) {
      return "{\"action\":\"interrupt_immediate\",\"shouldCancelWriter\":false,\"registerVirtual\":false}"
    }
    let res : Map[String, Json] = Map([])
    res["action"] = Json::string("register_and_dispatch")
    res["shouldCancelWriter"] = Json::boolean(false)
    res["registerVirtual"] = Json::boolean(!has_session)
    return Json::object(res).stringify()
  }
  "{\"action\":\"dispatch\",\"shouldCancelWriter\":false,\"registerVirtual\":false}"
}
