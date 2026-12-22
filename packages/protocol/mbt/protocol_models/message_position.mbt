///| Pure Base-62 fractional message position algebra.

///|
const MESSAGE_POSITION_ALPHABET : String = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"

///|
const MAX_MESSAGE_POSITION_LENGTH : Int = 512

///|
fn position_digit_at(rank : Int) -> String {
  MESSAGE_POSITION_ALPHABET.unsafe_substring(start=rank, end=rank + 1)
}

///|
fn position_base62_rank(code : Int) -> Int {
  if code >= 48 && code <= 57 {
    code - 48
  } else if code >= 65 && code <= 90 {
    code - 65 + 10
  } else if code >= 97 && code <= 122 {
    code - 97 + 36
  } else {
    -1
  }
}

///|
fn position_clamp_max_len(requested : Int, hard_max : Int) -> Int {
  if requested < 1 {
    1
  } else if requested > hard_max {
    hard_max
  } else {
    requested
  }
}

///|
pub fn is_valid_message_position(value : String) -> Bool {
  let n = value.length()
  if n < 1 || n > MAX_MESSAGE_POSITION_LENGTH {
    return false
  }
  for i = 0; i < n; i = i + 1 {
    let cu = value.code_unit_at(i).to_int()
    if !((cu >= 48 && cu <= 57) ||
      (cu >= 65 && cu <= 90) ||
      (cu >= 97 && cu <= 122)) {
      return false
    }
  }
  true
}

///|
pub fn compare_bytewise(left : String, right : String) -> Int {
  pm_compare_utf16(left, right)
}

///|
pub fn compare_message_position(
  leftPosition : String,
  leftMessageId : String,
  rightPosition : String,
  rightMessageId : String,
) -> Int {
  let by_position = pm_compare_utf16(leftPosition, rightPosition)
  if by_position != 0 {
    by_position
  } else {
    pm_compare_utf16(leftMessageId, rightMessageId)
  }
}

///|
pub(all) struct PositionBetweenResult {
  position : String
  saturated : Bool
}

///|
pub fn message_position_between(
  lo : String,
  hi : String,
  maxLength : Int,
) -> PositionBetweenResult {
  let limit = position_clamp_max_len(maxLength, MAX_MESSAGE_POSITION_LENGTH)
  let radix = 62
  let result = StringBuilder()
  let mut diverged = false
  for i = 0; i < limit; i = i + 1 {
    if !diverged && i >= hi.length() {
      return { position: lo, saturated: true }
    }
    let a = if i < lo.length() {
      position_base62_rank(lo.code_unit_at(i).to_int())
    } else {
      0
    }
    let b = if diverged || i >= hi.length() {
      radix
    } else {
      position_base62_rank(hi.code_unit_at(i).to_int())
    }
    let mid = if b - a > 1 { a + 1 } else { -1 }
    if mid >= 0 {
      let candidate = result.to_string() + position_digit_at(mid)
      if pm_compare_utf16(candidate, lo) > 0 &&
        pm_compare_utf16(candidate, hi) < 0 {
        return { position: candidate, saturated: false }
      }
      return { position: lo, saturated: true }
    }
    result.write_string(position_digit_at(a))
    if !diverged && i < hi.length() && a < b {
      diverged = true
    }
  }
  { position: lo, saturated: true }
}
