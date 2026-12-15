/**
 * Pure functional layout algebra for the mobile right-edge collaborative cursor
 * avatar column (`MobileCursorRail`) and the seamless paper-ear anchor connecting
 * a tapped right-rail avatar to `CursorInstancePopover` (`PaperPopover`).
 *
 * Design invariants (Daniel 2026-12-15):
 * - In mobile prose (`<= 767px`), only the pure vertical caret bar renders inline.
 * - Collaborator avatars occupy a single fixed-X column along the right edge of the
 *   article; each avatar's Y tracks its caret line smoothly while X stays constant.
 * - Same-line / nearby avatars resolve collisions strictly along Y (never horizontally).
 * - Offscreen collaborators pin at the top (`above`) or bottom (`below`) of the same
 *   right column with directional chevrons, eliminating separate top/bottom edge rails.
 * - Tapping an in-view avatar unfolds the existing flat `PaperPopover` directly from
 *   a seamless warm-paper ear wrapping the tapped avatar (zero border, zero shadow).
 */

export const MOBILE_CURSOR_RAIL_MEDIA_QUERY = "(max-width: 767px)";
export const MOBILE_CURSOR_AVATAR_SIZE_PX = 24;
export const MOBILE_CURSOR_AVATAR_GAP_PX = 6;
export const MOBILE_CURSOR_RAIL_TOP_INSET_PX = 22;
export const MOBILE_CURSOR_RAIL_BOTTOM_INSET_PX = 22;
export const MOBILE_CURSOR_EAR_WIDTH_PX = 34;

export type MobileCursorRailDirection = "above" | "in" | "below";

export interface MobileCursorRailLayoutInput {
  readonly actorKey: string;
  readonly direction: MobileCursorRailDirection;
  /** Desired center Y (px) relative to the scroll frame viewport for `"in"` items. */
  readonly targetY: number;
  /** Higher value wins closer edge placement / deterministic tie-breaking. */
  readonly priority: number;
}

export interface MobileCursorRailPlacement {
  readonly actorKey: string;
  readonly direction: MobileCursorRailDirection;
  /** Resolved center Y (px) relative to the scroll frame viewport. */
  readonly y: number;
  readonly targetY: number;
}

export interface MobileCursorRailLayoutOptions {
  readonly avatarSize?: number;
  readonly gap?: number;
  readonly topInset?: number;
  readonly bottomInset?: number;
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.max(min, Math.min(max, value));
}

/**
 * Resolves vertical center Y positions for all mobile right-edge avatars so that:
 * 1. Offscreen `above` avatars stack downward from `topInset`.
 * 2. Offscreen `below` avatars stack upward from `viewportHeight - bottomInset`.
 * 3. In-viewport avatars track their caret's exact `targetY` and resolve collisions
 *    vertically with minimum displacement inside the clear span between offscreen stacks.
 */
export function layoutMobileCursorRail(
  items: readonly MobileCursorRailLayoutInput[],
  viewportHeight: number,
  options?: MobileCursorRailLayoutOptions,
): readonly MobileCursorRailPlacement[] {
  if (items.length === 0 || !Number.isFinite(viewportHeight) || viewportHeight <= 0) {
    return [];
  }

  const avatarSize = options?.avatarSize ?? MOBILE_CURSOR_AVATAR_SIZE_PX;
  const gap = options?.gap ?? MOBILE_CURSOR_AVATAR_GAP_PX;
  const step = Math.max(1, avatarSize + gap);
  const topInset = Math.min(options?.topInset ?? MOBILE_CURSOR_RAIL_TOP_INSET_PX, Math.floor(viewportHeight / 2));
  const bottomInset = Math.min(options?.bottomInset ?? MOBILE_CURSOR_RAIL_BOTTOM_INSET_PX, Math.floor(viewportHeight / 2));
  const floorY = topInset;
  const ceilY = Math.max(floorY, viewportHeight - bottomInset);

  const above = items
    .filter((item) => item.direction === "above")
    .sort((a, b) => b.priority - a.priority || a.actorKey.localeCompare(b.actorKey));
  const below = items
    .filter((item) => item.direction === "below")
    .sort((a, b) => b.priority - a.priority || a.actorKey.localeCompare(b.actorKey));
  const inView = items
    .filter((item) => item.direction === "in")
    .sort((a, b) => a.targetY - b.targetY || b.priority - a.priority || a.actorKey.localeCompare(b.actorKey));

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
    for (let i = 1; i < ys.length; i += 1) {
      if (ys[i]! < ys[i - 1]! + step) {
        ys[i] = ys[i - 1]! + step;
      }
    }
    const lastIdx = ys.length - 1;
    if (ys[lastIdx]! > maxInViewY) {
      ys[lastIdx] = maxInViewY;
      for (let i = lastIdx - 1; i >= 0; i -= 1) {
        if (ys[i]! > ys[i + 1]! - step) {
          ys[i] = ys[i + 1]! - step;
        }
      }
    }
    for (let i = 0; i < inView.length; i += 1) {
      const item = inView[i]!;
      placements.push({
        actorKey: item.actorKey,
        direction: "in",
        y: Math.round(clamp(ys[i]!, minInViewY, maxInViewY)),
        targetY: item.targetY,
      });
    }
  }

  // Keep below items in top-to-bottom visual order for predictable tab order.
  belowPlacements.reverse();
  placements.push(...belowPlacements);

  return placements;
}

export interface MobileRailAnchorPoint {
  readonly point: { readonly x: number; readonly y: number };
  readonly mobileAnchor: {
    readonly centerX: number;
    readonly centerY: number;
    readonly actorKey: string;
  };
}

/** Builds `CursorInstancePopover` coordinates and mobile paper-ear anchor from a tapped rail button rect. */
export function buildMobileRailAnchorPoint(
  rect: Pick<DOMRect, "left" | "top" | "width" | "height" | "bottom">,
  actorKey: string,
): MobileRailAnchorPoint {
  return {
    point: { x: rect.left, y: rect.bottom },
    mobileAnchor: {
      centerX: rect.left + rect.width / 2,
      centerY: rect.top + rect.height / 2,
      actorKey,
    },
  };
}

export interface MobilePaperAnchorInput {
  /** Viewport X center of the tapped right-rail avatar (px). */
  readonly anchorCenterX: number;
  /** Viewport Y center of the tapped right-rail avatar (px). */
  readonly anchorCenterY: number;
  /** Viewport innerWidth (px). */
  readonly viewportWidth: number;
  /** Viewport innerHeight (px). */
  readonly viewportHeight: number;
  /** Measured height of the popover content (px). */
  readonly popoverHeight: number;
  /** Horizontal left inset for the full-width mobile paper popover (px). */
  readonly leftInset?: number;
  /** Vertical clearance from viewport top/bottom edges (px). */
  readonly edgeInset?: number;
  /** Width of the warm-paper ear wrapping the 24px avatar (px). */
  readonly earWidth?: number;
  /** Diameter of the avatar circle inside the ear (px). */
  readonly avatarSize?: number;
}

export interface MobilePaperAnchorLayout {
  readonly placement: "below" | "above";
  readonly left: number;
  readonly top: number;
  readonly width: number;
  /** Absolute viewport coordinates of the seamless warm-paper ear behind the tapped avatar. */
  readonly earLeft: number;
  readonly earTop: number;
  readonly earWidth: number;
  readonly earHeight: number;
}

/**
 * Computes mobile `CursorInstancePopover` geometry so the flat warm-wood `PaperPopover`
 * unfolds seamlessly from a matching warm-paper ear wrapping the tapped right-rail avatar
 * with 0px gap in both downward and upward directions.
 */
export function computeMobilePaperAnchorLayout(input: MobilePaperAnchorInput): MobilePaperAnchorLayout {
  const leftInset = input.leftInset ?? 16;
  const edgeInset = input.edgeInset ?? 12;
  const earWidth = input.earWidth ?? MOBILE_CURSOR_EAR_WIDTH_PX;
  const avatarSize = input.avatarSize ?? MOBILE_CURSOR_AVATAR_SIZE_PX;
  const earPadding = Math.round((earWidth - avatarSize) / 2);
  const earRadius = Math.ceil(earWidth / 2);

  const rawEarRight = Math.round(input.anchorCenterX + earWidth / 2);
  const rightEdge = clamp(rawEarRight, leftInset + 200, Math.max(leftInset + 200, input.viewportWidth - 4));
  const left = Math.min(leftInset, Math.max(4, rightEdge - 200));
  const width = Math.max(200, rightEdge - left);
  const earLeft = rightEdge - earWidth;

  const belowTop = Math.round(input.anchorCenterY + avatarSize / 2 + earPadding + 2);
  const fitsBelow = belowTop + input.popoverHeight + edgeInset <= input.viewportHeight;
  const aboveTop = Math.round(input.anchorCenterY - avatarSize / 2 - earPadding - 2 - input.popoverHeight);
  const fitsAbove = aboveTop >= edgeInset;

  const placement: "below" | "above" = fitsBelow || !fitsAbove ? "below" : "above";

  if (placement === "below") {
    const top = clamp(belowTop, edgeInset + earRadius, Math.max(edgeInset + earRadius, input.viewportHeight - input.popoverHeight - edgeInset));
    const earTop = Math.max(edgeInset, Math.round(input.anchorCenterY - earRadius));
    // Overlap 2px into popover top edge to guarantee zero subpixel seam on retina screens.
    const earHeight = Math.max(earWidth, top - earTop + 2);
    return { placement, left, top, width, earLeft, earTop, earWidth, earHeight };
  }

  const top = clamp(aboveTop, edgeInset, Math.max(edgeInset, input.viewportHeight - input.popoverHeight - edgeInset - earRadius));
  const popoverBottom = top + input.popoverHeight;
  const earBottom = Math.min(input.viewportHeight - edgeInset, Math.round(input.anchorCenterY + earRadius));
  const earTop = popoverBottom - 2;
  const earHeight = Math.max(earWidth, earBottom - earTop);
  return { placement, left, top, width, earLeft, earTop, earWidth, earHeight };
}
