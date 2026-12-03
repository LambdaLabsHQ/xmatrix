///|
/// Verified timeline reading-anchor scroll layout correction algebra (#2579).
///
/// Works in tenth-pixel integer units (`px * 10`) so Z3 proves exact bounds:
///   - No layout shift (`-5 < doc_top_delta_x10 < 5`, i.e. `|delta| < 0.5px`) => 0
///     (never fights momentum/user/scrollbar scrolling).
///   - Positive shift => correction in `[0, doc_top_delta_x10]` and `<= max(0, relative_drift_x10)`.
///   - Negative shift => correction in `[doc_top_delta_x10, 0]` and `>= min(0, relative_drift_x10)`.

///|
#export_name("scroll_bounded_layout_correction_x10")
pub fn scroll_bounded_layout_correction_x10(
  doc_top_delta_x10 : Int,
  relative_drift_x10 : Int,
) -> Int where {
  proof_ensure: res => if doc_top_delta_x10 > -5 && doc_top_delta_x10 < 5 {
    res == 0
  } else if doc_top_delta_x10 >= 5 {
    res >= 0 && res <= doc_top_delta_x10
  } else {
    res <= 0 && res >= doc_top_delta_x10
  },
} {
  if doc_top_delta_x10 > -5 && doc_top_delta_x10 < 5 {
    0
  } else if doc_top_delta_x10 > 0 {
    if relative_drift_x10 <= 0 {
      0
    } else if relative_drift_x10 < doc_top_delta_x10 {
      relative_drift_x10
    } else {
      doc_top_delta_x10
    }
  } else if relative_drift_x10 >= 0 {
    0
  } else if relative_drift_x10 > doc_top_delta_x10 {
    relative_drift_x10
  } else {
    doc_top_delta_x10
  }
}
