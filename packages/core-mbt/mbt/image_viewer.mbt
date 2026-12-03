// Formal Image Viewer gesture, zoom, swipe, dismiss, and burst-velocity algebra.
// Proved by Z3 via `moon prove` in exact scaled milli-units (px * 1000, scale * 1000).

///|
#export_name("iv_max_zoom_milli")
pub fn iv_max_zoom_milli(natural_scale_milli : Int64) -> Int64 where {
  proof_ensure: res => res >= 8000L && res >= natural_scale_milli,
} {
  if natural_scale_milli > 8000L {
    natural_scale_milli
  } else {
    8000L
  }
}

///|
#export_name("iv_double_tap_scale_milli")
pub fn iv_double_tap_scale_milli(
  current_scale_milli : Int64,
  natural_scale_milli : Int64,
) -> Int64 where {
  proof_ensure: res => if current_scale_milli > 1010L {
    res == 1000L
  } else {
    res >= 2000L && res <= 4000L
  },
} {
  if current_scale_milli > 1010L {
    1000L
  } else if natural_scale_milli < 2000L {
    2000L
  } else if natural_scale_milli > 4000L {
    4000L
  } else {
    natural_scale_milli
  }
}

///|
#export_name("iv_swipe_direction")
pub fn iv_swipe_direction(
  page_width_positive : Bool,
  shown_page : Int,
  projected_page : Int,
  vel_milli : Int64,
) -> Int where {
  proof_ensure: res => res >= -1 && res <= 1,
  proof_ensure: res => if !page_width_positive { res == 0 } else { true },
} {
  if !page_width_positive {
    0
  } else {
    let raw = if vel_milli >= 250L {
      shown_page + 1
    } else if vel_milli <= -250L {
      shown_page - 1
    } else {
      projected_page
    }
    let page = if raw < -1 {
      -1
    } else if raw > 1 {
      1
    } else {
      raw
    }
    if page == 0 {
      0
    } else if page < 0 {
      1
    } else {
      -1
    }
  }
}

///|
#export_name("iv_should_dismiss")
pub fn iv_should_dismiss(
  offset_milli : Int64,
  projected_milli : Int64,
  viewport_height_milli : Int64,
) -> Bool where {
  proof_require: viewport_height_milli >= 0L && viewport_height_milli <= 100000000L,
  proof_ensure: res => if offset_milli == 0L || viewport_height_milli == 0L { !res } else { true },
  proof_ensure: res => if offset_milli > 0L && projected_milli <= 0L { !res } else { true },
  proof_ensure: res => if offset_milli < 0L && projected_milli >= 0L { !res } else { true },
} {
  if viewport_height_milli <= 0L || offset_milli == 0L {
    false
  } else {
    let same_sign = (offset_milli > 0L && projected_milli > 0L) ||
      (offset_milli < 0L && projected_milli < 0L)
    if !same_sign {
      false
    } else {
      let abs_proj = if projected_milli >= 0L { projected_milli } else { -projected_milli }
      abs_proj * 100L > viewport_height_milli * 22L
    }
  }
}

///|
#export_name("iv_burst_velocity_milli")
pub fn iv_burst_velocity_milli(delta_milli : Int64) -> Int where {
  proof_ensure: res => res >= -8000 && res <= 8000,
  proof_ensure: res => if delta_milli > -10000L && delta_milli < 10000L { res == 0 } else { true },
  proof_ensure: res => if delta_milli >= 10000L { res == 8000 } else { true },
  proof_ensure: res => if delta_milli <= -10000L { res == -8000 } else { true },
} {
  if delta_milli >= 10000L {
    8000
  } else if delta_milli <= -10000L {
    -8000
  } else {
    0
  }
}
