/* The attachment image viewer's input and motion, outside React: a gesture
   coalesces pointer updates to one frame and writes transforms straight to the
   elements, keeping React out of the zoom/pan hot path entirely. Every
   animation starts from what is on screen and can be caught by the next touch. */
import {
  FIT_VIEW,
  SPRING_KEYFRAMES,
  ZOOMED_SCALE,
  advanceChannel,
  clamp,
  coastChannel,
  createChannel,
  doubleTapView,
  elasticScale,
  elasticView,
  evaluateSpring,
  holdChannel,
  landingVelocity,
  maxZoom,
  panLimits,
  pinchView,
  recordSample,
  releaseVelocity,
  resist,
  sampleImageKeyframes,
  sampleOpacityKeyframes,
  settleView,
  shouldDismiss,
  springChannel,
  springDurationMs,
  swipeDirection,
  thumbnailView,
  zoomAt,
  type CenteredRect,
  type Channel,
  type MotionSample,
  type Point,
  type Size,
  type Spring,
  type SpringTrack,
  type ViewTransform,
} from "./image-viewer-motion";
import { whenQuiet } from "./start-after-paint";

export type GalleryImage = { id: string; name: string; src: string };

export type ImageViewerState = {
  images: readonly GalleryImage[];
  activeId: string;
  onActiveChange: (id: string) => void;
  onClose: () => void;
  originFor?: (id: string) => HTMLElement | null;
};

export type ImageViewerHost = {
  viewport: () => HTMLElement | null;
  track: () => HTMLElement | null;
  backdrop: () => HTMLElement | null;
  chrome: () => HTMLElement | null;
  zoomOut?: () => HTMLButtonElement | null;
  zoomReadout?: () => HTMLButtonElement | null;
  images: ReadonlyMap<string, HTMLImageElement>;
  state: () => ImageViewerState;
};

/** Space between neighbouring images while they slide. */
export const SLIDE_GAP = 24;
/** One press of a zoom control or key. */
export const ZOOM_STEP = 1.6;

const OPEN: Spring = { response: 340, damping: 1 };
const OPEN_FADE: Spring = { response: 120, damping: 1 };
const CLOSE: Spring = { response: 280, damping: 1 };
const PAGE: Spring = { response: 380, damping: 1 };
const ZOOM: Spring = { response: 340, damping: 1 };
const WHEEL: Spring = { response: 170, damping: 1 };
const EDGE: Spring = { response: 420, damping: 1 };
/** A dismissal called off after a throw gets a little give, because a hand moved it. */
const RETURN: Spring = { response: 380, damping: 0.86 };
const FADE: Spring = { response: 260, damping: 1 };

const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_DISTANCE = 30;
/** Held longer than this, a press is the system's long press (save image), not a tap. */
const LONG_PRESS_MS = 500;
/** An image that decodes later than this after opening fades in instead of growing from its thumbnail. */
const OPEN_FROM_THUMBNAIL_MS = 600;
/** A trackpad pinch or smooth scroll arrives as many small wheel steps; a mouse notch as one big one. */
const SMOOTH_WHEEL_DELTA = 50;

type Pinch = {
  kind: "pinch";
  ids: [number, number];
  startAnchor: Point;
  anchor: Point;
  startDistance: number;
  from: ViewTransform;
  /** The spread ratio before resistance, which is what pinch-to-close reads. */
  raw: number;
};

type Gesture =
  | { kind: "idle" }
  | { kind: "press"; id: number; start: Point; time: number; pointerType: string; onImage: boolean }
  | { kind: "pan"; id: number; start: Point; from: ViewTransform; samples: MotionSample[]; pinch?: Pinch }
  | { kind: "swipe"; id: number; start: Point; from: number; samples: MotionSample[] }
  | { kind: "dismiss"; id: number; start: Point; from: ViewTransform; samples: MotionSample[] }
  | Pinch;

type SafariGestureEvent = Event & { scale?: number; clientX?: number; clientY?: number };

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}

function midpoint(first: Point, second: Point): Point {
  return { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
}

function distance(first: Point, second: Point) {
  return Math.hypot(first.x - second.x, first.y - second.y);
}

export function createImageViewer(host: ImageViewerHost) {
  const motion = {
    x: createChannel(0, 0.5),
    y: createChannel(0, 0.5),
    scale: createChannel(1, 0.001),
    track: createChannel(0, 0.5),
    backdrop: createChannel(0, 0.004),
    /** The open image stays invisible until it has somewhere to open from. */
    opacity: createChannel(0, 0.004),
  };
  const channels: Channel[] = Object.values(motion);
  const pointers = new Map<number, Point>();
  const createdAt = performance.now();
  let gesture: Gesture = { kind: "idle" };
  let naturalScale = 1;
  let opened = false;
  let closing = false;
  let closed = false;
  /** Closing without a thumbnail to return to: the whole picture fades with the backdrop. */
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
  const written = {
    image: null as HTMLImageElement | null,
    imageTransform: "",
    imageOpacity: "",
    track: null as HTMLElement | null,
    trackTransform: "",
    trackOpacity: "",
    backdrop: null as HTMLElement | null,
    backdropOpacity: "",
    chrome: null as HTMLElement | null,
    chromeOpacity: "",
  };
  let cachedViewport: { left: number; top: number; right: number; bottom: number; width: number; height: number } | null = null;
  let cachedImage: { element: HTMLImageElement; width: number; height: number } | null = null;
  let mountCancel: (() => void) | null = null;
  type CompositorJob = {
    cancelWait?: () => void;
    animations: Animation[];
    duration: number;
    channels: Array<{ channel: Channel; track: SpringTrack }>;
    willChangeElements: HTMLElement[];
    isOpen: boolean;
  };
  let compositor: CompositorJob | null = null;

  function activeImage() {
    return host.images.get(host.state().activeId) ?? null;
  }

  function invalidateLayout() {
    cachedViewport = null;
    cachedImage = null;
  }

  function viewportRect() {
    if (cachedViewport) return cachedViewport;
    const viewport = host.viewport();
    if (!viewport) return null;
    const rect = viewport.getBoundingClientRect();
    const measured = { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height };
    if (measured.width > 0 && measured.height > 0) cachedViewport = measured;
    return measured;
  }

  function viewportSize(): Size {
    const rect = viewportRect();
    return rect ? { width: rect.width, height: rect.height } : { width: 0, height: 0 };
  }

  /** The image's fitted box: layout size, which transforms do not change. */
  function imageSize(): Size {
    const image = activeImage();
    if (!image) return { width: 0, height: 0 };
    if (cachedImage?.element === image) return { width: cachedImage.width, height: cachedImage.height };
    const width = image.offsetWidth;
    const height = image.offsetHeight;
    if (width > 0 && height > 0) cachedImage = { element: image, width, height };
    return { width, height };
  }

  function pageWidth() {
    return viewportSize().width + SLIDE_GAP;
  }

  function currentView(): ViewTransform {
    return { scale: motion.scale.value, x: motion.x.value, y: motion.y.value };
  }

  function headingFor(channel: Channel): number {
    const active = compositor?.channels.find((entry) => entry.channel === channel);
    if (active) return active.track.target;
    return channel.mode === "spring" ? channel.target : channel.value;
  }

  /** Where the view is going, so a new zoom step builds on the last one instead of on a frame mid-flight. */
  function headingView(): ViewTransform {
    return { scale: headingFor(motion.scale), x: headingFor(motion.x), y: headingFor(motion.y) };
  }

  function local(event: { clientX?: number; clientY?: number }): Point {
    const rect = viewportRect();
    if (!rect || typeof event.clientX !== "number" || typeof event.clientY !== "number") return { x: 0, y: 0 };
    return { x: event.clientX - rect.left - rect.width / 2, y: event.clientY - rect.top - rect.height / 2 };
  }

  function measureNaturalScale() {
    const image = activeImage();
    const size = imageSize();
    naturalScale = image && size.width > 0 && image.naturalWidth > 0 ? Math.max(1, image.naturalWidth / size.width) : 1;
  }

  function resetWritten() {
    written.image = null;
    written.track = null;
    written.backdrop = null;
    written.chrome = null;
  }

  function syncWillChange() {
    const image = activeImage();
    const track = host.track();
    const imageActive = Boolean(
      image && !closed && (
        gesture.kind === "pinch" ||
        gesture.kind === "pan" ||
        gesture.kind === "dismiss" ||
        safariPinch !== null ||
        motion.x.mode !== "rest" ||
        motion.y.mode !== "rest" ||
        motion.scale.mode !== "rest" ||
        motion.opacity.mode !== "rest" ||
        compositor?.willChangeElements.includes(image)
      ),
    );
    const trackActive = Boolean(
      track && !closed && (
        gesture.kind === "swipe" ||
        motion.track.mode !== "rest" ||
        compositor?.willChangeElements.includes(track)
      ),
    );

    const nextImage = imageActive ? image : null;
    if (promotedImage && promotedImage !== nextImage) {
      promotedImage.style.willChange = "";
      promotedImage = null;
    }
    if (nextImage && promotedImage !== nextImage) {
      if (!nextImage.style.willChange) nextImage.style.willChange = "transform";
      promotedImage = nextImage;
    }

    const nextTrack = trackActive ? track : null;
    if (promotedTrack && promotedTrack !== nextTrack) {
      promotedTrack.style.willChange = "";
      promotedTrack = null;
    }
    if (nextTrack && promotedTrack !== nextTrack) {
      if (!nextTrack.style.willChange) nextTrack.style.willChange = "transform";
      promotedTrack = nextTrack;
    }
  }

  function render() {
    const image = activeImage();
    if (image) {
      const transform = `translate3d(${motion.x.value}px, ${motion.y.value}px, 0) scale(${motion.scale.value})`;
      const opacity = motion.opacity.value >= 1 ? "" : String(clamp(motion.opacity.value, 0, 1));
      if (written.image !== image) {
        written.image = image;
        written.imageTransform = transform;
        written.imageOpacity = opacity;
        image.style.transform = transform;
        image.style.opacity = opacity;
      } else {
        if (transform !== written.imageTransform) {
          written.imageTransform = transform;
          image.style.transform = transform;
        }
        if (opacity !== written.imageOpacity) {
          written.imageOpacity = opacity;
          image.style.opacity = opacity;
        }
      }
    }
    // The controls dim with the backdrop, so a dismiss drag fades them with it.
    const backdrop = String(clamp(motion.backdrop.value, 0, 1));
    const track = host.track();
    if (track) {
      const transform = `translate3d(${motion.track.value}px, 0, 0)`;
      const opacity = fadeOut ? backdrop : "";
      if (written.track !== track) {
        written.track = track;
        written.trackTransform = transform;
        written.trackOpacity = opacity;
        track.style.transform = transform;
        track.style.opacity = opacity;
      } else {
        if (transform !== written.trackTransform) {
          written.trackTransform = transform;
          track.style.transform = transform;
        }
        if (opacity !== written.trackOpacity) {
          written.trackOpacity = opacity;
          track.style.opacity = opacity;
        }
      }
    }
    const backdropElement = host.backdrop();
    if (backdropElement && (written.backdrop !== backdropElement || backdrop !== written.backdropOpacity)) {
      written.backdrop = backdropElement;
      written.backdropOpacity = backdrop;
      backdropElement.style.opacity = backdrop;
    }
    const chrome = host.chrome();
    if (chrome && (written.chrome !== chrome || backdrop !== written.chromeOpacity)) {
      written.chrome = chrome;
      written.chromeOpacity = backdrop;
      chrome.style.opacity = backdrop;
    }
    const heading = compositor?.isOpen ? FIT_VIEW.scale : headingFor(motion.scale);
    const zoomed = heading > ZOOMED_SCALE;
    const percent = Math.round((heading / naturalScale) * 100);
    const zoomedChanged = !zoomReport || zoomReport.zoomed !== zoomed;
    const percentChanged = !zoomReport || zoomReport.percent !== percent;
    const viewport = host.viewport();
    const zoomOut = host.zoomOut?.() ?? null;
    const zoomReadout = host.zoomReadout?.() ?? null;
    if (viewport && (zoomedChanged || syncedZoomViewport !== viewport)) {
      syncedZoomViewport = viewport;
      if (zoomed) viewport.dataset.zoomed = "true";
      else delete viewport.dataset.zoomed;
    }
    if (zoomOut && (zoomedChanged || syncedZoomOut !== zoomOut)) {
      syncedZoomOut = zoomOut;
      zoomOut.disabled = !zoomed;
    }
    if (zoomReadout && (zoomedChanged || percentChanged || syncedZoomReadout !== zoomReadout)) {
      syncedZoomReadout = zoomReadout;
      zoomReadout.title = zoomed ? "Fit to screen" : "Actual size";
      zoomReadout.setAttribute("aria-label", zoomed ? `Zoom ${percent}%, fit to screen` : `Zoom ${percent}%, actual size`);
      zoomReadout.textContent = `${percent}%`;
    }
    if (zoomedChanged || percentChanged) {
      zoomReport = { zoomed, percent };
    }
  }

  function cancelScheduledRender() {
    if (renderFrame !== null) {
      cancelAnimationFrame(renderFrame);
      renderFrame = null;
    }
  }

  function scheduleRender() {
    if (frame !== null || renderFrame !== null) return;
    if (typeof requestAnimationFrame !== "function") {
      render();
      return;
    }
    renderFrame = requestAnimationFrame(() => {
      renderFrame = null;
      render();
    });
  }

  function flushRender() {
    cancelScheduledRender();
    render();
  }

  function stopLoop() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    lastFrame = 0;
  }

  function tick(now: number) {
    // Motion keeps its real duration when frames come slowly; a fresh loop starts at one frame and stalls are capped.
    const dt = lastFrame === 0 ? 16 : clamp(now - lastFrame, 0, 50);
    lastFrame = now;
    let moving = false;
    for (const channel of channels) moving = advanceChannel(channel, dt) || moving;
    render();
    if (moving) {
      frame = requestAnimationFrame(tick);
      return;
    }
    frame = null;
    lastFrame = 0;
    syncWillChange();
    const callbacks = restCallbacks;
    restCallbacks = [];
    for (const callback of callbacks) callback();
  }

  function startLoop() {
    cancelScheduledRender();
    syncWillChange();
    if (frame !== null) return;
    lastFrame = 0;
    frame = requestAnimationFrame(tick);
  }

  function trackOf(channel: Channel, target: number, spring: Spring, velocity = channel.velocity): SpringTrack {
    return { from: { value: channel.value, velocity }, target, spring, epsilon: channel.epsilon };
  }

  function clearWillChange(elements: HTMLElement[]) {
    for (const element of elements) element.style.willChange = "";
  }

  function absorbCompositor(settleOpenFade = true) {
    const job = compositor;
    if (!job) return;
    compositor = null;
    job.cancelWait?.();
    if (job.animations.length > 0) {
      const elapsed = clamp(Number(job.animations[0]?.currentTime ?? 0), 0, job.duration);
      for (const { channel, track } of job.channels) {
        const state = evaluateSpring(track.from, track.target, elapsed, track.spring);
        channel.value = state.value;
        channel.velocity = state.velocity;
        channel.target = state.value;
        channel.mode = "rest";
      }
      for (const animation of job.animations) animation.cancel();
      resetWritten();
    }
    clearWillChange(job.willChangeElements);
    promotedImage = null;
    promotedTrack = null;
    flushRender();
    if (settleOpenFade && job.isOpen && !closing && !closed) {
      if (motion.opacity.value < 1) {
        springChannel(motion.opacity, 1, FADE);
        startLoop();
      }
      if (motion.backdrop.value < 1) {
        springChannel(motion.backdrop, 1, FADE);
        startLoop();
      }
    }
    syncWillChange();
  }

  function runCompositor(options: {
    image?: HTMLImageElement | null;
    x?: SpringTrack;
    y?: SpringTrack;
    scale?: SpringTrack;
    opacity?: SpringTrack;
    backdrop?: SpringTrack;
    track?: SpringTrack;
    waitQuiet: boolean;
    isOpen: boolean;
    onFinish?: () => void;
  }): boolean {
    if (typeof Element === "undefined" || typeof Element.prototype.animate !== "function") return false;
    absorbCompositor(false);
    cancelScheduledRender();
    stopLoop();
    const bound: Array<{ channel: Channel; track: SpringTrack }> = [];
    if (options.x) bound.push({ channel: motion.x, track: options.x });
    if (options.y) bound.push({ channel: motion.y, track: options.y });
    if (options.scale) bound.push({ channel: motion.scale, track: options.scale });
    if (options.opacity) bound.push({ channel: motion.opacity, track: options.opacity });
    if (options.backdrop) bound.push({ channel: motion.backdrop, track: options.backdrop });
    if (options.track) bound.push({ channel: motion.track, track: options.track });
    if (bound.length === 0) {
      syncWillChange();
      options.onFinish?.();
      return true;
    }
    const duration = springDurationMs(bound.map((entry) => entry.track));
    const willChangeElements: HTMLElement[] = [];
    if (options.image) {
      options.image.style.willChange = options.opacity ? "transform, opacity" : "transform";
      willChangeElements.push(options.image);
    }
    const trackElement = options.track ? host.track() : null;
    if (trackElement) {
      trackElement.style.willChange = "transform";
      willChangeElements.push(trackElement);
    }
    const job: CompositorJob = {
      animations: [],
      duration,
      channels: bound,
      willChangeElements,
      isOpen: options.isOpen,
    };
    compositor = job;
    syncWillChange();
    render();

    const play = () => {
      if (compositor !== job || closed) return;
      const timing: KeyframeAnimationOptions = { duration, easing: "linear", fill: "forwards" };
      const animations: Animation[] = [];
      if (options.image && options.x && options.y && options.scale) {
        animations.push(options.image.animate(
          sampleImageKeyframes({ x: options.x, y: options.y, scale: options.scale, opacity: options.opacity }, duration),
          timing,
        ));
      }
      if (options.backdrop) {
        const frames = sampleOpacityKeyframes(options.backdrop, duration);
        const backdropElement = host.backdrop();
        const chrome = host.chrome();
        if (backdropElement) animations.push(backdropElement.animate(frames, timing));
        if (chrome) animations.push(chrome.animate(frames, timing));
        if (fadeOut) {
          const trackEl = host.track();
          if (trackEl) animations.push(trackEl.animate(frames, timing));
        }
      }
      if (options.track) {
        const trackEl = host.track();
        const trackSpec = options.track;
        if (trackEl) {
          const frames: Keyframe[] = Array.from({ length: SPRING_KEYFRAMES + 1 }, (_, i) => ({
            transform: `translate3d(${i === SPRING_KEYFRAMES ? trackSpec.target : evaluateSpring(trackSpec.from, trackSpec.target, (duration * i) / SPRING_KEYFRAMES, trackSpec.spring).value}px, 0, 0)`,
          }));
          animations.push(trackEl.animate(frames, timing));
        }
      }
      job.animations = animations;
      if (animations.length === 0) {
        compositor = null;
        for (const { channel, track } of job.channels) holdChannel(channel, track.target);
        clearWillChange(job.willChangeElements);
        promotedImage = null;
        promotedTrack = null;
        resetWritten();
        render();
        syncWillChange();
        options.onFinish?.();
        return;
      }
      void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
        if (compositor !== job) return;
        compositor = null;
        for (const { channel, track } of job.channels) holdChannel(channel, track.target);
        for (const animation of job.animations) animation.cancel();
        clearWillChange(job.willChangeElements);
        promotedImage = null;
        promotedTrack = null;
        resetWritten();
        render();
        syncWillChange();
        options.onFinish?.();
      });
    };

    if (options.waitQuiet) job.cancelWait = whenQuiet(play);
    else play();
    return true;
  }

  function holdView(view: ViewTransform) {
    holdChannel(motion.scale, view.scale);
    holdChannel(motion.x, view.x);
    holdChannel(motion.y, view.y);
  }

  function springView(target: ViewTransform, spring: Spring, velocity?: Point) {
    const vx = velocity?.x ?? motion.x.velocity;
    const vy = velocity?.y ?? motion.y.velocity;
    const vs = motion.scale.velocity;
    const alreadyThere =
      Math.abs(motion.scale.value - target.scale) < motion.scale.epsilon &&
      Math.abs(motion.x.value - target.x) < motion.x.epsilon &&
      Math.abs(motion.y.value - target.y) < motion.y.epsilon &&
      Math.abs(vs) < motion.scale.epsilon / 50 &&
      Math.abs(vx) < motion.x.epsilon / 50 &&
      Math.abs(vy) < motion.y.epsilon / 50;
    if (alreadyThere || prefersReducedMotion()) {
      holdView(target);
      flushRender();
      syncWillChange();
      return;
    }
    const image = activeImage();
    if (
      image &&
      motion.x.mode !== "coast" &&
      motion.y.mode !== "coast" &&
      restCallbacks.length === 0 &&
      runCompositor({
        image,
        x: trackOf(motion.x, target.x, spring, vx),
        y: trackOf(motion.y, target.y, spring, vy),
        scale: trackOf(motion.scale, target.scale, spring, vs),
        opacity: motion.opacity.mode === "spring" ? trackOf(motion.opacity, motion.opacity.target, motion.opacity.spring) : undefined,
        backdrop: motion.backdrop.mode === "spring" ? trackOf(motion.backdrop, motion.backdrop.target, motion.backdrop.spring) : undefined,
        track: motion.track.mode === "spring" ? trackOf(motion.track, motion.track.target, motion.track.spring) : undefined,
        waitQuiet: false,
        isOpen: false,
      })
    ) {
      return;
    }
    springChannel(motion.scale, target.scale, spring);
    springChannel(motion.x, target.x, spring, velocity?.x);
    springChannel(motion.y, target.y, spring, velocity?.y);
    startLoop();
  }

  function restingView(view: ViewTransform, anchor?: Point) {
    const settled = settleView(view, imageSize(), viewportSize(), maxZoom(naturalScale), anchor);
    return settled.scale <= ZOOMED_SCALE ? FIT_VIEW : settled;
  }

  /** A press can catch the view mid-animation; let go, it finishes the move to a resting place. */
  function settleStrayView() {
    const view = currentView();
    const target = restingView(view);
    if (target.scale !== view.scale || target.x !== view.x || target.y !== view.y) springView(target, ZOOM);
  }

  /** A press can also catch the slide between images; let go, it lands on the image in the middle. */
  function settleTrack() {
    if (motion.track.mode !== "rest" || motion.track.value === 0) return;
    springChannel(motion.track, 0, PAGE);
    startLoop();
  }

  function cancelTapTimer() {
    if (tapTimer !== null) clearTimeout(tapTimer);
    tapTimer = null;
  }

  function thumbnailRect(): CenteredRect | null {
    const { activeId, originFor } = host.state();
    const element = originFor?.(activeId);
    const frameBox = viewportRect();
    if (!element || !frameBox) return null;
    const box = element.getBoundingClientRect();
    if (box.width < 1 || box.height < 1) return null;
    // Scrolled out of sight: there is nothing to grow from or return to.
    if (box.bottom <= frameBox.top || box.top >= frameBox.bottom || box.right <= frameBox.left || box.left >= frameBox.right) return null;
    return {
      x: box.left + box.width / 2 - (frameBox.left + frameBox.width / 2),
      y: box.top + box.height / 2 - (frameBox.top + frameBox.height / 2),
      width: box.width,
      height: box.height,
    };
  }

  function open() {
    opened = true;
    mountCancel?.();
    mountCancel = null;
    absorbCompositor(false);
    const reduced = prefersReducedMotion();
    if (reduced) {
      holdView(FIT_VIEW);
      holdChannel(motion.opacity, 1);
      holdChannel(motion.backdrop, 1);
      render();
      return;
    }
    const origin = performance.now() - createdAt < OPEN_FROM_THUMBNAIL_MS ? thumbnailRect() : null;
    const size = imageSize();
    const image = activeImage();
    let opacityTrack: SpringTrack | undefined;
    if (origin && size.width > 0 && size.height > 0) {
      const from = thumbnailView(origin, size);
      // Cropped thumbnails (e.g. a 16:9 photo in a square tile) fade in quickly while expanding;
      // matching aspect ratios stay opaque from frame 0. Keeping opacity > 0 ensures texture upload on frame 1.
      const aspectDelta = Math.abs(origin.width / size.width - origin.height / size.height);
      const startOpacity = aspectDelta > 0.05 * from.scale ? 0.01 : 1;
      holdView(from);
      holdChannel(motion.opacity, startOpacity);
      if (startOpacity < 1) opacityTrack = trackOf(motion.opacity, 1, OPEN_FADE, 0);
    } else {
      holdView({ scale: 0.94, x: 0, y: 0 });
      holdChannel(motion.opacity, 0.01);
      opacityTrack = trackOf(motion.opacity, 1, FADE, 0);
    }
    const backdropTrack = motion.backdrop.value < 1 ? trackOf(motion.backdrop, 1, FADE) : undefined;
    if (runCompositor({
      image,
      x: trackOf(motion.x, FIT_VIEW.x, OPEN, 0),
      y: trackOf(motion.y, FIT_VIEW.y, OPEN, 0),
      scale: trackOf(motion.scale, FIT_VIEW.scale, OPEN, 0),
      opacity: opacityTrack,
      backdrop: backdropTrack,
      waitQuiet: true,
      isOpen: true,
    })) return;
    springView(FIT_VIEW, OPEN);
    if (opacityTrack) springChannel(motion.opacity, 1, opacityTrack.spring);
    if (backdropTrack) springChannel(motion.backdrop, 1, FADE);
    render();
    startLoop();
  }

  function finishClose() {
    if (closed) return;
    closed = true;
    mountCancel?.();
    mountCancel = null;
    absorbCompositor(false);
    cancelScheduledRender();
    stopLoop();
    syncWillChange();
    if (closeTimer !== null) clearTimeout(closeTimer);
    host.state().onClose();
  }

  function requestClose(velocity: Point = { x: 0, y: 0 }) {
    if (closing) return;
    // The viewer keeps the screen until it is gone: the click that follows a closing tap must
    // land on the viewer, not on whatever is under the finger.
    closing = true;
    mountCancel?.();
    mountCancel = null;
    absorbCompositor(false);
    cancelTapTimer();
    gesture = { kind: "idle" };
    pointers.clear();
    const reduced = prefersReducedMotion();
    if (reduced) {
      finishClose();
      return;
    }
    const origin = thumbnailRect();
    const size = imageSize();
    const image = activeImage();
    const hasOrigin = Boolean(origin && image?.complete && image.naturalWidth > 0 && size.width > 0);
    let xTrack: SpringTrack;
    let yTrack: SpringTrack;
    let scaleTrack: SpringTrack;
    let opacityTrack: SpringTrack | undefined;
    if (hasOrigin && origin) {
      // Back into the thumbnail it came from, carrying the hand's speed.
      const to = thumbnailView(origin, size);
      xTrack = trackOf(motion.x, to.x, CLOSE, velocity.x);
      yTrack = trackOf(motion.y, to.y, CLOSE, velocity.y);
      scaleTrack = trackOf(motion.scale, to.scale, CLOSE, 0);
      opacityTrack = trackOf(motion.opacity, 0, FADE, 0);
    } else {
      fadeOut = true;
      const targetY = velocity.y !== 0 ? motion.y.value + Math.sign(velocity.y) * viewportSize().height * 0.2 : motion.y.value;
      xTrack = trackOf(motion.x, motion.x.value, CLOSE, velocity.x);
      yTrack = trackOf(motion.y, targetY, CLOSE, velocity.y);
      scaleTrack = trackOf(motion.scale, motion.scale.value * 0.92, CLOSE, 0);
    }
    const trackTrack = Math.abs(motion.track.value) > 0.5 || Math.abs(motion.track.velocity) > 0.01
      ? trackOf(motion.track, 0, PAGE) : undefined;
    const backdropTrack = trackOf(motion.backdrop, 0, FADE);
    // A hidden tab paints no frames; the viewer still has to go.
    closeTimer = setTimeout(finishClose, 700);
    if (runCompositor({
      image,
      x: xTrack,
      y: yTrack,
      scale: scaleTrack,
      opacity: opacityTrack,
      backdrop: backdropTrack,
      track: trackTrack,
      waitQuiet: false,
      isOpen: false,
      onFinish: finishClose,
    })) return;
    springChannel(motion.x, xTrack.target, xTrack.spring, xTrack.from.velocity);
    springChannel(motion.y, yTrack.target, yTrack.spring, yTrack.from.velocity);
    springChannel(motion.scale, scaleTrack.target, scaleTrack.spring, scaleTrack.from.velocity);
    if (opacityTrack) springChannel(motion.opacity, opacityTrack.target, opacityTrack.spring, 0);
    springChannel(motion.track, 0, PAGE);
    springChannel(motion.backdrop, 0, FADE);
    restCallbacks.push(finishClose);
    startLoop();
  }

  function navigate(direction: -1 | 1, velocity = 0) {
    if (closing) return;
    const { images, activeId, onActiveChange } = host.state();
    if (images.length < 2) {
      // Nothing further: a nudge says so.
      springChannel(motion.track, 0, PAGE, velocity || -direction * 1.2);
      startLoop();
      return;
    }
    // The owner has not shown the last step yet; one step at a time keeps the slide honest.
    if (pendingShift && performance.now() - pendingShift.time < 500) return;
    const index = Math.max(0, images.findIndex((image) => image.id === activeId));
    const next = images[(index + direction + images.length) % images.length];
    cancelTapTimer();
    pendingShift = { shift: direction, velocity, time: performance.now() };
    onActiveChange(next.id);
  }

  function resetOffscreen() {
    const { activeId } = host.state();
    for (const [id, image] of host.images) {
      if (id === activeId) continue;
      image.style.transform = "";
      image.style.opacity = "";
      image.style.willChange = "";
    }
  }

  function activeChanged() {
    const { activeId } = host.state();
    if (activeId === shownId) return;
    shownId = activeId;
    absorbCompositor(false);
    invalidateLayout();
    const shift = pendingShift;
    pendingShift = null;
    cancelTapTimer();
    lastTap = null;
    gesture = { kind: "idle" };
    pointers.clear();
    // The incoming image starts fitted; the one leaving keeps its zoom until it is out of sight.
    opened = true;
    resetWritten();
    holdView(FIT_VIEW);
    holdChannel(motion.opacity, 1);
    if (motion.backdrop.value < 1) {
      springChannel(motion.backdrop, 1, FADE);
      startLoop();
    }
    measureNaturalScale();
    if (!shift || prefersReducedMotion()) {
      holdChannel(motion.track, 0);
      resetOffscreen();
      flushRender();
      syncWillChange();
      return;
    }
    // The image that was beside the old one is now in the middle: shift the track by a page so nothing jumps.
    const width = pageWidth();
    const offset = clamp(motion.track.value + shift.shift * width, -width, width);
    holdChannel(motion.track, offset);
    // Keep the swipe's speed, short of carrying the image past the middle into the one beyond.
    springChannel(motion.track, 0, PAGE, landingVelocity(offset, 0, shift.velocity, PAGE));
    restCallbacks.push(resetOffscreen);
    render();
    startLoop();
  }

  function toggleZoom(anchor: Point) {
    absorbCompositor();
    springView(doubleTapView(currentView(), anchor, imageSize(), viewportSize(), naturalScale), ZOOM);
  }

  function zoomBy(factor: number) {
    if (closing) return;
    const base = headingView();
    absorbCompositor();
    springView(restingView(zoomAt(base, base.scale * factor, { x: 0, y: 0 })), ZOOM);
  }

  function toggleActualSize() {
    if (closing) return;
    const base = headingView();
    absorbCompositor();
    const actual = naturalScale;
    springView(Math.abs(base.scale - actual) < 0.01 ? FIT_VIEW : restingView(zoomAt(base, actual, { x: 0, y: 0 })), ZOOM);
  }

  function resetZoom() {
    if (closing) return;
    absorbCompositor();
    springView(FIT_VIEW, ZOOM);
  }

  function beginPinch() {
    const entries = Array.from(pointers.entries()).slice(0, 2);
    if (entries.length < 2) return;
    const [[firstId, first], [secondId, second]] = entries;
    const anchor = midpoint(first, second);
    gesture = {
      kind: "pinch",
      ids: [firstId, secondId],
      startAnchor: anchor,
      anchor,
      startDistance: Math.max(1, distance(first, second)),
      from: currentView(),
      raw: motion.scale.value,
    };
    syncWillChange();
  }

  function pointerDown(event: PointerEvent) {
    // A new press while it closes means the person has moved on: finish now.
    if (closing) {
      event.stopPropagation();
      finishClose();
      return;
    }
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.stopPropagation();
    if (pointers.size >= 2) return;
    const viewport = host.viewport();
    if (!viewport) return;
    try {
      viewport.setPointerCapture(event.pointerId);
    } catch {
      // A synthetic pointer has nothing to capture.
    }
    const point = local(event);
    pointers.set(event.pointerId, point);
    // Catch whatever is moving, exactly where it is on screen.
    absorbCompositor();
    holdView(currentView());
    holdChannel(motion.track);
    if (pointers.size === 1) {
      // Whatever this press turns out to be, the tap before it no longer closes the viewer.
      cancelTapTimer();
      gesture = {
        kind: "press",
        id: event.pointerId,
        start: point,
        time: event.timeStamp,
        pointerType: event.pointerType,
        onImage: event.target === activeImage(),
      };
      return;
    }
    // A second finger turns whatever one finger was doing into a pinch.
    if (gesture.kind === "swipe") {
      springChannel(motion.track, 0, PAGE);
      startLoop();
    }
    if (gesture.kind === "dismiss") {
      springChannel(motion.backdrop, 1, FADE);
      startLoop();
    }
    beginPinch();
  }

  function pointerMove(event: PointerEvent) {
    // Stop native bubbling to document-level pointermove listeners (e.g. editor cursor hover
    // measurements) so pinching/panning never triggers synchronous layout reflows on the page behind.
    event.stopPropagation();
    if (!pointers.has(event.pointerId)) return;
    const point = local(event);
    pointers.set(event.pointerId, point);
    if (gesture.kind === "press") {
      if (event.pointerId !== gesture.id) return;
      const dx = point.x - gesture.start.x;
      const dy = point.y - gesture.start.y;
      if (Math.hypot(dx, dy) < (gesture.pointerType === "mouse" ? 4 : 10)) return;
      cancelTapTimer();
      lastTap = null;
      const { id, start } = gesture;
      const samples: MotionSample[] = [{ ...start, time: gesture.time }];
      if (motion.scale.value > ZOOMED_SCALE) gesture = { kind: "pan", id, start, from: currentView(), samples };
      else if (Math.abs(dx) > Math.abs(dy)) gesture = { kind: "swipe", id, start, from: motion.track.value, samples };
      else gesture = { kind: "dismiss", id, start, from: currentView(), samples };
      syncWillChange();
    }
    const time = event.timeStamp;
    switch (gesture.kind) {
      case "pan": {
        if (event.pointerId !== gesture.id) return;
        recordSample(gesture.samples, { ...point, time });
        const { from, start } = gesture;
        const next = elasticView({ scale: from.scale, x: from.x + point.x - start.x, y: from.y + point.y - start.y }, imageSize(), viewportSize());
        holdChannel(motion.x, next.x);
        holdChannel(motion.y, next.y);
        break;
      }
      case "swipe": {
        if (event.pointerId !== gesture.id) return;
        recordSample(gesture.samples, { ...point, time });
        const width = pageWidth();
        const offset = gesture.from + point.x - gesture.start.x;
        // Alone in the gallery, the image strains against both edges.
        holdChannel(motion.track, host.state().images.length > 1 ? clamp(offset, -width, width) : resist(offset, 0, 0, width));
        break;
      }
      case "dismiss": {
        if (event.pointerId !== gesture.id) return;
        recordSample(gesture.samples, { ...point, time });
        const dx = point.x - gesture.start.x;
        const dy = point.y - gesture.start.y;
        const progress = Math.min(1, Math.abs(dy) / Math.max(1, viewportSize().height));
        holdChannel(motion.x, gesture.from.x + dx);
        holdChannel(motion.y, gesture.from.y + dy);
        holdChannel(motion.scale, gesture.from.scale * (1 - 0.25 * progress));
        holdChannel(motion.backdrop, 1 - Math.min(1, progress * 2.2));
        break;
      }
      case "pinch": {
        const first = pointers.get(gesture.ids[0]);
        const second = pointers.get(gesture.ids[1]);
        if (!first || !second) return;
        gesture.raw = gesture.from.scale * (distance(first, second) / gesture.startDistance);
        gesture.anchor = midpoint(first, second);
        const scale = elasticScale(gesture.raw, maxZoom(naturalScale));
        holdView(elasticView(pinchView(gesture.from, gesture.startAnchor, gesture.anchor, scale), imageSize(), viewportSize()));
        break;
      }
      default:
        return;
    }
    scheduleRender();
  }

  function endPan(velocity: Point, pinch?: Pinch) {
    if (pinch && pinch.from.scale <= ZOOMED_SCALE && pinch.raw < 0.75) {
      // Pinching a fitted image smaller puts it away.
      requestClose();
      return;
    }
    settleTrack();
    const scale = motion.scale.value;
    if (pinch || scale < 1 || scale > maxZoom(naturalScale)) {
      springView(restingView(currentView(), pinch?.anchor), EDGE, { x: 0, y: 0 });
      return;
    }
    const limits = panLimits(imageSize(), viewportSize(), scale);
    coastChannel(motion.x, -limits.x, limits.x, velocity.x, EDGE);
    coastChannel(motion.y, -limits.y, limits.y, velocity.y, EDGE);
    startLoop();
  }

  function endSwipe(velocity: number) {
    settleStrayView();
    const direction = host.state().images.length > 1 ? swipeDirection(motion.track.value, velocity, pageWidth()) : 0;
    if (direction === 0) {
      springChannel(motion.track, 0, PAGE, landingVelocity(motion.track.value, 0, velocity, PAGE));
      startLoop();
      return;
    }
    navigate(direction, velocity);
  }

  function endDismiss(from: ViewTransform, velocity: Point) {
    if (shouldDismiss(motion.y.value - from.y, velocity.y, viewportSize().height)) {
      requestClose(velocity);
      return;
    }
    springChannel(motion.backdrop, 1, FADE);
    settleTrack();
    springView(FIT_VIEW, RETURN, velocity);
  }

  function tap(press: Extract<Gesture, { kind: "press" }>, point: Point, time: number) {
    settleStrayView();
    settleTrack();
    if (time - press.time > LONG_PRESS_MS) return;
    const previous = lastTap;
    if (
      press.pointerType !== "mouse" &&
      previous &&
      previous.pointerType === press.pointerType &&
      press.time - previous.time < DOUBLE_TAP_MS &&
      distance(previous.point, point) < DOUBLE_TAP_DISTANCE
    ) {
      lastTap = null;
      cancelTapTimer();
      toggleZoom(point);
      return;
    }
    lastTap = { time, point, pointerType: press.pointerType };
    const zoomed = motion.scale.value > ZOOMED_SCALE;
    if (press.pointerType === "mouse") {
      // A click on the picture zooms there; a click beside it backs out, one step at a time.
      if (press.onImage) toggleZoom(point);
      else if (zoomed) resetZoom();
      else requestClose();
      return;
    }
    if (!press.onImage) {
      if (zoomed) resetZoom();
      else requestClose();
      return;
    }
    if (zoomed) return;
    // A tap on the picture closes it, once it is clear the tap is not the first of two.
    cancelTapTimer();
    tapTimer = setTimeout(() => {
      tapTimer = null;
      requestClose();
    }, DOUBLE_TAP_MS);
  }

  function pointerUp(event: PointerEvent) {
    if (!pointers.has(event.pointerId)) return;
    event.stopPropagation();
    const point = local(event);
    pointers.delete(event.pointerId);
    const ended = gesture;
    const time = event.timeStamp;
    switch (ended.kind) {
      case "press":
        if (event.pointerId !== ended.id) return;
        gesture = { kind: "idle" };
        syncWillChange();
        tap(ended, point, time);
        return;
      case "pan":
      case "swipe":
      case "dismiss": {
        if (event.pointerId !== ended.id) return;
        recordSample(ended.samples, { ...point, time });
        gesture = { kind: "idle" };
        cancelScheduledRender();
        const velocity = releaseVelocity(ended.samples);
        if (ended.kind === "pan") endPan(velocity, ended.pinch);
        else if (ended.kind === "swipe") endSwipe(velocity.x);
        else endDismiss(ended.from, velocity);
        syncWillChange();
        return;
      }
      case "pinch": {
        // One finger lifted: the other carries on, panning from where it is.
        const remaining = Array.from(pointers.entries()).find(([id]) => ended.ids.includes(id));
        if (remaining) {
          const [id, start] = remaining;
          gesture = { kind: "pan", id, start, from: currentView(), samples: [{ ...start, time }], pinch: ended };
          syncWillChange();
        } else {
          gesture = { kind: "idle" };
          cancelScheduledRender();
          endPan({ x: 0, y: 0 }, ended);
          syncWillChange();
        }
        return;
      }
      default:
        return;
    }
  }

  function pointerCancel(event: PointerEvent) {
    if (!pointers.delete(event.pointerId)) return;
    event.stopPropagation();
    pointers.clear();
    gesture = { kind: "idle" };
    cancelScheduledRender();
    if (closing) return;
    springChannel(motion.track, 0, PAGE);
    springChannel(motion.backdrop, 1, FADE);
    settleStrayView();
    if (!compositor) startLoop();
    syncWillChange();
  }

  function wheel(event: WheelEvent) {
    event.preventDefault();
    if (closing || pointers.size > 0) return;
    // Safari reports a trackpad pinch as gesture events; ignore any wheel echo of it.
    if (safariPinch && event.ctrlKey) return;
    const base = headingView();
    absorbCompositor();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewportSize().height : 1;
    const dx = event.deltaX * unit;
    const dy = event.deltaY * unit;
    if (!event.ctrlKey && Math.abs(dx) > Math.abs(dy)) {
      // Sideways scrolling moves a zoomed picture; a fitted one has nowhere to go.
      if (base.scale <= ZOOMED_SCALE) return;
      const target = restingView({ ...base, x: base.x - dx });
      holdChannel(motion.x, target.x);
      holdChannel(motion.y, target.y);
      scheduleRender();
      return;
    }
    if (dy === 0) return;
    const smooth = Math.abs(dy) < SMOOTH_WHEEL_DELTA;
    // Pinch steps are small and many; scale them up so the picture keeps pace with the fingers.
    const factor = Math.exp(-clamp(dy, -120, 120) * (event.ctrlKey && smooth ? 0.01 : 0.0025));
    const anchor = local(event);
    const target = settleView(zoomAt(base, base.scale * factor, anchor), imageSize(), viewportSize(), maxZoom(naturalScale), anchor);
    if (smooth) {
      holdView(target);
      scheduleRender();
      return;
    }
    springView(target, WHEEL);
  }

  function safariGestureStart(event: SafariGestureEvent) {
    event.preventDefault();
    // iOS reports touch pinches here too; pointer events already carry those.
    if (closing || pointers.size > 0) return;
    absorbCompositor();
    safariPinch = { from: currentView(), anchor: local(event) };
    syncWillChange();
  }

  function safariGestureChange(event: SafariGestureEvent) {
    event.preventDefault();
    if (!safariPinch || pointers.size > 0) return;
    const scale = elasticScale(safariPinch.from.scale * (event.scale ?? 1), maxZoom(naturalScale));
    holdView(elasticView(pinchView(safariPinch.from, safariPinch.anchor, local(event), scale), imageSize(), viewportSize()));
    scheduleRender();
  }

  function safariGestureEnd(event: SafariGestureEvent) {
    event.preventDefault();
    if (!safariPinch) return;
    const anchor = local(event);
    safariPinch = null;
    cancelScheduledRender();
    springView(restingView(currentView(), anchor), EDGE, { x: 0, y: 0 });
    syncWillChange();
  }

  function keyDown(event: KeyboardEvent) {
    if (closing || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof Element && target.closest("input, textarea, select, [contenteditable='true']")) return;
    switch (event.key) {
      case "Escape":
        requestClose();
        break;
      case "ArrowLeft":
      case "ArrowRight":
        navigate(event.key === "ArrowLeft" ? -1 : 1);
        break;
      case "+":
      case "=":
        zoomBy(ZOOM_STEP);
        break;
      case "-":
      case "_":
        zoomBy(1 / ZOOM_STEP);
        break;
      case "0":
        resetZoom();
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
  }

  /** The image now on screen has decoded and has its fitted size. */
  function imageReady(id: string) {
    if (id !== host.state().activeId) return;
    invalidateLayout();
    measureNaturalScale();
    if (!opened) open();
    else render();
  }

  function mounted() {
    render();
    if (prefersReducedMotion()) {
      holdChannel(motion.backdrop, 1);
      render();
      return;
    }
    // If the active image is already cached, imageReady() runs synchronously before this fires and
    // starts image + backdrop together on one quiet frame. Slow images fade in the loading scrim here.
    mountCancel = whenQuiet(() => {
      mountCancel = null;
      if (opened || closing || closed) return;
      if (runCompositor({ backdrop: trackOf(motion.backdrop, 1, FADE, 0), waitQuiet: false, isOpen: true })) return;
      springChannel(motion.backdrop, 1, FADE);
      startLoop();
    });
  }

  function resized() {
    invalidateLayout();
    measureNaturalScale();
    if (closing || compositor || gesture.kind !== "idle" || motion.scale.mode !== "rest") return;
    holdView(restingView(currentView()));
    render();
  }

  function dispose() {
    mountCancel?.();
    mountCancel = null;
    absorbCompositor(false);
    cancelScheduledRender();
    stopLoop();
    cancelTapTimer();
    if (closeTimer !== null) clearTimeout(closeTimer);
    if (promotedImage) {
      promotedImage.style.willChange = "";
      promotedImage = null;
    }
    if (promotedTrack) {
      promotedTrack.style.willChange = "";
      promotedTrack = null;
    }
  }

  return {
    pointerDown,
    pointerMove,
    pointerUp,
    pointerCancel,
    wheel,
    safariGestureStart,
    safariGestureChange,
    safariGestureEnd,
    keyDown,
    navigate: (direction: -1 | 1) => navigate(direction),
    zoomBy,
    toggleActualSize,
    requestClose: () => requestClose(),
    imageReady,
    activeChanged,
    mounted,
    resized,
    dispose,
  };
}
