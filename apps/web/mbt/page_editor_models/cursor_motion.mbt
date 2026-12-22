///| Pure FLIP motion planner for collaborative cursor transitions.

///|
pub(all) struct CursorGlidePlan {
  dx : Double
  dy : Double
  durationMs : Int
  easing : String
  fromOpacity : Double
}

///|
const CURSOR_GLIDE_MAX_AGE_MS : Double = 2000.0

///|
const CURSOR_GLIDE_MIN_DELTA_PX : Double = 2.0

///|
const CURSOR_GLIDE_SAME_LINE_MAX_DY_PX : Double = 4.0

///|
const CURSOR_GLIDE_SAME_LINE_MAX_DX_PX : Double = 160.0

///|
const CURSOR_GLIDE_SAME_LINE_MS : Int = 95

///|
const CURSOR_GLIDE_CROSS_BLOCK_MS : Int = 260

///|
const CURSOR_GLIDE_FAR_DISTANCE_PX : Double = 480.0

///|
const CURSOR_GLIDE_FAR_CLAMP_PX : Double = 140.0

///|
const CURSOR_GLIDE_EASING : String = "cubic-bezier(0.22, 1, 0.36, 1)"

///|
pub fn compute_cursor_glide(
  dx : Double,
  dy : Double,
  ageMs : Double,
  reducedMotion : Bool,
) -> CursorGlidePlan? {
  if reducedMotion {
    return None
  }
  if dx != dx || dy != dy || ageMs != ageMs {
    return None
  }
  if ageMs < 0.0 || ageMs > CURSOR_GLIDE_MAX_AGE_MS {
    return None
  }
  let dist = (dx * dx + dy * dy).sqrt()
  if dist < CURSOR_GLIDE_MIN_DELTA_PX {
    return None
  }
  if pem_abs_double(dy) < CURSOR_GLIDE_SAME_LINE_MAX_DY_PX &&
    pem_abs_double(dx) <= CURSOR_GLIDE_SAME_LINE_MAX_DX_PX {
    return Some({
      dx,
      dy,
      durationMs: CURSOR_GLIDE_SAME_LINE_MS,
      easing: CURSOR_GLIDE_EASING,
      fromOpacity: 1.0,
    })
  }
  if dist > CURSOR_GLIDE_FAR_DISTANCE_PX {
    let scale = CURSOR_GLIDE_FAR_CLAMP_PX / dist
    return Some({
      dx: dx * scale,
      dy: dy * scale,
      durationMs: CURSOR_GLIDE_CROSS_BLOCK_MS,
      easing: CURSOR_GLIDE_EASING,
      fromOpacity: 0.35,
    })
  }
  Some({
    dx,
    dy,
    durationMs: CURSOR_GLIDE_CROSS_BLOCK_MS,
    easing: CURSOR_GLIDE_EASING,
    fromOpacity: 1.0,
  })
}
