///| Shared same-origin BroadcastChannel naming and event delivery filtering.

///|
#export_name("broadcastChannelName")
pub fn broadcast_channel_name(
  hub_origin : String,
  user_id : String,
  client_profile_id : String,
) -> String {
  "xmatrix-workspace-sync:" +
  hub_origin +
  "|" +
  user_id +
  "|" +
  client_profile_id
}

///|
#export_name("formatFallbackBroadcastSenderId")
pub fn format_fallback_broadcast_sender_id(
  now_ms : Double,
  random_chunk : String,
) -> String {
  let stamped = now_ms.to_int64().to_string()
  "view-" + stamped + "-" + random_chunk
}

///|
#export_name("shouldDeliverBroadcastEvent")
pub fn should_deliver_broadcast_event(
  has_valid_type : Bool,
  event_type : String,
  event_sender_id : String,
  target_sender_id : String,
  self_sender_id : String,
) -> Bool {
  if !has_valid_type {
    return false
  }
  if event_sender_id == self_sender_id {
    return false
  }
  if event_type == "snapshot-reply" && target_sender_id != self_sender_id {
    return false
  }
  true
}
