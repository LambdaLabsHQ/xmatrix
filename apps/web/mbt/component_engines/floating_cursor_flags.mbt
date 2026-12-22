///| Pure layout & geometry engine for `apps/web/src/components/pages/floating-cursor-flags.ts`.

///|
fn fcf_row_flag_limit(avail_width : Int, count : Int, gap : Int) -> Int {
  let avail = if avail_width < 0 { 0 } else { avail_width }
  if count <= 0 {
    return 0
  }
  let g = if gap < 0 { 0 } else { gap }
  let total_gap = g * (count - 1)
  if total_gap >= avail {
    0
  } else {
    (avail - total_gap) / count
  }
}

///|
pub fn fcf_parse_pixel_limit(raw : String) -> Double {
  match ce_parse_double_prefix(raw) {
    Some(v) => if v >= 0.0 && v == v { v } else { -1.0 }
    None => -1.0
  }
}

///|
fn fcf_compute_limits_internal(
  widths : Array[Double],
  has_prev : Array[Bool],
  prev_limits : Array[Double],
  avail_width : Double,
  gap : Double,
) -> Array[Double] {
  let count = widths.length()
  if count == 0 {
    return []
  }
  let avail_i = ce_max(0.0, avail_width.floor()).to_int()
  let gap_i = ce_max(0.0, gap.floor()).to_int()
  let base_limit = fcf_row_flag_limit(avail_i, count, gap_i)
  if count == 1 {
    return [base_limit.to_double()]
  }
  let demands : Array[Int] = []
  let order : Array[Int] = []
  for i = 0; i < count; i = i + 1 {
    let measured = ce_max(0.0, widths[i]).ceil().to_int()
    let clamped = has_prev[i] && measured.to_double() >= prev_limits[i] - 1.0
    demands.push(if clamped { avail_i } else { measured })
    order.push(i)
  }
  // Insertion sort by (demand asc, index asc)
  for i = 1; i < count; i = i + 1 {
    let key = order[i]
    let kd = demands[key]
    let mut j = i - 1
    while j >= 0 && (demands[order[j]] > kd || (demands[order[j]] == kd && order[j] > key)) {
      order[j + 1] = order[j]
      j -= 1
    }
    order[j + 1] = key
  }
  let limits : Array[Double] = Array::make(count, base_limit.to_double())
  let mut remaining_width = avail_i
  let mut remaining_count = count
  for idx in order {
    let share = fcf_row_flag_limit(remaining_width, remaining_count, gap_i)
    let demand = demands[idx]
    if demand <= share {
      let chosen = if base_limit >= share { base_limit } else { share }
      limits[idx] = chosen.to_double()
      remaining_width = if remaining_width - demand - gap_i > 0 { remaining_width - demand - gap_i } else { 0 }
    } else {
      limits[idx] = share.to_double()
      remaining_width = if remaining_width - share - gap_i > 0 { remaining_width - share - gap_i } else { 0 }
    }
    remaining_count -= 1
  }
  limits
}

///|
pub fn fcf_compute_flag_limits(
  widths : FixedArray[Double],
  has_prev : FixedArray[Bool],
  prev_limits : FixedArray[Double],
  avail_width : Double,
  gap : Double,
) -> FixedArray[Double] {
  let w : Array[Double] = []
  let hp : Array[Bool] = []
  let pl : Array[Double] = []
  for i = 0; i < widths.length(); i = i + 1 {
    w.push(widths[i])
    hp.push(has_prev[i])
    pl.push(prev_limits[i])
  }
  let res = fcf_compute_limits_internal(w, hp, pl, avail_width, gap)
  FixedArray::makei(res.length(), fn(i) { res[i] })
}

///|
fn fcf_desktop_margin_mode_obj(row_right : Double, outer_right : Double, gap : Double) -> Map[String, Json] {
  let margin_left = row_right + gap
  let avail = ce_max(0.0, (outer_right - margin_left).floor())
  let out : Map[String, Json] = Map([])
  if avail >= 72.0 {
    out.set("mode", Json::string("label"))
    out.set("limit", Json::number(avail))
    out.set("left", Json::number(margin_left))
  } else {
    let left = if avail >= 24.0 {
      margin_left
    } else {
      ce_max(row_right, (outer_right - 24.0).floor())
    }
    out.set("mode", Json::string("avatar"))
    out.set("limit", Json::number(24.0))
    out.set("left", Json::number(left))
  }
  out
}

///|
pub fn fcf_resolve_desktop_margin_mode(row_right : Double, outer_right : Double, gap : Double) -> String {
  Json::object(fcf_desktop_margin_mode_obj(row_right, outer_right, gap)).stringify()
}

///|
fn fcf_mobile_inline_avail_right(
  row_right : Double,
  outer_right : Double,
  is_card_or_scroll : Bool,
  reserve_rail : Bool,
  has_max_clamp : Bool,
  max_clamp : Double,
) -> Double {
  let mut avail_right = if is_card_or_scroll {
    row_right
  } else if reserve_rail {
    ce_min(row_right, outer_right - 38.0)
  } else {
    outer_right
  }
  if has_max_clamp {
    avail_right = ce_min(avail_right, max_clamp)
  }
  avail_right
}

///|
pub fn fcf_decide_mobile_inline_row(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let start = ce_num(m, "start", 0.0)
  let row_right = ce_num(m, "rowRight", 0.0)
  let outer_right = ce_num(m, "outerRight", 0.0)
  let flag_count = ce_int(m, "flagCount", 0)
  let is_card = ce_bool(m, "isCardOrScroll", false)
  let reserve_rail = ce_bool(m, "reserveRail", false)
  let max_clamp = ce_opt_num(m, "maxRightClamp")
  let gap = ce_num(m, "gap", 6.0)
  let avail_right = match max_clamp {
    Some(mc) => fcf_mobile_inline_avail_right(row_right, outer_right, is_card, reserve_rail, true, mc)
    None => fcf_mobile_inline_avail_right(row_right, outer_right, is_card, reserve_rail, false, 0.0)
  }
  let width = ce_max(0.0, avail_right - start)
  let limit = fcf_row_flag_limit(width.floor().to_int(), flag_count, gap.floor().to_int())
  let inline = flag_count > 0 && limit >= 72
  let out : Map[String, Json] = Map([])
  out.set("inline", Json::boolean(inline))
  out.set("availRight", Json::number(avail_right))
  out.set("width", Json::number(width))
  Json::object(out).stringify()
}

///|
/// Full layout planner for `observeFloatingCursorFlags`:
/// Clusters measured flags into rows by `(clipId, |y0 - y| < 4)` and computes either
/// mobile two-pass inline/fallback placements or desktop inline/card/margin placements.
pub fn fcf_plan_layout(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let is_mobile = ce_bool(m, "isMobileRail", false)
  let outer_right = ce_num(m, "outerRight", 0.0)
  let gap = ce_num(m, "gap", 6.0)
  let gap_i = ce_max(0.0, gap.floor()).to_int()
  let has_sug = ce_bool(m, "hasSuggestion", false)
  let sug_top = ce_num(m, "suggestionTop", 0.0)
  let sug_bottom = ce_num(m, "suggestionBottom", 0.0)
  let sug_left = ce_num(m, "suggestionLeft", 0.0)
  let flags_raw = ce_arr(m, "flags")

  // Cluster into rows
  let row_clip : Array[Int] = []
  let row_left : Array[Double] = []
  let row_width : Array[Double] = []
  let row_is_card : Array[Bool] = []
  let row_is_strip : Array[Bool] = []
  let row_y0 : Array[Double] = []
  let row_h0 : Array[Double] = []
  let row_indices : Array[Array[Int]] = []

  let f_x : Array[Double] = []
  let f_y : Array[Double] = []
  let f_h : Array[Double] = []
  let f_w : Array[Double] = []
  let f_ltr : Array[Double] = []
  let f_placement : Array[String] = []
  let f_in_strip : Array[Bool] = []

  for i = 0; i < flags_raw.length(); i = i + 1 {
    let fm = match flags_raw[i] {
      Object(o) => o
      _ => continue
    }
    let clip_id = ce_int(fm, "clipId", -1)
    let x = ce_num(fm, "x", 0.0)
    let y = ce_num(fm, "y", 0.0)
    let h = ce_num(fm, "height", 0.0)
    let w = ce_num(fm, "width", 0.0)
    let ltr = ce_num(fm, "lineTextRight", x)
    let pl = ce_str(fm, "linePlacement", "mid-line")
    let r_left = ce_num(fm, "rowLeft", 0.0)
    let r_width = ce_num(fm, "rowWidth", 0.0)
    let is_card = ce_bool(fm, "isCardOrScroll", false)
    let is_strip = ce_bool(fm, "isStrip", false)
    let in_strip = ce_bool(fm, "inStrip", false)
    f_x.push(x)
    f_y.push(y)
    f_h.push(h)
    f_w.push(w)
    f_ltr.push(ltr)
    f_placement.push(pl)
    f_in_strip.push(in_strip)

    let mut matched_row = -1
    for r = 0; r < row_clip.length(); r = r + 1 {
      if row_clip[r] == clip_id && ce_abs(row_y0[r] - y) < 4.0 {
        matched_row = r
        break
      }
    }
    if matched_row >= 0 {
      row_indices[matched_row].push(i)
    } else if r_width > 0.0 {
      row_clip.push(clip_id)
      row_left.push(r_left)
      row_width.push(r_width)
      row_is_card.push(is_card)
      row_is_strip.push(is_strip)
      row_y0.push(y)
      row_h0.push(h)
      row_indices.push([i])
    }
  }

  let place_rows : Array[Json] = []
  let fallback_flags : Array[Int] = []
  let margin_flags : Array[Json] = []

  if is_mobile {
    let fallback_ys : Array[Double] = []
    let cand_rows : Array[Int] = []
    let cand_start : Array[Double] = []
    let cand_ycenter : Array[Double] = []
    let cand_has_clamp : Array[Bool] = []
    let cand_clamp : Array[Double] = []

    for r = 0; r < row_indices.length(); r = r + 1 {
      let idxs = row_indices[r]
      let r_right = row_left[r] + row_width[r]
      let mut start = row_left[r]
      for fi in idxs {
        start = ce_max(start, ce_max(f_x[fi] + 6.5, f_ltr[fi] + gap))
      }
      start = start.ceil()
      let y_center = row_y0[r] + row_h0[r] / 2.0
      let overlaps_sug = has_sug && y_center >= sug_top - 14.0 && y_center <= sug_bottom + 14.0
      let avail_r = fcf_mobile_inline_avail_right(
        r_right,
        outer_right,
        row_is_card[r],
        false,
        overlaps_sug,
        sug_left,
      )
      let width = ce_max(0.0, avail_r - start)
      let lim = fcf_row_flag_limit(width.floor().to_int(), idxs.length(), gap_i)
      if !(idxs.length() > 0 && lim >= 72) {
        for fi in idxs {
          fallback_flags.push(fi)
          fallback_ys.push(f_y[fi] + f_h[fi] / 2.0)
        }
      } else {
        cand_rows.push(r)
        cand_start.push(start)
        cand_ycenter.push(y_center)
        cand_has_clamp.push(overlaps_sug)
        cand_clamp.push(sug_left)
      }
    }

    for ci = 0; ci < cand_rows.length(); ci = ci + 1 {
      let r = cand_rows[ci]
      let idxs = row_indices[r]
      let yc = cand_ycenter[ci]
      let mut near_fb = false
      for fy in fallback_ys {
        if ce_abs(fy - yc) < 32.0 {
          near_fb = true
          break
        }
      }
      let r_right = row_left[r] + row_width[r]
      let avail_r = fcf_mobile_inline_avail_right(
        r_right,
        outer_right,
        row_is_card[r],
        near_fb,
        cand_has_clamp[ci],
        cand_clamp[ci],
      )
      let width = ce_max(0.0, avail_r - cand_start[ci])
      let lim = fcf_row_flag_limit(width.floor().to_int(), idxs.length(), gap_i)
      if idxs.length() > 0 && lim >= 72 {
        let po : Map[String, Json] = Map([])
        po.set("flagIndices", ce_json_int_arr(idxs))
        po.set("left", Json::number(cand_start[ci]))
        po.set("width", Json::number(avail_r - cand_start[ci]))
        po.set("topOffsetPx", Json::number((row_h0[r] / 2.0).round()))
        place_rows.push(Json::object(po))
      } else {
        for fi in idxs {
          fallback_flags.push(fi)
        }
      }
    }
  } else {
    for r = 0; r < row_indices.length(); r = r + 1 {
      let idxs = row_indices[r]
      let r_left = row_left[r]
      let r_width = row_width[r]
      let r_right = r_left + r_width
      if row_is_card[r] {
        let mut all_in_strip = row_is_strip[r]
        if !all_in_strip {
          all_in_strip = true
          for fi in idxs {
            if !f_in_strip[fi] {
              all_in_strip = false
              break
            }
          }
        }
        let mut start = r_left
        if all_in_strip {
          for fi in idxs {
            start = ce_max(start, f_x[fi] + 6.5)
          }
          start = start.ceil()
        }
        let po : Map[String, Json] = Map([])
        po.set("flagIndices", ce_json_int_arr(idxs))
        po.set("left", Json::number(start))
        po.set("width", Json::number(ce_max(0.0, r_right - start)))
        place_rows.push(Json::object(po))
        continue
      }
      let mut all_single = true
      for fi in idxs {
        if f_placement[fi] != "single-line-end" {
          all_single = false
          break
        }
      }
      if all_single {
        let mut start = r_left
        for fi in idxs {
          start = ce_max(start, f_x[fi] + 6.5)
        }
        start = start.ceil()
        let avail_w = ce_max(0.0, r_right - start)
        if fcf_row_flag_limit(avail_w.floor().to_int(), idxs.length(), gap_i) >= 88 {
          let po : Map[String, Json] = Map([])
          po.set("flagIndices", ce_json_int_arr(idxs))
          po.set("left", Json::number(start))
          po.set("width", Json::number(r_right - start))
          place_rows.push(Json::object(po))
          continue
        }
      }
      let mut clear_left = r_left
      for fi in idxs {
        clear_left = ce_max(clear_left, ce_max(f_x[fi] + 6.5, f_ltr[fi] + gap))
      }
      clear_left = clear_left.ceil()
      let free_right = ce_max(0.0, outer_right - clear_left)
      if clear_left < r_right && fcf_row_flag_limit(free_right.floor().to_int(), idxs.length(), gap_i) >= 72 {
        let po : Map[String, Json] = Map([])
        po.set("flagIndices", ce_json_int_arr(idxs))
        po.set("left", Json::number(clear_left))
        po.set("width", Json::number(free_right))
        po.set("topOffsetPx", Json::number((row_h0[r] / 2.0).round()))
        place_rows.push(Json::object(po))
      } else {
        for fi in idxs {
          let mo : Map[String, Json] = Map([])
          mo.set("flagIndex", Json::number(fi.to_double()))
          mo.set("right", Json::number(r_right))
          margin_flags.push(Json::object(mo))
        }
      }
    }
  }

  let out : Map[String, Json] = Map([])
  out.set("placeRows", Json::array(place_rows))
  out.set("fallbackFlags", ce_json_int_arr(fallback_flags))
  out.set("marginFlags", Json::array(margin_flags))
  Json::object(out).stringify()
}
