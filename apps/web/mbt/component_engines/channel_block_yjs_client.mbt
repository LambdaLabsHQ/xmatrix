///| Pure CRDT transport, notice state-machine & recovery-delta engine for `apps/web/src/components/dashboard/channel-block-yjs-client.ts`.

///|
pub fn cby_fallback_reason(has_status : Bool, status : Int, error_message : String) -> String {
  if has_status {
    "http_" + status.to_string()
  } else if error_message.length() > 0 {
    error_message
  } else {
    "unavailable"
  }
}

///|
pub fn cby_can_transmit_sync(
  destroyed : Bool,
  draining : Bool,
  fallback : Bool,
  awaiting_epoch : Bool,
  composing : Bool,
) -> Bool {
  !destroyed && !draining && !fallback && !awaiting_epoch && !composing
}

///|
pub fn cby_plan_close_decision(
  destroyed : Bool,
  draining : Bool,
  code : Int,
  lineage_reset_code : Int,
  has_synced_once : Bool,
) -> String {
  let out : Map[String, Json] = Map([])
  if destroyed || draining {
    out.set("action", Json::string("stop"))
    return Json::object(out).stringify()
  }
  if code == lineage_reset_code {
    out.set("action", Json::string("fallback"))
    out.set("reason", Json::string("crdt_epoch_reset"))
    return Json::object(out).stringify()
  }
  if code == 4003 || code == 4004 {
    out.set("action", Json::string("closed_evict"))
    out.set("reason", Json::string(if code == 4004 { "deleted" } else { "forbidden" }))
    return Json::object(out).stringify()
  }
  if !has_synced_once {
    let eff_code = if code != 0 { code } else { 1006 }
    out.set("action", Json::string("fallback"))
    out.set("reason", Json::string("ws_closed_" + eff_code.to_string()))
    return Json::object(out).stringify()
  }
  out.set("action", Json::string("reconnect"))
  Json::object(out).stringify()
}

///|
pub fn cby_plan_ticket_validation(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let out : Map[String, Json] = Map([])
  if ce_bool(m, "destroyed", false) || ce_bool(m, "draining", false) {
    out.set("ok", Json::boolean(false))
    out.set("error", Json::string("session_closed"))
    out.set("triggerFallback", Json::boolean(false))
    return Json::object(out).stringify()
  }
  let protocol = ce_str(m, "protocol", "")
  let prefix = ce_str(m, "expectedPrefix", "")
  let has_synced_once = ce_bool(m, "hasSyncedOnce", false)
  if !ce_starts_with(protocol, prefix) {
    out.set("ok", Json::boolean(false))
    out.set("error", Json::string("unsupported_protocol"))
    out.set("triggerFallback", Json::boolean(!has_synced_once))
    return Json::object(out).stringify()
  }
  let can_edit = ce_bool(m, "canEdit", false)
  let can_append = ce_bool(m, "canAppend", false)
  if !can_edit && !can_append {
    out.set("ok", Json::boolean(false))
    out.set("error", Json::string("read_only"))
    out.set("triggerFallback", Json::boolean(!has_synced_once))
    return Json::object(out).stringify()
  }
  let entity_ver = if ce_bool(m, "hasEntityVersion", false) {
    ce_int(m, "entityVersion", 0)
  } else {
    ce_int(m, "contentRevision", 0)
  }
  out.set("ok", Json::boolean(true))
  out.set("canEdit", Json::boolean(can_edit || can_append))
  out.set("entityVersion", Json::number(entity_ver.to_double()))
  out.set("supportsHeartbeat", Json::boolean(ce_str(m, "heartbeat", "") == ce_str(m, "expectedHeartbeat", "")))
  Json::object(out).stringify()
}

///|
pub fn cby_plan_notice_transition(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let draining = ce_bool(m, "draining", false)
  let notice_type = ce_str(m, "noticeType", "")
  let pending_flush = ce_int(m, "pendingFlushCount", 0)
  let cur_version = ce_int(m, "entityVersion", 0)
  let notice_version = ce_int(m, "noticeEntityVersion", cur_version)
  let notice_message = ce_str(m, "noticeMessage", "")

  let out : Map[String, Json] = Map([])
  out.set("checkEpoch", Json::boolean(false))
  out.set("updateCanEdit", Json::boolean(false))
  out.set("nextEntityVersion", Json::number(cur_version.to_double()))
  out.set("nextPendingFlushCount", Json::number(pending_flush.to_double()))
  out.set("settleTombstones", Json::string("none"))
  out.set("tombstoneError", Json::string(""))
  out.set("emitScope", Json::string("none"))
  out.set("stopAndEvict", Json::boolean(false))
  out.set("closeNow", Json::boolean(false))

  if draining {
    if notice_type == "closed" {
      out.set("settleTombstones", Json::string("ok"))
      out.set("closeNow", Json::boolean(true))
    } else if notice_type == "error" {
      out.set("emitScope", Json::string("persistent"))
      out.set("settleTombstones", Json::string("error"))
      out.set("tombstoneError", Json::string(if notice_message.length() > 0 { notice_message } else { "Failed to delete block" }))
      out.set("closeNow", Json::boolean(true))
    } else if notice_type == "committed" {
      out.set("nextEntityVersion", Json::number(notice_version.to_double()))
      out.set("nextPendingFlushCount", Json::number((if pending_flush > 0 { pending_flush - 1 } else { 0 }).to_double()))
      out.set("emitScope", Json::string("persistent"))
      out.set("closeNow", Json::boolean(true))
    }
    return Json::object(out).stringify()
  }

  if notice_type == "session" {
    out.set("checkEpoch", Json::boolean(true))
    out.set("updateCanEdit", Json::boolean(true))
    out.set("nextEntityVersion", Json::number(notice_version.to_double()))
  } else if notice_type == "committed" || notice_type == "external_sync" {
    out.set("nextEntityVersion", Json::number(notice_version.to_double()))
    if notice_type == "committed" && pending_flush > 0 {
      out.set("nextPendingFlushCount", Json::number((pending_flush - 1).to_double()))
    }
  } else if notice_type == "error" {
    out.set("nextPendingFlushCount", Json::number(0.0))
    out.set("settleTombstones", Json::string("error"))
    out.set("tombstoneError", Json::string(if notice_message.length() > 0 { notice_message } else { "Failed to delete block" }))
  } else if notice_type == "closed" {
    out.set("nextPendingFlushCount", Json::number(0.0))
    out.set("settleTombstones", Json::string("ok"))
    out.set("stopAndEvict", Json::boolean(true))
  }
  out.set("emitScope", Json::string("all"))
  Json::object(out).stringify()
}

///|
fn cby_id_in_created(
  has_created : Bool,
  cc : Int,
  ck : Int,
  cl : Int,
  client : Int,
  clock : Int,
) -> Bool {
  has_created && client == cc && clock >= ck && clock < ck + cl
}

///|
fn cby_id_deleted_in_tx(
  deleted : Bool,
  client : Int,
  clock : Int,
  del_c : Array[Int],
  del_k : Array[Int],
  del_l : Array[Int],
) -> Bool {
  if !deleted {
    return false
  }
  for i = 0; i < del_c.length(); i = i + 1 {
    if del_c[i] == client && clock >= del_k[i] && clock < del_k[i] + del_l[i] {
      return true
    }
  }
  false
}

///|
/// Computes exact `formatChanges`, `attrChanges`, `deletedTextSlices` from extracted
/// raw Yjs text/element snapshots BEFORE Yjs GC.
pub fn cby_compute_recovery_deltas(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let doc_client = ce_int(m, "docClientId", 0)
  let cr = ce_arr(m, "createdRange")
  let has_created = cr.length() == 3
  let cc = if has_created {
    match cr[0] {
      Number(n, ..) => n.to_int()
      _ => 0
    }
  } else {
    0
  }
  let ck = if has_created {
    match cr[1] {
      Number(n, ..) => n.to_int()
      _ => 0
    }
  } else {
    0
  }
  let cl = if has_created {
    match cr[2] {
      Number(n, ..) => n.to_int()
      _ => 0
    }
  } else {
    0
  }

  let del_c : Array[Int] = []
  let del_k : Array[Int] = []
  let del_l : Array[Int] = []
  for item in ce_arr(m, "deletedIds") {
    match item {
      Array(t) =>
        if t.length() == 3 {
          match (t[0], t[1], t[2]) {
            (Number(a, ..), Number(b, ..), Number(c, ..)) => {
              del_c.push(a.to_int())
              del_k.push(b.to_int())
              del_l.push(c.to_int())
            }
            _ => ()
          }
        }
      _ => ()
    }
  }

  let format_changes : Array[Json] = []
  let deleted_text_slices : Array[Json] = []

  // Process each XmlText item stream
  for t_node in ce_arr(m, "textNodes") {
    let items = match t_node {
      Array(arr) => arr
      _ => continue
    }
    let before_attrs : Map[String, Json] = Map([])
    let before_marks : Map[String, Json] = Map([])
    let after_attrs : Map[String, Json] = Map([])

    for it in items {
      let im = match it {
        Object(o) => o
        _ => continue
      }
      let client = ce_int(im, "client", 0)
      let clock = ce_int(im, "clock", 0)
      let length = ce_int(im, "length", 0)
      let deleted = ce_bool(im, "deleted", false)
      let countable = ce_bool(im, "countable", false)
      let is_created = cby_id_in_created(has_created, cc, ck, cl, client, clock)
      let is_del_tx = cby_id_deleted_in_tx(deleted, client, clock, del_c, del_k, del_l)

      if !countable && ce_bool(im, "hasFmtKey", false) {
        let key = ce_str(im, "fmtKey", "")
        let val = match im.get("fmtVal") {
          Some(v) => v
          None => Json::null()
        }
        let is_null_val = match val {
          Null => true
          _ => false
        }
        if !is_created && (!deleted || is_del_tx) {
          if is_null_val {
            before_attrs.remove(key)
            before_marks.remove(key)
          } else {
            before_attrs.set(key, val)
            before_marks.set(key, Json::array([Json::number(client.to_double()), Json::number(clock.to_double())]))
          }
        }
        if !deleted {
          if is_null_val {
            after_attrs.remove(key)
          } else {
            after_attrs.set(key, val)
          }
        }
      } else if countable && !is_created && length > 0 {
        if !deleted {
          let seen_keys : Map[String, Bool] = Map([])
          let all_keys : Array[String] = []
          for k, _ in before_attrs {
            if !seen_keys.contains(k) {
              seen_keys.set(k, true)
              all_keys.push(k)
            }
          }
          for k, _ in after_attrs {
            if !seen_keys.contains(k) {
              seen_keys.set(k, true)
              all_keys.push(k)
            }
          }
          for key in all_keys {
            let b_val = match before_attrs.get(key) {
              Some(v) => v
              None => Json::null()
            }
            let a_val = match after_attrs.get(key) {
              Some(v) => v
              None => Json::null()
            }
            if b_val.stringify() != a_val.stringify() {
              let mark = match before_marks.get(key) {
                Some(v) => v
                None => Json::null()
              }
              format_changes.push(Json::array([
                Json::number(client.to_double()),
                Json::number(clock.to_double()),
                Json::number(length.to_double()),
                Json::string(key),
                a_val,
                b_val,
                mark,
              ]))
            }
          }
        } else if is_del_tx && client == doc_client {
          let str_val = ce_str(im, "str", "")
          if str_val.length() > 0 {
            let attrs_json = if before_attrs.length() > 0 {
              let cp : Map[String, Json] = Map([])
              for k, v in before_attrs {
                cp.set(k, v)
              }
              Json::object(cp)
            } else {
              Json::null()
            }
            deleted_text_slices.push(Json::array([
              Json::number(client.to_double()),
              Json::number(clock.to_double()),
              Json::number(length.to_double()),
              Json::string(str_val),
              attrs_json,
            ]))
          }
        }
      }
    }
  }

  // Process element attribute chains
  let attr_changes : Array[Json] = []
  for el_item in ce_arr(m, "elementAttrs") {
    let em = match el_item {
      Object(o) => o
      _ => continue
    }
    let el_c = ce_int(em, "client", 0)
    let el_k = ce_int(em, "clock", 0)
    if cby_id_in_created(has_created, cc, ck, cl, el_c, el_k) {
      continue
    }
    for chain_item in ce_arr(em, "entries") {
      let cm = match chain_item {
        Object(o) => o
        _ => continue
      }
      let key = ce_str(cm, "key", "")
      let after_present = ce_bool(cm, "afterPresent", false)
      let after_val = match cm.get("afterVal") {
        Some(v) => v
        None => Json::null()
      }
      let mut before_present = false
      let mut before_val = Json::null()
      let mut before_mark = Json::null()
      for h_item in ce_arr(cm, "history") {
        let hm = match h_item {
          Object(o) => o
          _ => continue
        }
        let hc = ce_int(hm, "client", 0)
        let hk = ce_int(hm, "clock", 0)
        let hdel = ce_bool(hm, "deleted", false)
        let was_live = !cby_id_in_created(has_created, cc, ck, cl, hc, hk) && (!hdel || cby_id_deleted_in_tx(hdel, hc, hk, del_c, del_k, del_l))
        if was_live {
          if ce_bool(hm, "hasVal", false) {
            before_present = true
            before_val = match hm.get("val") {
              Some(v) => v
              None => Json::null()
            }
            before_mark = Json::array([Json::number(hc.to_double()), Json::number(hk.to_double())])
          }
          break
        }
      }
      if before_present != after_present || before_val.stringify() != after_val.stringify() {
        attr_changes.push(Json::array([
          Json::number(el_c.to_double()),
          Json::number(el_k.to_double()),
          Json::string(key),
          Json::boolean(after_present),
          after_val,
          Json::boolean(before_present),
          before_val,
          before_mark,
        ]))
      }
    }
  }

  let out : Map[String, Json] = Map([])
  out.set("formatChanges", Json::array(format_changes))
  out.set("attrChanges", Json::array(attr_changes))
  out.set("deletedTextSlices", Json::array(deleted_text_slices))
  Json::object(out).stringify()
}
