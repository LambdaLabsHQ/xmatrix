///| Pure older-history lookahead planning and cursor comparison.

///|
const OLDER_HISTORY_MAX_SAFE_INT : Double = 9007199254740991.0

///|
pub(all) struct OlderPageEntry {
  beforePosition : String
  beforeMessageId : String?
  contentRevision : Int
  fetchedAt : Double
  hasMore : Bool
  hasNextCursor : Bool
  nextBeforePosition : String
  nextBeforeMessageId : String?
}

///|
pub(all) struct OlderCursor {
  beforePosition : String
  beforeMessageId : String?
}

///|
pub fn older_history_query_scope_key(
  hasValue : Bool,
  value : Double,
) -> Int {
  if hasValue &&
    value == value &&
    value >= 0.0 &&
    value <= OLDER_HISTORY_MAX_SAFE_INT &&
    value.floor() == value {
    value.to_int()
  } else {
    0
  }
}

///|
fn older_cursor_key(position : String, messageId : String?) -> String {
  position + "\u0000" + messageId.unwrap_or("")
}

///|
fn same_older_cursor(
  aPos : String,
  aMsg : String?,
  bPos : String,
  bMsg : String?,
) -> Bool {
  aPos == bPos && aMsg == bMsg
}

///|
fn compare_message_position(
  leftPos : String,
  leftMsg : String,
  rightPos : String,
  rightMsg : String,
) -> Int {
  let byPosition = pem_compare_utf16(leftPos, rightPos)
  if byPosition != 0 {
    return byPosition
  }
  pem_compare_utf16(leftMsg, rightMsg)
}

///|
pub fn older_page_advanced_cursor(
  hasRequested : Bool,
  requestedPos : String,
  requestedMsg : String,
  hasNext : Bool,
  nextPos : String,
  nextMsg : String,
) -> Bool {
  if !hasNext {
    return false
  }
  if !hasRequested {
    return true
  }
  compare_message_position(nextPos, nextMsg, requestedPos, requestedMsg) < 0
}

///|
pub fn plan_next_older_prefetch_cursor(
  startHas : Bool,
  startPos : String,
  startMsg : String?,
  pages : FixedArray[OlderPageEntry],
  contentRevision : Int,
  nowMs : Double,
  maxDepth : Int,
  ttlMs : Double,
) -> OlderCursor? {
  if !startHas || maxDepth < 1 {
    return None
  }
  let mut cursorPos = startPos
  let mut cursorMsg = startMsg
  for depth = 0; depth < maxDepth; depth = depth + 1 {
    let key = older_cursor_key(cursorPos, cursorMsg)
    let mut found = false
    let mut ready : OlderPageEntry = {
      beforePosition: "",
      beforeMessageId: None,
      contentRevision: 0,
      fetchedAt: 0.0,
      hasMore: false,
      hasNextCursor: false,
      nextBeforePosition: "",
      nextBeforeMessageId: None,
    }
    for i = 0; i < pages.length(); i = i + 1 {
      let entry = pages[i]
      if older_cursor_key(entry.beforePosition, entry.beforeMessageId) == key &&
        entry.contentRevision == contentRevision &&
        nowMs - entry.fetchedAt <= ttlMs {
        found = true
        ready = entry
        break
      }
    }
    if !found {
      return Some({
        beforePosition: cursorPos,
        beforeMessageId: cursorMsg,
      })
    }
    if !ready.hasMore || !ready.hasNextCursor {
      return None
    }
    if !older_page_advanced_cursor(
      true,
      cursorPos,
      cursorMsg.unwrap_or(""),
      true,
      ready.nextBeforePosition,
      ready.nextBeforeMessageId.unwrap_or(""),
    ) {
      return None
    }
    if same_older_cursor(
      cursorPos,
      cursorMsg,
      ready.nextBeforePosition,
      ready.nextBeforeMessageId,
    ) {
      return None
    }
    cursorPos = ready.nextBeforePosition
    cursorMsg = ready.nextBeforeMessageId
  }
  None
}
