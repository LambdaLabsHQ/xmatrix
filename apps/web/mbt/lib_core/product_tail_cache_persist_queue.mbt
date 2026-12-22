///| Write-through persist-queue scheduling, coalescing, post-paint hold, and purge state machine.

///|
pub struct MbtPersistQueueState {
  debounceMs : Double
  immediateTimers : Map[String, Bool]
  immediateOrder : Array[String]
  lastPersistAt : Map[String, Double]
  backgroundDirty : Map[String, Bool]
  backgroundOrder : Array[String]
  mut batchTimerActive : Bool
}

///|
pub(all) struct MbtPersistSchedulePlan {
  action : String
  delayMs : Double
}

///|
pub(all) struct MbtPersistHoldResult {
  cancelChannelIds : FixedArray[String]
  cancelBatch : Bool
  hasDirty : Bool
}

///|
pub(all) struct MbtPersistFlushResult {
  cancelChannelIds : FixedArray[String]
  cancelBatch : Bool
  flushChannelIds : FixedArray[String]
}

///|
pub(all) struct MbtPersistCancelResult {
  cancelChannelIds : FixedArray[String]
  cancelBatch : Bool
}

///|
#export_name("createPersistQueueState")
pub fn create_persist_queue_state(debounce_ms : Double) -> MbtPersistQueueState {
  {
    debounceMs: debounce_ms,
    immediateTimers: Map([]),
    immediateOrder: [],
    lastPersistAt: Map([]),
    backgroundDirty: Map([]),
    backgroundOrder: [],
    batchTimerActive: false,
  }
}

///|
fn add_background_dirty(state : MbtPersistQueueState, channel_id : String) -> Unit {
  if !state.backgroundDirty.contains(channel_id) {
    state.backgroundDirty.set(channel_id, true)
    state.backgroundOrder.push(channel_id)
  }
}

///|
fn remove_background_dirty(
  state : MbtPersistQueueState,
  channel_id : String,
) -> Unit {
  if !state.backgroundDirty.contains(channel_id) {
    return
  }
  state.backgroundDirty.remove(channel_id)
  for i in 0..<state.backgroundOrder.length() {
    if state.backgroundOrder[i] == channel_id {
      ignore(state.backgroundOrder.remove(i))
      break
    }
  }
}

///|
fn add_immediate_timer(state : MbtPersistQueueState, channel_id : String) -> Unit {
  if !state.immediateTimers.contains(channel_id) {
    state.immediateTimers.set(channel_id, true)
    state.immediateOrder.push(channel_id)
  }
}

///|
fn remove_immediate_timer(
  state : MbtPersistQueueState,
  channel_id : String,
) -> Bool {
  if !state.immediateTimers.contains(channel_id) {
    return false
  }
  state.immediateTimers.remove(channel_id)
  for i in 0..<state.immediateOrder.length() {
    if state.immediateOrder[i] == channel_id {
      ignore(state.immediateOrder.remove(i))
      break
    }
  }
  true
}

///|
fn drain_immediate_timers(state : MbtPersistQueueState) -> FixedArray[String] {
  let out = FixedArray::from_array(state.immediateOrder)
  state.immediateTimers.clear()
  state.immediateOrder.clear()
  out
}

///|
fn drain_background_dirty(state : MbtPersistQueueState) -> FixedArray[String] {
  let out = FixedArray::from_array(state.backgroundOrder)
  state.backgroundDirty.clear()
  state.backgroundOrder.clear()
  out
}

///|
/// Fail-closed until `readAll()` establishes the authoritative on-disk key set:
/// `has_known_key_state`: `-1` = undefined, `0` = false, `1` = true.
#export_name("persistQueueShouldDeleteMissing")
pub fn persist_queue_should_delete_missing(has_known_key_state : Int) -> Bool {
  has_known_key_state != 0
}

///|
#export_name("persistQueueSchedule")
pub fn persist_queue_schedule(
  state : MbtPersistQueueState,
  channel_id : String,
  immediate : Bool,
  now_ms : Double,
  has_store : Bool,
) -> MbtPersistSchedulePlan {
  if channel_id.length() == 0 || !has_store {
    return { action: "noop", delayMs: 0.0 }
  }
  if !immediate {
    if state.immediateTimers.contains(channel_id) {
      return { action: "noop", delayMs: 0.0 }
    }
    add_background_dirty(state, channel_id)
    if !state.batchTimerActive {
      state.batchTimerActive = true
      return { action: "start_batch_timer", delayMs: state.debounceMs }
    }
    return { action: "noop", delayMs: 0.0 }
  }
  remove_background_dirty(state, channel_id)
  let last = match state.lastPersistAt.get(channel_id) {
    Some(ts) => ts
    None => 0.0
  }
  let elapsed = now_ms - last
  let has_imm = state.immediateTimers.contains(channel_id)
  if elapsed >= state.debounceMs && !has_imm {
    return { action: "flush_immediate", delayMs: 0.0 }
  }
  if has_imm {
    return { action: "noop", delayMs: 0.0 }
  }
  let raw_wait = state.debounceMs - elapsed
  let wait_ms = if raw_wait > 0.0 { raw_wait } else { 0.0 }
  add_immediate_timer(state, channel_id)
  { action: "start_immediate_timer", delayMs: wait_ms }
}

///|
#export_name("persistQueueOnImmediateTimerFired")
pub fn persist_queue_on_immediate_timer_fired(
  state : MbtPersistQueueState,
  channel_id : String,
) -> Unit {
  ignore(remove_immediate_timer(state, channel_id))
  remove_background_dirty(state, channel_id)
}

///|
#export_name("persistQueueOnBatchTimerFired")
pub fn persist_queue_on_batch_timer_fired(
  state : MbtPersistQueueState,
  has_store : Bool,
) -> FixedArray[String] {
  state.batchTimerActive = false
  if state.backgroundOrder.length() == 0 {
    return []
  }
  let ids = drain_background_dirty(state)
  if !has_store {
    return []
  }
  ids
}

///|
#export_name("persistQueueRecordPersisted")
pub fn persist_queue_record_persisted(
  state : MbtPersistQueueState,
  channel_id : String,
  stamp_ms : Double,
) -> Unit {
  state.lastPersistAt.set(channel_id, stamp_ms)
}

///|
#export_name("persistQueueHoldTimers")
pub fn persist_queue_hold_timers(
  state : MbtPersistQueueState,
) -> MbtPersistHoldResult {
  let cancel_ids = drain_immediate_timers(state)
  for id in cancel_ids {
    add_background_dirty(state, id)
  }
  let cancel_batch = state.batchTimerActive
  state.batchTimerActive = false
  {
    cancelChannelIds: cancel_ids,
    cancelBatch: cancel_batch,
    hasDirty: state.backgroundOrder.length() > 0,
  }
}

///|
#export_name("persistQueueFlushPending")
pub fn persist_queue_flush_pending(
  state : MbtPersistQueueState,
  has_store : Bool,
) -> MbtPersistFlushResult {
  let cancel_ids = drain_immediate_timers(state)
  for id in cancel_ids {
    add_background_dirty(state, id)
  }
  let cancel_batch = state.batchTimerActive
  state.batchTimerActive = false
  let flush_ids : FixedArray[String] = if state.backgroundOrder.length() == 0 {
    []
  } else {
    let drained = drain_background_dirty(state)
    if has_store { drained } else { [] }
  }
  {
    cancelChannelIds: cancel_ids,
    cancelBatch: cancel_batch,
    flushChannelIds: flush_ids,
  }
}

///|
#export_name("persistQueuePurgeAll")
pub fn persist_queue_purge_all(
  state : MbtPersistQueueState,
) -> MbtPersistCancelResult {
  let cancel_ids = drain_immediate_timers(state)
  let cancel_batch = state.batchTimerActive
  state.batchTimerActive = false
  state.backgroundDirty.clear()
  state.backgroundOrder.clear()
  state.lastPersistAt.clear()
  { cancelChannelIds: cancel_ids, cancelBatch: cancel_batch }
}

///|
#export_name("persistQueuePurgeChannel")
pub fn persist_queue_purge_channel(
  state : MbtPersistQueueState,
  channel_id : String,
) -> Bool {
  let had_timer = remove_immediate_timer(state, channel_id)
  remove_background_dirty(state, channel_id)
  state.lastPersistAt.remove(channel_id)
  had_timer
}

///|
#export_name("persistQueueCancelTimers")
pub fn persist_queue_cancel_timers(
  state : MbtPersistQueueState,
) -> MbtPersistCancelResult {
  let cancel_ids = drain_immediate_timers(state)
  let cancel_batch = state.batchTimerActive
  state.batchTimerActive = false
  state.backgroundDirty.clear()
  state.backgroundOrder.clear()
  { cancelChannelIds: cancel_ids, cancelBatch: cancel_batch }
}
