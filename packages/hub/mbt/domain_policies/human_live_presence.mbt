///|
pub(all) struct MbtLiveHumanSession {
  userId : String
  email : String?
  name : String?
  avatarUrl : String?
  lastSeenAt : String
  focusedChannelId : String?
  deviceClient : String?
  deviceLabel : String?
  platform : String?
}

///|
pub(all) struct MbtHumanDevicePresence {
  id : String
  status : String
  label : String
  hostName : String
  connectedAt : String
  lastSeenAt : String
  platform : String?
}

///|
pub(all) struct MbtHumanMemberPresence {
  memberId : String
  userId : String
  status : String
  focused : Bool
  label : String?
  email : String?
  avatarUrl : String?
  lastSeenAt : String?
  devices : FixedArray[MbtHumanDevicePresence]
  focusedChannelIds : FixedArray[String]
}

///|
fn non_empty_opt(v : String?) -> String? {
  match v {
    Some(s) => if s.length() > 0 { Some(s) } else { None }
    None => None
  }
}

///|
fn strip_user_prefix(raw : String) -> String {
  if str_starts_with(raw, "user:") {
    slice_str(raw, 5, raw.length())
  } else {
    raw
  }
}

///|
#export_name("visibleHumanUserIds")
pub fn visible_human_user_ids(
  visibleHumanMemberIds : FixedArray[String],
) -> FixedArray[String] {
  let seen : Map[String, Bool] = Map([])
  let out : Array[String] = []
  for i = 0; i < visibleHumanMemberIds.length(); i = i + 1 {
    let member_id = visibleHumanMemberIds[i]
    if !str_starts_with(member_id, "user:") {
      continue
    }
    let user_id = slice_str(member_id, 5, member_id.length())
    if user_id.length() > 0 && !seen.contains(user_id) {
      seen[user_id] = true
      out.push(user_id)
    }
  }
  to_fixed_array(out)
}

///|
#export_name("filterOnlineHumanUserIds")
pub fn filter_online_human_user_ids(
  memberIds : FixedArray[String],
  onlineUserIds : FixedArray[String],
) -> FixedArray[String] {
  if onlineUserIds.length() == 0 || memberIds.length() == 0 {
    return []
  }
  let online_set : Map[String, Bool] = Map([])
  for i = 0; i < onlineUserIds.length(); i = i + 1 {
    online_set[onlineUserIds[i]] = true
  }
  let seen : Map[String, Bool] = Map([])
  let out : Array[String] = []
  for i = 0; i < memberIds.length(); i = i + 1 {
    let member_id = memberIds[i]
    if !str_starts_with(member_id, "user:") {
      continue
    }
    let user_id = slice_str(member_id, 5, member_id.length())
    if user_id.length() > 0 && !seen.contains(user_id) && online_set.contains(user_id) {
      seen[user_id] = true
      out.push(user_id)
    }
  }
  to_fixed_array(out)
}

///|
fn build_human_presence_entry(
  user_id : String,
  user_sessions : Array[MbtLiveHumanSession],
  channel_id : String?,
) -> MbtHumanMemberPresence {
  let mut latest = user_sessions[0]
  for i = 1; i < user_sessions.length(); i = i + 1 {
    let cand = user_sessions[i]
    if compare_strings_lex(cand.lastSeenAt, latest.lastSeenAt) > 0 {
      latest = cand
    }
  }
  let devices : Array[MbtHumanDevicePresence] = []
  let focused_ids : Array[String] = []
  let focused_seen : Map[String, Bool] = Map([])
  let mut is_focused = false
  for i = 0; i < user_sessions.length(); i = i + 1 {
    let s = user_sessions[i]
    match s.focusedChannelId {
      Some(fid) =>
        if fid.length() > 0 {
          if !focused_seen.contains(fid) {
            focused_seen[fid] = true
            focused_ids.push(fid)
          }
          match channel_id {
            Some(cid) => if fid == cid { is_focused = true }
            None => ()
          }
        }
      None => ()
    }
    match s.deviceLabel {
      Some(raw_label) => {
        let lbl = trim_js(raw_label)
        if lbl.length() > 0 {
          let dev_idx = devices.length()
          let client = match non_empty_opt(s.deviceClient) {
            Some(c) => c
            None => "device"
          }
          let host_name = match non_empty_opt(s.deviceClient) {
            Some(c) => c
            None =>
              match non_empty_opt(s.platform) {
                Some(p) => p
                None => "web"
              }
          }
          devices.push({
            id: "human:" + user_id + ":" + client + ":" + dev_idx.to_string(),
            status: "online",
            label: lbl,
            hostName: host_name,
            connectedAt: s.lastSeenAt,
            lastSeenAt: s.lastSeenAt,
            platform: non_empty_opt(s.platform),
          })
        }
      }
      None => ()
    }
  }
  let label = match non_empty_opt(latest.name) {
    Some(n) => Some(n)
    None => non_empty_opt(latest.email)
  }
  {
    memberId: "user:" + user_id,
    userId: user_id,
    status: "online",
    focused: is_focused,
    label,
    email: non_empty_opt(latest.email),
    avatarUrl: non_empty_opt(latest.avatarUrl),
    lastSeenAt: if latest.lastSeenAt.length() > 0 { Some(latest.lastSeenAt) } else { None },
    devices: FixedArray::from_array(devices),
    focusedChannelIds: to_fixed_array(focused_ids),
  }
}

///|
fn group_sessions_by_user(
  sessions : FixedArray[MbtLiveHumanSession],
) -> (Array[String], Map[String, Array[MbtLiveHumanSession]]) {
  let order : Array[String] = []
  let grouped : Map[String, Array[MbtLiveHumanSession]] = Map([])
  for i = 0; i < sessions.length(); i = i + 1 {
    let s = sessions[i]
    let uid = strip_user_prefix(s.userId)
    match grouped.get(uid) {
      Some(list) => list.push(s)
      None => {
        order.push(uid)
        grouped[uid] = [s]
      }
    }
  }
  (order, grouped)
}

///|
#export_name("buildHumanMemberPresenceForChannel")
pub fn build_human_member_presence_for_channel(
  visibleHumanMemberIds : FixedArray[String],
  sessions : FixedArray[MbtLiveHumanSession],
  channelId : String,
) -> FixedArray[MbtHumanMemberPresence] {
  let (_, grouped) = group_sessions_by_user(sessions)
  let visible = visible_human_user_ids(visibleHumanMemberIds)
  let out : Array[MbtHumanMemberPresence] = []
  for i = 0; i < visible.length(); i = i + 1 {
    let uid = visible[i]
    match grouped.get(uid) {
      Some(list) =>
        if list.length() > 0 {
          out.push(build_human_presence_entry(uid, list, Some(channelId)))
        }
      None => ()
    }
  }
  FixedArray::from_array(out)
}

///|
#export_name("buildEncodedHumanPresenceIndex")
pub fn build_encoded_human_presence_index(
  sessions : FixedArray[MbtLiveHumanSession],
) -> FixedArray[MbtHumanMemberPresence] {
  let (order, grouped) = group_sessions_by_user(sessions)
  let out : Array[MbtHumanMemberPresence] = []
  for i = 0; i < order.length(); i = i + 1 {
    let uid = order[i]
    match grouped.get(uid) {
      Some(list) =>
        if list.length() > 0 {
          out.push(build_human_presence_entry(uid, list, None))
        }
      None => ()
    }
  }
  FixedArray::from_array(out)
}
