///|
/// A source edit is confined to the one GFM marker in the parsed list item.
/// The caller supplies the item span and the offset after the bullet and '['.
/// Check the original UTF-16 units, including both brackets, before replacing
/// one unit. A stale checked state or a partial span yields no replacement (-1).
#export_name("task_checkbox_replacement")
pub fn task_checkbox_replacement(
  source : FixedArray[Int],
  item_start : Int,
  item_end : Int,
  marker : Int,
  was_checked : Bool,
) -> Int where {
  proof_ensure: res => res == -1 || res == 32 || res == 120,
  proof_ensure: res => if item_start < 0 ||
    item_end > source.length() ||
    item_start >= item_end ||
    marker <= item_start ||
    marker >= item_end - 1 {
    res == -1
  } else if source[marker - 1] != 91 || source[marker + 1] != 93 {
    res == -1
  } else if was_checked {
    if source[marker] == 120 || source[marker] == 88 { res == 32 } else { res == -1 }
  } else if source[marker] == 32 {
    res == 120
  } else {
    res == -1
  },
} {
  if item_start < 0 || item_end > source.length() || item_start >= item_end {
    -1
  } else if marker <= item_start || marker >= item_end - 1 {
    -1
  } else if source[marker - 1] != 91 || source[marker + 1] != 93 {
    -1
  } else {
    let mark = source[marker]
    if was_checked {
      if mark == 88 || mark == 120 { 32 } else { -1 }
    } else if mark == 32 {
      120
    } else {
      -1
    }
  }
}
