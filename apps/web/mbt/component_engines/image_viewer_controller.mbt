///| Pure gesture, motion-diff & transition state machine for `apps/web/src/components/dashboard/image-viewer-controller.ts`.

///|
pub fn ivc_plan_will_change(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let closed = ce_bool(m, "closed", false)
  let gesture = ce_str(m, "gestureKind", "idle")
  let image_active = ce_bool(m, "hasImage", false) && !closed && (
    gesture == "pinch" ||
    gesture == "pan" ||
    gesture == "dismiss" ||
    ce_bool(m, "hasSafariPinch", false) ||
    ce_bool(m, "imageChannelsMoving", false) ||
    ce_bool(m, "compositorHasImage", false)
  )
  let track_active = ce_bool(m, "hasTrack", false) && !closed && (
    gesture == "swipe" ||
    ce_bool(m, "trackChannelMoving", false) ||
    ce_bool(m, "compositorHasTrack", false)
  )
  let out : Map[String, Json] = Map([])
  out.set("imageActive", Json::boolean(image_active))
  out.set("trackActive", Json::boolean(track_active))
  Json::object(out).stringify()
}

///|
pub fn ivc_plan_spring_already_there(
  scale : Double,
  x : Double,
  y : Double,
  t_scale : Double,
  t_x : Double,
  t_y : Double,
  vs : Double,
  vx : Double,
  vy : Double,
  eps_scale : Double,
  eps_pos : Double,
) -> Bool {
  ce_abs(scale - t_scale) < eps_scale &&
  ce_abs(x - t_x) < eps_pos &&
  ce_abs(y - t_y) < eps_pos &&
  ce_abs(vs) < eps_scale / 50.0 &&
  ce_abs(vx) < eps_pos / 50.0 &&
  ce_abs(vy) < eps_pos / 50.0
}

///|
pub fn ivc_plan_render_diff(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let x = ce_num(m, "x", 0.0)
  let y = ce_num(m, "y", 0.0)
  let scale = ce_num(m, "scale", 1.0)
  let opacity = ce_num(m, "opacity", 1.0)
  let track_v = ce_num(m, "track", 0.0)
  let backdrop_v = ce_num(m, "backdrop", 0.0)
  let fade_out = ce_bool(m, "fadeOut", false)
  let heading = ce_num(m, "heading", 1.0)
  let zoomed_scale = ce_num(m, "zoomedScale", 1.02)
  let natural_scale = ce_num(m, "naturalScale", 1.0)

  let img_transform = "translate3d(" + x.to_string() + "px, " + y.to_string() + "px, 0) scale(" + scale.to_string() + ")"
  let img_opacity = if opacity >= 1.0 { "" } else { ce_clamp(opacity, 0.0, 1.0).to_string() }
  let backdrop_str = ce_clamp(backdrop_v, 0.0, 1.0).to_string()
  let track_transform = "translate3d(" + track_v.to_string() + "px, 0, 0)"
  let track_opacity = if fade_out { backdrop_str } else { "" }

  let zoomed = heading > zoomed_scale
  let safe_nat = if natural_scale > 0.0 { natural_scale } else { 1.0 }
  let percent = ((heading / safe_nat) * 100.0).round().to_int()
  let title = if zoomed { "Fit to screen" } else { "Actual size" }
  let aria = if zoomed {
    "Zoom " + percent.to_string() + "%, fit to screen"
  } else {
    "Zoom " + percent.to_string() + "%, actual size"
  }

  let out : Map[String, Json] = Map([])
  out.set("imageTransform", Json::string(img_transform))
  out.set("imageOpacity", Json::string(img_opacity))
  out.set("trackTransform", Json::string(track_transform))
  out.set("trackOpacity", Json::string(track_opacity))
  out.set("backdropOpacity", Json::string(backdrop_str))
  out.set("zoomed", Json::boolean(zoomed))
  out.set("percent", Json::number(percent.to_double()))
  out.set("zoomTitle", Json::string(title))
  out.set("zoomAria", Json::string(aria))
  out.set("zoomText", Json::string(percent.to_string() + "%"))
  Json::object(out).stringify()
}

///|
pub fn ivc_plan_open_transition(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let out : Map[String, Json] = Map([])
  if ce_bool(m, "reducedMotion", false) {
    out.set("mode", Json::string("reduced"))
    return Json::object(out).stringify()
  }
  let has_origin = ce_bool(m, "hasOrigin", false)
  let size_w = ce_num(m, "sizeWidth", 0.0)
  let size_h = ce_num(m, "sizeHeight", 0.0)
  let elapsed = ce_num(m, "elapsedMs", 0.0)
  if has_origin && elapsed < 600.0 && size_w > 0.0 && size_h > 0.0 {
    let orig_w = ce_num(m, "originWidth", 0.0)
    let orig_h = ce_num(m, "originHeight", 0.0)
    let from_scale = ce_num(m, "fromScale", 1.0)
    let aspect_delta = ce_abs(orig_w / size_w - orig_h / size_h)
    let start_opacity = if aspect_delta > 0.05 * from_scale { 0.01 } else { 1.0 }
    out.set("mode", Json::string("thumbnail"))
    out.set("startOpacity", Json::number(start_opacity))
    out.set("opacitySpring", Json::string(if start_opacity < 1.0 { "open_fade" } else { "none" }))
  } else {
    out.set("mode", Json::string("fade"))
    out.set("startScale", Json::number(0.94))
    out.set("startOpacity", Json::number(0.01))
    out.set("opacitySpring", Json::string("fade"))
  }
  out.set("fadeBackdrop", Json::boolean(ce_num(m, "backdropValue", 0.0) < 1.0))
  Json::object(out).stringify()
}

///|
pub fn ivc_plan_close_transition(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let out : Map[String, Json] = Map([])
  if ce_bool(m, "reducedMotion", false) {
    out.set("mode", Json::string("reduced"))
    return Json::object(out).stringify()
  }
  let has_origin = ce_bool(m, "hasOrigin", false)
  let vx = ce_num(m, "vx", 0.0)
  let vy = ce_num(m, "vy", 0.0)
  let cur_x = ce_num(m, "x", 0.0)
  let cur_y = ce_num(m, "y", 0.0)
  let cur_scale = ce_num(m, "scale", 1.0)
  let vp_h = ce_num(m, "viewportHeight", 0.0)
  if has_origin {
    out.set("mode", Json::string("thumbnail"))
    out.set("fadeOut", Json::boolean(false))
  } else {
    let sign_y = if vy > 0.0 { 1.0 } else if vy < 0.0 { -1.0 } else { 0.0 }
    let target_y = if vy != 0.0 { cur_y + sign_y * vp_h * 0.2 } else { cur_y }
    out.set("mode", Json::string("fade"))
    out.set("fadeOut", Json::boolean(true))
    out.set("targetX", Json::number(cur_x))
    out.set("targetY", Json::number(target_y))
    out.set("targetScale", Json::number(cur_scale * 0.92))
    out.set("vx", Json::number(vx))
    out.set("vy", Json::number(vy))
  }
  let track_val = ce_num(m, "trackValue", 0.0)
  let track_vel = ce_num(m, "trackVelocity", 0.0)
  out.set("animateTrack", Json::boolean(ce_abs(track_val) > 0.5 || ce_abs(track_vel) > 0.01))
  Json::object(out).stringify()
}

///|
pub fn ivc_plan_navigate(
  closing : Bool,
  count : Int,
  active_index : Int,
  direction : Int,
  has_pending : Bool,
  pending_elapsed_ms : Double,
) -> String {
  let out : Map[String, Json] = Map([])
  if closing {
    out.set("action", Json::string("ignore"))
    return Json::object(out).stringify()
  }
  if count < 2 {
    out.set("action", Json::string("nudge"))
    return Json::object(out).stringify()
  }
  if has_pending && pending_elapsed_ms < 500.0 {
    out.set("action", Json::string("ignore"))
    return Json::object(out).stringify()
  }
  let base_idx = if active_index < 0 { 0 } else { active_index }
  let next_idx = (base_idx + direction + count) % count
  out.set("action", Json::string("step"))
  out.set("nextIndex", Json::number(next_idx.to_double()))
  Json::object(out).stringify()
}

///|
pub fn ivc_plan_press_transition(
  dx : Double,
  dy : Double,
  pointer_type : String,
  scale : Double,
  zoomed_scale : Double,
) -> String {
  let thresh = if pointer_type == "mouse" { 4.0 } else { 10.0 }
  if (dx * dx + dy * dy).sqrt() < thresh {
    return "stay"
  }
  if scale > zoomed_scale {
    "pan"
  } else if ce_abs(dx) > ce_abs(dy) {
    "swipe"
  } else {
    "dismiss"
  }
}

///|
pub fn ivc_plan_dismiss_step(
  from_x : Double,
  from_y : Double,
  from_scale : Double,
  dx : Double,
  dy : Double,
  viewport_height : Double,
) -> String {
  let vh = ce_max(1.0, viewport_height)
  let progress = ce_min(1.0, ce_abs(dy) / vh)
  let out : Map[String, Json] = Map([])
  out.set("x", Json::number(from_x + dx))
  out.set("y", Json::number(from_y + dy))
  out.set("scale", Json::number(from_scale * (1.0 - 0.25 * progress)))
  out.set("backdrop", Json::number(1.0 - ce_min(1.0, progress * 2.2)))
  Json::object(out).stringify()
}

///|
pub fn ivc_plan_tap_action(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let press_time = ce_num(m, "pressTime", 0.0)
  let up_time = ce_num(m, "upTime", 0.0)
  let ptr_type = ce_str(m, "pointerType", "mouse")
  let on_image = ce_bool(m, "onImage", false)
  let zoomed = ce_bool(m, "zoomed", false)
  let out : Map[String, Json] = Map([])
  if up_time - press_time > 500.0 {
    out.set("action", Json::string("ignore"))
    out.set("saveLastTap", Json::boolean(false))
    return Json::object(out).stringify()
  }
  let has_prev = ce_bool(m, "hasPrevTap", false)
  let prev_type = ce_str(m, "prevPointerType", "")
  let prev_time = ce_num(m, "prevTime", 0.0)
  let dist = ce_num(m, "prevDistance", 9999.0)
  if ptr_type != "mouse" && has_prev && prev_type == ptr_type && press_time - prev_time < 300.0 && dist < 30.0 {
    out.set("action", Json::string("toggle_zoom"))
    out.set("clearLastTap", Json::boolean(true))
    out.set("saveLastTap", Json::boolean(false))
    return Json::object(out).stringify()
  }
  out.set("clearLastTap", Json::boolean(false))
  out.set("saveLastTap", Json::boolean(true))
  if ptr_type == "mouse" {
    if on_image {
      out.set("action", Json::string("toggle_zoom"))
    } else if zoomed {
      out.set("action", Json::string("reset_zoom"))
    } else {
      out.set("action", Json::string("close_now"))
    }
    return Json::object(out).stringify()
  }
  if !on_image {
    out.set("action", Json::string(if zoomed { "reset_zoom" } else { "close_now" }))
  } else if zoomed {
    out.set("action", Json::string("ignore"))
  } else {
    out.set("action", Json::string("close_delayed"))
  }
  Json::object(out).stringify()
}

///|
pub fn ivc_plan_wheel_action(input_json : String) -> String {
  let m = ce_parse_obj(input_json)
  let delta_mode = ce_int(m, "deltaMode", 0)
  let vp_h = ce_num(m, "viewportHeight", 0.0)
  let unit = if delta_mode == 1 { 16.0 } else if delta_mode == 2 { vp_h } else { 1.0 }
  let dx = ce_num(m, "deltaX", 0.0) * unit
  let dy = ce_num(m, "deltaY", 0.0) * unit
  let ctrl = ce_bool(m, "ctrlKey", false)
  let base_scale = ce_num(m, "baseScale", 1.0)
  let zoomed_scale = ce_num(m, "zoomedScale", 1.02)
  let out : Map[String, Json] = Map([])
  if !ctrl && ce_abs(dx) > ce_abs(dy) {
    if base_scale <= zoomed_scale {
      out.set("action", Json::string("ignore"))
    } else {
      out.set("action", Json::string("pan_x"))
      out.set("dx", Json::number(dx))
    }
    return Json::object(out).stringify()
  }
  if dy == 0.0 {
    out.set("action", Json::string("ignore"))
    return Json::object(out).stringify()
  }
  let smooth = ce_abs(dy) < 50.0
  let coef = if ctrl && smooth { 0.01 } else { 0.0025 }
  let exponent = -ce_clamp(dy, -120.0, 120.0) * coef
  out.set("action", Json::string("zoom"))
  out.set("exponent", Json::number(exponent))
  out.set("smooth", Json::boolean(smooth))
  Json::object(out).stringify()
}

///|
pub fn ivc_plan_key_down_action(key : String) -> String {
  if key == "Escape" {
    "close"
  } else if key == "ArrowLeft" {
    "prev"
  } else if key == "ArrowRight" {
    "next"
  } else if key == "+" || key == "=" {
    "zoom_in"
  } else if key == "-" || key == "_" {
    "zoom_out"
  } else if key == "0" {
    "reset"
  } else {
    "ignore"
  }
}
