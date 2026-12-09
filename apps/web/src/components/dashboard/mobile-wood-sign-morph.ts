"use client";

import { SPRING_SAMPLES, springOffset } from "./screen-spring";

export type WoodSignPose = { transform?: string; opacity?: string; clipPath?: string };

export type WoodSignPair = {
  from: number;
  to: number;
  boards: [HTMLElement, HTMLElement];
  leaving: HTMLElement[];
  arriving: HTMLElement[];
  changed: boolean;
};

const WOOD_BOARD_RADIUS = "0.875rem";
const TEXT_FADE = 1.65;

/** Finds the outermost wood plank element inside a mobile top bar. */
export function findWoodBoard(bar: ParentNode | null | undefined): HTMLElement | null {
  if (!bar) return null;
  return (
    bar.querySelector<HTMLElement>(".app-mobile-back-sign")
    ?? bar.querySelector<HTMLElement>(".app-mobile-space-trigger")
    ?? bar.querySelector<HTMLElement>(".app-mobile-title")
  );
}

/** Reads the leaving and arriving wood boards for a single-board in-place width & text morph. */
export function readWoodSignPair(fromBar: ParentNode | null | undefined, toBar: ParentNode | null | undefined): WoodSignPair | null {
  const fromBoard = findWoodBoard(fromBar);
  const toBoard = findWoodBoard(toBar);
  if (!fromBoard || !toBoard || fromBoard === toBoard) return null;
  const from = fromBoard.getBoundingClientRect().width;
  const to = toBoard.getBoundingClientRect().width;
  if (from <= 0 || to <= 0) return null;
  const fromText = (fromBoard.textContent ?? "").trim();
  const toText = (toBoard.textContent ?? "").trim();
  const backChanged = fromBoard.classList.contains("app-mobile-back-sign") !== toBoard.classList.contains("app-mobile-back-sign");
  return {
    from,
    to,
    boards: [fromBoard, toBoard],
    leaving: Array.from(fromBoard.children) as HTMLElement[],
    arriving: Array.from(toBoard.children) as HTMLElement[],
    changed: fromText !== toText || Math.abs(from - to) >= 1 || backChanged,
  };
}

/** Locks both boards to `max(from, to)` so `clip-path` can morph the board length purely on the compositor. */
export function setUpWoodSign(sign: WoodSignPair) {
  const maxWidth = Math.max(sign.from, sign.to);
  for (const board of sign.boards) {
    board.style.setProperty("width", `${maxWidth}px`, "important");
  }
  for (const child of [...sign.leaving, ...sign.arriving]) {
    child.style.setProperty("flex-shrink", "0", "important");
    child.style.setProperty("min-width", "max-content", "important");
  }
}

/**
 * Computes per-element poses for a fixed-position wood board morph at progress `p` in `[0, 1]`.
 * `direction = 1` slides leaving text left and arriving text in from right (forward tab);
 * `direction = -1` slides leaving text right and arriving text in from left (back / previous tab).
 */
export function woodSignPoses(sign: WoodSignPair, p: number, direction: 1 | -1 = -1): Array<[HTMLElement, WoodSignPose]> {
  const clamped = Math.min(1, Math.max(0, p));
  const maxWidth = Math.max(sign.from, sign.to);
  const currentWidth = sign.from + (sign.to - sign.from) * clamped;
  const clipRight = Math.max(0, maxWidth - currentWidth);
  const clipPath = `inset(0px ${clipRight}px 0px 0px round ${WOOD_BOARD_RADIUS})`;
  const leaveOpacity = String(Math.max(0, 1 - TEXT_FADE * clamped));
  const arriveOpacity = String(Math.max(0, 1 - TEXT_FADE * (1 - clamped)));
  const shift = (dx: number) => `translate3d(${dx}px, 0, 0)`;
  const out: Array<[HTMLElement, WoodSignPose]> = [];
  for (const board of sign.boards) out.push([board, { clipPath }]);
  for (const name of sign.leaving) {
    out.push([name, { transform: shift(-direction * (sign.from + 6) * clamped), opacity: leaveOpacity }]);
  }
  for (const name of sign.arriving) {
    out.push([name, { transform: shift(direction * (sign.to + 6) * (1 - clamped)), opacity: arriveOpacity }]);
  }
  return out;
}

/** Disables CSS transitions and promotes animated properties to the compositor for a list of poses. */
export function preparePoseElements(entries: ReadonlyArray<[HTMLElement, WoodSignPose]>) {
  for (const [el, pose] of entries) {
    el.style.setProperty("transition", "none", "important");
    const layered = Object.keys(pose).map((prop) => (prop === "clipPath" ? "clip-path" : prop));
    if (layered.length) el.style.setProperty("will-change", layered.join(", "));
  }
}

/** Runs a spring-eased single-board width + text morph on the compositor and returns its animations + cleanup. */
export function animateWoodSignSpring(
  sign: WoodSignPair,
  durationSec: number,
  direction: 1 | -1,
  extraPoses?: (p: number) => Array<[HTMLElement, WoodSignPose]>,
): { animations: Animation[]; cleanup: () => void } {
  setUpWoodSign(sign);
  const sampleAt = (p: number) => [...woodSignPoses(sign, p, direction), ...(extraPoses ? extraPoses(p) : [])];
  const initial = sampleAt(0);
  preparePoseElements(initial);
  const frames = Array.from({ length: SPRING_SAMPLES + 1 }, (_, i) => {
    const progress = i === SPRING_SAMPLES ? 1 : 1 - springOffset(1, 0, (durationSec * i) / SPRING_SAMPLES);
    return sampleAt(progress);
  });
  const animations = frames[0]!.map(([el], part) =>
    el.animate(
      frames.map((frame) => ({ ...frame[part]![1] })),
      { duration: durationSec * 1000, easing: "linear", fill: "forwards" },
    ),
  );
  const cleanup = () => {
    for (const anim of animations) anim.cancel();
    for (const [el] of initial) {
      for (const prop of ["transition", "will-change", "flex-shrink", "min-width", "width"]) {
        el.style.removeProperty(prop);
      }
    }
  };
  return { animations, cleanup };
}
