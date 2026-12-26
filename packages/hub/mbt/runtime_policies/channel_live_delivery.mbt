///|
fn parse_sequence_number(j : Json?) -> Double? {
  match j {
    Some(Number(n, ..)) => if is_safe_pos_int_double(n) { Some(n) } else { None }
    Some(String(s)) => {
      let t = trim_js(s)
      if t.length() == 0 {
        return None
      }
      match parse_json_opt(t) {
        Some(Number(n, ..)) => if is_safe_pos_int_double(n) { Some(n) } else { None }
        _ => None
      }
    }
    _ => None
  }
}

///|
fn trimmed_non_empty(j : Json?) -> String? {
  match j {
    Some(String(s)) => {
      let t = trim_js(s)
      if t.length() > 0 { Some(t) } else { None }
    }
    _ => None
  }
}

///|
fn parse_live_delivery_core_map(
  input : Map[String, Json],
  update : Map[String, Json],
  position_valid : Bool,
  pub_evidence : Map[String, Json],
) -> (Map[String, Json], String)? {
  let channel_id = match trimmed_non_empty(input.get("channelId")) {
    Some(s) => if s.length() <= 160 { s } else { return None }
    None => return None
  }
  let message_id = match trimmed_non_empty(input.get("messageId")) {
    Some(s) => if utf8_byte_length(s) <= 300 { s } else { return None }
    None => return None
  }
  let body = match input.get("body") {
    Some(String(s)) => if utf8_byte_length(s) <= 65536 { s } else { return None }
    _ => return None
  }
  let sent_at = match trimmed_non_empty(input.get("sentAt")) {
    Some(s) => s
    None => return None
  }
  let sequence = match parse_sequence_number(input.get("sequence")) {
    Some(n) => n
    None => return None
  }
  let from_obj = match input.get("from") {
    Some(Object(fm)) => fm
    _ => return None
  }
  let out : Map[String, Json] = Map([])
  for k, v in update {
    out[k] = v
  }
  out["channelId"] = Json::string(channel_id)
  out["messageId"] = Json::string(message_id)
  out["sequence"] = Json::number(sequence)
  if position_valid {
    match input.get("position") {
      Some(p) => out["position"] = p
      None => ()
    }
  }
  match trimmed_non_empty(input.get("parentMessageId")) {
    Some(s) => out["parentMessageId"] = Json::string(slice_str(s, 0, 300))
    None => ()
  }
  match trimmed_non_empty(input.get("afterMessageId")) {
    Some(s) => out["afterMessageId"] = Json::string(slice_str(s, 0, 300))
    None => ()
  }
  for k, v in pub_evidence {
    out[k] = v
  }
  out["body"] = Json::string(body)
  let is_tombstone = update.contains("recalledAt") || update.contains("deletedAt")
  if !is_tombstone {
    match input.get("previousBody") {
      Some(String(pb)) =>
        if pb != body && utf8_byte_length(pb) <= 16384 {
          out["previousBody"] = Json::string(pb)
        }
      _ => ()
    }
  }
  out["from"] = Json::object(from_obj)
  out["sentAt"] = Json::string(sent_at)
  match trimmed_non_empty(input.get("replyToMessageId")) {
    Some(s) => out["replyToMessageId"] = Json::string(slice_str(s, 0, 200))
    None => ()
  }
  match input.get("metadata") {
    Some(Object(mm)) => out["metadata"] = Json::object(mm)
    _ => ()
  }
  match input.get("paragraphCoauthors") {
    Some(Array(authors)) => out["paragraphCoauthors"] = Json::array(authors)
    _ => ()
  }
  match input.get("editedBy") {
    Some(Object(em)) => out["editedBy"] = Json::object(em)
    _ => ()
  }
  match input.get("movedBy") {
    Some(Object(mm)) => out["movedBy"] = Json::object(mm)
    _ => ()
  }
  match input.get("attachments") {
    Some(Array(att)) => out["attachments"] = Json::array(att)
    _ => ()
  }
  Some((out, channel_id))
}

///|
fn parse_dedup_id_list(j : Json?) -> Array[Json]? {
  match j {
    Some(Array(arr)) => {
      let seen : Map[String, Bool] = Map([])
      let out : Array[Json] = []
      for i = 0; i < arr.length(); i = i + 1 {
        if out.length() >= 64 {
          break
        }
        match trimmed_non_empty(Some(arr[i])) {
          Some(s) => {
            let clipped = slice_str(s, 0, 200)
            if !seen.contains(clipped) {
              seen[clipped] = true
              out.push(Json::string(clipped))
            }
          }
          None => ()
        }
      }
      Some(out)
    }
    _ => None
  }
}

///|
pub fn parse_agent_channel_live_delivery_json(
  valueJson : String,
  updateJson : String,
  positionValid : Bool,
  pubEvidenceJson : String,
) -> String? {
  let input = match parse_json_opt(valueJson) {
    Some(Object(m)) => m
    _ => return None
  }
  let update = match parse_json_opt(updateJson) {
    Some(Object(m)) => m
    _ => return None
  }
  let pub_evidence = match parse_json_opt(pubEvidenceJson) {
    Some(Object(m)) => m
    _ => Map([])
  }
  let (out, _) = match parse_live_delivery_core_map(input, update, positionValid, pub_evidence) {
    Some(r) => r
    None => return None
  }
  match input.get("replyTo") {
    Some(Object(rm)) => out["replyTo"] = Json::object(rm)
    _ => ()
  }
  match input.get("appMentions") {
    Some(Array(am)) => out["appMentions"] = Json::array(am)
    _ => ()
  }
  match parse_dedup_id_list(input.get("wakeSubscriberInstanceIds")) {
    Some(list) => out["wakeSubscriberInstanceIds"] = Json::array(list)
    None => ()
  }
  match parse_dedup_id_list(input.get("attentionTargetInstanceIds")) {
    Some(list) => out["attentionTargetInstanceIds"] = Json::array(list)
    None => ()
  }
  match input.get("wakeAllLiveAgents") {
    Some(True) => out["wakeAllLiveAgents"] = Json::boolean(true)
    _ => ()
  }
  match input.get("wakeOnlyTargetedSubscribers") {
    Some(True) => out["wakeOnlyTargetedSubscribers"] = Json::boolean(true)
    _ => ()
  }
  match input.get("reportLiveDeliveryInventory") {
    Some(True) => out["reportLiveDeliveryInventory"] = Json::boolean(true)
    _ => ()
  }
  match input.get("openQuestionsByInstance") {
    Some(Object(oq)) => {
      let parsed_oq : Map[String, Json] = Map([])
      let mut entry_count = 0
      for inst_id, entries in oq {
        if entry_count >= 32 {
          break
        }
        entry_count = entry_count + 1
        let clean_id = slice_str(trim_js(inst_id), 0, 200)
        if clean_id.length() == 0 {
          continue
        }
        match entries {
          Array(arr) => {
            let items : Array[Json] = []
            for i = 0; i < arr.length(); i = i + 1 {
              if items.length() >= 5 {
                break
              }
              match arr[i] {
                Object(em) => {
                  let req_ref = match em.get("requestRef") {
                    Some(String(s)) => slice_str(trim_js(s), 0, 64)
                    _ => ""
                  }
                  if req_ref.length() == 0 {
                    continue
                  }
                  let text = match em.get("text") {
                    Some(String(s)) => slice_str(collapse_ws_trim(s), 0, 120)
                    _ => ""
                  }
                  let item : Map[String, Json] = Map([])
                  item["requestRef"] = Json::string(req_ref)
                  item["text"] = Json::string(text)
                  items.push(Json::object(item))
                }
                _ => ()
              }
            }
            if items.length() > 0 {
              parsed_oq[clean_id] = Json::array(items)
            }
          }
          _ => ()
        }
      }
      if parsed_oq.length() > 0 {
        out["openQuestionsByInstance"] = Json::object(parsed_oq)
      }
    }
    _ => ()
  }
  Some(compact_json_stringify(Json::object(out)))
}

///|
fn is_valid_trigger_kind(s : String) -> Bool {
  s == "mention" || s == "reply" || s == "quote" || s == "broadcast"
}

///|
fn optional_bounded_text(j : Json?, max_len : Int) -> String? {
  match j {
    Some(String(s)) =>
      if trim_js(s).length() > 0 && s.length() <= max_len {
        Some(s)
      } else {
        None
      }
    _ => None
  }
}

///|
fn parse_channel_attention_summary(j : Json?, channel_id : String) -> Json? {
  let m = match j {
    Some(Object(obj)) => obj
    _ => return None
  }
  match m.get("channelId") {
    Some(String(cid)) => if cid != channel_id { return None }
    _ => return None
  }
  let unread = match m.get("unreadAttentionCount") {
    Some(Number(n, ..)) => if is_safe_pos_int_double(n) { n } else { return None }
    _ => return None
  }
  let updated_at = match optional_bounded_text(m.get("updatedAt"), 64) {
    Some(s) => s
    None => return None
  }
  let out : Map[String, Json] = Map([])
  out["channelId"] = Json::string(channel_id)
  out["unreadAttentionCount"] = Json::number(unread)
  out["updatedAt"] = Json::string(updated_at)
  match optional_bounded_text(m.get("lastAttentionAt"), 64) {
    Some(s) => out["lastAttentionAt"] = Json::string(s)
    None => ()
  }
  match optional_bounded_text(m.get("lastMessageId"), 200) {
    Some(s) => out["lastMessageId"] = Json::string(s)
    None => ()
  }
  match m.get("lastMessageSequence") {
    Some(Number(n, ..)) =>
      if is_safe_pos_int_double(n) {
        out["lastMessageSequence"] = Json::number(n)
      }
    _ => ()
  }
  match m.get("primaryTriggerKind") {
    Some(String(k)) =>
      if is_valid_trigger_kind(k) {
        out["primaryTriggerKind"] = Json::string(k)
      }
    _ => ()
  }
  match m.get("triggerKinds") {
    Some(Array(arr)) =>
      if arr.length() <= 4 {
        let mut all_valid = true
        let seen : Map[String, Bool] = Map([])
        let dedup : Array[Json] = []
        for i = 0; i < arr.length(); i = i + 1 {
          match arr[i] {
            String(k) =>
              if is_valid_trigger_kind(k) {
                if !seen.contains(k) {
                  seen[k] = true
                  dedup.push(Json::string(k))
                }
              } else {
                all_valid = false
                break
              }
            _ => {
              all_valid = false
              break
            }
          }
        }
        if all_valid {
          out["triggerKinds"] = Json::array(dedup)
        }
      }
    _ => ()
  }
  Some(Json::object(out))
}

///|
pub fn parse_human_channel_live_delivery_json(
  valueJson : String,
  updateJson : String,
  positionValid : Bool,
  pubEvidenceJson : String,
) -> String? {
  let input = match parse_json_opt(valueJson) {
    Some(Object(m)) => m
    _ => return None
  }
  let update = match parse_json_opt(updateJson) {
    Some(Object(m)) => m
    _ => return None
  }
  let pub_evidence = match parse_json_opt(pubEvidenceJson) {
    Some(Object(m)) => m
    _ => Map([])
  }
  let (out, channel_id) = match parse_live_delivery_core_map(input, update, positionValid, pub_evidence) {
    Some(r) => r
    None => return None
  }
  let recipient_ids : Array[Json] = []
  let recipient_set : Map[String, Bool] = Map([])
  match input.get("recipientUserIds") {
    Some(Array(arr)) =>
      for i = 0; i < arr.length(); i = i + 1 {
        if recipient_ids.length() >= 1000 {
          break
        }
        match trimmed_non_empty(Some(arr[i])) {
          Some(s) => {
            let clipped = slice_str(s, 0, 200)
            recipient_ids.push(Json::string(clipped))
            recipient_set[clipped] = true
          }
          None => ()
        }
      }
    _ => ()
  }
  if recipient_ids.length() == 0 {
    return None
  }
  let notifications : Array[Json] = []
  match input.get("recipientNotifications") {
    Some(Array(arr)) =>
      for i = 0; i < arr.length(); i = i + 1 {
        if notifications.length() >= 1000 {
          break
        }
        match arr[i] {
          Object(entry) => {
            let uid = match entry.get("userId") {
              Some(String(s)) => slice_str(trim_js(s), 0, 200)
              _ => ""
            }
            if uid.length() == 0 || !recipient_set.contains(uid) {
              continue
            }
            let notif_m = match entry.get("notification") {
              Some(Object(nm)) => nm
              _ => continue
            }
            let reason = match notif_m.get("reason") {
              Some(String(r)) =>
                if r == "mention" || r == "reply" || r == "broadcast" {
                  r
                } else {
                  continue
                }
              _ => continue
            }
            let attention = match parse_channel_attention_summary(notif_m.get("attention"), channel_id) {
              Some(a) => a
              None => continue
            }
            let n_out : Map[String, Json] = Map([])
            n_out["reason"] = Json::string(reason)
            n_out["attention"] = attention
            let item : Map[String, Json] = Map([])
            item["userId"] = Json::string(uid)
            item["notification"] = Json::object(n_out)
            notifications.push(Json::object(item))
          }
          _ => ()
        }
      }
    _ => ()
  }
  match input.get("contentAuthority") {
    Some(Object(ca)) =>
      match (ca.get("protocolVersion"), ca.get("contentRevision")) {
        (Some(Number(pv, ..)), Some(Number(cr, ..))) =>
          if pv == 1.0 && is_safe_nonneg_int_double(cr) {
            let ca_out : Map[String, Json] = Map([])
            ca_out["protocolVersion"] = Json::number(1.0)
            ca_out["contentRevision"] = Json::number(cr)
            out["contentAuthority"] = Json::object(ca_out)
          }
        _ => ()
      }
    _ => ()
  }
  out["recipientUserIds"] = Json::array(recipient_ids)
  out["recipientNotifications"] = Json::array(notifications)
  match trimmed_non_empty(input.get("clientMessageId")) {
    Some(s) => out["clientMessageId"] = Json::string(slice_str(s, 0, 200))
    None => ()
  }
  Some(compact_json_stringify(Json::object(out)))
}
