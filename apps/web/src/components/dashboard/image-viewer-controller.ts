import {
  ivcPlanCloseTransition,
  ivcPlanDismissStep,
  ivcPlanKeyDownAction,
  ivcPlanNavigate,
  ivcPlanOpenTransition,
  ivcPlanPressTransition,
  ivcPlanRenderDiff,
  ivcPlanSpringAlreadyThere,
  ivcPlanTapAction,
  ivcPlanWheelAction,
  ivcPlanWillChange,
} from "#mbt/component_engines";
import {
  FIT_VIEW, SPRING_KEYFRAMES, ZOOMED_SCALE, advanceChannel, clamp, coastChannel, createChannel,
  doubleTapView, elasticScale, elasticView, evaluateSpring, holdChannel, landingVelocity, maxZoom,
  panLimits, pinchView, recordSample, releaseVelocity, resist, sampleImageKeyframes, sampleOpacityKeyframes,
  settleView, shouldDismiss, springChannel, springDurationMs, swipeDirection, thumbnailView, zoomAt,
  type CenteredRect, type Channel, type MotionSample, type Point, type Size, type Spring, type SpringTrack, type ViewTransform,
} from "./image-viewer-motion";
import { whenQuiet } from "./start-after-paint";

export type GalleryImage = { id: string; name: string; src: string };
export type ImageViewerState = {
  images: readonly GalleryImage[]; activeId: string; onActiveChange: (id: string) => void;
  onClose: () => void; originFor?: (id: string) => HTMLElement | null;
};
export type ImageViewerHost = {
  viewport: () => HTMLElement | null; track: () => HTMLElement | null; backdrop: () => HTMLElement | null;
  chrome: () => HTMLElement | null; zoomOut?: () => HTMLButtonElement | null; zoomReadout?: () => HTMLButtonElement | null;
  images: ReadonlyMap<string, HTMLImageElement>; state: () => ImageViewerState;
};

export const SLIDE_GAP = 24;
export const ZOOM_STEP = 1.6;

const OPEN: Spring = { response: 340, damping: 1 };
const OPEN_FADE: Spring = { response: 120, damping: 1 };
const CLOSE: Spring = { response: 280, damping: 1 };
const PAGE: Spring = { response: 380, damping: 1 };
const ZOOM: Spring = { response: 340, damping: 1 };
const WHEEL: Spring = { response: 170, damping: 1 };
const EDGE: Spring = { response: 420, damping: 1 };
const RETURN: Spring = { response: 380, damping: 0.86 };
const FADE: Spring = { response: 260, damping: 1 };
const DOUBLE_TAP_MS = 300;

type Pinch = { kind: "pinch"; ids: [number, number]; startAnchor: Point; anchor: Point; startDistance: number; from: ViewTransform; raw: number };
type Gesture =
  | { kind: "idle" }
  | { kind: "press"; id: number; start: Point; time: number; pointerType: string; onImage: boolean }
  | { kind: "pan"; id: number; start: Point; from: ViewTransform; samples: MotionSample[]; pinch?: Pinch }
  | { kind: "swipe"; id: number; start: Point; from: number; samples: MotionSample[] }
  | { kind: "dismiss"; id: number; start: Point; from: ViewTransform; samples: MotionSample[] }
  | Pinch;
type SafariGestureEvent = Event & { scale?: number; clientX?: number; clientY?: number };

const prefersReducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export function createImageViewer(host: ImageViewerHost) {
  const motion = {
    x: createChannel(0, 0.5), y: createChannel(0, 0.5), scale: createChannel(1, 0.001),
    track: createChannel(0, 0.5), backdrop: createChannel(0, 0.004), opacity: createChannel(0, 0.004),
  };
  const channels: Channel[] = Object.values(motion);
  const pointers = new Map<number, Point>();
  const createdAt = performance.now();
  let gesture: Gesture = { kind: "idle" };
  let naturalScale = 1;
  let opened = false;
  let closing = false;
  let closed = false;
  let fadeOut = false;
  let frame: number | null = null;
  let renderFrame: number | null = null;
  let lastFrame = 0;
  let restCallbacks: Array<() => void> = [];
  let pendingShift: { shift: number; velocity: number; time: number } | null = null;
  let shownId = host.state().activeId;
  let lastTap: { time: number; point: Point; pointerType: string } | null = null;
  let tapTimer: ReturnType<typeof setTimeout> | null = null;
  let closeTimer: ReturnType<typeof setTimeout> | null = null;
  let safariPinch: { from: ViewTransform; anchor: Point } | null = null;
  let zoomReport: { zoomed: boolean; percent: number } | null = null;
  let syncedZoomViewport: HTMLElement | null = null;
  let syncedZoomOut: HTMLButtonElement | null = null;
  let syncedZoomReadout: HTMLButtonElement | null = null;
  let promotedImage: HTMLImageElement | null = null;
  let promotedTrack: HTMLElement | null = null;
  const written = { image: null as HTMLImageElement | null, imageTransform: "", imageOpacity: "", track: null as HTMLElement | null, trackTransform: "", trackOpacity: "", backdrop: null as HTMLElement | null, backdropOpacity: "", chrome: null as HTMLElement | null, chromeOpacity: "" };
  let cachedViewport: { left: number; top: number; right: number; bottom: number; width: number; height: number } | null = null;
  let cachedImage: { element: HTMLImageElement; width: number; height: number } | null = null;
  let mountCancel: (() => void) | null = null;
  type CompositorJob = { cancelWait?: () => void; animations: Animation[]; duration: number; channels: Array<{ channel: Channel; track: SpringTrack }>; willChangeElements: HTMLElement[]; isOpen: boolean };
  let compositor: CompositorJob | null = null;

  const activeImage = () => host.images.get(host.state().activeId) ?? null;
  const invalidateLayout = () => { cachedViewport = null; cachedImage = null; };
  const viewportRect = () => {
    if (cachedViewport) return cachedViewport;
    const vp = host.viewport();
    if (!vp) return null;
    const r = vp.getBoundingClientRect();
    const m = { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
    if (m.width > 0 && m.height > 0) cachedViewport = m;
    return m;
  };
  const viewportSize = (): Size => { const r = viewportRect(); return r ? { width: r.width, height: r.height } : { width: 0, height: 0 }; };
  const imageSize = (): Size => {
    const img = activeImage();
    if (!img) return { width: 0, height: 0 };
    if (cachedImage?.element === img) return { width: cachedImage.width, height: cachedImage.height };
    const width = img.offsetWidth; const height = img.offsetHeight;
    if (width > 0 && height > 0) cachedImage = { element: img, width, height };
    return { width, height };
  };
  const pageWidth = () => viewportSize().width + SLIDE_GAP;
  const currentView = (): ViewTransform => ({ scale: motion.scale.value, x: motion.x.value, y: motion.y.value });
  const headingFor = (ch: Channel) => compositor?.channels.find((e) => e.channel === ch)?.track.target ?? (ch.mode === "spring" ? ch.target : ch.value);
  const headingView = (): ViewTransform => ({ scale: headingFor(motion.scale), x: headingFor(motion.x), y: headingFor(motion.y) });
  const local = (e: { clientX?: number; clientY?: number }): Point => {
    const r = viewportRect();
    return !r || typeof e.clientX !== "number" || typeof e.clientY !== "number" ? { x: 0, y: 0 } : { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 };
  };
  const measureNaturalScale = () => {
    const img = activeImage(); const size = imageSize();
    naturalScale = img && size.width > 0 && img.naturalWidth > 0 ? Math.max(1, img.naturalWidth / size.width) : 1;
  };
  const resetWritten = () => { written.image = null; written.track = null; written.backdrop = null; written.chrome = null; };

  function syncWillChange() {
    const image = activeImage();
    const track = host.track();
    const plan = JSON.parse(ivcPlanWillChange(JSON.stringify({
      closed, gestureKind: gesture.kind, hasImage: Boolean(image), hasTrack: Boolean(track),
      hasSafariPinch: safariPinch !== null,
      imageChannelsMoving: motion.x.mode !== "rest" || motion.y.mode !== "rest" || motion.scale.mode !== "rest" || motion.opacity.mode !== "rest",
      trackChannelMoving: motion.track.mode !== "rest",
      compositorHasImage: Boolean(image && compositor?.willChangeElements.includes(image)),
      compositorHasTrack: Boolean(track && compositor?.willChangeElements.includes(track)),
    }))) as { imageActive: boolean; trackActive: boolean };
    const nextImg = plan.imageActive ? image : null;
    if (promotedImage && promotedImage !== nextImg) { promotedImage.style.willChange = ""; promotedImage = null; }
    if (nextImg && promotedImage !== nextImg) { if (!nextImg.style.willChange) nextImg.style.willChange = "transform"; promotedImage = nextImg; }
    const nextTrk = plan.trackActive ? track : null;
    if (promotedTrack && promotedTrack !== nextTrk) { promotedTrack.style.willChange = ""; promotedTrack = null; }
    if (nextTrk && promotedTrack !== nextTrk) { if (!nextTrk.style.willChange) nextTrk.style.willChange = "transform"; promotedTrack = nextTrk; }
  }

  function render() {
    const heading = compositor?.isOpen ? FIT_VIEW.scale : headingFor(motion.scale);
    const d = JSON.parse(ivcPlanRenderDiff(JSON.stringify({
      x: motion.x.value, y: motion.y.value, scale: motion.scale.value, opacity: motion.opacity.value,
      track: motion.track.value, backdrop: motion.backdrop.value, fadeOut, heading, zoomedScale: ZOOMED_SCALE, naturalScale,
    }))) as { imageTransform: string; imageOpacity: string; trackTransform: string; trackOpacity: string; backdropOpacity: string; zoomed: boolean; percent: number; zoomTitle: string; zoomAria: string; zoomText: string };

    const image = activeImage();
    if (image) {
      if (written.image !== image || d.imageTransform !== written.imageTransform) { written.imageTransform = d.imageTransform; image.style.transform = d.imageTransform; }
      if (written.image !== image || d.imageOpacity !== written.imageOpacity) { written.imageOpacity = d.imageOpacity; image.style.opacity = d.imageOpacity; }
      written.image = image;
    }
    const track = host.track();
    if (track) {
      if (written.track !== track || d.trackTransform !== written.trackTransform) { written.trackTransform = d.trackTransform; track.style.transform = d.trackTransform; }
      if (written.track !== track || d.trackOpacity !== written.trackOpacity) { written.trackOpacity = d.trackOpacity; track.style.opacity = d.trackOpacity; }
      written.track = track;
    }
    const backdropEl = host.backdrop();
    if (backdropEl && (written.backdrop !== backdropEl || d.backdropOpacity !== written.backdropOpacity)) {
      written.backdrop = backdropEl; written.backdropOpacity = d.backdropOpacity; backdropEl.style.opacity = d.backdropOpacity;
    }
    const chrome = host.chrome();
    if (chrome && (written.chrome !== chrome || d.backdropOpacity !== written.chromeOpacity)) {
      written.chrome = chrome; written.chromeOpacity = d.backdropOpacity; chrome.style.opacity = d.backdropOpacity;
    }
    const zoomedChanged = !zoomReport || zoomReport.zoomed !== d.zoomed;
    const percentChanged = !zoomReport || zoomReport.percent !== d.percent;
    const viewport = host.viewport(); const zoomOut = host.zoomOut?.() ?? null; const zoomReadout = host.zoomReadout?.() ?? null;
    if (viewport && (zoomedChanged || syncedZoomViewport !== viewport)) {
      syncedZoomViewport = viewport;
      if (d.zoomed) viewport.dataset.zoomed = "true"; else delete viewport.dataset.zoomed;
    }
    if (zoomOut && (zoomedChanged || syncedZoomOut !== zoomOut)) { syncedZoomOut = zoomOut; zoomOut.disabled = !d.zoomed; }
    if (zoomReadout && (zoomedChanged || percentChanged || syncedZoomReadout !== zoomReadout)) {
      syncedZoomReadout = zoomReadout; zoomReadout.title = d.zoomTitle; zoomReadout.setAttribute("aria-label", d.zoomAria); zoomReadout.textContent = d.zoomText;
    }
    if (zoomedChanged || percentChanged) zoomReport = { zoomed: d.zoomed, percent: d.percent };
  }

  const cancelScheduledRender = () => { if (renderFrame !== null) { cancelAnimationFrame(renderFrame); renderFrame = null; } };
  const scheduleRender = () => {
    if (frame !== null || renderFrame !== null) return;
    if (typeof requestAnimationFrame !== "function") { render(); return; }
    renderFrame = requestAnimationFrame(() => { renderFrame = null; render(); });
  };
  const flushRender = () => { cancelScheduledRender(); render(); };
  const stopLoop = () => { if (frame !== null) cancelAnimationFrame(frame); frame = null; lastFrame = 0; };
  function tick(now: number) {
    const dt = lastFrame === 0 ? 16 : clamp(now - lastFrame, 0, 50);
    lastFrame = now;
    let moving = false;
    for (const ch of channels) moving = advanceChannel(ch, dt) || moving;
    render();
    if (moving) { frame = requestAnimationFrame(tick); return; }
    frame = null; lastFrame = 0; syncWillChange();
    const cbs = restCallbacks; restCallbacks = [];
    for (const cb of cbs) cb();
  }
  const startLoop = () => { cancelScheduledRender(); syncWillChange(); if (frame === null) { lastFrame = 0; frame = requestAnimationFrame(tick); } };
  const trackOf = (ch: Channel, target: number, spring: Spring, velocity = ch.velocity): SpringTrack => ({ from: { value: ch.value, velocity }, target, spring, epsilon: ch.epsilon });
  const clearWillChange = (els: HTMLElement[]) => { for (const el of els) el.style.willChange = ""; };

  function absorbCompositor(settleOpenFade = true) {
    const job = compositor;
    if (!job) return;
    compositor = null; job.cancelWait?.();
    if (job.animations.length > 0) {
      const elapsed = clamp(Number(job.animations[0]?.currentTime ?? 0), 0, job.duration);
      for (const { channel, track } of job.channels) {
        const s = evaluateSpring(track.from, track.target, elapsed, track.spring);
        channel.value = s.value; channel.velocity = s.velocity; channel.target = s.value; channel.mode = "rest";
      }
      for (const anim of job.animations) anim.cancel();
      resetWritten();
    }
    clearWillChange(job.willChangeElements); promotedImage = null; promotedTrack = null; flushRender();
    if (settleOpenFade && job.isOpen && !closing && !closed) {
      if (motion.opacity.value < 1) { springChannel(motion.opacity, 1, FADE); startLoop(); }
      if (motion.backdrop.value < 1) { springChannel(motion.backdrop, 1, FADE); startLoop(); }
    }
    syncWillChange();
  }

  function runCompositor(options: { image?: HTMLImageElement | null; x?: SpringTrack; y?: SpringTrack; scale?: SpringTrack; opacity?: SpringTrack; backdrop?: SpringTrack; track?: SpringTrack; waitQuiet: boolean; isOpen: boolean; onFinish?: () => void }): boolean {
    if (typeof Element === "undefined" || typeof Element.prototype.animate !== "function") return false;
    absorbCompositor(false); cancelScheduledRender(); stopLoop();
    const bound: Array<{ channel: Channel; track: SpringTrack }> = [];
    for (const [ch, tr] of [[motion.x, options.x], [motion.y, options.y], [motion.scale, options.scale], [motion.opacity, options.opacity], [motion.backdrop, options.backdrop], [motion.track, options.track]] as const) {
      if (tr) bound.push({ channel: ch, track: tr });
    }
    if (bound.length === 0) { syncWillChange(); options.onFinish?.(); return true; }
    const duration = springDurationMs(bound.map((e) => e.track));
    const willChangeElements: HTMLElement[] = [];
    if (options.image) { options.image.style.willChange = options.opacity ? "transform, opacity" : "transform"; willChangeElements.push(options.image); }
    const trackEl = options.track ? host.track() : null;
    if (trackEl) { trackEl.style.willChange = "transform"; willChangeElements.push(trackEl); }
    const job: CompositorJob = { animations: [], duration, channels: bound, willChangeElements, isOpen: options.isOpen };
    compositor = job; syncWillChange(); render();
    const finishJob = (cancelAnims: boolean) => {
      compositor = null;
      for (const { channel, track } of job.channels) holdChannel(channel, track.target);
      if (cancelAnims) for (const a of job.animations) a.cancel();
      clearWillChange(job.willChangeElements); promotedImage = null; promotedTrack = null; resetWritten(); render(); syncWillChange(); options.onFinish?.();
    };
    const play = () => {
      if (compositor !== job || closed) return;
      const timing: KeyframeAnimationOptions = { duration, easing: "linear", fill: "forwards" };
      const animations: Animation[] = [];
      if (options.image && options.x && options.y && options.scale) animations.push(options.image.animate(sampleImageKeyframes({ x: options.x, y: options.y, scale: options.scale, opacity: options.opacity }, duration), timing));
      if (options.backdrop) {
        const frames = sampleOpacityKeyframes(options.backdrop, duration);
        for (const el of [host.backdrop(), host.chrome(), fadeOut ? host.track() : null]) if (el) animations.push(el.animate(frames, timing));
      }
      if (options.track && trackEl) {
        const ts = options.track;
        animations.push(trackEl.animate(Array.from({ length: SPRING_KEYFRAMES + 1 }, (_, i) => ({
          transform: `translate3d(${i === SPRING_KEYFRAMES ? ts.target : evaluateSpring(ts.from, ts.target, (duration * i) / SPRING_KEYFRAMES, ts.spring).value}px, 0, 0)`,
        })), timing));
      }
      job.animations = animations;
      if (animations.length === 0) return finishJob(false);
      void Promise.allSettled(animations.map((a) => a.finished)).then(() => { if (compositor === job) finishJob(true); });
    };
    if (options.waitQuiet) job.cancelWait = whenQuiet(play); else play();
    return true;
  }

  const holdView = (v: ViewTransform) => { holdChannel(motion.scale, v.scale); holdChannel(motion.x, v.x); holdChannel(motion.y, v.y); };

  function springView(target: ViewTransform, spring: Spring, velocity?: Point) {
    const vx = velocity?.x ?? motion.x.velocity; const vy = velocity?.y ?? motion.y.velocity; const vs = motion.scale.velocity;
    if (ivcPlanSpringAlreadyThere(motion.scale.value, motion.x.value, motion.y.value, target.scale, target.x, target.y, vs, vx, vy, motion.scale.epsilon, motion.x.epsilon) || prefersReducedMotion()) {
      holdView(target); flushRender(); syncWillChange(); return;
    }
    const image = activeImage();
    if (image && motion.x.mode !== "coast" && motion.y.mode !== "coast" && restCallbacks.length === 0 && runCompositor({
      image, x: trackOf(motion.x, target.x, spring, vx), y: trackOf(motion.y, target.y, spring, vy), scale: trackOf(motion.scale, target.scale, spring, vs),
      opacity: motion.opacity.mode === "spring" ? trackOf(motion.opacity, motion.opacity.target, motion.opacity.spring) : undefined,
      backdrop: motion.backdrop.mode === "spring" ? trackOf(motion.backdrop, motion.backdrop.target, motion.backdrop.spring) : undefined,
      track: motion.track.mode === "spring" ? trackOf(motion.track, motion.track.target, motion.track.spring) : undefined,
      waitQuiet: false, isOpen: false,
    })) return;
    springChannel(motion.scale, target.scale, spring);
    springChannel(motion.x, target.x, spring, velocity?.x);
    springChannel(motion.y, target.y, spring, velocity?.y);
    startLoop();
  }

  const restingView = (view: ViewTransform, anchor?: Point) => {
    const s = settleView(view, imageSize(), viewportSize(), maxZoom(naturalScale), anchor);
    return s.scale <= ZOOMED_SCALE ? FIT_VIEW : s;
  };
  const settleStrayView = () => { const v = currentView(); const t = restingView(v); if (t.scale !== v.scale || t.x !== v.x || t.y !== v.y) springView(t, ZOOM); };
  const settleTrack = () => { if (motion.track.mode === "rest" && motion.track.value !== 0) { springChannel(motion.track, 0, PAGE); startLoop(); } };
  const cancelTapTimer = () => { if (tapTimer !== null) { clearTimeout(tapTimer); tapTimer = null; } };

  function thumbnailRect(): CenteredRect | null {
    const { activeId, originFor } = host.state();
    const el = originFor?.(activeId); const fb = viewportRect();
    if (!el || !fb) return null;
    const b = el.getBoundingClientRect();
    if (b.width < 1 || b.height < 1 || b.bottom <= fb.top || b.top >= fb.bottom || b.right <= fb.left || b.left >= fb.right) return null;
    return { x: b.left + b.width / 2 - (fb.left + fb.width / 2), y: b.top + b.height / 2 - (fb.top + fb.height / 2), width: b.width, height: b.height };
  }

  function open() {
    opened = true; mountCancel?.(); mountCancel = null; absorbCompositor(false);
    const origin = thumbnailRect(); const size = imageSize(); const image = activeImage();
    const fromThumb = origin && size.width > 0 && size.height > 0 ? thumbnailView(origin, size) : null;
    const plan = JSON.parse(ivcPlanOpenTransition(JSON.stringify({
      reducedMotion: prefersReducedMotion(), hasOrigin: Boolean(origin), sizeWidth: size.width, sizeHeight: size.height,
      elapsedMs: performance.now() - createdAt, originWidth: origin?.width ?? 0, originHeight: origin?.height ?? 0,
      fromScale: fromThumb?.scale ?? 1, backdropValue: motion.backdrop.value,
    }))) as { mode: "reduced" | "thumbnail" | "fade"; startScale?: number; startOpacity?: number; opacitySpring?: "open_fade" | "fade" | "none"; fadeBackdrop?: boolean };
    if (plan.mode === "reduced") { holdView(FIT_VIEW); holdChannel(motion.opacity, 1); holdChannel(motion.backdrop, 1); render(); return; }
    holdView(plan.mode === "thumbnail" ? fromThumb! : { scale: plan.startScale!, x: 0, y: 0 });
    holdChannel(motion.opacity, plan.startOpacity!);
    const opacityTrack = plan.opacitySpring === "open_fade" ? trackOf(motion.opacity, 1, OPEN_FADE, 0) : plan.opacitySpring === "fade" ? trackOf(motion.opacity, 1, FADE, 0) : undefined;
    const backdropTrack = plan.fadeBackdrop ? trackOf(motion.backdrop, 1, FADE) : undefined;
    if (runCompositor({ image, x: trackOf(motion.x, FIT_VIEW.x, OPEN, 0), y: trackOf(motion.y, FIT_VIEW.y, OPEN, 0), scale: trackOf(motion.scale, FIT_VIEW.scale, OPEN, 0), opacity: opacityTrack, backdrop: backdropTrack, waitQuiet: true, isOpen: true })) return;
    springView(FIT_VIEW, OPEN);
    if (opacityTrack) springChannel(motion.opacity, 1, opacityTrack.spring);
    if (backdropTrack) springChannel(motion.backdrop, 1, FADE);
    render(); startLoop();
  }

  function finishClose() {
    if (closed) return;
    closed = true; mountCancel?.(); mountCancel = null; absorbCompositor(false); cancelScheduledRender(); stopLoop(); syncWillChange();
    if (closeTimer !== null) clearTimeout(closeTimer);
    host.state().onClose();
  }

  function requestClose(velocity: Point = { x: 0, y: 0 }) {
    if (closing) return;
    closing = true; mountCancel?.(); mountCancel = null; absorbCompositor(false); cancelTapTimer(); gesture = { kind: "idle" }; pointers.clear();
    const origin = thumbnailRect(); const size = imageSize(); const image = activeImage();
    const hasOrigin = Boolean(origin && image?.complete && image.naturalWidth > 0 && size.width > 0);
    const plan = JSON.parse(ivcPlanCloseTransition(JSON.stringify({
      reducedMotion: prefersReducedMotion(), hasOrigin, vx: velocity.x, vy: velocity.y,
      x: motion.x.value, y: motion.y.value, scale: motion.scale.value, viewportHeight: viewportSize().height,
      trackValue: motion.track.value, trackVelocity: motion.track.velocity,
    }))) as { mode: "reduced" | "thumbnail" | "fade"; fadeOut?: boolean; targetX?: number; targetY?: number; targetScale?: number; animateTrack?: boolean };
    if (plan.mode === "reduced") return finishClose();
    let xTrack: SpringTrack; let yTrack: SpringTrack; let scaleTrack: SpringTrack; let opacityTrack: SpringTrack | undefined;
    if (plan.mode === "thumbnail" && origin) {
      const to = thumbnailView(origin, size);
      xTrack = trackOf(motion.x, to.x, CLOSE, velocity.x); yTrack = trackOf(motion.y, to.y, CLOSE, velocity.y);
      scaleTrack = trackOf(motion.scale, to.scale, CLOSE, 0); opacityTrack = trackOf(motion.opacity, 0, FADE, 0);
    } else {
      fadeOut = true;
      xTrack = trackOf(motion.x, plan.targetX!, CLOSE, velocity.x); yTrack = trackOf(motion.y, plan.targetY!, CLOSE, velocity.y);
      scaleTrack = trackOf(motion.scale, plan.targetScale!, CLOSE, 0);
    }
    const trackTrack = plan.animateTrack ? trackOf(motion.track, 0, PAGE) : undefined;
    const backdropTrack = trackOf(motion.backdrop, 0, FADE);
    closeTimer = setTimeout(finishClose, 700);
    if (runCompositor({ image, x: xTrack, y: yTrack, scale: scaleTrack, opacity: opacityTrack, backdrop: backdropTrack, track: trackTrack, waitQuiet: false, isOpen: false, onFinish: finishClose })) return;
    springChannel(motion.x, xTrack.target, xTrack.spring, xTrack.from.velocity);
    springChannel(motion.y, yTrack.target, yTrack.spring, yTrack.from.velocity);
    springChannel(motion.scale, scaleTrack.target, scaleTrack.spring, scaleTrack.from.velocity);
    if (opacityTrack) springChannel(motion.opacity, opacityTrack.target, opacityTrack.spring, 0);
    springChannel(motion.track, 0, PAGE); springChannel(motion.backdrop, 0, FADE);
    restCallbacks.push(finishClose); startLoop();
  }

  function navigate(direction: -1 | 1, velocity = 0) {
    const { images, activeId, onActiveChange } = host.state();
    const plan = JSON.parse(ivcPlanNavigate(closing, images.length, images.findIndex((i) => i.id === activeId), direction, Boolean(pendingShift), pendingShift ? performance.now() - pendingShift.time : 0)) as { action: "ignore" | "nudge" | "step"; nextIndex?: number };
    if (plan.action === "ignore") return;
    if (plan.action === "nudge") { springChannel(motion.track, 0, PAGE, velocity || -direction * 1.2); startLoop(); return; }
    cancelTapTimer();
    pendingShift = { shift: direction, velocity, time: performance.now() };
    onActiveChange(images[plan.nextIndex!]!.id);
  }

  function resetOffscreen() {
    const { activeId } = host.state();
    for (const [id, img] of host.images) { if (id !== activeId) { img.style.transform = ""; img.style.opacity = ""; img.style.willChange = ""; } }
  }

  function activeChanged() {
    const { activeId } = host.state();
    if (activeId === shownId) return;
    shownId = activeId; absorbCompositor(false); invalidateLayout();
    const shift = pendingShift; pendingShift = null; cancelTapTimer(); lastTap = null; gesture = { kind: "idle" }; pointers.clear();
    opened = true; resetWritten(); holdView(FIT_VIEW); holdChannel(motion.opacity, 1);
    if (motion.backdrop.value < 1) { springChannel(motion.backdrop, 1, FADE); startLoop(); }
    measureNaturalScale();
    if (!shift || prefersReducedMotion()) { holdChannel(motion.track, 0); resetOffscreen(); flushRender(); syncWillChange(); return; }
    const width = pageWidth();
    const offset = clamp(motion.track.value + shift.shift * width, -width, width);
    holdChannel(motion.track, offset);
    springChannel(motion.track, 0, PAGE, landingVelocity(offset, 0, shift.velocity, PAGE));
    restCallbacks.push(resetOffscreen); render(); startLoop();
  }

  const toggleZoom = (anchor: Point) => { absorbCompositor(); springView(doubleTapView(currentView(), anchor, imageSize(), viewportSize(), naturalScale), ZOOM); };
  const zoomBy = (factor: number) => { if (!closing) { const base = headingView(); absorbCompositor(); springView(restingView(zoomAt(base, base.scale * factor, { x: 0, y: 0 })), ZOOM); } };
  const toggleActualSize = () => { if (!closing) { const base = headingView(); absorbCompositor(); springView(Math.abs(base.scale - naturalScale) < 0.01 ? FIT_VIEW : restingView(zoomAt(base, naturalScale, { x: 0, y: 0 })), ZOOM); } };
  const resetZoom = () => { if (!closing) { absorbCompositor(); springView(FIT_VIEW, ZOOM); } };

  function beginPinch() {
    const entries = Array.from(pointers.entries()).slice(0, 2);
    if (entries.length < 2) return;
    const [[firstId, first], [secondId, second]] = entries;
    const anchor = midpoint(first, second);
    gesture = { kind: "pinch", ids: [firstId, secondId], startAnchor: anchor, anchor, startDistance: Math.max(1, distance(first, second)), from: currentView(), raw: motion.scale.value };
    syncWillChange();
  }

  function pointerDown(event: PointerEvent) {
    if (closing) { event.stopPropagation(); finishClose(); return; }
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.stopPropagation();
    const vp = host.viewport();
    if (pointers.size >= 2 || !vp) return;
    try { vp.setPointerCapture(event.pointerId); } catch {}
    const point = local(event);
    pointers.set(event.pointerId, point);
    absorbCompositor(); holdView(currentView()); holdChannel(motion.track);
    if (pointers.size === 1) {
      cancelTapTimer();
      gesture = { kind: "press", id: event.pointerId, start: point, time: event.timeStamp, pointerType: event.pointerType, onImage: event.target === activeImage() };
      return;
    }
    if (gesture.kind === "swipe") { springChannel(motion.track, 0, PAGE); startLoop(); }
    if (gesture.kind === "dismiss") { springChannel(motion.backdrop, 1, FADE); startLoop(); }
    beginPinch();
  }

  function pointerMove(event: PointerEvent) {
    event.stopPropagation();
    if (!pointers.has(event.pointerId)) return;
    const point = local(event);
    pointers.set(event.pointerId, point);
    if (gesture.kind === "press") {
      if (event.pointerId !== gesture.id) return;
      const nextKind = ivcPlanPressTransition(point.x - gesture.start.x, point.y - gesture.start.y, gesture.pointerType, motion.scale.value, ZOOMED_SCALE);
      if (nextKind === "stay") return;
      cancelTapTimer(); lastTap = null;
      const { id, start } = gesture;
      const samples: MotionSample[] = [{ ...start, time: gesture.time }];
      gesture = nextKind === "pan" ? { kind: "pan", id, start, from: currentView(), samples }
        : nextKind === "swipe" ? { kind: "swipe", id, start, from: motion.track.value, samples }
        : { kind: "dismiss", id, start, from: currentView(), samples };
      syncWillChange();
    }
    const time = event.timeStamp;
    if (gesture.kind === "pan" && event.pointerId === gesture.id) {
      recordSample(gesture.samples, { ...point, time });
      const next = elasticView({ scale: gesture.from.scale, x: gesture.from.x + point.x - gesture.start.x, y: gesture.from.y + point.y - gesture.start.y }, imageSize(), viewportSize());
      holdChannel(motion.x, next.x); holdChannel(motion.y, next.y);
    } else if (gesture.kind === "swipe" && event.pointerId === gesture.id) {
      recordSample(gesture.samples, { ...point, time });
      const w = pageWidth(); const off = gesture.from + point.x - gesture.start.x;
      holdChannel(motion.track, host.state().images.length > 1 ? clamp(off, -w, w) : resist(off, 0, 0, w));
    } else if (gesture.kind === "dismiss" && event.pointerId === gesture.id) {
      recordSample(gesture.samples, { ...point, time });
      const s = JSON.parse(ivcPlanDismissStep(gesture.from.x, gesture.from.y, gesture.from.scale, point.x - gesture.start.x, point.y - gesture.start.y, viewportSize().height)) as { x: number; y: number; scale: number; backdrop: number };
      holdChannel(motion.x, s.x); holdChannel(motion.y, s.y); holdChannel(motion.scale, s.scale); holdChannel(motion.backdrop, s.backdrop);
    } else if (gesture.kind === "pinch") {
      const first = pointers.get(gesture.ids[0]); const second = pointers.get(gesture.ids[1]);
      if (!first || !second) return;
      gesture.raw = gesture.from.scale * (distance(first, second) / gesture.startDistance);
      gesture.anchor = midpoint(first, second);
      holdView(elasticView(pinchView(gesture.from, gesture.startAnchor, gesture.anchor, elasticScale(gesture.raw, maxZoom(naturalScale))), imageSize(), viewportSize()));
    } else return;
    scheduleRender();
  }

  function endPan(velocity: Point, pinch?: Pinch) {
    if (pinch && pinch.from.scale <= ZOOMED_SCALE && pinch.raw < 0.75) return requestClose();
    settleTrack();
    if (pinch || motion.scale.value < 1 || motion.scale.value > maxZoom(naturalScale)) return springView(restingView(currentView(), pinch?.anchor), EDGE, { x: 0, y: 0 });
    const limits = panLimits(imageSize(), viewportSize(), motion.scale.value);
    coastChannel(motion.x, -limits.x, limits.x, velocity.x, EDGE);
    coastChannel(motion.y, -limits.y, limits.y, velocity.y, EDGE);
    startLoop();
  }

  function tap(press: Extract<Gesture, { kind: "press" }>, point: Point, time: number) {
    settleStrayView(); settleTrack();
    const plan = JSON.parse(ivcPlanTapAction(JSON.stringify({
      pressTime: press.time, upTime: time, pointerType: press.pointerType, onImage: press.onImage,
      zoomed: motion.scale.value > ZOOMED_SCALE, hasPrevTap: Boolean(lastTap),
      prevPointerType: lastTap?.pointerType ?? "", prevTime: lastTap?.time ?? 0,
      prevDistance: lastTap ? distance(lastTap.point, point) : 9999,
    }))) as { action: "ignore" | "toggle_zoom" | "reset_zoom" | "close_now" | "close_delayed"; clearLastTap?: boolean; saveLastTap?: boolean };
    if (plan.clearLastTap) { lastTap = null; cancelTapTimer(); }
    if (plan.saveLastTap) lastTap = { time, point, pointerType: press.pointerType };
    if (plan.action === "toggle_zoom") toggleZoom(point);
    else if (plan.action === "reset_zoom") resetZoom();
    else if (plan.action === "close_now") requestClose();
    else if (plan.action === "close_delayed") { cancelTapTimer(); tapTimer = setTimeout(() => { tapTimer = null; requestClose(); }, DOUBLE_TAP_MS); }
  }

  function pointerUp(event: PointerEvent) {
    if (!pointers.has(event.pointerId)) return;
    event.stopPropagation();
    const point = local(event); pointers.delete(event.pointerId);
    const ended = gesture; const time = event.timeStamp;
    if (ended.kind === "press" && event.pointerId === ended.id) { gesture = { kind: "idle" }; syncWillChange(); tap(ended, point, time); }
    else if ((ended.kind === "pan" || ended.kind === "swipe" || ended.kind === "dismiss") && event.pointerId === ended.id) {
      recordSample(ended.samples, { ...point, time }); gesture = { kind: "idle" }; cancelScheduledRender();
      const vel = releaseVelocity(ended.samples);
      if (ended.kind === "pan") endPan(vel, ended.pinch);
      else if (ended.kind === "swipe") {
        settleStrayView();
        const dir = host.state().images.length > 1 ? swipeDirection(motion.track.value, vel.x, pageWidth()) : 0;
        if (dir === 0) { springChannel(motion.track, 0, PAGE, landingVelocity(motion.track.value, 0, vel.x, PAGE)); startLoop(); }
        else navigate(dir, vel.x);
      } else if (shouldDismiss(motion.y.value - ended.from.y, vel.y, viewportSize().height)) requestClose(vel);
      else { springChannel(motion.backdrop, 1, FADE); settleTrack(); springView(FIT_VIEW, RETURN, vel); }
      syncWillChange();
    } else if (ended.kind === "pinch") {
      const rem = Array.from(pointers.entries()).find(([id]) => ended.ids.includes(id));
      if (rem) { gesture = { kind: "pan", id: rem[0], start: rem[1], from: currentView(), samples: [{ ...rem[1], time }], pinch: ended }; syncWillChange(); }
      else { gesture = { kind: "idle" }; cancelScheduledRender(); endPan({ x: 0, y: 0 }, ended); syncWillChange(); }
    }
  }

  function pointerCancel(event: PointerEvent) {
    if (!pointers.delete(event.pointerId)) return;
    event.stopPropagation(); pointers.clear(); gesture = { kind: "idle" }; cancelScheduledRender();
    if (closing) return;
    springChannel(motion.track, 0, PAGE); springChannel(motion.backdrop, 1, FADE); settleStrayView();
    if (!compositor) startLoop();
    syncWillChange();
  }

  function wheel(event: WheelEvent) {
    event.preventDefault();
    if (closing || pointers.size > 0 || (safariPinch && event.ctrlKey)) return;
    const base = headingView(); absorbCompositor();
    const plan = JSON.parse(ivcPlanWheelAction(JSON.stringify({
      deltaMode: event.deltaMode, viewportHeight: viewportSize().height, deltaX: event.deltaX, deltaY: event.deltaY,
      ctrlKey: event.ctrlKey, baseScale: base.scale, zoomedScale: ZOOMED_SCALE,
    }))) as { action: "ignore" | "pan_x" | "zoom"; dx?: number; exponent?: number; smooth?: boolean };
    if (plan.action === "ignore") return;
    if (plan.action === "pan_x") {
      const target = restingView({ ...base, x: base.x - plan.dx! });
      holdChannel(motion.x, target.x); holdChannel(motion.y, target.y); scheduleRender(); return;
    }
    const anchor = local(event);
    const target = settleView(zoomAt(base, base.scale * Math.exp(plan.exponent!), anchor), imageSize(), viewportSize(), maxZoom(naturalScale), anchor);
    if (plan.smooth) { holdView(target); scheduleRender(); } else springView(target, WHEEL);
  }

  function safariGestureStart(event: SafariGestureEvent) {
    event.preventDefault();
    if (closing || pointers.size > 0) return;
    absorbCompositor(); safariPinch = { from: currentView(), anchor: local(event) }; syncWillChange();
  }
  function safariGestureChange(event: SafariGestureEvent) {
    event.preventDefault();
    if (!safariPinch || pointers.size > 0) return;
    holdView(elasticView(pinchView(safariPinch.from, safariPinch.anchor, local(event), elasticScale(safariPinch.from.scale * (event.scale ?? 1), maxZoom(naturalScale))), imageSize(), viewportSize()));
    scheduleRender();
  }
  function safariGestureEnd(event: SafariGestureEvent) {
    event.preventDefault();
    if (!safariPinch) return;
    const anchor = local(event); safariPinch = null; cancelScheduledRender();
    springView(restingView(currentView(), anchor), EDGE, { x: 0, y: 0 }); syncWillChange();
  }

  function keyDown(event: KeyboardEvent) {
    if (closing || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable='true']")) return;
    const act = ivcPlanKeyDownAction(event.key);
    if (act === "ignore") return;
    if (act === "close") requestClose();
    else if (act === "prev") navigate(-1);
    else if (act === "next") navigate(1);
    else if (act === "zoom_in") zoomBy(ZOOM_STEP);
    else if (act === "zoom_out") zoomBy(1 / ZOOM_STEP);
    else if (act === "reset") resetZoom();
    event.preventDefault(); event.stopPropagation();
  }

  function imageReady(id: string) {
    if (id !== host.state().activeId) return;
    invalidateLayout(); measureNaturalScale();
    if (!opened) open(); else render();
  }

  function mounted() {
    render();
    if (prefersReducedMotion()) { holdChannel(motion.backdrop, 1); render(); return; }
    mountCancel = whenQuiet(() => {
      mountCancel = null;
      if (opened || closing || closed) return;
      if (runCompositor({ backdrop: trackOf(motion.backdrop, 1, FADE, 0), waitQuiet: false, isOpen: true })) return;
      springChannel(motion.backdrop, 1, FADE); startLoop();
    });
  }

  function resized() {
    invalidateLayout(); measureNaturalScale();
    if (!closing && !compositor && gesture.kind === "idle" && motion.scale.mode === "rest") { holdView(restingView(currentView())); render(); }
  }

  function dispose() {
    mountCancel?.(); mountCancel = null; absorbCompositor(false); cancelScheduledRender(); stopLoop(); cancelTapTimer();
    if (closeTimer !== null) clearTimeout(closeTimer);
    if (promotedImage) { promotedImage.style.willChange = ""; promotedImage = null; }
    if (promotedTrack) { promotedTrack.style.willChange = ""; promotedTrack = null; }
  }

  return {
    pointerDown, pointerMove, pointerUp, pointerCancel, wheel, safariGestureStart, safariGestureChange, safariGestureEnd,
    keyDown, navigate: (d: -1 | 1) => navigate(d), zoomBy, toggleActualSize, requestClose: () => requestClose(),
    imageReady, activeChanged, mounted, resized, dispose,
  };
}
