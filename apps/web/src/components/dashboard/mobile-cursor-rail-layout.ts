export const MOBILE_CURSOR_RAIL_MEDIA_QUERY = "(max-width: 767px)";
export const MOBILE_CURSOR_AVATAR_SIZE_PX = 28;
export const MOBILE_CURSOR_AVATAR_GAP_PX = 6;
export const MOBILE_CURSOR_RAIL_TOP_INSET_PX = 22;
export const MOBILE_CURSOR_RAIL_BOTTOM_INSET_PX = 22;
export const MOBILE_CURSOR_EAR_WIDTH_PX = 38;

export type MobileCursorRailDirection = "above" | "in" | "below";

export interface MobileCursorRailLayoutInput {
  readonly actorKey: string;
  readonly direction: MobileCursorRailDirection;
  readonly targetY: number;
  readonly priority: number;
}

export interface MobileCursorRailPlacement {
  readonly actorKey: string;
  readonly direction: MobileCursorRailDirection;
  readonly y: number;
  readonly targetY: number;
}

export interface MobileCursorRailLayoutOptions {
  readonly avatarSize?: number;
  readonly gap?: number;
  readonly topInset?: number;
  readonly bottomInset?: number;
}

const clamp = (value: number, min: number, max: number): number =>
  (max < min ? min : Math.max(min, Math.min(max, value)));

export function layoutMobileCursorRail(
  items: readonly MobileCursorRailLayoutInput[],
  viewportHeight: number,
  options?: MobileCursorRailLayoutOptions,
): readonly MobileCursorRailPlacement[] {
  if (items.length === 0 || !Number.isFinite(viewportHeight) || viewportHeight <= 0) return [];

  const step = Math.max(1, (options?.avatarSize ?? MOBILE_CURSOR_AVATAR_SIZE_PX) + (options?.gap ?? MOBILE_CURSOR_AVATAR_GAP_PX));
  const half = Math.floor(viewportHeight / 2);
  const floorY = Math.min(options?.topInset ?? MOBILE_CURSOR_RAIL_TOP_INSET_PX, half);
  const ceilY = Math.max(floorY, viewportHeight - Math.min(options?.bottomInset ?? MOBILE_CURSOR_RAIL_BOTTOM_INSET_PX, half));

  const byPriority = (a: MobileCursorRailLayoutInput, b: MobileCursorRailLayoutInput) =>
    b.priority - a.priority || a.actorKey.localeCompare(b.actorKey);
  const above = items.filter((i) => i.direction === "above").sort(byPriority);
  const below = items.filter((i) => i.direction === "below").sort(byPriority);
  const inView = items.filter((i) => i.direction === "in").sort((a, b) => a.targetY - b.targetY || byPriority(a, b));

  const placements: MobileCursorRailPlacement[] = [];
  let nextAboveY = floorY;
  for (const item of above) {
    const y = clamp(nextAboveY, floorY, ceilY);
    placements.push({ actorKey: item.actorKey, direction: "above", y, targetY: y });
    nextAboveY = y + step;
  }
  const belowPlacements: MobileCursorRailPlacement[] = [];
  let nextBelowY = ceilY;
  for (const item of below) {
    const y = clamp(nextBelowY, floorY, ceilY);
    belowPlacements.push({ actorKey: item.actorKey, direction: "below", y, targetY: y });
    nextBelowY = y - step;
  }
  if (inView.length > 0) {
    const minInViewY = above.length > 0 ? Math.min(ceilY, nextAboveY + 4) : floorY;
    const maxInViewY = below.length > 0 ? Math.max(minInViewY, nextBelowY - 4) : ceilY;
    const ys = inView.map((item) => clamp(item.targetY, minInViewY, maxInViewY));
    for (let i = 1; i < ys.length; i += 1) if (ys[i]! < ys[i - 1]! + step) ys[i] = ys[i - 1]! + step;
    const lastIdx = ys.length - 1;
    if (ys[lastIdx]! > maxInViewY) {
      ys[lastIdx] = maxInViewY;
      for (let i = lastIdx - 1; i >= 0; i -= 1) if (ys[i]! > ys[i + 1]! - step) ys[i] = ys[i + 1]! - step;
    }
    inView.forEach((item, i) => placements.push({
      actorKey: item.actorKey,
      direction: "in",
      y: Math.round(clamp(ys[i]!, minInViewY, maxInViewY)),
      targetY: item.targetY,
    }));
  }
  belowPlacements.reverse();
  placements.push(...belowPlacements);
  return placements;
}

export interface MobileRailAnchorPoint {
  readonly point: { readonly x: number; readonly y: number };
  readonly mobileAnchor: {
    readonly centerX: number;
    readonly centerY: number;
    readonly actorKey: string
  };
}

export function buildMobileRailAnchorPoint(
  rect: Pick<DOMRect, "left" | "top" | "width" | "height" | "bottom">,
  actorKey: string,
): MobileRailAnchorPoint {
  return {
    point: { x: rect.left, y: rect.bottom },
    mobileAnchor: { centerX: rect.left + rect.width / 2, centerY: rect.top + rect.height / 2, actorKey },
  };
}

export interface MobilePaperAnchorInput {
  readonly anchorCenterX: number;
  readonly anchorCenterY: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly popoverHeight: number;
  readonly leftInset?: number;
  readonly edgeInset?: number;
  readonly earWidth?: number;
  readonly avatarSize?: number;
}

export interface MobilePaperAnchorLayout {
  readonly placement: "below" | "above";
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly earLeft: number;
  readonly earTop: number;
  readonly earWidth: number;
  readonly earHeight: number;
}

export function computeMobilePaperAnchorLayout(input: MobilePaperAnchorInput): MobilePaperAnchorLayout {
  const leftInset = input.leftInset ?? 16;
  const edgeInset = input.edgeInset ?? 12;
  const earWidth = input.earWidth ?? MOBILE_CURSOR_EAR_WIDTH_PX;
  const avatarSize = input.avatarSize ?? MOBILE_CURSOR_AVATAR_SIZE_PX;
  const earPadding = Math.round((earWidth - avatarSize) / 2);
  const earRadius = Math.ceil(earWidth / 2);

  const rightEdge = clamp(Math.round(input.anchorCenterX + earWidth / 2), leftInset + 200, Math.max(leftInset + 200, input.viewportWidth - 4));
  const left = Math.min(leftInset, Math.max(4, rightEdge - 200));
  const width = Math.max(200, rightEdge - left);
  const earLeft = rightEdge - earWidth;

  const belowTop = Math.round(input.anchorCenterY + avatarSize / 2 + earPadding + 2);
  const aboveTop = Math.round(input.anchorCenterY - avatarSize / 2 - earPadding - 2 - input.popoverHeight);
  const placement: "below" | "above" = (belowTop + input.popoverHeight + edgeInset <= input.viewportHeight || aboveTop < edgeInset) ? "below" : "above";

  if (placement === "below") {
    const top = clamp(belowTop, edgeInset + earRadius, Math.max(edgeInset + earRadius, input.viewportHeight - input.popoverHeight - edgeInset));
    const earTop = Math.max(edgeInset, Math.round(input.anchorCenterY - earRadius));
    return {
      placement,
      left,
      top,
      width,
      earLeft,
      earTop,
      earWidth,
      earHeight: Math.max(earWidth, top - earTop + 2),
    };
  }
  const top = clamp(aboveTop, edgeInset, Math.max(edgeInset, input.viewportHeight - input.popoverHeight - edgeInset - earRadius));
  const earTop = top + input.popoverHeight - 2;
  const earBottom = Math.min(input.viewportHeight - edgeInset, Math.round(input.anchorCenterY + earRadius));
  return {
    placement,
    left,
    top,
    width,
    earLeft,
    earTop,
    earWidth,
    earHeight: Math.max(earWidth, earBottom - earTop),
  };
}
