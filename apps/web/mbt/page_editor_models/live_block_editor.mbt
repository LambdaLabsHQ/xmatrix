///| Pure live-block editor policies and minimal text-patch planning.

///|
pub fn is_live_block_ime_input_event(
  inputType : String?,
  isComposing : Bool,
) -> Bool {
  isComposing ||
  inputType == Some("insertCompositionText") ||
  inputType == Some("deleteCompositionText")
}

///|
pub fn is_live_block_ime_key_event(
  isComposing : Bool,
  key : String?,
  keyCode : Int,
) -> Bool {
  isComposing || keyCode == 229 || key == Some("Process")
}

///|
pub fn should_defer_live_block_commit(
  composing : Bool,
  viewComposing : Bool,
  settling : Bool,
) -> Bool {
  composing || viewComposing || settling
}

///|
pub fn should_keep_live_block_open_on_blur(
  hasDocumentFocus : Bool,
  hasRelatedTarget : Bool,
  pointerDownOutside : Bool,
  attachmentPickerOpen : Bool,
) -> Bool {
  attachmentPickerOpen ||
  (!hasDocumentFocus && !hasRelatedTarget && !pointerDownOutside)
}

///|
pub(all) struct CrdtAttachDecision {
  action : String
  reason : String
  waitMs : Int
}

///|
pub fn decide_crdt_attach(
  composing : Bool,
  committing : Bool,
  lastUserInputAt : Double,
  now : Double,
  quietMs : Double,
  hasLocalHttpCommit : Bool,
  lastConfirmedServerBody : String,
  syncedMd : String,
  hasReceivedPostCommitSync : Bool,
) -> CrdtAttachDecision {
  if composing {
    return { action: "defer", reason: "composing", waitMs: 0 }
  }
  if committing {
    return { action: "defer", reason: "committing", waitMs: 0 }
  }
  if hasLocalHttpCommit &&
    !hasReceivedPostCommitSync &&
    pem_trim(syncedMd) != pem_trim(lastConfirmedServerBody) {
    return { action: "defer", reason: "awaiting_http_sync", waitMs: 0 }
  }
  let sinceInput = now - lastUserInputAt
  if lastUserInputAt > 0.0 && sinceInput < quietMs {
    return {
      action: "defer",
      reason: "quiet_window",
      waitMs: (quietMs - sinceInput + 16.0).to_int(),
    }
  }
  { action: "attach", reason: "", waitMs: 0 }
}

///|
pub(all) struct TextPatch {
  start : Int
  oldEnd : Int
  insert : String
}

///|
pub fn minimal_text_patch(previous : String, next : String) -> TextPatch {
  let plen = previous.length()
  let nlen = next.length()
  let mut start = 0
  let maxPrefix = if plen < nlen { plen } else { nlen }
  while start < maxPrefix &&
    previous.code_unit_at(start) == next.code_unit_at(start) {
    start += 1
  }
  let mut oldEnd = plen
  let mut newEnd = nlen
  while oldEnd > start &&
    newEnd > start &&
    previous.code_unit_at(oldEnd - 1) == next.code_unit_at(newEnd - 1) {
    oldEnd -= 1
    newEnd -= 1
  }
  {
    start,
    oldEnd,
    insert: next.unsafe_substring(start=start, end=newEnd),
  }
}

///|
pub fn remap_markdown_offset_across_diff(
  previous : String,
  next : String,
  offset : Int,
) -> Int {
  let clamped = pem_min_int(pem_max_int(0, offset), previous.length())
  if previous == next {
    return clamped
  }
  let patch = minimal_text_patch(previous, next)
  if clamped <= patch.start {
    return clamped
  }
  let projected = if clamped >= patch.oldEnd {
    clamped + (patch.insert.length() - (patch.oldEnd - patch.start))
  } else {
    patch.start + patch.insert.length()
  }
  pem_min_int(pem_max_int(0, projected), next.length())
}
