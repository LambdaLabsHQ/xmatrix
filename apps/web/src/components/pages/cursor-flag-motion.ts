import { MOBILE_CURSOR_AVATAR_SIZE_PX } from "../dashboard/mobile-cursor-rail-layout";

export const CURSOR_GLIDE_CROSS_BLOCK_MS = 260;
export const CURSOR_GLIDE_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";

interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

interface Anchor {
  readonly flag: HTMLElement;
  readonly x: number;
  readonly y: number;
}

interface Placement extends Anchor {
  readonly rail: boolean;
  readonly target: Box;
  readonly motion?: {
    readonly from: Box;
    readonly animation: Animation;
    readonly cleanup: () => void;
  };
}

function keyframe({ left, top, width, height }: Box): Keyframe {
  return {
    left: `${left}px`, top: `${top}px`, minWidth: `${width}px`, maxWidth: `${width}px`,
    height: `${height}px`, paddingLeft: `${height / 2 - 10}px`, visibility: "visible",
  };
}

function sameBox(a: Box, b: Box) {
  return Math.abs(a.width - b.width) < 1 && Math.abs(a.left - b.left) < 1 &&
    Math.abs(a.top - b.top) < 1 && a.height === b.height;
}

// React and Yjs can replace the widget itself during a glide. Sample its
// eased progress, which also works after the previous node has detached.
function currentBox({ motion, target }: Placement): Box {
  const progress = motion?.animation.effect?.getComputedTiming().progress;
  if (!motion || progress == null) return target;
  const { from } = motion;
  const mix = (a: number, b: number) => a + (b - a) * progress;
  return {
    left: mix(from.left, target.left), top: mix(from.top, target.top),
    width: mix(from.width, target.width), height: mix(from.height, target.height),
  };
}

function actorKey(flag: Element) {
  return flag.parentElement?.dataset.cursorActorKey || flag;
}

// Only move the label relative to its caret. The parent already glides between
// text positions. Keep the real button, face, event handlers and accessible name.
export function createCursorFlagMotion(scope: HTMLElement) {
  const placed = new Map<string | Element, Placement>();
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const clear = () => {
    for (const entry of placed.values()) entry.motion?.cleanup();
    placed.clear();
  };
  reduced.addEventListener("change", clear);

  return {
    clear,
    // Detach effects for the synchronous packing pass so animated widths
    // never feed back into the layout of other collaborators on the same row.
    beforeLayout() {
      for (const entry of placed.values()) {
        const effect = entry.motion?.animation.effect;
        if (effect instanceof KeyframeEffect) effect.target = null;
      }
    },
    moving(flag: Element) {
      return placed.get(actorKey(flag))?.motion?.animation.playState === "running";
    },
    update(anchors: readonly Anchor[], host: HTMLElement | null, scaleX: number, scaleY: number) {
      if (reduced.matches) return;
      const frame = host?.matches("article") ? host.parentElement : host;
      const scrollTop = (host?.matches("article") ? host : scope).scrollTop;
      const seen = new Set<string | Element>();
      const targets = anchors.map(({ flag, x, y }) => {
        const key = actorKey(flag);
        const rail = flag.hasAttribute("data-mobile-rail-fallback");
        const prev = placed.get(key);
        const selector = frame && typeof key === "string"
          ? `[data-mobile-cursor-rail-actor="${CSS.escape(key)}"][data-mobile-cursor-rail-direction="in"]` : null;
        const avatar = selector && (rail || !prev || prev.rail) ? frame?.querySelector<HTMLElement>(selector) : null;
        const railBox = (button: HTMLElement): Box => {
          const rect = button.getBoundingClientRect();
          const size = MOBILE_CURSOR_AVATAR_SIZE_PX;
          return {
            left: (rect.left + rect.width / 2) / scaleX - x - size / 2,
            top: (rect.top + rect.height / 2) / scaleY - y,
            width: size, height: size,
          };
        };
        const box = rail ? (avatar ? railBox(avatar) : null) : {
          left: parseFloat(flag.style.getPropertyValue("--cursor-flag-left")) || 0,
          top: parseFloat(flag.style.getPropertyValue("--cursor-flag-top")) || 0,
          width: flag.getBoundingClientRect().width / scaleX,
          height: 24,
        };
        const glide = flag.parentElement?.getAnimations?.().find(a =>
          a.playState === "running" && !("animationName" in a));
        return { flag, x, y: y + scrollTop, key, rail, prev, box, avatar, railBox, selector, glide };
      });

      for (const { flag, x, y, key, rail, prev, box, avatar, railBox, selector, glide } of targets) {
        if (!flag.animate || seen.has(key)) continue;
        seen.add(key);
        if (prev?.flag === flag && prev.rail === rail && (rail || (box && sameBox(prev.target, box)))) {
          const effect = prev.motion?.animation.effect;
          if (effect instanceof KeyframeEffect) effect.target = flag;
          if (!prev.motion) placed.set(key, { ...prev, x, y, target: box ?? prev.target });
          continue;
        }
        const previous = prev ? currentBox(prev) : avatar && !rail ? railBox(avatar) : undefined;
        prev?.motion?.cleanup();
        // A line can fill up through streaming or reflow without a caret glide.
        // In that case rebase the old offset once onto the new insertion point.
        const from = previous && prev && !glide && (prev.rail !== rail || flag.hasAttribute("data-margin-docked"))
          ? { ...previous, left: previous.left + prev.x - x, top: previous.top + prev.y - y }
          : previous;
        if (!from || (prev?.rail && rail) || (box && sameBox(from, box))) {
          if (box) placed.set(key, { flag, x, y, rail, target: box });
          else placed.delete(key);
          continue;
        }

        // A gliding caret and its shrinking flag must share one clock. If
        // the caret gets ahead, the wide end sticks out beyond the viewport.
        const target = box ?? { ...from, width: MOBILE_CURSOR_AVATAR_SIZE_PX, height: MOBILE_CURSOR_AVATAR_SIZE_PX };
        const folding = rail || prev?.rail || target.width === 24 || from.width <= MOBILE_CURSOR_AVATAR_SIZE_PX;
        const timing = glide?.effect?.getTiming();
        const duration = typeof timing?.duration === "number" ? timing.duration : folding ? CURSOR_GLIDE_CROSS_BLOCK_MS : 210;
        const easing = timing?.easing ?? (folding ? CURSOR_GLIDE_EASING : "cubic-bezier(0.32, 0, 0.24, 1)");
        const animation = flag.animate([keyframe(from), keyframe(target)], { duration, easing });
        if (glide?.startTime != null && !prev?.motion) animation.startTime = glide.startTime;
        const hide = (button: HTMLElement) =>
          button.animate({ visibility: ["hidden", "hidden"] }, { duration: Infinity });
        let mask = avatar ? hide(avatar) : undefined;
        let observer: MutationObserver | undefined;
        const cleanup = () => {
          observer?.disconnect();
          mask?.cancel();
          animation.cancel();
        };
        const motion = { animation, from, cleanup };
        placed.set(key, { flag, x, y, rail, target, motion });

        // React mounts the rail after the inline layout decision. Start folding
        // immediately, then aim at its actual collision-resolved button without
        // restarting the clock. The observer only lives for this transition.
        if (!box && frame && selector) {
          observer = new MutationObserver(() => {
            const button = frame.querySelector<HTMLElement>(selector);
            if (!button || !(animation.effect instanceof KeyframeEffect)) return;
            observer?.disconnect();
            const destination = railBox(button);
            animation.effect.setKeyframes([keyframe(from), keyframe(destination)]);
            mask = hide(button);
            placed.set(key, { flag, x, y, rail, target: destination, motion });
          });
          observer.observe(frame, { childList: true, subtree: true });
        }
        const finish = () => {
          observer?.disconnect();
          mask?.cancel();
          const entry = placed.get(key);
          if (entry?.motion === motion) placed.set(key, { flag, x, y, rail, target: entry.target });
        };
        void animation.finished.then(finish, finish);
      }
      for (const [key, entry] of placed) {
        if (seen.has(key)) continue;
        entry.motion?.cleanup();
        placed.delete(key);
      }
    },
    destroy() {
      reduced.removeEventListener("change", clear);
      clear();
    },
  };
}
