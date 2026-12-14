"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, type MutableRefObject } from "react";
import { flushSync } from "react-dom";
import { mobileDockTabSwitchPolicy } from "@xmatrix/core-mbt";

import { animateWoodSignSpring, readWoodSignPair, type WoodSignPose } from "./mobile-wood-sign-morph";
import { useScreenChangeStore, type ScreenChangeStore } from "./screen-change-store";
import { SPRING_SAMPLES, springDuration, springOffset, springProgress, springSpeed } from "./screen-spring";
import { startAfterPaint } from "./start-after-paint";
import { DOCK_TAB_VIEWS, type AppView } from "./workspace-shell-navigation";

/*
 * Switching dock tabs on a phone slides the tab track (globals.css,
 * .app-mobile-dock-track) while keeping the top title wood plank fixed in
 * place. When the title/width stays identical across dock roots (Flow / Memory
 * / Agents / More), the wood plank does not move or duplicate at all. When the
 * leaving view had a different wood-plank title or length (e.g. leaving a More
 * sub-screen via the dock), only the wood plank's visible length (`clip-path`)
 * and inner text smoothly morph in place along the same spring curve
 * (mobile-wood-sign-morph.ts).
 *
 * A tap on a dock root tab ALWAYS slides the track on the compositor at once in
 * lockstep with the bottom dock, whether the target tab's pane is already
 * mounted or not; an unmounted tab mounts and loads asynchronously while the
 * slide is already in flight (`onStart`).
 */
/** `span`: how many tabs along the new one is; `leavingView`: the view left behind when its bar title differs. */
export type DockTabSlide = { key: number; direction: 1 | -1; span: number; leavingView: AppView };

export type DockTabSlideStore = ScreenChangeStore<DockTabSlide> & {
  /** The track the tabs' screens sit on; the shell hands it here. */
  trackRef: MutableRefObject<HTMLDivElement | null>;
  /** The slot a slide under way is going to, for the tab bars to mark from the moment it starts. */
  pending: ScreenChangeStore<number>;
  /**
   * Moves to the tab in `slot` now and calls `commit` once the page has landed
   * there; false only when the current screen is not a dock root (e.g. leaving
   * a More child screen whose wood plank must morph) or reduced motion is on.
   * `create`: the new tab's screen has the + (the old one's slides out with it).
   * `onStart`: called on the next frame when the target tab is not mounted yet,
   * so React mounts and loads it asynchronously while the slide is in flight.
   */
  slideTo: (slot: number, commit: () => void, options: { create: boolean; onStart?: () => void }) => boolean;
};

const LIVE_TOP_BAR = ".app-topbar:not(.app-dock-tab-slide-outgoing, .app-dock-tab-slide-incoming, .app-list-transition-target)";
const CREATE_FAB = ".app-mobile-create-fab:not(.app-list-transition-controls *)";
const GLYPH_FADE = 1.7;

type Slide = {
  slot: number;
  commit: () => void;
  /** The track's offsets in px, and the speed it left `from` at. */
  from: number;
  to: number;
  speed: number;
  track: Animation;
  /** Any outgoing + FAB animation cancelled when the slide lands. */
  others: Animation[];
};

function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The track from `from` to `to` px, leaving at `speed` px/s; it holds `to` until the slide lands. */
function moveTrack(track: HTMLElement, from: number, to: number, speed: number): Animation {
  const offset = from - to;
  const duration = springDuration(offset, speed);
  const frames = Array.from({ length: SPRING_SAMPLES + 1 }, (_, index) => {
    const x = index === SPRING_SAMPLES ? to : to + springOffset(offset, speed, (duration * index) / SPRING_SAMPLES);
    return { transform: `translate3d(${x}px, 0, 0)` };
  });
  return track.animate(frames, { duration: duration * 1000, easing: "linear", fill: "forwards" });
}

/** `from` to `to` along the spring from rest, over `duration` s, as `unit` transforms. */
function springFrames(from: number, to: number, duration: number, unit: (value: number) => string): Keyframe[] {
  return Array.from({ length: SPRING_SAMPLES + 1 }, (_, index) => {
    const progress = index === SPRING_SAMPLES ? 1 : springProgress((duration * index) / SPRING_SAMPLES);
    return { transform: unit(from + (to - from) * progress) };
  });
}

const pixelX = (value: number) => `translateX(${value}px)`;

export function useDockTabSlide({ slot, view, tabRootShowing, tabTapped, rootRef }: {
  /** The dock tab whose screen the track shows. */
  slot: number;
  /** The active view, used to detect whether the leaving wood plank's title/length differs. */
  view: AppView;
  /** The bar is a dock tab's own: no screen is pushed over the tabs. */
  tabRootShowing: boolean;
  /** Set by a tap on a dock tab that renders first. */
  tabTapped: MutableRefObject<boolean>;
  rootRef: MutableRefObject<HTMLElement | null>;
}): DockTabSlideStore {
  const store = useScreenChangeStore<DockTabSlide>();
  const pending = useScreenChangeStore<number>();
  const previousSlot = useRef(slot);
  const previousView = useRef(view);
  const trackRef = useRef<HTMLDivElement | null>(null);
  /** A slide that renders first. */
  const trackSlide = useRef<Animation | null>(null);
  /** A slide that moves first, until it lands. */
  const running = useRef<Slide | null>(null);
  /** The shell is rendering the tab a slide has landed on. */
  const landing = useRef(false);
  const shown = useRef({ slot, tabRootShowing });
  shown.current = { slot, tabRootShowing };

  const controller = useMemo(() => {
    const putAway = (slide: Slide) => {
      if (running.current === slide) running.current = null;
      slide.track.cancel();
      trackRef.current?.style.removeProperty("will-change");
      if (trackRef.current) delete trackRef.current.dataset.dockSliding;
      for (const animation of slide.others) animation.cancel();
      pending.set(null);
    };

    const land = (slide: Slide) => {
      landing.current = true;
      try {
        // The new tab renders under the page as it stands; nothing moves while it does.
        flushSync(slide.commit);
      } finally {
        landing.current = false;
      }
      putAway(slide);
    };

    const landWhenDone = (slide: Slide) => {
      const animation = slide.track;
      void animation.finished.then(() => {
        if (running.current === slide && slide.track === animation) land(slide);
      }, () => undefined);
    };

    const slideTo: DockTabSlideStore["slideTo"] = (target, commit, { create, onStart }) => {
      const track = trackRef.current;
      const root = rootRef.current;
      const reduce = reducedMotion();
      if (!track || !root || reduce) return false;
      const targetMounted = Boolean(track.children[target]?.firstElementChild);
      const slide = running.current;
      if (slide) {
        if (target === slide.slot) return true;
        // Taken over where the page is, at the speed it has.
        const t = Number(slide.track.currentTime ?? 0) / 1000;
        const offset = slide.from - slide.to;
        const from = slide.to + springOffset(offset, slide.speed, t);
        const speed = springSpeed(offset, slide.speed, t);
        const to = (-target * track.getBoundingClientRect().width) / track.children.length;
        slide.track.cancel();
        Object.assign(slide, { slot: target, commit, from, to, speed, track: moveTrack(track, from, to, speed) });
        pending.set(target);
        if (!targetMounted && onStart) window.requestAnimationFrame(() => onStart());
        landWhenDone(slide);
        return true;
      }
      const { slot: current, tabRootShowing: showing } = shown.current;
      const plan = mobileDockTabSwitchPolicy({
        tabRootShowing: showing,
        sameSlot: target === current,
        reducedMotion: reduce,
        targetMounted,
      });
      if (!plan.startSlideImmediately) return false;
      const width = track.getBoundingClientRect().width / track.children.length;
      const from = -current * width;
      const to = -target * width;
      const direction = target > current ? 1 : -1;
      const duration = springDuration(from - to, 0);
      const timing = { duration: duration * 1000, easing: "linear", fill: "forwards" as const };
      const others: Animation[] = [];
      // The top wood plank stays fixed across dock roots; only the + leaves with its page when absent on the target.
      const fab = root.querySelector<HTMLElement>(CREATE_FAB);
      if (fab && !create) others.push(fab.animate(springFrames(0, -direction * width, duration, pixelX), timing));
      const started: Slide = {
        slot: target, commit, from, to, speed: 0, track: moveTrack(track, from, to, 0), others,
      };
      track.dataset.dockSliding = "true";
      track.style.willChange = "transform";
      running.current = started;
      pending.set(target);
      if (plan.asyncMountDuringSlide && onStart) {
        window.requestAnimationFrame(() => onStart());
      }
      landWhenDone(started);
      return true;
    };

    return { putAway, slideTo };
  }, [pending, rootRef]);

  useLayoutEffect(() => {
    const from = previousSlot.current;
    const fromView = previousView.current;
    previousSlot.current = slot;
    previousView.current = view;
    if (landing.current) return;
    // Opening a conversation can cover the dock while its slot is unchanged.
    // The previous slide must not commit over the newly opened screen.
    if (running.current && (!tabRootShowing || from !== slot)) controller.putAway(running.current);
    if (from === slot) return;
    const track = trackRef.current;
    trackSlide.current?.cancel();
    trackSlide.current = null;
    if (track && !reducedMotion()) {
      track.dataset.dockSliding = "true";
      track.style.willChange = "transform";
      const duration = springDuration(Math.abs(slot - from) * window.innerWidth, 0);
      const animation = track.animate(springFrames(from * -25, slot * -25, duration, (value) => `translate3d(${value}%, 0, 0)`),
        { duration: duration * 1000, easing: "linear" });
      trackSlide.current = animation;
      void animation.finished.finally(() => {
        if (trackSlide.current === animation) {
          trackSlide.current = null;
          if (!running.current) {
            track.style.removeProperty("will-change");
            delete track.dataset.dockSliding;
          }
        }
      });
      startAfterPaint([animation]);
    }
    const tapped = tabTapped.current;
    tabTapped.current = false;
    // Dock root tabs share the same fixed Space wood plank; only morph the wood plank
    // in place when leaving a view whose wood plank had a different title/length (e.g. a More child).
    const sameRootSign = DOCK_TAB_VIEWS.includes(fromView) && DOCK_TAB_VIEWS.includes(view);
    if (tapped && tabRootShowing && !sameRootSign) {
      store.set({ key: performance.now(), direction: slot > from ? 1 : -1, span: Math.abs(slot - from), leavingView: fromView });
    }
  }, [controller, slot, store, tabRootShowing, tabTapped, view]);

  useEffect(() => () => {
    if (running.current) controller.putAway(running.current);
  }, [controller]);

  return useMemo(() => ({ ...store, trackRef, pending, slideTo: controller.slideTo }), [controller, pending, store]);
}

/**
 * Morphs the fixed top wood plank's visible length and inner text in place when a
 * dock tab switch changes the top bar title (e.g. leaving a More child view for a
 * dock root), without translating the wood plank horizontally off-screen.
 */
export function morphDockTabSign(
  root: HTMLElement,
  slide: DockTabSlide,
): { finished: Promise<unknown>; cleanup: () => void } | null {
  if (reducedMotion()) return null;
  const bar = root.querySelector<HTMLElement>(LIVE_TOP_BAR);
  const ghost = root.querySelector<HTMLElement>(".app-dock-tab-slide-outgoing");
  root.dataset.dockSignMorph = "true";
  const pair = readWoodSignPair(ghost, bar);
  if (!pair || !pair.changed) {
    delete root.dataset.dockSignMorph;
    return null;
  }
  const duration = springDuration(slide.span * window.innerWidth, 0);
  const arrivingGlyphs = bar ? Array.from(bar.querySelectorAll<HTMLElement>(".app-mobile-search-icon")) : [];
  const leavingGlyphs = ghost ? Array.from(ghost.querySelectorAll<HTMLElement>(".app-mobile-search-icon")) : [];
  const extraPoses = (p: number): Array<[HTMLElement, WoodSignPose]> => {
    const out: Array<[HTMLElement, WoodSignPose]> = [];
    for (const g of leavingGlyphs) out.push([g, { opacity: String(Math.max(0, 1 - GLYPH_FADE * p)) }]);
    for (const g of arrivingGlyphs) out.push([g, { opacity: String(Math.max(0, 1 - GLYPH_FADE * (1 - p))) }]);
    return out;
  };
  const { animations, cleanup: stopMorph } = animateWoodSignSpring(pair, duration, slide.direction, extraPoses);
  startAfterPaint(animations);
  const cleanup = () => {
    stopMorph();
    delete root.dataset.dockSignMorph;
  };
  return {
    finished: Promise.all(animations.map((anim) => anim.finished)),
    cleanup,
  };
}
