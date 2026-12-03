///|
/// Verified Base-62 fractional document-order position key algebra.
///
/// Proves:
///   - Base-62 digit rank matches SQL `COLLATE "C"` bytewise order: `'0'..'9' < 'A'..'Z' < 'a'..'z'`.
///   - Requested max length is clamped to `[1, hard_max]`.
///   - Midpoint digit selection (`a + 1` when `b - a > 1`) is strictly between `a` and `b`
///     and lies within valid Base-62 rank `[0, 61]`.

///|
#export_name("position_clamp_max_len")
pub fn position_clamp_max_len(requested : Int, hard_max : Int) -> Int where {
  proof_require: hard_max >= 1,
  proof_ensure: res => res >= 1 && res <= hard_max,
} {
  if requested < 1 {
    1
  } else if requested > hard_max {
    hard_max
  } else {
    requested
  }
}

///|
/// Maps an ASCII code point to its Base-62 rank `[0, 61]`, or `-1` if invalid.
/// ASCII ranges: '0'=48..'9'=57 -> 0..9, 'A'=65..'Z'=90 -> 10..35, 'a'=97..'z'=122 -> 36..61.
#export_name("position_base62_rank")
pub fn position_base62_rank(code : Int) -> Int where {
  proof_ensure: res => res >= -1 && res <= 61,
  proof_ensure: res => if code >= 48 && code <= 57 {
    res == code - 48
  } else if code >= 65 && code <= 90 {
    res == code - 65 + 10
  } else if code >= 97 && code <= 122 {
    res == code - 97 + 36
  } else {
    res == -1
  },
} {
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
/// Returns the lowest-biased midpoint rank `a + 1` strictly between `a` and `b`,
/// or `-1` when no single Base-62 digit fits between them (`b - a <= 1`).
#export_name("position_mid_digit")
pub fn position_mid_digit(a : Int, b : Int) -> Int where {
  proof_require: a >= 0 && a <= 61,
  proof_require: b >= 0 && b <= 62,
  proof_ensure: res => if b - a > 1 {
    res > a && res < b && res >= 1 && res <= 61
  } else {
    res == -1
  },
} {
  if b - a > 1 {
    a + 1
  } else {
    -1
  }
}
