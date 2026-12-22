///| Geometry, rubberband resistance, velocity estimation, damped-spring physics,
/// coasting deceleration, and compositor keyframe sampling for `@xmatrix/web`'s
/// attachment image viewer.

///|
pub(all) struct MbtPoint {
  x : Double
  y : Double
}

///|
pub(all) struct MbtViewTransform {
  scale : Double
  x : Double
  y : Double
}

///|
pub(all) struct MbtMotion {
  value : Double
  velocity : Double
}

///|
pub(all) struct MbtMotionSample {
  x : Double
  y : Double
  time : Double
}

///|
pub(all) struct MbtReleaseVelocityPlan {
  isBurst : Bool
  dx : Double
  dy : Double
  vx : Double
  vy : Double
}

///|
pub(all) struct MbtChannelStepResult {
  active : Bool
  mode : String
  value : Double
  velocity : Double
  target : Double
}

///|
pub(all) struct MbtSpringTrackInput {
  fromValue : Double
  fromVelocity : Double
  target : Double
  response : Double
  damping : Double
  epsilon : Double
}

///|
pub(all) struct MbtImageKeyframe {
  transform : String
  hasOpacity : Bool
  opacity : Double
}

///|
let max_release_speed : Double = 8.0

///|
let coast_deceleration : Double = 0.997

///|
fn normalize_zero(v : Double) -> Double {
  if v == 0.0 { 0.0 } else { v }
}

///|
#export_name("ivmClamp")
pub fn ivm_clamp(value : Double, min_v : Double, max_v : Double) -> Double {
  let lo = if value < min_v { min_v } else { value }
  if lo > max_v { max_v } else { lo }
}

///|
#export_name("ivmPanLimits")
pub fn ivm_pan_limits(
  image_w : Double,
  image_h : Double,
  vp_w : Double,
  vp_h : Double,
  scale : Double,
) -> MbtPoint {
  let lx = (image_w * scale - vp_w) / 2.0
  let ly = (image_h * scale - vp_h) / 2.0
  { x: if lx > 0.0 { lx } else { 0.0 }, y: if ly > 0.0 { ly } else { 0.0 } }
}

///|
#export_name("ivmPinchView")
pub fn ivm_pinch_view(
  start_scale : Double,
  start_x : Double,
  start_y : Double,
  start_anchor_x : Double,
  start_anchor_y : Double,
  anchor_x : Double,
  anchor_y : Double,
  scale : Double,
) -> MbtViewTransform {
  let ratio = scale / start_scale
  {
    scale,
    x: anchor_x - (start_anchor_x - start_x) * ratio,
    y: anchor_y - (start_anchor_y - start_y) * ratio,
  }
}

///|
#export_name("ivmSettleView")
pub fn ivm_settle_view(
  view_scale : Double,
  view_x : Double,
  view_y : Double,
  image_w : Double,
  image_h : Double,
  vp_w : Double,
  vp_h : Double,
  max_scale : Double,
  anchor_x : Double,
  anchor_y : Double,
) -> MbtViewTransform {
  let scale = ivm_clamp(view_scale, 1.0, max_scale)
  let (zx, zy) = if scale == view_scale {
    (view_x, view_y)
  } else {
    let zoomed = ivm_pinch_view(
      view_scale,
      view_x,
      view_y,
      anchor_x,
      anchor_y,
      anchor_x,
      anchor_y,
      scale,
    )
    (zoomed.x, zoomed.y)
  }
  let limits = ivm_pan_limits(image_w, image_h, vp_w, vp_h, scale)
  {
    scale,
    x: normalize_zero(ivm_clamp(zx, -limits.x, limits.x)),
    y: normalize_zero(ivm_clamp(zy, -limits.y, limits.y)),
  }
}

///|
#export_name("ivmRubberband")
pub fn ivm_rubberband(overshoot : Double, dimension : Double, constant : Double) -> Double {
  if dimension <= 0.0 {
    return 0.0
  }
  (overshoot * dimension * constant) / (dimension + constant * overshoot.abs())
}

///|
#export_name("ivmResist")
pub fn ivm_resist(value : Double, min_v : Double, max_v : Double, dimension : Double) -> Double {
  if value < min_v {
    min_v - ivm_rubberband(min_v - value, dimension, 0.55)
  } else if value > max_v {
    max_v + ivm_rubberband(value - max_v, dimension, 0.55)
  } else {
    value
  }
}

///|
#export_name("ivmElasticView")
pub fn ivm_elastic_view(
  view_scale : Double,
  view_x : Double,
  view_y : Double,
  image_w : Double,
  image_h : Double,
  vp_w : Double,
  vp_h : Double,
) -> MbtViewTransform {
  let limits = ivm_pan_limits(image_w, image_h, vp_w, vp_h, view_scale)
  {
    scale: view_scale,
    x: ivm_resist(view_x, -limits.x, limits.x, vp_w),
    y: ivm_resist(view_y, -limits.y, limits.y, vp_h),
  }
}

///|
#export_name("ivmElasticScale")
pub fn ivm_elastic_scale(scale : Double, max_scale : Double) -> Double {
  if scale < 1.0 {
    1.0 - ivm_rubberband(1.0 - scale, 1.0, 0.55)
  } else if scale > max_scale {
    max_scale + ivm_rubberband(scale - max_scale, max_scale, 0.55)
  } else {
    scale
  }
}

///|
#export_name("ivmThumbnailView")
pub fn ivm_thumbnail_view(
  thumb_x : Double,
  thumb_y : Double,
  thumb_w : Double,
  thumb_h : Double,
  image_w : Double,
  image_h : Double,
) -> MbtViewTransform {
  if image_w <= 0.0 || image_h <= 0.0 {
    return { scale: 1.0, x: 0.0, y: 0.0 }
  }
  let sx = thumb_w / image_w
  let sy = thumb_h / image_h
  let scale = if sx < sy { sx } else { sy }
  { scale, x: thumb_x, y: thumb_y }
}

///|
#export_name("ivmReleaseVelocityPlan")
pub fn ivm_release_velocity_plan(
  samples : FixedArray[MbtMotionSample],
  window_ms : Double,
) -> MbtReleaseVelocityPlan {
  let len = samples.length()
  if len == 0 {
    return { isBurst: false, dx: 0.0, dy: 0.0, vx: 0.0, vy: 0.0 }
  }
  let last = samples[len - 1]
  let mut first = last
  let mut idx = len - 2
  while idx >= 0 && last.time - samples[idx].time <= window_ms {
    first = samples[idx]
    idx -= 1
  }
  let elapsed = last.time - first.time
  let dx = last.x - first.x
  let dy = last.y - first.y
  if elapsed <= 0.0 {
    return { isBurst: true, dx, dy, vx: 0.0, vy: 0.0 }
  }
  {
    isBurst: false,
    dx,
    dy,
    vx: ivm_clamp(dx / elapsed, -max_release_speed, max_release_speed),
    vy: ivm_clamp(dy / elapsed, -max_release_speed, max_release_speed),
  }
}

///|
#export_name("ivmProject")
pub fn ivm_project(velocity : Double, deceleration_rate : Double) -> Double {
  (velocity * deceleration_rate) / (1.0 - deceleration_rate)
}

///|
#export_name("ivmStepSpring")
pub fn ivm_step_spring(
  value : Double,
  velocity : Double,
  target : Double,
  dt : Double,
  response : Double,
  damping : Double,
) -> MbtMotion {
  let omega = 2.0 * @math.PI / response
  let offset = value - target
  if damping >= 1.0 {
    let decay = @math.exp(-omega * dt)
    let growth = velocity + omega * offset
    return {
      value: target + (offset + growth * dt) * decay,
      velocity: (velocity - omega * growth * dt) * decay,
    }
  }
  let damped = omega * (1.0 - damping * damping).sqrt()
  let decay = @math.exp(-damping * omega * dt)
  let cos_v = @math.cos(damped * dt)
  let sin_v = @math.sin(damped * dt)
  {
    value: target +
    decay * (offset * cos_v + ((velocity + damping * omega * offset) / damped) * sin_v),
    velocity: decay *
    (
      velocity * cos_v -
      ((offset * omega * omega + damping * omega * velocity) / damped) * sin_v
    ),
  }
}

///|
#export_name("ivmStepCoast")
pub fn ivm_step_coast(
  value : Double,
  velocity : Double,
  min_v : Double,
  max_v : Double,
  dt : Double,
  response : Double,
  damping : Double,
) -> MbtMotion {
  if value < min_v || value > max_v {
    let target = if value < min_v { min_v } else { max_v }
    return ivm_step_spring(value, velocity, target, dt, response, damping)
  }
  let decay = @math.pow(coast_deceleration, dt)
  {
    value: value + (velocity * (decay - 1.0)) / @math.ln(coast_deceleration),
    velocity: velocity * decay,
  }
}

///|
#export_name("ivmLandingVelocity")
pub fn ivm_landing_velocity(
  value : Double,
  target : Double,
  velocity : Double,
  response : Double,
) -> Double {
  let limit = (2.0 * @math.PI / response) * (value - target).abs()
  ivm_clamp(velocity, -limit, limit)
}

///|
#export_name("ivmAdvanceChannel")
pub fn ivm_advance_channel(
  value : Double,
  velocity : Double,
  mode : String,
  target : Double,
  min_v : Double,
  max_v : Double,
  response : Double,
  damping : Double,
  epsilon : Double,
  dt : Double,
) -> MbtChannelStepResult {
  if mode == "rest" {
    return { active: false, mode: "rest", value, velocity, target }
  }
  let next = if mode == "spring" {
    ivm_step_spring(value, velocity, target, dt, response, damping)
  } else {
    ivm_step_coast(value, velocity, min_v, max_v, dt, response, damping)
  }
  let dest = if mode == "spring" { target } else { ivm_clamp(next.value, min_v, max_v) }
  if (next.value - dest).abs() < epsilon && next.velocity.abs() < epsilon / 50.0 {
    return { active: false, mode: "rest", value: dest, velocity: 0.0, target: dest }
  }
  { active: true, mode, value: next.value, velocity: next.velocity, target }
}

///|
#export_name("ivmEvaluateSpring")
pub fn ivm_evaluate_spring(
  from_value : Double,
  from_velocity : Double,
  target : Double,
  elapsed : Double,
  response : Double,
  damping : Double,
) -> MbtMotion {
  if elapsed <= 0.0 {
    { value: from_value, velocity: from_velocity }
  } else {
    ivm_step_spring(from_value, from_velocity, target, elapsed, response, damping)
  }
}

///|
#export_name("ivmSpringDurationMs")
pub fn ivm_spring_duration_ms(
  tracks : FixedArray[MbtSpringTrackInput],
  max_ms : Double,
) -> Double {
  let mut duration = 0.0
  let len = tracks.length()
  for i = 0; i < len; i = i + 1 {
    let tr = tracks[i]
    let mut val = tr.fromValue
    let mut vel = tr.fromVelocity
    let mut elapsed = 0.0
    while elapsed < max_ms {
      let step = ivm_advance_channel(
        val,
        vel,
        "spring",
        tr.target,
        @double.neg_infinity,
        @double.infinity,
        tr.response,
        tr.damping,
        tr.epsilon,
        8.0,
      )
      val = step.value
      vel = step.velocity
      if !step.active {
        break
      }
      elapsed += 8.0
    }
    if elapsed > duration {
      duration = elapsed
    }
  }
  if duration > 120.0 { duration } else { 120.0 }
}

///|
fn eval_track_at(track : MbtSpringTrackInput, t : Double, is_last : Bool) -> Double {
  if is_last {
    track.target
  } else {
    ivm_evaluate_spring(
      track.fromValue,
      track.fromVelocity,
      track.target,
      t,
      track.response,
      track.damping,
    ).value
  }
}

///|
#export_name("ivmSampleImageKeyframes")
pub fn ivm_sample_image_keyframes(
  x_track : MbtSpringTrackInput,
  y_track : MbtSpringTrackInput,
  scale_track : MbtSpringTrackInput,
  has_opacity : Bool,
  opacity_track : MbtSpringTrackInput,
  duration : Double,
  samples : Int,
) -> FixedArray[MbtImageKeyframe] {
  let count = samples + 1
  FixedArray::makei(count, fn(i) {
    let is_last = i == samples
    let t = duration * i.to_double() / samples.to_double()
    let x = eval_track_at(x_track, t, is_last)
    let y = eval_track_at(y_track, t, is_last)
    let sc = eval_track_at(scale_track, t, is_last)
    let transform = "translate3d(" +
      x.to_string() +
      "px, " +
      y.to_string() +
      "px, 0) scale(" +
      sc.to_string() +
      ")"
    let opacity = if has_opacity {
      ivm_clamp(eval_track_at(opacity_track, t, is_last), 0.0, 1.0)
    } else {
      0.0
    }
    { transform, hasOpacity: has_opacity, opacity }
  })
}

///|
#export_name("ivmSampleOpacityKeyframes")
pub fn ivm_sample_opacity_keyframes(
  track : MbtSpringTrackInput,
  duration : Double,
  samples : Int,
) -> FixedArray[Double] {
  let count = samples + 1
  FixedArray::makei(count, fn(i) {
    let is_last = i == samples
    let t = duration * i.to_double() / samples.to_double()
    ivm_clamp(eval_track_at(track, t, is_last), 0.0, 1.0)
  })
}
