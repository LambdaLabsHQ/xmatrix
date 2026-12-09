"use client";

import { useRef, type MutableRefObject } from "react";
import { flushSync } from "react-dom";
import { useScopedEffect } from "@/lib/lifecycle/use-scope";
import { useScreenChangeStore, type ScreenChangeStore } from "./screen-change-store";
import { SPRING_SAMPLES, springDuration, springOffset } from "./screen-spring";
import { whenQuiet } from "./start-after-paint";
import { systemBackLayerOpen } from "./use-system-back";

export type MobileListTransitionStage = "prepared" | "back" | "forward";
export type MobileListTransitionStore = ScreenChangeStore<MobileListTransitionStage>;
export type MobileListTransitionDriver = { run: (direction: "forward" | "back", update: () => void) => boolean };

declare global {
  interface Window {
    __xmatrixBackGesture?: {
      prepare: () => void;
      begin: () => boolean;
      move: (distance: number) => void;
      end: (back: boolean, speed: number) => void;
    };
  }
}

const PREPARED_FOR_MS = 700;
const BAR_FADE = 1.7;
const BOTTOM_FADE = 1.8;
const POSE_STOPS = [0, 1 - 1 / BAR_FADE, 1 - 1 / BOTTOM_FADE, 1 / BOTTOM_FADE, 1 / BAR_FADE, 1].sort((a, b) => a - b);
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const all = (root: ParentNode, selector: string) => Array.from(root.querySelectorAll<HTMLElement>(selector));

type Parts = {
  width: number;
  list: HTMLElement | null;
  conversation: HTMLElement[];
  conversationPaper: HTMLElement[];
  band: HTMLElement | null;
  sign: { from: number; to: number; boards: HTMLElement[]; leaving: HTMLElement[]; arriving: HTMLElement[] } | null;
  leavingGlyphs: HTMLElement[];
  arrivingGlyphs: HTMLElement[];
  composer: HTMLElement | null;
  composerParts: HTMLElement[];
  listControls: HTMLElement[];
};
type Pose = { transform?: string; opacity?: string; clipPath?: string };

function findParts(root: HTMLElement): Parts {
  const target = root.querySelector<HTMLElement>(".app-list-transition-target");
  const fromBoard = root.querySelector<HTMLElement>(".app-topbar:not(.app-list-transition-target) .app-mobile-back-sign");
  const toBoard = target?.querySelector<HTMLElement>(":is(.app-mobile-title, .app-mobile-space-trigger)") ?? null;
  const sign = fromBoard && toBoard ? {
    from: fromBoard.getBoundingClientRect().width,
    to: toBoard.getBoundingClientRect().width,
    boards: [fromBoard, toBoard],
    leaving: Array.from(fromBoard.children) as HTMLElement[],
    arriving: Array.from(toBoard.children) as HTMLElement[],
  } : null;
  return {
    width: root.clientWidth || window.innerWidth,
    list: root.querySelector<HTMLElement>(".app-mobile-dock-pager"),
    conversation: all(root, ".app-message-surface > :not(.app-composer), .app-mobile-pushed-page"),
    conversationPaper: all(root, ".app-message-surface > :not(.app-composer, .app-channel-bottom-dock), .app-mobile-pushed-page"),
    band: root.querySelector<HTMLElement>(".app-list-transition-band"),
    sign,
    leavingGlyphs: all(root, ".app-topbar:not(.app-list-transition-target) :is(.app-mobile-voice-button, .app-mobile-share-button, .app-mobile-collaborators-button, .app-mobile-draft-attach-button, .app-mobile-draft-visibility-button, .app-mobile-channel-more-button)"),
    arrivingGlyphs: target ? all(target, ".app-mobile-search-icon") : [],
    composer: root.querySelector<HTMLElement>(".app-composer"),
    composerParts: all(root, ".app-composer-shell > *"),
    listControls: all(root, ".app-list-transition-controls :is(.app-mobile-create-fab, .app-mobile-tab-dock)"),
  };
}

function poses(parts: Parts, x: number): Array<[HTMLElement, Pose]> {
  const p = Math.min(1, Math.max(0, x / parts.width));
  const out: Array<[HTMLElement, Pose]> = [];
  const shift = (dx: number, dy = 0) => `translate3d(${dx}px, ${dy}px, 0)`;
  const fadeOut = (rate: number) => String(Math.max(0, 1 - rate * p));
  const fadeIn = (rate: number) => String(Math.max(0, 1 - rate * (1 - p)));
  if (parts.list) out.push([parts.list, { transform: shift(x - parts.width) }]);
  for (const el of parts.conversation) out.push([el, { transform: shift(x) }]);
  if (parts.band) out.push([parts.band, { opacity: String(1 - p) }]);
  if (parts.sign) {
    const { from, to, boards, leaving, arriving } = parts.sign;
    const maxWidth = Math.max(from, to);
    const currentWidth = from + (to - from) * p;
    const clipRight = Math.max(0, maxWidth - currentWidth);
    const clip = `inset(0px ${clipRight}px 0px 0px round 999px)`;
    for (const board of boards) out.push([board, { clipPath: clip }]);
    for (const name of leaving) out.push([name, { transform: shift((from + 6) * p) }]);
    for (const name of arriving) out.push([name, { transform: shift((to + 6) * (p - 1)) }]);
  }
  for (const g of parts.leavingGlyphs) out.push([g, { opacity: fadeOut(BAR_FADE), transform: shift(14 * p) }]);
  for (const g of parts.arrivingGlyphs) out.push([g, { opacity: fadeIn(BAR_FADE), transform: shift(-14 * (1 - p)) }]);
  if (parts.composer) out.push([parts.composer, { transform: shift(0, 8 * p) }]);
  for (const part of parts.composerParts) out.push([part, { opacity: fadeOut(BOTTOM_FADE) }]);
  for (const c of parts.listControls) out.push([c, { opacity: fadeIn(BOTTOM_FADE), transform: shift(0, 8 * (1 - p)) }]);
  return out;
}

function layTrack(parts: Parts): Animation[] {
  const frames = POSE_STOPS.map((stop) => poses(parts, stop * parts.width));
  return frames[0].map(([el], part) => {
    const anim = el.animate(frames.map((pose, stop) => ({ ...pose[part][1], offset: POSE_STOPS[stop] })), { duration: parts.width, fill: "both" });
    anim.pause();
    return anim;
  });
}

const seek = (animations: readonly Animation[], x: number) => { for (const a of animations) a.currentTime = x; };
const cancelAll = (animations: readonly Animation[]) => { for (const a of animations) a.cancel(); };

function setUp(parts: Parts) {
  if (parts.sign) {
    const maxWidth = Math.max(parts.sign.from, parts.sign.to);
    for (const board of parts.sign.boards) {
      board.style.setProperty("width", `${maxWidth}px`, "important");
    }
  }
  for (const [el, pose] of poses(parts, 0)) {
    el.style.setProperty("transition", "none", "important");
    const layered = Object.keys(pose).map((prop) => (prop === "clipPath" ? "clip-path" : prop));
    if (layered.length) el.style.setProperty("will-change", layered.join(", "));
  }
  for (const el of parts.conversationPaper) el.style.setProperty("background", "var(--background)", "important");
  for (const name of parts.sign ? [...parts.sign.leaving, ...parts.sign.arriving] : []) {
    name.style.setProperty("flex-shrink", "0", "important");
    name.style.setProperty("min-width", "max-content", "important");
  }
}

function tearDown(parts: Parts) {
  const elements = new Set([...poses(parts, 0).map(([el]) => el), ...parts.conversationPaper]);
  for (const el of elements) {
    for (const prop of ["transition", "will-change", "background", "flex-shrink", "min-width", "width"]) el.style.removeProperty(prop);
  }
}

function settleOnCompositor(parts: Parts, x: number, target: number, speed: number) {
  const offset = x - target;
  const duration = springDuration(offset, speed);
  const frames = Array.from({ length: SPRING_SAMPLES + 1 }, (_, i) =>
    poses(parts, i === SPRING_SAMPLES ? target : target + springOffset(offset, speed, (duration * i) / SPRING_SAMPLES)));
  const animations = frames[0].map(([el], part) => el.animate(
    frames.map((pose) => ({ ...pose[part][1] })), { duration: duration * 1000, easing: "linear", fill: "forwards" },
  ));
  return {
    animations,
    position: () => target + springOffset(offset, speed, Math.min(duration, Number(animations[0]?.currentTime ?? 0) / 1000)),
  };
}

type TransitionSession =
  | { kind: "idle" }
  | { kind: "prepared"; parts: Parts; x: number; track: Animation[]; cancelPutAway: () => void }
  | { kind: "dragging"; parts: Parts; x: number; dragFrom: number; track: Animation[] }
  | { kind: "waiting-paint"; stage: MobileListTransitionStage; parts: Parts; x: number; track: Animation[]; cancelWait: () => void }
  | { kind: "landing"; stage: MobileListTransitionStage; parts: Parts; toList: boolean; position: () => number; animations: Animation[] };

export function useMobileListTransition({ conversationOverList, listShowing, rootRef, driverRef, onBack }: {
  conversationOverList: boolean;
  listShowing: boolean;
  rootRef: MutableRefObject<HTMLElement | null>;
  driverRef: MutableRefObject<MobileListTransitionDriver | null>;
  onBack: () => void;
}): MobileListTransitionStore {
  const state = useRef({ conversationOverList, listShowing, onBack });
  state.current = { conversationOverList, listShowing, onBack };
  const store = useScreenChangeStore<MobileListTransitionStage>();

  useScopedEffect("visit", "mobile-list-transition", (scope) => {
    let session: TransitionSession = { kind: "idle" };
    let committing = false;

    const stageAs = (stage: MobileListTransitionStage) => {
      if (rootRef.current) rootRef.current.dataset.listTransition = stage;
      flushSync(() => store.set(stage));
    };

    const prepareParts = (stage: MobileListTransitionStage): { parts: Parts; x: number; track: Animation[] } | null => {
      const root = rootRef.current;
      if (!root) return null;
      stageAs(stage);
      const parts = findParts(root);
      parts.band?.style.setProperty("background", "var(--app-panel-paper, var(--background))");
      setUp(parts);
      const x = stage === "forward" ? parts.width : 0;
      const track = layTrack(parts);
      seek(track, x);
      return { parts, x, track };
    };

    const close = (update?: () => void, sync = true) => {
      const prev = session;
      session = { kind: "idle" };
      if (prev.kind === "prepared") prev.cancelPutAway();
      if (prev.kind === "waiting-paint") prev.cancelWait();
      const holding = prev.kind === "landing" ? prev.animations : prev.kind === "idle" ? [] : prev.track;
      const parts = prev.kind === "idle" ? null : prev.parts;
      if (sync) {
        committing = Boolean(update);
        try {
          flushSync(() => { update?.(); store.set(null); });
        } finally {
          committing = false;
        }
      } else {
        store.set(null);
      }
      cancelAll(holding);
      if (parts) tearDown(parts);
      if (rootRef.current) delete rootRef.current.dataset.listTransition;
    };

    const land = (stage: MobileListTransitionStage, parts: Parts, x: number, track: Animation[], target: number, speed: number, then: () => void, afterPaint = false) => {
      const start = () => {
        if (session.kind === "waiting-paint" && session.parts !== parts) return;
        cancelAll(track);
        const landing = settleOnCompositor(parts, x, target, speed);
        const next: TransitionSession = { kind: "landing", stage, parts, toList: target > 0, ...landing };
        session = next;
        void Promise.allSettled(landing.animations.map((a) => a.finished)).then(() => {
          if (session !== next) return;
          then();
        });
      };
      if (afterPaint) {
        session = { kind: "waiting-paint", stage, parts, x, track, cancelWait: whenQuiet(start) };
      } else {
        start();
      }
    };

    const canDrawBack = () => state.current.conversationOverList && !systemBackLayerOpen() && !reducedMotion();

    driverRef.current = {
      run(direction, update) {
        if (committing) { update(); return true; }
        if (reducedMotion()) return false;
        if (direction === "back") {
          let active: { parts: Parts; x: number; track: Animation[] } | null = null;
          if (session.kind === "prepared") {
            session.cancelPutAway();
            stageAs("back");
            active = { parts: session.parts, x: session.x, track: session.track };
          } else if (session.kind === "idle" && state.current.conversationOverList) {
            active = prepareParts("back");
          }
          if (!active) return false;
          land("back", active.parts, active.x, active.track, active.parts.width, 0, () => close(update));
          return true;
        }
        if (session.kind === "prepared") close();
        if (session.kind !== "idle" || !state.current.listShowing) return false;
        flushSync(update);
        if (state.current.conversationOverList) {
          const active = prepareParts("forward");
          if (active) land("forward", active.parts, active.x, active.track, 0, 0, () => close(), true);
        }
        return true;
      },
    };

    const gesture: NonNullable<Window["__xmatrixBackGesture"]> = {
      prepare() {
        if (session.kind !== "idle" || !canDrawBack()) return;
        const active = prepareParts("prepared");
        if (!active) return;
        const cancelPutAway = scope.timeout(() => { if (session.kind === "prepared") close(); }, PREPARED_FOR_MS);
        session = { kind: "prepared", ...active, cancelPutAway };
      },
      begin() {
        if (session.kind === "landing") {
          if (session.toList) return true;
          const caughtAt = session.position();
          cancelAll(session.animations);
          const track = layTrack(session.parts);
          seek(track, caughtAt);
          session = { kind: "dragging", parts: session.parts, x: caughtAt, dragFrom: caughtAt, track };
          return true;
        }
        if (session.kind === "prepared") {
          session.cancelPutAway();
          stageAs("back");
          session = { kind: "dragging", parts: session.parts, x: session.x, dragFrom: 0, track: session.track };
          return true;
        }
        if (session.kind !== "idle" || !canDrawBack()) return false;
        const active = prepareParts("back");
        if (!active) return false;
        session = { kind: "dragging", ...active, dragFrom: 0 };
        return true;
      },
      move(distance) {
        if (session.kind !== "dragging") return;
        session.x = Math.max(0, session.dragFrom + distance);
        seek(session.track, session.x);
      },
      end(back, speed) {
        if (session.kind !== "dragging") return;
        const { parts, x, track } = session;
        land("back", parts, x, track, back ? parts.width : 0, speed, () => close(back ? () => state.current.onBack() : undefined));
      },
    };
    window.__xmatrixBackGesture = gesture;
    scope.defer(() => {
      if (session.kind !== "idle") close(undefined, false);
      if (window.__xmatrixBackGesture === gesture) delete window.__xmatrixBackGesture;
      driverRef.current = null;
    });
  }, [driverRef, rootRef, store]);

  return store;
}
