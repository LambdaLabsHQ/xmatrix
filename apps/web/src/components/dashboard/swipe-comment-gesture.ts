/**
 * Pure touch swipe-to-comment gesture geometry for mobile single-column blocks.
 */

export const SWIPE_COMMENT_THRESHOLD_PX = 56;
const SWIPE_COMMENT_MAX_PREVIEW_PX = 72;

/**
 * Pure horizontal swipe-right classifier for mobile touch gestures on a block.
 * Guards against vertical scroll so normal scrolling never triggers a comment card.
 */
export function evaluateSwipeCommentGesture(
  dx: number,
  dy: number,
): { readonly active: boolean; readonly offsetPx: number; readonly triggered: boolean } {
  if (dx <= 12) return { active: false, offsetPx: 0, triggered: false };
  if (Math.abs(dx) <= Math.abs(dy) * 1.5) {
    return { active: false, offsetPx: 0, triggered: false };
  }
  const offsetPx = Math.min(SWIPE_COMMENT_MAX_PREVIEW_PX, Math.round(dx * 0.65));
  return {
    active: true,
    offsetPx,
    triggered: dx >= SWIPE_COMMENT_THRESHOLD_PX,
  };
}
