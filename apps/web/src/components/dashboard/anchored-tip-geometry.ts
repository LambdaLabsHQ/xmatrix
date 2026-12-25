export interface AnchoredTipRect {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export interface AnchoredTipPoint {
  readonly x: number;
  readonly y: number;
}

const BRIDGE_PAD_PX = 2;

export function hasVisibleTipRect(rect: AnchoredTipRect): boolean {
  return rect.right > rect.left && rect.bottom > rect.top;
}

/**
 * Returns true when `point` lies inside the narrow corridor directly connecting
 * `anchor` and an interactive `tip` (above or below), allowing pointer movement
 * across the gap to wait out `lingerMs` while any departure elsewhere dismisses
 * immediately.
 */
export function isPointInTipBridge(
  point: AnchoredTipPoint,
  anchor: AnchoredTipRect,
  tip: AnchoredTipRect | null,
): boolean {
  if (!tip || !hasVisibleTipRect(anchor) || !hasVisibleTipRect(tip)) return false;
  const bridgeLeft = Math.min(anchor.left, tip.left) - BRIDGE_PAD_PX;
  const bridgeRight = Math.max(anchor.right, tip.right) + BRIDGE_PAD_PX;
  if (point.x < bridgeLeft || point.x > bridgeRight) return false;
  if (tip.top >= anchor.bottom) {
    return point.y >= anchor.bottom - BRIDGE_PAD_PX && point.y <= tip.top + BRIDGE_PAD_PX;
  }
  if (tip.bottom <= anchor.top) {
    return point.y >= tip.bottom - BRIDGE_PAD_PX && point.y <= anchor.top + BRIDGE_PAD_PX;
  }
  return false;
}
