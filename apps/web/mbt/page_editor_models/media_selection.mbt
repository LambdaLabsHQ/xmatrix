///| Pure marquee-drag media selection geometry.

///|
const MEDIA_SWEEP_MIN_BAND_PX : Double = 4.0

///|
pub(all) struct MediaDragNode {
  pos : Int
  endPos : Int
  left : Double
  top : Double
  right : Double
  bottom : Double
}

///|
pub(all) struct DragSweep {
  startX : Double
  startY : Double
  endX : Double
  endY : Double
}

///|
pub(all) struct SpanRange {
  from : Int
  to : Int
}

///|
pub fn rect_intersects_drag_sweep(
  left : Double,
  top : Double,
  right : Double,
  bottom : Double,
  startX : Double,
  startY : Double,
  endX : Double,
  endY : Double,
) -> Bool {
  if right <= left || bottom <= top {
    return false
  }
  let mut minX = pem_min_double(startX, endX)
  let mut maxX = pem_max_double(startX, endX)
  let mut minY = pem_min_double(startY, endY)
  let mut maxY = pem_max_double(startY, endY)
  if maxX - minX < MEDIA_SWEEP_MIN_BAND_PX {
    let midX = (minX + maxX) / 2.0
    minX = midX - MEDIA_SWEEP_MIN_BAND_PX / 2.0
    maxX = midX + MEDIA_SWEEP_MIN_BAND_PX / 2.0
  }
  if maxY - minY < MEDIA_SWEEP_MIN_BAND_PX {
    let midY = (minY + maxY) / 2.0
    minY = midY - MEDIA_SWEEP_MIN_BAND_PX / 2.0
    maxY = midY + MEDIA_SWEEP_MIN_BAND_PX / 2.0
  }
  left <= maxX && right >= minX && top <= maxY && bottom >= minY
}

///|
pub fn compute_media_drag_selection_span(
  anchorPos : Int?,
  focusPos : Int?,
  nodes : FixedArray[MediaDragNode],
  sweep : DragSweep,
) -> SpanRange? {
  let mut minPos = 2147483647
  let mut maxPos = -1
  let mut hitMedia = false
  for i = 0; i < nodes.length(); i = i + 1 {
    let media = nodes[i]
    if !rect_intersects_drag_sweep(
      media.left,
      media.top,
      media.right,
      media.bottom,
      sweep.startX,
      sweep.startY,
      sweep.endX,
      sweep.endY,
    ) {
      continue
    }
    hitMedia = true
    if media.pos < minPos {
      minPos = media.pos
    }
    if media.endPos > maxPos {
      maxPos = media.endPos
    }
  }
  if !hitMedia {
    return None
  }
  match (anchorPos, focusPos) {
    (Some(a), Some(f)) => {
      let lo = pem_min_int(a, f)
      let hi = pem_max_int(a, f)
      if lo < minPos {
        minPos = lo
      }
      if hi > maxPos {
        maxPos = hi
      }
    }
    _ => ()
  }
  if maxPos > minPos {
    Some({ from: minPos, to: maxPos })
  } else {
    None
  }
}
