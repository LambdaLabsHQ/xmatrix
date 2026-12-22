///| Pure Effect-as-Data planning and reply formatting for Space voice
/// directives (`watch`, `unwatch`, `send`, `read_channel`, `read_page`, etc.).

///|
pub(all) struct MbtUnwatchReply {
  statusLabel : String
  reply : String
}

///|
#export_name("svdIsCurrentChannelAlias")
pub fn svd_is_current_channel_alias(target : String) -> Bool {
  let clean = vw_lower_ascii(vw_trim(target))
  clean == "current" || clean == "this" || clean == "当前" || clean == "当前频道"
}

///|
#export_name("svdPlanWatchDirectiveJson")
pub fn svd_plan_watch_directive_json(
  target_text : String,
  has_watcher : Bool,
  voice_channel_id : String,
  channels_json : String,
  pages_json : String,
) -> String {
  if !has_watcher {
    return "{\"kind\":\"rejected\",\"reply\":\"Background watching is unavailable in this voice session.\"}"
  }
  let raw = vw_trim(target_text)
  let lower = vw_lower_ascii(raw)
  let global_scope : String? = if lower == "space" {
    Some("space")
  } else if lower == "all" || lower == "all_channels" {
    Some("all_channels")
  } else {
    None
  }
  match global_scope {
    Some(scope) => {
      let out : Map[String, Json] = Map([])
      out["kind"] = Json::string("add_watch")
      out["scope"] = Json::string(scope)
      return Json::object(out).stringify()
    }
    None => ()
  }
  let target = if lower.length() > 0 && lower.code_unit_at(0).to_int() == 0x23 {
    vw_slice(lower, 1, lower.length())
  } else {
    lower
  }
  let channels_arr = match vw_parse_sentinel(channels_json) {
    Some(Array(arr)) => arr
    _ => []
  }
  let matched_channels : Array[(String, String, String)] = []
  for item in channels_arr {
    match vw_as_obj(item) {
      Some(m) => {
        let id = vw_get_str(m, "id").unwrap_or("")
        let name = vw_get_str(m, "name").unwrap_or("")
        let mode = vw_get_str(m, "mode").unwrap_or("")
        if id == raw || vw_lower_ascii(name) == target {
          matched_channels.push((id, name, mode))
        }
      }
      None => ()
    }
  }
  let matched_pages : Array[(String, String, String)] = []
  if !vw_starts_with(raw, "#") {
    let pages_arr = match vw_parse_sentinel(pages_json) {
      Some(Array(arr)) => arr
      _ => []
    }
    for item in pages_arr {
      match vw_as_obj(item) {
        Some(m) => {
          let pid = vw_get_str(m, "pageId").unwrap_or("")
          let title = vw_get_str(m, "title").unwrap_or("")
          let access = vw_get_str(m, "accessMode").unwrap_or("")
          if pid == raw || vw_lower_ascii(title) == lower {
            matched_pages.push((pid, title, access))
          }
        }
        None => ()
      }
    }
  }
  let total = matched_channels.length() + matched_pages.length()
  if total != 1 {
    return "{\"kind\":\"rejected\",\"reply\":\"Watch not started. Ask for one exact open Channel or Page name outside this call.\"}"
  }
  if matched_channels.length() == 1 {
    let ch = matched_channels[0]
    if !svc_is_open_voice_channel(ch.2) || (voice_channel_id.length() > 0 && ch.0 == voice_channel_id) {
      return "{\"kind\":\"rejected\",\"reply\":\"Watch not started. Ask for one exact open Channel or Page name outside this call.\"}"
    }
    let out : Map[String, Json] = Map([])
    out["kind"] = Json::string("add_watch")
    out["scope"] = Json::string("channels")
    out["channelId"] = Json::string(ch.0)
    out["channelName"] = Json::string(ch.1)
    return Json::object(out).stringify()
  }
  let pg = matched_pages[0]
  if !svc_is_open_voice_page(pg.2) {
    return "{\"kind\":\"rejected\",\"reply\":\"Watch not started. Ask for one exact open Channel or Page name outside this call.\"}"
  }
  let out : Map[String, Json] = Map([])
  out["kind"] = Json::string("add_watch")
  out["scope"] = Json::string("pages")
  out["pageId"] = Json::string(pg.0)
  out["pageTitle"] = Json::string(pg.1)
  Json::object(out).stringify()
}

///|
#export_name("svdFormatWatchStartedReply")
pub fn svd_format_watch_started_reply(label : String, id : String, mode : String) -> String {
  "Started live watch \"" +
  label +
  "\" (" +
  id +
  ", mode: " +
  mode +
  "). Will stay completely silent until genuine updates arrive."
}

///|
#export_name("svdFormatUnwatchReply")
pub fn svd_format_unwatch_reply(
  removed_labels : FixedArray[String],
  remaining : Int,
) -> MbtUnwatchReply {
  let status = if remaining > 0 {
    "Watching (" + remaining.to_string() + ")"
  } else {
    "Stopped watching"
  }
  let reply = if removed_labels.length() > 0 {
    let arr : Array[String] = []
    for i = 0; i < removed_labels.length(); i = i + 1 {
      arr.push(removed_labels[i])
    }
    "Stopped " + removed_labels.length().to_string() + " watch(es): " + vw_join(arr, ", ") + "."
  } else {
    "No matching active watches were found."
  }
  { statusLabel: status, reply }
}

///|
#export_name("svdPlanSendStageJson")
pub fn svd_plan_send_stage_json(
  active_surface_kind : String,
  active_surface_id : String,
  active_surface_title : String,
  active_channel_id : String,
  focused_block_id : String,
  directive_text : String,
  channels_json : String,
) -> String {
  let channel_id = if active_surface_kind == "channel" {
    active_surface_id
  } else {
    active_channel_id
  }
  if channel_id.length() == 0 {
    return "{\"ok\":false,\"message\":\"No active Channel is open to send that message.\"}"
  }
  let channel_title = if active_surface_kind == "channel" {
    active_surface_title
  } else {
    let mut found = channel_id
    match vw_parse_sentinel(channels_json) {
      Some(Array(arr)) =>
        for item in arr {
          match vw_as_obj(item) {
            Some(m) =>
              if vw_get_str(m, "id") == Some(channel_id) {
                let n = vw_get_str(m, "name").unwrap_or("")
                if n.length() > 0 {
                  found = n
                }
                break
              }
            None => ()
          }
        }
      _ => ()
    }
    found
  }
  let draft : Map[String, Json] = Map([])
  draft["channelId"] = Json::string(channel_id)
  draft["channelTitle"] = Json::string(channel_title)
  draft["body"] = Json::string(directive_text)
  if focused_block_id.length() > 0 {
    draft["underMessageId"] = Json::string(focused_block_id)
  }
  let out : Map[String, Json] = Map([])
  out["ok"] = Json::boolean(true)
  out["draft"] = Json::object(draft)
  out["statusLabel"] = Json::string("Confirm send to #" + channel_title)
  out["reply"] = Json::string(
    "Staged message draft for #" +
    channel_title +
    " awaiting explicit user confirmation in the Voice dock (not sent yet): " +
    directive_text,
  )
  Json::object(out).stringify()
}
