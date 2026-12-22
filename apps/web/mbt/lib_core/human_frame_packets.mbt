///| Lossless FIFO human-frame packet deferral and coalescing state machine.

///|
let human_packet_ms_default : Double = 16.0

///|
let ios_human_packet_ms_default : Double = 100.0

///|
let max_packet_frames : Int = 256

///|
let max_packet_characters : Int = 1048576

///|
let max_visible_block_streams : Int = 256

///|
pub struct MbtHumanPacketState {
  mut frameCount : Int
  mut charCount : Int
  mut timerActive : Bool
  mut disposed : Bool
  visibleOrder : Array[String]
  visibleSet : Map[String, Bool]
}

///|
#export_name("isDeferredHumanFrame")
pub fn is_deferred_human_frame(
  frame_type : String,
  status : String,
  has_live_rev : Bool,
  live_rev : Int,
  has_visible_text : Bool,
) -> Bool {
  match frame_type {
    "instance_activity"
    | "instance_live"
    | "instance_records"
    | "presence"
    | "enhanced_presence"
    | "observable_event"
    | "agent_lifecycle"
    | "channel_updated" => true
    "channel_block_state" => {
      if status != "streaming" {
        return false
      }
      if has_live_rev && live_rev == 1 && has_visible_text {
        return false
      }
      true
    }
    _ => false
  }
}

///|
#export_name("resolveHumanPacketMs")
pub fn resolve_human_packet_ms(
  has_explicit : Bool,
  explicit_ms : Double,
  is_mobile : Bool,
) -> Double {
  if has_explicit && is_finite_double(explicit_ms) && explicit_ms > 0.0 {
    return explicit_ms
  }
  if is_mobile {
    ios_human_packet_ms_default
  } else {
    human_packet_ms_default
  }
}

///|
#export_name("createHumanPacketState")
pub fn create_human_packet_state() -> MbtHumanPacketState {
  {
    frameCount: 0,
    charCount: 0,
    timerActive: false,
    disposed: false,
    visibleOrder: [],
    visibleSet: Map([]),
  }
}

///|
fn remove_visible_block_id(state : MbtHumanPacketState, block_id : String) -> Unit {
  if !state.visibleSet.contains(block_id) {
    return
  }
  state.visibleSet.remove(block_id)
  let order = state.visibleOrder
  for i in 0..<order.length() {
    if order[i] == block_id {
      ignore(order.remove(i))
      break
    }
  }
}

///|
fn should_flush_block_state_immediately(
  state : MbtHumanPacketState,
  frame_type : String,
  block_id : String,
  status : String,
  has_visible_text : Bool,
) -> Bool {
  if frame_type != "channel_block_state" || block_id.length() == 0 {
    return false
  }
  if status != "streaming" {
    remove_visible_block_id(state, block_id)
    return true
  }
  if !has_visible_text {
    return false
  }
  if state.visibleSet.contains(block_id) {
    return false
  }
  if state.visibleSet.length() >= max_visible_block_streams &&
    state.visibleOrder.length() > 0 {
    let oldest = state.visibleOrder.remove(0)
    state.visibleSet.remove(oldest)
  }
  state.visibleSet.set(block_id, true)
  state.visibleOrder.push(block_id)
  true
}

///|
/// Evaluates a pushed frame and returns one of `"ignore"`, `"flush"`, `"start_timer"`, `"buffer"`.
#export_name("humanPacketPush")
pub fn human_packet_push(
  state : MbtHumanPacketState,
  is_json : Bool,
  frame_type : String,
  block_id : String,
  status : String,
  has_live_rev : Bool,
  live_rev : Int,
  has_visible_text : Bool,
  char_len : Int,
) -> String {
  if state.disposed {
    return "ignore"
  }
  state.frameCount += 1
  state.charCount += char_len
  let immediate = !is_json ||
    should_flush_block_state_immediately(
      state,
      frame_type,
      block_id,
      status,
      has_visible_text,
    ) ||
    !is_deferred_human_frame(
      frame_type,
      status,
      has_live_rev,
      live_rev,
      has_visible_text,
    )
  if immediate ||
    state.frameCount >= max_packet_frames ||
    state.charCount >= max_packet_characters {
    return "flush"
  }
  if !state.timerActive {
    state.timerActive = true
    return "start_timer"
  }
  "buffer"
}

///|
/// Resets packet counters and timer flag; returns whether a pending timer must be cleared.
#export_name("humanPacketTake")
pub fn human_packet_take(state : MbtHumanPacketState) -> Bool {
  let had_timer = state.timerActive
  state.timerActive = false
  state.frameCount = 0
  state.charCount = 0
  had_timer
}

///|
/// Marks disposed, clears bounded visible block tracking, and returns whether timer must be cleared.
#export_name("humanPacketDispose")
pub fn human_packet_dispose(state : MbtHumanPacketState) -> Bool {
  state.disposed = true
  state.visibleSet.clear()
  state.visibleOrder.clear()
  human_packet_take(state)
}
