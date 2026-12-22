///| Pure critically damped timeline send-rise motion and keyframe planning.

///|
const TIMELINE_SEND_RISE_MS : Double = 260.0

///|
const TIMELINE_SEND_RISE_RATE : Double = 0.026

///|
const TIMELINE_SEND_RISE_MIN_PX : Double = 24.0

///|
const TIMELINE_SEND_RISE_SETTLED_PX : Double = 0.05

///|
const TIMELINE_SEND_RISE_PIECE_MS : Double = 8.0

///|
const TIMELINE_SEND_RISE_LONGEST_MS : Double = 1200.0

///|
const TIMELINE_ENTRANCE_PIECES : Int = 16

///|
pub(all) struct RiseState {
  offset : Double
  velocity : Double
}

///|
pub(all) struct RiseWay {
  from : Double
  velocity : Double
  corners : FixedArray[Double]
  durationMs : Int
}

///|
pub(all) struct EntranceKeyframe {
  offset : Double
  opacity : Double
  transform : String
}

///|
fn timeline_bezier_at(a : Double, b : Double, u : Double) -> Double {
  3.0 * a * u * (1.0 - u) * (1.0 - u) +
  3.0 * b * u * u * (1.0 - u) +
  u * u * u
}

///|
pub fn timeline_entrance_progress(time : Double) -> Double {
  if time <= 0.0 {
    return 0.0
  }
  if time >= 1.0 {
    return 1.0
  }
  let x1 = 0.2
  let y1 = 0.8
  let x2 = 0.2
  let y2 = 1.0
  let mut low = 0.0
  let mut high = 1.0
  for step = 0; step < 24; step = step + 1 {
    let middle = (low + high) / 2.0
    if timeline_bezier_at(x1, x2, middle) < time {
      low = middle
    } else {
      high = middle
    }
  }
  timeline_bezier_at(y1, y2, (low + high) / 2.0)
}

///|
fn timeline_format_double(value : Double) -> String {
  value.to_string()
}

///|
pub fn timeline_entrance_keyframes(duration : Double) -> FixedArray[EntranceKeyframe] {
  let frames : Array[EntranceKeyframe] = []
  for piece = 0; piece <= TIMELINE_ENTRANCE_PIECES; piece = piece + 1 {
    let progress = timeline_entrance_progress(
      piece.to_double() / TIMELINE_ENTRANCE_PIECES.to_double(),
    )
    let opacity = pem_min_double(1.0, progress / 0.6)
    let transform = if piece == TIMELINE_ENTRANCE_PIECES {
      "none"
    } else {
      "translateY(" +
      timeline_format_double(TIMELINE_SEND_RISE_MIN_PX * (1.0 - progress)) +
      "px)"
    }
    frames.push({
      offset: (TIMELINE_SEND_RISE_MS * piece.to_double()) /
      TIMELINE_ENTRANCE_PIECES.to_double() /
      duration,
      opacity,
      transform,
    })
  }
  if duration > TIMELINE_SEND_RISE_MS {
    frames.push({ offset: 1.0, opacity: 1.0, transform: "none" })
  }
  FixedArray::from_array(frames)
}

///|
pub fn timeline_spring_at(
  from : Double,
  velocity : Double,
  elapsed : Double,
) -> RiseState {
  let carry = velocity + TIMELINE_SEND_RISE_RATE * from
  let decay = @math.exp(-TIMELINE_SEND_RISE_RATE * elapsed)
  {
    offset: (from + carry * elapsed) * decay,
    velocity: (velocity - TIMELINE_SEND_RISE_RATE * carry * elapsed) * decay,
  }
}

///|
fn timeline_sign(x : Double) -> Int {
  if x > 0.0 {
    1
  } else if x < 0.0 {
    -1
  } else {
    0
  }
}

///|
pub fn timeline_rise_way(from : Double, velocity : Double) -> RiseWay {
  let towards = (timeline_sign(velocity) == -timeline_sign(from) &&
    !(velocity == 0.0 && from != 0.0)) ||
    (velocity == 0.0 && from == 0.0)
  let speed = if !towards {
    0.0
  } else if pem_abs_double(velocity) > TIMELINE_SEND_RISE_RATE * pem_abs_double(from) {
    -TIMELINE_SEND_RISE_RATE * from
  } else {
    velocity
  }
  let corners : Array[Double] = [from]
  let mut elapsed = TIMELINE_SEND_RISE_PIECE_MS
  while elapsed < TIMELINE_SEND_RISE_LONGEST_MS {
    let at = timeline_spring_at(from, speed, elapsed)
    corners.push(at.offset)
    if pem_abs_double(at.offset) < TIMELINE_SEND_RISE_SETTLED_PX &&
      pem_abs_double(at.velocity) * TIMELINE_SEND_RISE_PIECE_MS <
      TIMELINE_SEND_RISE_SETTLED_PX {
      break
    }
    elapsed += TIMELINE_SEND_RISE_PIECE_MS
  }
  corners.push(0.0)
  {
    from,
    velocity: speed,
    corners: FixedArray::from_array(corners),
    durationMs: (corners.length() - 1) * TIMELINE_SEND_RISE_PIECE_MS.to_int(),
  }
}

///|
pub fn timeline_rise_way_lasting(
  way : RiseWay,
  duration : Double,
) -> RiseWay {
  let pieces = (duration / TIMELINE_SEND_RISE_PIECE_MS).ceil().to_int()
  let corners : Array[Double] = []
  for i = 0; i < way.corners.length(); i = i + 1 {
    corners.push(way.corners[i])
  }
  while corners.length() - 1 < pieces {
    corners.push(0.0)
  }
  {
    from: way.from,
    velocity: way.velocity,
    corners: FixedArray::from_array(corners),
    durationMs: (corners.length() - 1) * TIMELINE_SEND_RISE_PIECE_MS.to_int(),
  }
}

///|
pub fn timeline_rise_at(way : RiseWay, elapsed : Double) -> RiseState {
  if elapsed >= way.durationMs.to_double() {
    return { offset: 0.0, velocity: 0.0 }
  }
  if elapsed <= 0.0 {
    return { offset: way.from, velocity: way.velocity }
  }
  let position = elapsed / TIMELINE_SEND_RISE_PIECE_MS
  let piece = position.floor().to_int()
  let offset = way.corners[piece] +
    (way.corners[piece + 1] - way.corners[piece]) * (position - piece.to_double())
  {
    offset,
    velocity: timeline_spring_at(way.from, way.velocity, elapsed).velocity,
  }
}
